import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";
import { buildData, decodePolyline, photoQueue, rememberPhotoCounts, routeShape } from "../scripts/fetch_strava.mjs";

const root = new URL("../", import.meta.url);

// Google's reference example: (38.5,-120.2), (40.7,-120.95), (43.252,-126.453)
const REFERENCE = "_p~iF~ps|U_ulLnnqC_mqNvxq`@";

function encode(points) {
  let out = "", pLat = 0, pLng = 0;
  const enc = (v) => {
    let n = v < 0 ? ~(v << 1) : v << 1, s = "";
    while (n >= 0x20) { s += String.fromCharCode((0x20 | (n & 0x1f)) + 63); n >>= 5; }
    return s + String.fromCharCode(n + 63);
  };
  for (const [lat, lng] of points) {
    const a = Math.round(lat * 1e5), b = Math.round(lng * 1e5);
    out += enc(a - pLat) + enc(b - pLng);
    pLat = a; pLng = b;
  }
  return out;
}

const loop = encode(Array.from({ length: 200 }, (_, i) => {
  const t = (i / 199) * 2 * Math.PI;
  return [47.5 + 0.03 * Math.sin(t), 18.4 + 0.04 * Math.cos(t)];
}));

const activity = (over) => ({
  id: 1, name: "Reggeli kör", sport_type: "Ride", start_date_local: "2026-12-16T07:05:00Z",
  distance: 25340, moving_time: 3600, total_elevation_gain: 210.4, kudos_count: 3,
  total_photo_count: 0, map: { summary_polyline: loop }, ...over,
});

test("decodes Google's reference polyline", () => {
  assert.deepEqual(decodePolyline(REFERENCE), [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
});

test("route shapes are normalised integer paths without coordinates", () => {
  const shape = routeShape(loop);
  assert.match(shape, /^M\d+ \d+(L\d+ \d+)+$/);
  assert.ok(shape.match(/\d+/g).map(Number).every((n) => n >= 0 && n <= 100));
  assert.equal(routeShape(encode([[47.5, 18.4], [47.5001, 18.4001]])), null, "too short to hide the privacy zone");
});

test("buildData skips private activities, hides indoor routes, attaches photos, sorts newest first", () => {
  const data = buildData([
    activity({ id: 1, start_date_local: "2026-12-10T07:00:00Z", total_photo_count: 2 }),
    activity({ id: 2, private: true }),
    activity({ id: 3, visibility: "only_me" }),
    activity({ id: 4, trainer: true, start_date_local: "2026-12-16T18:00:00Z", total_photo_count: 1 }),
  ], "2026-12-17T04:20:00.000Z", { 1: { seen: 2, photos: [{ id: "a", w: 1600, h: 1200 }, { id: "b", w: 1200, h: 1600 }] } });
  assert.equal(data.generatedAt, "2026-12-17T04:20:00.000Z");
  assert.equal(data.excludedPrivate, 2);
  assert.deepEqual(data.activities.map((a) => a.id), [4, 1]);
  assert.equal(data.latestActivity, "2026-12-16T18:00:00");
  assert.equal(data.activities[0].r, null);
  assert.equal(data.activities[0].p, undefined);
  assert.equal(data.activities[1].p.length, 2);
  assert.equal(data.activities[1].km, 25.34);
  assert.deepEqual(data.photos, { activitiesWithPhotos: 2, activitiesDownloaded: 1, downloaded: 2 });
});

test("photo queue takes new and grown activities, newest first, never private ones", () => {
  const acts = [
    activity({ id: 1, start_date_local: "2025-01-01T08:00:00Z", total_photo_count: 3 }),
    activity({ id: 2, start_date_local: "2026-01-01T08:00:00Z", total_photo_count: 1 }),
    activity({ id: 3, start_date_local: "2026-02-01T08:00:00Z", total_photo_count: 2 }),
    activity({ id: 4, start_date_local: "2026-03-01T08:00:00Z", total_photo_count: 5, private: true }),
    activity({ id: 5, start_date_local: "2026-04-01T08:00:00Z", total_photo_count: 0 }),
  ];
  const manifest = { 1: { seen: 2, photos: [] }, 2: { seen: 1, photos: [] } };
  assert.deepEqual(photoQueue(acts, manifest).map((a) => a.id), [3, 1]);
});

test("site pages are in place and the PDF stays under the Lap by Lap menu", async () => {
  const html = await readFile(new URL("public/index.html", root), "utf8");
  const js = await readFile(new URL("public/app.js", root), "utf8");
  assert.match(html, /<main class="wrap" id="app" hidden>/);
  assert.match(html, /href="lap-by-lap\/"/);
  assert.match(js, /STALE_AFTER_H = 12/);
  assert.match(js, /cache: "no-store"/);
  assert.doesNotThrow(() => new Function(js));
  await access(new URL("public/lap-by-lap/lap-by-lap.pdf", root));
  await access(new URL("public/lap-by-lap/pdfjs/web/viewer.html", root));
});

test("a page of zero photo counts from Strava does not drop known photos", () => {
  const manifest = { 1: { seen: 0, n: 4, photos: [] } };
  const zeroed = [activity({ id: 1, total_photo_count: 0 }), activity({ id: 2, total_photo_count: 3 })];
  assert.equal(rememberPhotoCounts(zeroed, manifest), 1);
  assert.equal(zeroed[0].total_photo_count, 4);
  assert.equal(manifest[2].n, 3);
  assert.deepEqual(photoQueue(zeroed, manifest).map((a) => a.id).sort(), [1, 2]);
});
