"use strict";

// The workflow refreshes every 2 hours; 12 hours means several runs in a row have failed.
const STALE_AFTER_H = 12;
const EVEREST_M = 8849;
const MONTHS = ["jan.", "febr.", "márc.", "ápr.", "máj.", "jún.", "júl.", "aug.", "szept.", "okt.", "nov.", "dec."];
const GROUPS = {
  ride: { label: "Kerékpározás", types: ["Ride", "VirtualRide", "GravelRide", "MountainBikeRide", "EBikeRide", "EMountainBikeRide", "Velomobile", "Handcycle"] },
  run: { label: "Futás", types: ["Run", "TrailRun", "VirtualRun"] },
  walk: { label: "Séta", types: ["Walk"] },
  hike: { label: "Túrázás", types: ["Hike", "Snowshoe"] },
  water: { label: "Vízi sportok", types: ["Canoeing", "Kayaking", "Rowing", "StandUpPaddling", "Swim", "Surfing"] },
  other: { label: "Egyéb", types: [] },
};
const TYPE_LABEL = {
  Ride: "Kerékpározás", VirtualRide: "Virtuális kerékpározás", GravelRide: "Gravel", MountainBikeRide: "MTB",
  EBikeRide: "E-bike", Run: "Futás", TrailRun: "Terepfutás", VirtualRun: "Virtuális futás", Walk: "Séta",
  Hike: "Túrázás", Canoeing: "Kenuzás", Kayaking: "Kajakozás", Swim: "Úszás", WeightTraining: "Súlyzós edzés",
  Workout: "Edzés", Yoga: "Jóga", Elliptical: "Elliptikus tréner", Rowing: "Evezés", Snowshoe: "Hótalpas túra",
};
const PHOTO_PAGE = 24;

const nf = (d = 0) => new Intl.NumberFormat("hu-HU", { maximumFractionDigits: d, minimumFractionDigits: d });
const fmtKm = (km) => `${nf(km >= 100 ? 0 : 1).format(km)} km`;
const fmtM = (m) => `${nf().format(m)} m`;
const fmtDur = (s) => {
  const total = Math.round(s / 60), h = Math.floor(total / 60), m = total % 60;
  return h ? `${nf().format(h)} ó ${m} p` : `${m} p`;
};
const fmtClock = (s) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
const fmtDate = (d) => `${d.slice(0, 4)}. ${MONTHS[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}.`;
const groupOf = (type) => Object.keys(GROUPS).find((g) => GROUPS[g].types.includes(type)) || "other";
const typeLabel = (t) => TYPE_LABEL[t] || t;
const isPaced = (type) => ["run", "walk", "hike"].includes(groupOf(type));
const speedText = (a) => {
  if (!a.km || !a.mt) return "–";
  if (isPaced(a.t)) {
    const p = Math.round(a.mt / a.km);
    return `${Math.floor(p / 60)}:${String(p % 60).padStart(2, "0")} /km`;
  }
  return `${nf(1).format(a.km / (a.mt / 3600))} km/h`;
};
const speedSort = (a) => (a.km && a.mt ? (isPaced(a.t) ? -a.mt / a.km : a.km / a.mt) : -Infinity);
const strava = (id) => `https://www.strava.com/activities/${id}`;
const photoSrc = (a, p, thumb) => `photos/${a.id}/${p.id}${thumb ? "-t" : ""}.webp`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const $ = (id) => document.getElementById(id);

const state = { year: "all", sport: "all", metric: "km", q: "", sortKey: "d", sortDir: -1, limit: 25, photoLimit: PHOTO_PAGE };
let DATA, ALL, NOW, PHOTOS = [], viewerIndex = 0;

function filtered({ ignoreYear = false } = {}) {
  return ALL.filter((a) =>
    (ignoreYear || state.year === "all" || a.d.startsWith(state.year)) &&
    (state.sport === "all" || groupOf(a.t) === state.sport));
}

function totals(list) {
  return {
    n: list.length,
    km: list.reduce((s, a) => s + a.km, 0),
    el: list.reduce((s, a) => s + a.el, 0),
    mt: list.reduce((s, a) => s + a.mt, 0),
    days: new Set(list.map((a) => a.d.slice(0, 10))).size,
  };
}

// ------------------------------------------------------------------ freshness

function showFreshness() {
  const h = (Date.now() - new Date(DATA.generatedAt).getTime()) / 36e5;
  const when = new Date(DATA.generatedAt).toLocaleString("hu-HU", { dateStyle: "medium", timeStyle: "short" });
  const rel = h < 1 ? "kevesebb mint 1 órája" : h < 48 ? `${Math.floor(h)} órája` : `${Math.floor(h / 24)} napja`;
  const stale = h > STALE_AFTER_H;
  $("fresh").className = `fresh${stale ? " stale" : ""}`;
  $("fresh").innerHTML = `<span class="dot" aria-hidden="true"></span>${stale ? "Elavult adatok" : "Friss"} · frissítve ${esc(when)} (${rel}) · legutóbbi aktivitás: ${esc(fmtDate(DATA.latestActivity))}`;
  if (!stale) return true;
  const banner = $("banner");
  banner.hidden = false;
  banner.innerHTML = `<strong>Az adatok ${rel} nem frissültek, ezért nem mutatjuk őket.</strong>
    Az automatikus frissítés valószínűleg meghiúsult; a régi állapotból hiányozhatnak a legutóbbi aktivitások.
    <br><button type="button" id="show-anyway">Megjelenítés így is (${esc(when)} állapot)</button>`;
  $("show-anyway").addEventListener("click", () => { $("app").hidden = false; $("show-anyway").remove(); render(); });
  return false;
}

// ------------------------------------------------------------------ filters

function renderFilters() {
  const years = [...new Set(ALL.map((a) => a.d.slice(0, 4)))].sort();
  $("span").textContent = `${years[0]}–${years.at(-1)}`;
  $("years").innerHTML = ["all", ...years].map((y) =>
    `<button type="button" data-year="${y}" aria-pressed="${state.year === y}">${y === "all" ? "Minden év" : y}</button>`).join("");
  const counts = {};
  for (const a of filtered()) counts[groupOf(a.t)] = (counts[groupOf(a.t)] || 0) + 1;
  const groups = Object.keys(GROUPS).filter((g) => ALL.some((a) => groupOf(a.t) === g));
  $("sports").innerHTML = ["all", ...groups].map((g) =>
    `<button type="button" data-sport="${g}" aria-pressed="${state.sport === g}">${g === "all" ? "Minden sport" : GROUPS[g].label}${g === "all" ? "" : `<small>${counts[g] || 0}</small>`}</button>`).join("");
}

// ------------------------------------------------------------------ KPI + year-to-date

function renderKpis(list) {
  const t = totals(list);
  const tiles = [
    ["Aktivitás", nf().format(t.n)],
    ["Táv", fmtKm(t.km)],
    ["Szintemelkedés", fmtM(t.el)],
    ["Mozgásidő", fmtDur(t.mt)],
    ["Aktív nap", nf().format(t.days)],
    ["Everest", `${nf(1).format(t.el / EVEREST_M)}×`],
  ];
  $("kpis").innerHTML = tiles.map(([k, v]) => `<div class="kpi"><span>${k}</span><b>${v}</b></div>`).join("");

  const y = NOW.getFullYear();
  const cut = `${String(NOW.getMonth() + 1).padStart(2, "0")}-${String(NOW.getDate()).padStart(2, "0")}`;
  const pool = filtered({ ignoreYear: true });
  const cur = totals(pool.filter((a) => a.d.startsWith(`${y}`) && a.d.slice(5, 10) <= cut));
  const prev = totals(pool.filter((a) => a.d.startsWith(`${y - 1}`) && a.d.slice(5, 10) <= cut));
  const delta = (a, b, f) => {
    if (!b) return `<b>${f(a)}</b>`;
    const p = Math.round(((a - b) / b) * 100);
    return `<b>${f(a)}</b> <span class="${p >= 0 ? "up" : "down"}">${p >= 0 ? "▲ +" : "▼ "}${p}%</span>`;
  };
  $("ytd").innerHTML = `<strong>${y} eddig</strong> (jan. 1. – ${MONTHS[NOW.getMonth()]} ${NOW.getDate()}.) a ${y - 1}-es év ugyanezen időszakához képest: ` +
    `${delta(cur.km, prev.km, fmtKm)} · ${delta(cur.el, prev.el, fmtM)} · ${delta(cur.mt, prev.mt, fmtDur)} · ${delta(cur.n, prev.n, (n) => `${n} aktivitás`)}`;
}

// ------------------------------------------------------------------ monthly bars

function renderMonths(list) {
  const value = (a) => (state.metric === "km" ? a.km : a.mt / 3600);
  const unit = state.metric === "km" ? "km" : "óra";
  let buckets;
  if (state.year === "all") {
    const keys = [...new Set(ALL.map((a) => a.d.slice(0, 7)))].sort();
    const [y0, m0] = keys[0].split("-").map(Number);
    const [y1, m1] = keys.at(-1).split("-").map(Number);
    buckets = [];
    for (let y = y0, m = m0; y < y1 || (y === y1 && m <= m1); m === 12 ? (y++, m = 1) : m++) {
      buckets.push({ key: `${y}-${String(m).padStart(2, "0")}`, v: 0, n: 0 });
    }
    $("month-title").textContent = "Havonta, minden év";
  } else {
    buckets = MONTHS.map((_, i) => ({ key: `${state.year}-${String(i + 1).padStart(2, "0")}`, v: 0, n: 0 }));
    $("month-title").textContent = `Havonta, ${state.year}`;
  }
  const idx = Object.fromEntries(buckets.map((b, i) => [b.key, i]));
  for (const a of list) {
    const i = idx[a.d.slice(0, 7)];
    if (i !== undefined) { buckets[i].v += value(a); buckets[i].n++; }
  }
  const W = 640, H = 220, L = 40, B = 22, T = 10;
  const max = Math.max(1, ...buckets.map((b) => b.v));
  const stepTick = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].find((s) => max / s <= 4) || 5000;
  const top = Math.ceil(max / stepTick) * stepTick;
  const yS = (v) => H - B - (v / top) * (H - B - T);
  const slot = (W - L) / buckets.length;
  const bw = Math.max(2, slot - 2);
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Havi ${unit}">`;
  for (let v = 0; v <= top; v += stepTick) {
    svg += `<line class="grid" x1="${L}" x2="${W}" y1="${yS(v)}" y2="${yS(v)}"/><text class="axis" x="${L - 6}" y="${yS(v) + 4}" text-anchor="end">${nf().format(v)}</text>`;
  }
  buckets.forEach((b, i) => {
    const x = L + i * slot + (slot - bw) / 2;
    const y = yS(b.v), h = H - B - y;
    const [yy, mm] = b.key.split("-");
    const tip = `${yy}. ${MONTHS[+mm - 1]}<br><b>${state.metric === "km" ? fmtKm(b.v) : fmtDur(b.v * 3600)}</b> · ${b.n} aktivitás`;
    const r = Math.min(4, bw / 2, h);
    const path = h > 0
      ? `<path class="bar" d="M${x} ${H - B}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + bw - r}Q${x + bw} ${y} ${x + bw} ${y + r}V${H - B}Z"/>`
      : "";
    svg += `<g class="col" tabindex="0" data-tip="${esc(tip)}"><rect class="hit" x="${L + i * slot}" y="${T}" width="${slot}" height="${H - B - T}"/>${path}</g>`;
    if (state.year !== "all") svg += `<text class="axis" x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${MONTHS[+mm - 1].replace(".", "")}</text>`;
    else if (mm === "01") svg += `<text class="axis" x="${x}" y="${H - 6}">${yy}</text>`;
  });
  $("months").innerHTML = `${svg}</svg>`;
  $("months-table").innerHTML = `<table><tr><th>Hónap</th><th>${unit}</th><th>db</th></tr>${buckets
    .map((b) => `<tr><td>${b.key}</td><td>${nf(state.metric === "km" ? 0 : 1).format(b.v)}</td><td>${b.n}</td></tr>`).join("")}</table>`;
}

// ------------------------------------------------------------------ sports

function renderSports(list) {
  const by = {};
  for (const a of list) {
    const g = groupOf(a.t);
    by[g] ??= { n: 0, km: 0, mt: 0, el: 0 };
    by[g].n++; by[g].km += a.km; by[g].mt += a.mt; by[g].el += a.el;
  }
  const rows = Object.entries(by).sort((a, b) => b[1].mt - a[1].mt);
  const maxMt = Math.max(1, ...rows.map(([, v]) => v.mt));
  $("sport-table").innerHTML = rows.length
    ? `<table class="sport"><tr><th>Sportág (mozgásidő szerint)</th><th>db</th><th>táv</th><th>idő</th><th>szint</th></tr>${rows
        .map(([g, v]) => `<tr><td>${GROUPS[g].label}<div class="meter" style="width:${(v.mt / maxMt) * 100}%"></div></td><td>${v.n}</td><td>${fmtKm(v.km)}</td><td>${fmtDur(v.mt)}</td><td>${fmtM(v.el)}</td></tr>`)
        .join("")}</table>`
    : "<p class='note'>Nincs aktivitás a szűrésben.</p>";
}

// ------------------------------------------------------------------ calendar heatmap

function renderCalendar(list) {
  let start, end;
  if (state.year === "all") {
    end = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate());
    start = new Date(end); start.setDate(start.getDate() - 364);
    $("cal-title").textContent = "Edzésnaptár, az elmúlt 12 hónap";
  } else {
    start = new Date(+state.year, 0, 1);
    end = new Date(+state.year, 11, 31);
    $("cal-title").textContent = `Edzésnaptár, ${state.year}`;
  }
  const day = {};
  for (const a of list) {
    const k = a.d.slice(0, 10);
    day[k] ??= { mt: 0, km: 0, n: 0, names: [] };
    day[k].mt += a.mt; day[k].km += a.km; day[k].n++; day[k].names.push(a.n);
  }
  const level = (mt) => (!mt ? 0 : mt < 1800 ? 1 : mt < 3600 ? 2 : mt < 7200 ? 3 : mt < 14400 ? 4 : 5);
  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const C = 13, G = 3, L = 26, T = 16;
  const first = new Date(start); first.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  const weeks = Math.ceil(((end - first) / 864e5 + 1) / 7);
  const W = L + weeks * (C + G), H = T + 7 * (C + G);
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Edzésnaptár">`;
  ["H", "", "Sze", "", "P", "", "V"].forEach((t, i) => { if (t) svg += `<text class="axis" x="0" y="${T + i * (C + G) + 10}">${t}</text>`; });
  let lastMonth = -1;
  for (let d = new Date(first), i = 0; d <= end; d.setDate(d.getDate() + 1), i++) {
    if (d < start) continue;
    const w = Math.floor(i / 7), r = (d.getDay() + 6) % 7;
    const x = L + w * (C + G), y = T + r * (C + G);
    if (d.getDate() <= 7 && r === 0 && d.getMonth() !== lastMonth) {
      lastMonth = d.getMonth();
      svg += `<text class="axis" x="${x}" y="10">${MONTHS[lastMonth].replace(".", "")}</text>`;
    }
    const v = day[key(d)];
    const tip = v
      ? `${fmtDate(key(d))}<br><b>${fmtDur(v.mt)}</b> · ${fmtKm(v.km)}<br>${v.names.slice(0, 3).map(esc).join("<br>")}${v.n > 3 ? `<br>+${v.n - 3}` : ""}`
      : `${fmtDate(key(d))}<br>pihenőnap`;
    svg += `<rect class="l${level(v?.mt)}" x="${x}" y="${y}" width="${C}" height="${C}" data-tip="${esc(tip)}"/>`;
  }
  $("calendar").innerHTML = `${svg}</svg>`;
}

// ------------------------------------------------------------------ records + recent

function longestStreak(list) {
  const days = [...new Set(list.map((a) => a.d.slice(0, 10)))].sort();
  let best = { len: 0 }, run = 0, from = null;
  days.forEach((d, i) => {
    const prev = i && (new Date(d) - new Date(days[i - 1])) / 864e5 === 1;
    run = prev ? run + 1 : 1;
    if (!prev) from = d;
    if (run > best.len) best = { len: run, from, to: d };
  });
  return best;
}

function renderRecords(list) {
  if (!list.length) { $("records").innerHTML = "<li class='note'>Nincs aktivitás a szűrésben.</li>"; return; }
  const top = (f) => list.reduce((b, a) => (f(a) > f(b) ? a : b), list[0]);
  const rec = (label, a, value) => `<li><span class="label">${label}</span><span class="value">${value}</span><a href="${strava(a.id)}" target="_blank" rel="noopener">${esc(a.n)} · ${fmtDate(a.d)}</a></li>`;
  const dist = top((a) => a.km), elev = top((a) => a.el), time = top((a) => a.mt);
  const streak = longestStreak(list);
  const month = {};
  for (const a of list) month[a.d.slice(0, 7)] = (month[a.d.slice(0, 7)] || 0) + a.km;
  const [bm, bkm] = Object.entries(month).sort((a, b) => b[1] - a[1])[0];
  $("records").innerHTML = [
    rec("Leghosszabb táv", dist, fmtKm(dist.km)),
    rec("Legtöbb szintemelkedés", elev, fmtM(elev.el)),
    rec("Leghosszabb mozgásidő", time, fmtClock(time.mt)),
    `<li><span class="label">Leghosszabb sorozat</span><span class="value">${streak.len} nap</span><span>${fmtDate(streak.from)} – ${fmtDate(streak.to)}</span></li>`,
    `<li><span class="label">Legerősebb hónap</span><span class="value">${fmtKm(bkm)}</span><span>${bm.slice(0, 4)}. ${MONTHS[+bm.slice(5) - 1]}</span></li>`,
  ].join("");
}

const shapeSvg = (r, cls = "shape") => `<svg class="${cls}" viewBox="-4 -4 108 108" aria-hidden="true">${r ? `<path d="${r}"/>` : ""}</svg>`;

function renderRecent(list) {
  $("recent").innerHTML = list.slice(0, 5).map((a) => `<li><a href="${strava(a.id)}" target="_blank" rel="noopener">${
    a.p ? `<img class="thumb" src="${photoSrc(a, a.p[0], true)}" alt="" loading="lazy">` : shapeSvg(a.r)
  }<span><span class="rname">${esc(a.n)}</span><br><span class="rmeta">${fmtDate(a.d)} · ${typeLabel(a.t)} · ${a.km ? fmtKm(a.km) + " · " : ""}${fmtDur(a.mt)}${a.el ? " · " + fmtM(a.el) : ""}</span></span></a></li>`).join("")
    || "<li class='note'>Nincs aktivitás a szűrésben.</li>";
}

// ------------------------------------------------------------------ photos + viewer

function renderPhotos(list) {
  PHOTOS = list.flatMap((a) => (a.p || []).map((p) => ({ a, p })));
  const s = DATA.photos;
  $("photo-count").textContent = `(${nf().format(PHOTOS.length)})`;
  $("photo-progress").textContent = s.activitiesDownloaded < s.activitiesWithPhotos
    ? `Letöltés folyamatban: ${s.activitiesDownloaded} / ${s.activitiesWithPhotos} fotós aktivitás kész, a többi kisebb adagokban érkezik.`
    : "";
  $("photos").innerHTML = PHOTOS.slice(0, state.photoLimit).map(({ a, p }, i) =>
    `<button type="button" data-photo="${i}" aria-label="${esc(`${a.n}, ${fmtDate(a.d)}`)}"><img src="${photoSrc(a, p, true)}" alt="" loading="lazy" width="${p.w}" height="${p.h}"><span class="cap">${esc(a.n)} · ${fmtDate(a.d)}</span></button>`).join("")
    || "<p class='note'>Ehhez a szűréshez még nincs letöltött fotó.</p>";
  $("more-photos").hidden = PHOTOS.length <= state.photoLimit;
}

function openViewer(i) {
  viewerIndex = (i + PHOTOS.length) % PHOTOS.length;
  const { a, p } = PHOTOS[viewerIndex];
  $("vimg").src = photoSrc(a, p, false);
  $("vimg").alt = p.c || a.n;
  $("vcap").innerHTML = `${p.c ? `${esc(p.c)}<br>` : ""}<a href="${strava(a.id)}" target="_blank" rel="noopener">${esc(a.n)}</a> · ${fmtDate(a.d)} · ${typeLabel(a.t)}${a.km ? ` · ${fmtKm(a.km)}` : ""} · ${viewerIndex + 1} / ${PHOTOS.length}`;
  if (!$("viewer").open) $("viewer").showModal();
}

// ------------------------------------------------------------------ table + routes

function renderTable(list) {
  const q = state.q.trim().toLowerCase();
  const rows = (q ? list.filter((a) => a.n.toLowerCase().includes(q)) : list).slice();
  const val = (a) => (state.sortKey === "sp" ? speedSort(a) : state.sortKey === "t" ? typeLabel(a.t) : a[state.sortKey]);
  rows.sort((a, b) => {
    const x = val(a), y = val(b);
    return (typeof x === "string" ? x.localeCompare(y, "hu") : x - y) * state.sortDir;
  });
  $("table-count").textContent = `(${nf().format(rows.length)})`;
  $("rows").innerHTML = rows.slice(0, state.limit).map((a) => `<tr>
    <td>${fmtDate(a.d)}</td>
    <td><a href="${strava(a.id)}" target="_blank" rel="noopener">${esc(a.n)}</a></td>
    <td>${typeLabel(a.t)}</td>
    <td class="num">${a.km ? fmtKm(a.km) : "–"}</td>
    <td class="num">${fmtClock(a.mt)}</td>
    <td class="num">${a.el ? fmtM(a.el) : "–"}</td>
    <td class="num">${speedText(a)}</td></tr>`).join("");
  $("more").hidden = rows.length <= state.limit;
  $("more").textContent = `Továbbiak (még ${nf().format(rows.length - state.limit)})`;
  document.querySelectorAll(".acts th").forEach((th) => {
    th.setAttribute("aria-sort", th.dataset.sort === state.sortKey ? (state.sortDir > 0 ? "ascending" : "descending") : "none");
  });
}

function renderRoutes(list) {
  const withRoute = list.filter((a) => a.r).reverse();
  $("route-count").textContent = `(${nf().format(withRoute.length)})`;
  $("routes").innerHTML = withRoute.map((a) =>
    `<a href="${strava(a.id)}" target="_blank" rel="noopener" data-tip="${esc(`${esc(a.n)}<br>${fmtDate(a.d)} · ${fmtKm(a.km)}`)}" aria-label="${esc(a.n)}">${shapeSvg(a.r, "")}</a>`).join("");
}

// ------------------------------------------------------------------ wiring

function render() {
  const list = filtered();
  renderFilters();
  renderKpis(list);
  renderMonths(list);
  renderSports(list);
  renderCalendar(list);
  renderRecords(list);
  renderRecent(list);
  renderPhotos(list);
  renderTable(list);
  renderRoutes(list);
}

function wire() {
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button, th[data-sort]");
    if (!b) return;
    if (b.dataset.year) { state.year = b.dataset.year; state.limit = 25; state.photoLimit = PHOTO_PAGE; render(); }
    else if (b.dataset.sport) { state.sport = b.dataset.sport; state.limit = 25; state.photoLimit = PHOTO_PAGE; render(); }
    else if (b.dataset.metric) {
      state.metric = b.dataset.metric;
      document.querySelectorAll("[data-metric]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      renderMonths(filtered());
    } else if (b.dataset.sort) {
      state.sortDir = state.sortKey === b.dataset.sort ? -state.sortDir : (["n", "t"].includes(b.dataset.sort) ? 1 : -1);
      state.sortKey = b.dataset.sort;
      renderTable(filtered());
    } else if (b.dataset.photo) openViewer(+b.dataset.photo);
    else if (b.id === "more") { state.limit += 50; renderTable(filtered()); }
    else if (b.id === "more-photos") { state.photoLimit += PHOTO_PAGE * 2; renderPhotos(filtered()); }
    else if (b.id === "vprev") openViewer(viewerIndex - 1);
    else if (b.id === "vnext") openViewer(viewerIndex + 1);
    else if (b.id === "vclose") $("viewer").close();
  });
  $("viewer").addEventListener("click", (e) => { if (e.target.tagName === "FIGURE" || e.target === $("viewer")) $("viewer").close(); });
  document.addEventListener("keydown", (e) => {
    if (!$("viewer").open) return;
    if (e.key === "ArrowLeft") openViewer(viewerIndex - 1);
    if (e.key === "ArrowRight") openViewer(viewerIndex + 1);
  });
  $("search").addEventListener("input", (e) => { state.q = e.target.value; state.limit = 25; renderTable(filtered()); });

  const tip = $("tip");
  const show = (el, x, y) => {
    tip.innerHTML = el.dataset.tip;
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.left = `${Math.min(window.innerWidth - r.width - 8, x + 12)}px`;
    tip.style.top = `${y - r.height - 12 < 0 ? y + 16 : y - r.height - 12}px`;
  };
  document.addEventListener("pointermove", (e) => {
    const el = e.target.closest("[data-tip]");
    if (el) show(el, e.clientX, e.clientY); else tip.hidden = true;
  });
  document.addEventListener("focusin", (e) => {
    const el = e.target.closest("[data-tip]");
    if (!el) { tip.hidden = true; return; }
    const r = el.getBoundingClientRect();
    show(el, r.left + r.width / 2, r.top);
  });
  document.addEventListener("scroll", () => { tip.hidden = true; }, { passive: true });
}

async function main() {
  try {
    const res = await fetch(`data.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    DATA = await res.json();
  } catch {
    $("fresh").textContent = "Az adatok most nem érhetők el.";
    $("banner").hidden = false;
    $("banner").innerHTML = "<strong>Nem sikerült betölteni az adatokat.</strong>Próbáld újra pár perc múlva.";
    return;
  }
  ALL = DATA.activities;
  NOW = new Date();
  wire();
  if (showFreshness()) { $("app").hidden = false; render(); }
}

main();
