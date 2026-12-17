"use strict";

// The workflow refreshes every 2 hours; 12 hours means several runs in a row have failed.
const STALE_AFTER_H = 12;
const EVEREST_M = 8849;
const PHOTO_PAGE = 24;

const I18N = {
  hu: {
    locale: "hu-HU",
    pageTitle: "Ákos / Mozgásnapló",
    description: "Minden bringázás, futás és túra 2022 óta, a Stravából kétóránként frissítve.",
    brand: "/ Mozgásnapló", title: "Mozgásnapló", nav: "Menü", language: "Nyelv",
    navOverview: "Áttekintés", navCalendar: "Naptár", navPhotos: "Fotók", navActivities: "Tevékenységek", navRoutes: "Útvonalak",
    loading: "Betöltés…", filters: "Szűrők", year: "Év", sport: "Sport", summary: "Összesítés", metric: "Mérték",
    hours: "óra", asTable: "Táblázatos nézet", sports: "Sportágak", less: "kevesebb", more: "több",
    records: "Rekordok", recent: "Legutóbbi tevékenységek", photos: "Fotók", morePhotos: "Több fotó",
    allActivities: "Összes tevékenység", search: "Keresés név szerint…", picture: "Kép",
    colDate: "Dátum", colName: "Név", colSport: "Sport", colDist: "Táv", colTime: "Idő", colElev: "Szint", colPace: "Tempó",
    allRoutes: "Összes útvonal",
    routesNote: "Időrendben. Adatvédelmi okból minden útvonal elejéből és végéből levágtunk 300 métert, pontos koordináták pedig nem szerepelnek az oldalon.",
    footer: "Az adatok a Stravából jönnek, és kétóránként maguktól frissülnek. Az összes fotó könyvben:",
    photo: "Fotó", close: "Bezárás", prevPhoto: "Előző fotó", nextPhoto: "Következő fotó",
    months: ["jan.", "febr.", "márc.", "ápr.", "máj.", "jún.", "júl.", "aug.", "szept.", "okt.", "nov.", "dec."],
    weekdays: ["H", "", "Sze", "", "P", "", "V"],
    date: (y, m, d, M) => `${y}. ${M[m]} ${d}.`,
    monthLabel: (y, m, M) => `${y}. ${M[m]}`,
    dayMonth: (m, d, M) => `${M[m]} ${d}.`,
    dur: (h, m) => (h ? `${h} ó${m ? ` ${m} p` : ""}` : `${m} p`),
    ago: (h) => (h < 1 ? "kevesebb mint egy órája" : h < 48 ? `${Math.floor(h)} órája` : `${Math.floor(h / 24)} napja`),
    fresh: (when, ago, last) => `Naprakész · frissült: ${when} (${ago}) · legutóbbi tevékenység: ${last}`,
    staleLine: (when, ago, last) => `Elavult · utoljára frissült: ${when} (${ago}) · legutóbbi tevékenység: ${last}`,
    staleBanner: (ago) => `<strong>Az adatok ${ago} nem frissültek, ezért inkább elrejtettük őket.</strong>
      Valószínűleg elakadt az automatikus frissítés, így a legutóbbi tevékenységek hiányozhatnak.`,
    showAnyway: (when) => `Mutasd mégis (állapot: ${when})`,
    loadFailed: "Most nem érhetők el az adatok.",
    loadFailedBanner: "<strong>Nem sikerült betölteni az adatokat.</strong> Próbáld újra pár perc múlva.",
    allYears: "Összes év", allSports: "Összes sport",
    kpi: ["Tevékenység", "Táv", "Szintemelkedés", "Edzésidő", "Aktív nap", "Everestnyi mászás"],
    ytd: (y, prev, until, parts) => `<strong>Idén eddig</strong> (jan. 1. – ${until}), a tavalyi év azonos időszakához képest: ${parts}`,
    activities: (n) => `${n} tevékenység`,
    monthsAll: "Havi bontás, minden év", monthsYear: (y) => `Havi bontás, ${y}`,
    monthCol: "Hónap", countCol: "db",
    sportHead: ["Sportág, idő szerint", "db", "táv", "idő", "szint"],
    noActivity: "Erre a szűrésre nincs tevékenység.",
    calLast: "Edzésnaptár, az elmúlt egy év", calYear: (y) => `Edzésnaptár, ${y}`, calAria: "Edzésnaptár", restDay: "pihenőnap",
    recLongest: "Leghosszabb táv", recElev: "Legtöbb mászás", recTime: "Leghosszabb edzés",
    recStreak: "Leghosszabb sorozat", recMonth: "Legjobb hónap", days: (n) => `${n} nap`,
    photoProgress: (a, b) => `A fotók még érkeznek: ${a} / ${b} tevékenység képei vannak fent, a többi fokozatosan töltődik le.`,
    noPhotos: "Erre a szűrésre még nincs fotó.",
    moreRows: (n) => `Továbbiak (még ${n})`,
    monthlyAria: (u) => `Havi ${u}`,
    groups: { ride: "Bringázás", run: "Futás", walk: "Séta", hike: "Túrázás", water: "Vízi sportok", other: "Egyéb" },
    types: {
      Ride: "Bringázás", VirtualRide: "Görgőzés", GravelRide: "Gravel", MountainBikeRide: "MTB", EBikeRide: "E-bringa",
      EMountainBikeRide: "E-MTB", Run: "Futás", TrailRun: "Terepfutás", VirtualRun: "Futópad", Walk: "Séta",
      Hike: "Túra", Canoeing: "Kenu", Kayaking: "Kajak", Swim: "Úszás", WeightTraining: "Súlyzós edzés",
      Workout: "Edzés", Yoga: "Jóga", Elliptical: "Elliptikus gép", Rowing: "Evezés", Snowshoe: "Hótalpas túra",
      StandUpPaddling: "SUP", AlpineSki: "Síelés", NordicSki: "Sífutás", IceSkate: "Korcsolya",
    },
  },
  en: {
    locale: "en-GB",
    pageTitle: "Ákos / Movement Log",
    description: "Every ride, run and hike since 2022, refreshed from Strava every two hours.",
    brand: "/ Movement Log", title: "Movement Log", nav: "Menu", language: "Language",
    navOverview: "Overview", navCalendar: "Calendar", navPhotos: "Photos", navActivities: "Activities", navRoutes: "Routes",
    loading: "Loading…", filters: "Filters", year: "Year", sport: "Sport", summary: "Summary", metric: "Measure",
    hours: "hours", asTable: "Show as table", sports: "Sports", less: "less", more: "more",
    records: "Records", recent: "Latest activities", photos: "Photos", morePhotos: "More photos",
    allActivities: "All activities", search: "Search by name…", picture: "Picture",
    colDate: "Date", colName: "Name", colSport: "Sport", colDist: "Distance", colTime: "Time", colElev: "Elevation", colPace: "Pace",
    allRoutes: "All routes",
    routesNote: "In date order. For privacy, 300 m is trimmed from the start and end of every route, and the page holds no exact coordinates.",
    footer: "Data comes from Strava and refreshes itself every two hours. All the photos as a book:",
    photo: "Photo", close: "Close", prevPhoto: "Previous photo", nextPhoto: "Next photo",
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    weekdays: ["Mon", "", "Wed", "", "Fri", "", "Sun"],
    date: (y, m, d, M) => `${d} ${M[m]} ${y}`,
    monthLabel: (y, m, M) => `${M[m]} ${y}`,
    dayMonth: (m, d, M) => `${d} ${M[m]}`,
    dur: (h, m) => (h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`),
    ago: (h) => (h < 1 ? "less than an hour ago" : h < 48 ? `${Math.floor(h)} h ago` : `${Math.floor(h / 24)} days ago`),
    fresh: (when, ago, last) => `Up to date · refreshed ${when} (${ago}) · latest activity: ${last}`,
    staleLine: (when, ago, last) => `Out of date · last refreshed ${when} (${ago}) · latest activity: ${last}`,
    staleBanner: (ago) => `<strong>The data was last refreshed ${ago}, so it is hidden for now.</strong>
      The automatic refresh has probably stalled, and recent activities may be missing.`,
    showAnyway: (when) => `Show it anyway (as of ${when})`,
    loadFailed: "The data is not available right now.",
    loadFailedBanner: "<strong>The data could not be loaded.</strong> Please try again in a few minutes.",
    allYears: "All years", allSports: "All sports",
    kpi: ["Activities", "Distance", "Elevation gain", "Moving time", "Active days", "Everests climbed"],
    ytd: (y, prev, until, parts) => `<strong>${y} so far</strong> (1 Jan – ${until}) compared with the same period of ${prev}: ${parts}`,
    activities: (n) => `${n} activities`,
    monthsAll: "By month, all years", monthsYear: (y) => `By month, ${y}`,
    monthCol: "Month", countCol: "count",
    sportHead: ["Sport, by time", "count", "distance", "time", "elevation"],
    noActivity: "No activities match this filter.",
    calLast: "Training calendar, last 12 months", calYear: (y) => `Training calendar, ${y}`, calAria: "Training calendar", restDay: "rest day",
    recLongest: "Longest distance", recElev: "Most climbing", recTime: "Longest session",
    recStreak: "Longest streak", recMonth: "Best month", days: (n) => `${n} days`,
    photoProgress: (a, b) => `Photos are still arriving: ${a} of ${b} activities done, the rest download in small batches.`,
    noPhotos: "No photos for this filter yet.",
    moreRows: (n) => `Show more (${n} left)`,
    monthlyAria: (u) => `Monthly ${u}`,
    groups: { ride: "Cycling", run: "Running", walk: "Walking", hike: "Hiking", water: "Water sports", other: "Other" },
    types: {
      Ride: "Ride", VirtualRide: "Virtual ride", GravelRide: "Gravel ride", MountainBikeRide: "Mountain bike", EBikeRide: "E-bike ride",
      EMountainBikeRide: "E-MTB ride", Run: "Run", TrailRun: "Trail run", VirtualRun: "Treadmill run", Walk: "Walk",
      Hike: "Hike", Canoeing: "Canoe", Kayaking: "Kayak", Swim: "Swim", WeightTraining: "Weight training",
      Workout: "Workout", Yoga: "Yoga", Elliptical: "Elliptical", Rowing: "Rowing", Snowshoe: "Snowshoe",
      StandUpPaddling: "SUP", AlpineSki: "Alpine ski", NordicSki: "Nordic ski", IceSkate: "Ice skate",
    },
  },
};

const GROUP_TYPES = {
  ride: ["Ride", "VirtualRide", "GravelRide", "MountainBikeRide", "EBikeRide", "EMountainBikeRide", "Velomobile", "Handcycle"],
  run: ["Run", "TrailRun", "VirtualRun"],
  walk: ["Walk"],
  hike: ["Hike", "Snowshoe"],
  water: ["Canoeing", "Kayaking", "Rowing", "StandUpPaddling", "Swim", "Surfing"],
  other: [],
};
// Small line icons, used when an activity has neither photos nor a GPS track.
const ICONS = {
  ride: '<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M5.5 16.5 9 9h6l3.5 7.5M9 9l3.5 7.5L15 9M8 6.5h3M15 9l-1-2.5h2"/>',
  run: '<circle cx="15" cy="4.5" r="2"/><path d="M7 21l3.5-5.5 3 2.5V22M5 11l3.5-3 4.5 1 2.5 3.5H19M10.5 15.5 13 9"/>',
  walk: '<circle cx="12.5" cy="4.5" r="2"/><path d="M10 22l2-7 3 3v4M12 15l1-6.5-3 1.5-2 3.5M13 8.5l1.5 3.5H17"/>',
  hike: '<path d="M2.5 20 9 9l4 6.5 3-4.5 5.5 9z"/><path d="M9 9l1.5 2.5"/>',
  water: '<path d="M3 9.5c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0M3 15.5c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0"/>',
  other: '<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/>',
};

const LANG = (() => {
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "hu" || q === "en") { try { localStorage.setItem("lang", q); } catch {} return q; }
  try { const s = localStorage.getItem("lang"); if (s === "hu" || s === "en") return s; } catch {}
  return (navigator.language || "hu").toLowerCase().startsWith("hu") ? "hu" : "en";
})();
const L = I18N[LANG];

const nf = (d = 0) => new Intl.NumberFormat(L.locale, { maximumFractionDigits: d, minimumFractionDigits: d });
const fmtKm = (km) => `${nf(km >= 100 ? 0 : 1).format(km)} km`;
const fmtM = (m) => `${nf().format(m)} m`;
const fmtDur = (s) => {
  const total = Math.round(s / 60), h = Math.floor(total / 60);
  return L.dur(h ? nf().format(h) : "", total % 60);
};
const fmtClock = (s) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
const fmtDate = (d) => L.date(d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), L.months);
const groupOf = (type) => Object.keys(GROUP_TYPES).find((g) => GROUP_TYPES[g].includes(type)) || "other";
const typeLabel = (t) => L.types[t] || t.replace(/([a-z])([A-Z])/g, "$1 $2");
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

// Photo if there is one, otherwise the route shape, otherwise the sport's icon.
const visual = (a) => a.p
  ? `<img class="vis-img" src="${photoSrc(a, a.p[0], true)}" alt="" loading="lazy">`
  : a.r
    ? `<svg class="vis-img shape" viewBox="-4 -4 108 108" aria-hidden="true"><path d="${a.r}"/></svg>`
    : `<svg class="vis-img icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[groupOf(a.t)]}</svg>`;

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

// ------------------------------------------------------------------ language

function applyLanguage() {
  document.documentElement.lang = LANG;
  document.title = L.pageTitle;
  document.querySelector('meta[name="description"]').content = L.description;
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = L[el.dataset.i18n]; });
  document.querySelectorAll("[data-i18n-label]").forEach((el) => el.setAttribute("aria-label", L[el.dataset.i18nLabel]));
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = L[el.dataset.i18nPlaceholder];
    el.setAttribute("aria-label", L[el.dataset.i18nPlaceholder]);
  });
  document.querySelectorAll("[data-lang]").forEach((a) => {
    if (a.dataset.lang === LANG) a.setAttribute("aria-current", "true");
    a.href = `?lang=${a.dataset.lang}${location.hash}`;
  });
}

// ------------------------------------------------------------------ freshness

function showFreshness() {
  const h = (Date.now() - new Date(DATA.generatedAt).getTime()) / 36e5;
  const when = new Date(DATA.generatedAt).toLocaleString(L.locale, { dateStyle: "medium", timeStyle: "short" });
  const ago = L.ago(h);
  const last = esc(fmtDate(DATA.latestActivity));
  const stale = h > STALE_AFTER_H;
  $("fresh").className = `fresh${stale ? " stale" : ""}`;
  $("fresh").innerHTML = `<span class="dot" aria-hidden="true"></span>${(stale ? L.staleLine : L.fresh)(esc(when), ago, last)}`;
  if (!stale) return true;
  const banner = $("banner");
  banner.hidden = false;
  banner.innerHTML = `${L.staleBanner(ago)}<br><button type="button" id="show-anyway">${L.showAnyway(esc(when))}</button>`;
  $("show-anyway").addEventListener("click", () => { $("app").hidden = false; $("show-anyway").remove(); render(); });
  return false;
}

// ------------------------------------------------------------------ filters

function renderFilters() {
  const years = [...new Set(ALL.map((a) => a.d.slice(0, 4)))].sort();
  $("span").textContent = `${years[0]}–${years.at(-1)}`;
  $("years").innerHTML = ["all", ...years].map((y) =>
    `<button type="button" data-year="${y}" aria-pressed="${state.year === y}">${y === "all" ? L.allYears : y}</button>`).join("");
  const counts = {};
  for (const a of filtered()) counts[groupOf(a.t)] = (counts[groupOf(a.t)] || 0) + 1;
  const groups = Object.keys(GROUP_TYPES).filter((g) => ALL.some((a) => groupOf(a.t) === g));
  $("sports").innerHTML = ["all", ...groups].map((g) =>
    `<button type="button" data-sport="${g}" aria-pressed="${state.sport === g}">${g === "all" ? L.allSports : L.groups[g]}${g === "all" ? "" : `<small>${counts[g] || 0}</small>`}</button>`).join("");
}

// ------------------------------------------------------------------ KPI + year-to-date

function renderKpis(list) {
  const t = totals(list);
  const values = [nf().format(t.n), fmtKm(t.km), fmtM(t.el), fmtDur(t.mt), nf().format(t.days), `${nf(1).format(t.el / EVEREST_M)}×`];
  $("kpis").innerHTML = L.kpi.map((k, i) => `<div class="kpi"><span>${k}</span><b>${values[i]}</b></div>`).join("");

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
  $("ytd").innerHTML = L.ytd(y, y - 1, L.dayMonth(NOW.getMonth(), NOW.getDate(), L.months),
    `${delta(cur.km, prev.km, fmtKm)} · ${delta(cur.el, prev.el, fmtM)} · ${delta(cur.mt, prev.mt, fmtDur)} · ${delta(cur.n, prev.n, L.activities)}`);
}

// ------------------------------------------------------------------ monthly bars

function renderMonths(list) {
  const value = (a) => (state.metric === "km" ? a.km : a.mt / 3600);
  const unit = state.metric === "km" ? "km" : L.hours;
  let buckets;
  if (state.year === "all") {
    const keys = [...new Set(ALL.map((a) => a.d.slice(0, 7)))].sort();
    const [y0, m0] = keys[0].split("-").map(Number);
    const [y1, m1] = keys.at(-1).split("-").map(Number);
    buckets = [];
    for (let y = y0, m = m0; y < y1 || (y === y1 && m <= m1); m === 12 ? (y++, m = 1) : m++) {
      buckets.push({ key: `${y}-${String(m).padStart(2, "0")}`, v: 0, n: 0 });
    }
    $("month-title").textContent = L.monthsAll;
  } else {
    buckets = L.months.map((_, i) => ({ key: `${state.year}-${String(i + 1).padStart(2, "0")}`, v: 0, n: 0 }));
    $("month-title").textContent = L.monthsYear(state.year);
  }
  const idx = Object.fromEntries(buckets.map((b, i) => [b.key, i]));
  for (const a of list) {
    const i = idx[a.d.slice(0, 7)];
    if (i !== undefined) { buckets[i].v += value(a); buckets[i].n++; }
  }
  const W = 640, H = 220, LEFT = 40, B = 22, T = 10;
  const max = Math.max(1, ...buckets.map((b) => b.v));
  const stepTick = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].find((s) => max / s <= 4) || 5000;
  const top = Math.ceil(max / stepTick) * stepTick;
  const yS = (v) => H - B - (v / top) * (H - B - T);
  const slot = (W - LEFT) / buckets.length;
  const bw = Math.max(2, slot - 2);
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(L.monthlyAria(unit))}">`;
  for (let v = 0; v <= top; v += stepTick) {
    svg += `<line class="grid" x1="${LEFT}" x2="${W}" y1="${yS(v)}" y2="${yS(v)}"/><text class="axis" x="${LEFT - 6}" y="${yS(v) + 4}" text-anchor="end">${nf().format(v)}</text>`;
  }
  buckets.forEach((b, i) => {
    const x = LEFT + i * slot + (slot - bw) / 2;
    const y = yS(b.v), h = H - B - y;
    const [yy, mm] = b.key.split("-");
    const tip = `${L.monthLabel(yy, +mm - 1, L.months)}<br><b>${state.metric === "km" ? fmtKm(b.v) : fmtDur(b.v * 3600)}</b> · ${L.activities(b.n)}`;
    const r = Math.min(4, bw / 2, h);
    const path = h > 0
      ? `<path class="bar" d="M${x} ${H - B}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + bw - r}Q${x + bw} ${y} ${x + bw} ${y + r}V${H - B}Z"/>`
      : "";
    svg += `<g class="col" tabindex="0" data-tip="${esc(tip)}"><rect class="hit" x="${LEFT + i * slot}" y="${T}" width="${slot}" height="${H - B - T}"/>${path}</g>`;
    if (state.year !== "all") svg += `<text class="axis" x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${L.months[+mm - 1].replace(".", "")}</text>`;
    else if (mm === "01") svg += `<text class="axis" x="${x}" y="${H - 6}">${yy}</text>`;
  });
  $("months").innerHTML = `${svg}</svg>`;
  $("months-table").innerHTML = `<table><tr><th>${L.monthCol}</th><th>${unit}</th><th>${L.countCol}</th></tr>${buckets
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
    ? `<table class="sport"><tr>${L.sportHead.map((h) => `<th>${h}</th>`).join("")}</tr>${rows
        .map(([g, v]) => `<tr><td>${L.groups[g]}<div class="meter" style="width:${(v.mt / maxMt) * 100}%"></div></td><td>${v.n}</td><td>${fmtKm(v.km)}</td><td>${fmtDur(v.mt)}</td><td>${fmtM(v.el)}</td></tr>`)
        .join("")}</table>`
    : `<p class='note'>${L.noActivity}</p>`;
}

// ------------------------------------------------------------------ calendar heatmap

function renderCalendar(list) {
  let start, end;
  if (state.year === "all") {
    end = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate());
    start = new Date(end); start.setDate(start.getDate() - 364);
    $("cal-title").textContent = L.calLast;
  } else {
    start = new Date(+state.year, 0, 1);
    end = new Date(+state.year, 11, 31);
    $("cal-title").textContent = L.calYear(state.year);
  }
  const day = {};
  for (const a of list) {
    const k = a.d.slice(0, 10);
    day[k] ??= { mt: 0, km: 0, n: 0, names: [] };
    day[k].mt += a.mt; day[k].km += a.km; day[k].n++; day[k].names.push(a.n);
  }
  const level = (mt) => (!mt ? 0 : mt < 1800 ? 1 : mt < 3600 ? 2 : mt < 7200 ? 3 : mt < 14400 ? 4 : 5);
  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const C = 13, G = 3, LEFT = 30, T = 16;
  const first = new Date(start); first.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  const weeks = Math.ceil(((end - first) / 864e5 + 1) / 7);
  const W = LEFT + weeks * (C + G), H = T + 7 * (C + G);
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${L.calAria}">`;
  L.weekdays.forEach((t, i) => { if (t) svg += `<text class="axis" x="0" y="${T + i * (C + G) + 10}">${t}</text>`; });
  let lastMonth = -1;
  for (let d = new Date(first), i = 0; d <= end; d.setDate(d.getDate() + 1), i++) {
    if (d < start) continue;
    const w = Math.floor(i / 7), r = (d.getDay() + 6) % 7;
    const x = LEFT + w * (C + G), y = T + r * (C + G);
    if (d.getDate() <= 7 && r === 0 && d.getMonth() !== lastMonth) {
      lastMonth = d.getMonth();
      svg += `<text class="axis" x="${x}" y="10">${L.months[lastMonth].replace(".", "")}</text>`;
    }
    const v = day[key(d)];
    const tip = v
      ? `${fmtDate(key(d))}<br><b>${fmtDur(v.mt)}</b> · ${fmtKm(v.km)}<br>${v.names.slice(0, 3).map(esc).join("<br>")}${v.n > 3 ? `<br>+${v.n - 3}` : ""}`
      : `${fmtDate(key(d))}<br>${L.restDay}`;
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
  if (!list.length) { $("records").innerHTML = `<li class='note'>${L.noActivity}</li>`; return; }
  const top = (f) => list.reduce((b, a) => (f(a) > f(b) ? a : b), list[0]);
  const rec = (label, a, value) => `<li><span class="label">${label}</span><span class="value">${value}</span><a href="${strava(a.id)}" target="_blank" rel="noopener">${esc(a.n)} · ${fmtDate(a.d)}</a></li>`;
  const dist = top((a) => a.km), elev = top((a) => a.el), time = top((a) => a.mt);
  const streak = longestStreak(list);
  const month = {};
  for (const a of list) month[a.d.slice(0, 7)] = (month[a.d.slice(0, 7)] || 0) + a.km;
  const [bm, bkm] = Object.entries(month).sort((a, b) => b[1] - a[1])[0];
  $("records").innerHTML = [
    rec(L.recLongest, dist, fmtKm(dist.km)),
    rec(L.recElev, elev, fmtM(elev.el)),
    rec(L.recTime, time, fmtClock(time.mt)),
    `<li><span class="label">${L.recStreak}</span><span class="value">${L.days(streak.len)}</span><span>${fmtDate(streak.from)} – ${fmtDate(streak.to)}</span></li>`,
    `<li><span class="label">${L.recMonth}</span><span class="value">${fmtKm(bkm)}</span><span>${L.monthLabel(bm.slice(0, 4), +bm.slice(5) - 1, L.months)}</span></li>`,
  ].join("");
}

function renderRecent(list) {
  $("recent").innerHTML = list.slice(0, 5).map((a) => `<li><a href="${strava(a.id)}" target="_blank" rel="noopener">${visual(a)}<span><span class="rname">${esc(a.n)}</span><br><span class="rmeta">${fmtDate(a.d)} · ${typeLabel(a.t)} · ${a.km ? fmtKm(a.km) + " · " : ""}${fmtDur(a.mt)}${a.el ? " · " + fmtM(a.el) : ""}</span></span></a></li>`).join("")
    || `<li class='note'>${L.noActivity}</li>`;
}

// ------------------------------------------------------------------ photos + viewer

function renderPhotos(list) {
  PHOTOS = list.flatMap((a) => (a.p || []).map((p) => ({ a, p })));
  const s = DATA.photos;
  $("photo-count").textContent = `(${nf().format(PHOTOS.length)})`;
  $("photo-progress").textContent = s.activitiesDownloaded < s.activitiesWithPhotos
    ? L.photoProgress(nf().format(s.activitiesDownloaded), nf().format(s.activitiesWithPhotos)) : "";
  $("photos").innerHTML = PHOTOS.slice(0, state.photoLimit).map(({ a, p }, i) =>
    `<button type="button" data-photo="${i}" aria-label="${esc(`${a.n}, ${fmtDate(a.d)}`)}"><img src="${photoSrc(a, p, true)}" alt="" loading="lazy" width="${p.w}" height="${p.h}"><span class="cap">${esc(a.n)} · ${fmtDate(a.d)}</span></button>`).join("")
    || `<p class='note'>${L.noPhotos}</p>`;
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
    return (typeof x === "string" ? x.localeCompare(y, LANG) : x - y) * state.sortDir;
  });
  $("table-count").textContent = `(${nf().format(rows.length)})`;
  $("rows").innerHTML = rows.slice(0, state.limit).map((a) => `<tr>
    <td class="vis">${visual(a)}</td>
    <td>${fmtDate(a.d)}</td>
    <td><a href="${strava(a.id)}" target="_blank" rel="noopener">${esc(a.n)}</a></td>
    <td>${typeLabel(a.t)}</td>
    <td class="num">${a.km ? fmtKm(a.km) : "–"}</td>
    <td class="num">${fmtClock(a.mt)}</td>
    <td class="num">${a.el ? fmtM(a.el) : "–"}</td>
    <td class="num">${speedText(a)}</td></tr>`).join("");
  $("more").hidden = rows.length <= state.limit;
  $("more").textContent = L.moreRows(nf().format(rows.length - state.limit));
  document.querySelectorAll(".acts th[data-sort]").forEach((th) => {
    th.setAttribute("aria-sort", th.dataset.sort === state.sortKey ? (state.sortDir > 0 ? "ascending" : "descending") : "none");
  });
}

function renderRoutes(list) {
  const withRoute = list.filter((a) => a.r).reverse();
  $("route-count").textContent = `(${nf().format(withRoute.length)})`;
  $("routes").innerHTML = withRoute.map((a) =>
    `<a href="${strava(a.id)}" target="_blank" rel="noopener" data-tip="${esc(`${esc(a.n)}<br>${fmtDate(a.d)} · ${fmtKm(a.km)}`)}" aria-label="${esc(a.n)}"><svg viewBox="-4 -4 108 108" aria-hidden="true"><path d="${a.r}"/></svg></a>`).join("");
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
  applyLanguage();
  try {
    const res = await fetch(`data.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    DATA = await res.json();
  } catch {
    $("fresh").textContent = L.loadFailed;
    $("banner").hidden = false;
    $("banner").innerHTML = L.loadFailedBanner;
    return;
  }
  ALL = DATA.activities;
  NOW = new Date();
  wire();
  if (showFreshness()) { $("app").hidden = false; render(); }
}

main();
