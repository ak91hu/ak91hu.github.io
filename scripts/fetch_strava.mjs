// Fetches every activity from the Strava API, downloads the next batch of photos within the
// API budget, and writes public/data.json. Runs in the Pages workflow before every deploy;
// a failed activity fetch fails the deploy, so the live site never shows unrefreshed data.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const OUT = resolve("public", "data.json");
const MANIFEST = resolve("data", "photos.json");
const PHOTO_DIR = resolve("public", "photos");
const PRIVACY_TRIM_M = 300;
const MAX_ROUTE_POINTS = 48;
const PHOTO_REQUESTS_PER_RUN = Number(process.env.PHOTO_REQUESTS_PER_RUN || 40);
const BUDGET_SHARE = 0.8; // leave a fifth of each Strava window for the other dashboards

export function decodePolyline(str) {
  const points = [];
  let index = 0, lat = 0, lng = 0;
  while (index < str.length) {
    for (const axis of [0, 1]) {
      let result = 0, shift = 0, b;
      do {
        b = str.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += delta; else lng += delta;
    }
    points.push([lat / 1e5, lng / 1e5]);
  }
  return points;
}

function metres([lat1, lng1], [lat2, lng2]) {
  const r = Math.PI / 180;
  const x = (lng2 - lng1) * r * Math.cos(((lat1 + lat2) / 2) * r);
  const y = (lat2 - lat1) * r;
  return Math.hypot(x, y) * 6371000;
}

// Drops the first and last PRIVACY_TRIM_M metres, projects, normalises into a 0..100 box
// and thins to MAX_ROUTE_POINTS. The output is a shape only: no coordinates survive.
export function routeShape(polyline) {
  if (!polyline) return null;
  const pts = decodePolyline(polyline);
  if (pts.length < 2) return null;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + metres(pts[i - 1], pts[i]));
  const total = cum.at(-1);
  if (total < PRIVACY_TRIM_M * 3) return null;
  const kept = pts.filter((_, i) => cum[i] >= PRIVACY_TRIM_M && cum[i] <= total - PRIVACY_TRIM_M);
  if (kept.length < 2) return null;
  const lat0 = kept.reduce((s, p) => s + p[0], 0) / kept.length;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xy = kept.map(([lat, lng]) => [lng * k, -lat]);
  const xs = xy.map((p) => p[0]), ys = xy.map((p) => p[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY) || 1;
  const offX = (100 - ((Math.max(...xs) - minX) / span) * 100) / 2;
  const offY = (100 - ((Math.max(...ys) - minY) / span) * 100) / 2;
  const step = Math.max(1, Math.ceil(xy.length / MAX_ROUTE_POINTS));
  const thinned = xy.filter((_, i) => i % step === 0 || i === xy.length - 1);
  return thinned
    .map(([x, y], i) => `${i ? "L" : "M"}${Math.round(offX + ((x - minX) / span) * 100)} ${Math.round(offY + ((y - minY) / span) * 100)}`)
    .join("");
}

export const isVisible = (a) => !a.private && a.visibility !== "only_me";

// Activities whose photos are missing or have grown since the last download, newest first.
// Strava sometimes returns total_photo_count 0 for a whole page of the activity
// list; keep the highest count ever seen so photos do not drop out of the queue.
export function rememberPhotoCounts(activities, manifest) {
  let restored = 0;
  for (const a of activities) {
    const known = manifest[a.id]?.n ?? 0;
    const count = a.total_photo_count || 0;
    if (count > known) (manifest[a.id] ??= { seen: 0, photos: [] }).n = count;
    else if (known > count) { a.total_photo_count = known; restored++; }
  }
  return restored;
}

export function photoQueue(activities, manifest) {
  return activities
    .filter((a) => isVisible(a) && a.total_photo_count > 0 && (manifest[a.id]?.seen ?? 0) < a.total_photo_count)
    .sort((a, b) => b.start_date_local.localeCompare(a.start_date_local));
}

export function buildData(activities, generatedAt, manifest = {}) {
  const visible = activities.filter(isVisible);
  const rows = visible
    .map((a) => ({
      id: a.id,
      n: a.name,
      t: a.sport_type || a.type,
      d: a.start_date_local.slice(0, 19),
      km: Math.round(a.distance / 10) / 100,
      mt: a.moving_time,
      el: Math.round(a.total_elevation_gain || 0),
      hr: a.average_heartrate ? Math.round(a.average_heartrate) : null,
      ku: a.kudos_count || 0,
      ph: a.total_photo_count || 0,
      r: a.trainer ? null : routeShape(a.map?.summary_polyline),
      ...(manifest[a.id]?.photos.length ? { p: manifest[a.id].photos } : {}),
    }))
    .sort((a, b) => b.d.localeCompare(a.d));
  return {
    generatedAt,
    latestActivity: rows[0]?.d ?? null,
    excludedPrivate: activities.length - visible.length,
    photos: {
      activitiesWithPhotos: rows.filter((a) => a.ph > 0).length,
      activitiesDownloaded: rows.filter((a) => a.ph > 0 && (manifest[a.id]?.seen ?? 0) >= a.ph).length,
      downloaded: rows.reduce((s, a) => s + (a.p?.length || 0), 0),
    },
    activities: rows,
  };
}

// ------------------------------------------------------------------ Strava API

const usage = { short: [0, Infinity], daily: [0, Infinity] };

function noteLimits(res) {
  const limit = res.headers.get("x-readratelimit-limit") || res.headers.get("x-ratelimit-limit");
  const used = res.headers.get("x-readratelimit-usage") || res.headers.get("x-ratelimit-usage");
  if (!limit || !used) return;
  const [l15, lDay] = limit.split(",").map(Number);
  const [u15, uDay] = used.split(",").map(Number);
  usage.short = [u15, l15];
  usage.daily = [uDay, lDay];
}

const withinBudget = () => usage.short[0] < usage.short[1] * BUDGET_SHARE && usage.daily[0] < usage.daily[1] * BUDGET_SHARE;

async function stravaToken() {
  const { STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, STRAVA_REFRESH_TOKEN } = process.env;
  if (!STRAVA_CLIENT_ID || !STRAVA_CLIENT_SECRET || !STRAVA_REFRESH_TOKEN) {
    throw new Error("STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET and STRAVA_REFRESH_TOKEN must be set.");
  }
  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: STRAVA_CLIENT_ID,
      client_secret: STRAVA_CLIENT_SECRET,
      grant_type: "refresh_token",
      refresh_token: STRAVA_REFRESH_TOKEN,
    }),
  });
  if (!res.ok) throw new Error(`Strava token refresh failed: HTTP ${res.status}`);
  return (await res.json()).access_token;
}

async function api(token, path) {
  const res = await fetch(`https://www.strava.com/api/v3${path}`, { headers: { authorization: `Bearer ${token}` } });
  noteLimits(res);
  return res;
}

async function fetchAll(token) {
  const all = [];
  for (let page = 1; ; page++) {
    const res = await api(token, `/athlete/activities?per_page=200&page=${page}`);
    if (!res.ok) throw new Error(`Strava activities page ${page} failed: HTTP ${res.status}`);
    const batch = await res.json();
    all.push(...batch);
    if (batch.length < 200) return all;
  }
}

// ------------------------------------------------------------------ photos

async function savePhoto(activityId, photo) {
  const { default: sharp } = await import("sharp");
  const url = Object.values(photo.urls || {})[0];
  if (!url || photo.video_url || photo.media_type === 2) return null;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`photo download failed: HTTP ${res.status}`);
  const input = Buffer.from(await res.arrayBuffer());
  const id = String(photo.unique_id || photo.id).replace(/[^\w-]/g, "");
  const dir = join(PHOTO_DIR, String(activityId));
  await mkdir(dir, { recursive: true });
  // sharp drops EXIF (including GPS) unless asked to keep it.
  const full = await sharp(input).rotate().resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 64 }).toFile(join(dir, `${id}.webp`));
  await sharp(input).rotate().resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 70 }).toFile(join(dir, `${id}-t.webp`));
  return { id, w: full.width, h: full.height, ...(photo.caption ? { c: photo.caption } : {}) };
}

async function downloadPhotos(token, activities, manifest) {
  const visibleIds = new Set(activities.filter(isVisible).map((a) => String(a.id)));
  for (const id of Object.keys(manifest)) {
    if (!visibleIds.has(id)) {
      await rm(join(PHOTO_DIR, id), { recursive: true, force: true });
      delete manifest[id];
    }
  }
  const queue = photoQueue(activities, manifest);
  let requests = 0, saved = 0;
  for (const a of queue) {
    if (requests >= PHOTO_REQUESTS_PER_RUN || !withinBudget()) break;
    requests++;
    const res = await api(token, `/activities/${a.id}/photos?size=2048&photo_sources=true`);
    if (res.status === 429) break;
    if (!res.ok) { console.warn(`photos for ${a.id}: HTTP ${res.status}, retrying next run`); continue; }
    const photos = [];
    let complete = true;
    for (const p of await res.json()) {
      try {
        const out = await savePhoto(a.id, p);
        if (out) photos.push(out);
      } catch (err) {
        complete = false;
        console.warn(`photo ${p.unique_id} of ${a.id}: ${err.message}`);
      }
    }
    manifest[a.id] = { seen: complete ? a.total_photo_count : 0, n: a.total_photo_count, photos };
    saved += photos.length;
  }
  console.log(`Photos: ${requests} API calls, ${saved} saved, ${Math.max(0, queue.length - requests)} activities still queued; ` +
    `Strava usage ${usage.short[0]}/${usage.short[1]} (15 min), ${usage.daily[0]}/${usage.daily[1]} (day)`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const token = await stravaToken();
  const activities = await fetchAll(token);
  if (activities.length === 0) throw new Error("Strava returned no activities; refusing to publish an empty dashboard.");
  const manifest = JSON.parse(await readFile(MANIFEST, "utf8").catch(() => "{}"));
  const restored = rememberPhotoCounts(activities, manifest);
  if (restored) console.warn(`Strava reported fewer photos than before for ${restored} activities; kept the earlier counts.`);
  await downloadPhotos(token, activities, manifest);
  await mkdir(dirname(MANIFEST), { recursive: true });
  await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 1)}\n`);
  const data = buildData(activities, new Date().toISOString(), manifest);
  await writeFile(OUT, JSON.stringify(data));
  console.log(`Wrote ${data.activities.length} activities (latest ${data.latestActivity}, ${data.excludedPrivate} private skipped) to ${OUT}`);
}
