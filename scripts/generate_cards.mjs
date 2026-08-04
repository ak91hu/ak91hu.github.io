import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

const data = JSON.parse(await readFile(resolve("app", "activity-data.json"), "utf8"));
const routes = JSON.parse(await readFile(resolve("app", "route-data.json"), "utf8"));
const environment = JSON.parse(await readFile(resolve("app", "environment-data.json"), "utf8"));
const outputDirectory = resolve("public", "cards");
await mkdir(outputDirectory, { recursive: true });
for (const file of await readdir(outputDirectory)) {
  if (file.endsWith(".png")) await unlink(resolve(outputDirectory, file));
}

const W = 1080;
const H = 1350;
const paper = "#f4f1e9";
const white = "#fffdf8";
const ink = "#172833";
const muted = "#65737a";
const line = "#d9d6ce";
const teal = "#3f7c79";
const rust = "#c35f43";
const blue = "#587b96";
const gold = "#b58a42";
const paleTeal = "#dbe7e3";
const paleRust = "#eadbd3";
const font = "Inter, Segoe UI, Arial, sans-serif";
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const one = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

const escapeXml = (value) => String(value ?? "—")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");

const pace = (seconds) => seconds == null ? "—" : `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
const duration = (hours) => {
  const minutes = Math.round(hours * 60);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
};
const dateLabel = (value, year = false) => new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", ...(year ? { year: "numeric" } : {}) }).format(new Date(`${value}T12:00:00`));

function text(x, y, value, size, options = {}) {
  const { color = ink, weight = 600, anchor = "start", spacing = 0, opacity = 1, italic = false } = options;
  return `<text x="${x}" y="${y}" fill="${color}" font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" letter-spacing="${spacing}" opacity="${opacity}"${italic ? ' font-style="italic"' : ""}>${escapeXml(value)}</text>`;
}

function multiline(x, y, lines, size, options = {}, gap = Math.round(size * 1.18)) {
  return lines.map((value, index) => text(x, y + index * gap, value, size, options)).join("");
}

function frame(index, kicker, titleLines, body, note = "STRAVA EXPORT · ROUTE SHAPES NORMALIZED", accent = teal) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" fill="${paper}"/>
    <rect width="${W}" height="112" fill="${ink}"/>
    <rect x="70" y="109" width="940" height="3" fill="${accent}"/>
    ${text(70, 70, "ÁKOS · PERFORMANCE REPORT", 20, { color: white, weight: 700, spacing: 2.2 })}
    ${text(1010, 70, `${String(index).padStart(2, "0")} / 20`, 19, { color: "#cbd1d2", anchor: "end", spacing: 1.6 })}
    ${text(70, 164, kicker.toUpperCase(), 17, { color: accent, weight: 800, spacing: 2.5 })}
    ${multiline(70, 218, titleLines, 54, { weight: 760, spacing: -1.3 }, 62)}
    <line x1="70" y1="326" x2="1010" y2="326" stroke="${line}" stroke-width="2"/>
    ${body}
    <line x1="70" y1="1260" x2="1010" y2="1260" stroke="${line}" stroke-width="2"/>
    ${text(70, 1303, note.toUpperCase(), 15, { color: muted, weight: 700, spacing: 1.1 })}
    ${text(1010, 1303, "AK91HU.GITHUB.IO", 15, { color: accent, weight: 800, anchor: "end", spacing: 1.1 })}
  </svg>`;
}

function metric(x, y, width, label, value, unit = "", accent = teal, height = 142) {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="12" fill="${white}" stroke="${line}"/>
    <rect x="${x}" y="${y}" width="7" height="${height}" rx="3" fill="${accent}"/>
    ${text(x + 26, y + 37, label.toUpperCase(), 15, { color: muted, weight: 800, spacing: 1.4 })}
    ${text(x + 26, y + 99, value, 45, { color: ink, weight: 780, spacing: -1 })}
    ${unit ? text(x + width - 22, y + 112, unit, 15, { color: accent, weight: 800, anchor: "end", spacing: 1 }) : ""}`;
}

function horizontalBar(x, y, width, value, maximum, label, valueLabel, accent = teal) {
  const actual = maximum ? Math.max(4, width * value / maximum) : 4;
  return `${text(x, y, label, 19, { weight: 650 })}${text(x + width, y, valueLabel, 18, { color: accent, weight: 800, anchor: "end" })}
    <rect x="${x}" y="${y + 17}" width="${width}" height="15" rx="7.5" fill="#e0ddd5"/>
    <rect x="${x}" y="${y + 17}" width="${actual}" height="15" rx="7.5" fill="${accent}"/>`;
}

function routePath(path, x, y, width, height, options = {}) {
  const { color = teal, strokeWidth = 7, background = white, label = "", subtle = false } = options;
  const points = path.map(([px, py]) => `${(x + 30 + px * (width - 60)).toFixed(1)},${(y + 30 + py * (height - 60)).toFixed(1)}`).join(" ");
  const start = path[0];
  const end = path.at(-1);
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="14" fill="${background}" stroke="${line}"/>
    <path d="M${x + 24} ${y + height / 2} H${x + width - 24} M${x + width / 2} ${y + 24} V${y + height - 24}" stroke="${line}" opacity=".5" stroke-dasharray="4 12"/>
    <polyline points="${points}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" opacity="${subtle ? 0.7 : 1}"/>
    <circle cx="${x + 30 + start[0] * (width - 60)}" cy="${y + 30 + start[1] * (height - 60)}" r="7" fill="${ink}"/>
    <circle cx="${x + 30 + end[0] * (width - 60)}" cy="${y + 30 + end[1] * (height - 60)}" r="9" fill="${paper}" stroke="${color}" stroke-width="4"/>
    ${label ? text(x + 18, y + height - 18, label, 15, { color: muted, weight: 750 }) : ""}`;
}

function tableHeader(y, columns) {
  return `<rect x="70" y="${y - 30}" width="940" height="48" rx="8" fill="${ink}"/>${columns.map((column) => text(column.x, y, column.label.toUpperCase(), 14, { color: white, weight: 750, anchor: column.anchor || "start", spacing: 1 })).join("")}`;
}

function scatter(points, x, y, width, height, xRange, yRange, options = {}) {
  const { color = rust, xLabel = "", yLabel = "" } = options;
  const sx = (value) => x + (value - xRange[0]) / (xRange[1] - xRange[0]) * width;
  const sy = (value) => y + height - (value - yRange[0]) / (yRange[1] - yRange[0]) * height;
  const grid = [0, .25, .5, .75, 1].map((fraction) => `<line x1="${x}" y1="${y + height * fraction}" x2="${x + width}" y2="${y + height * fraction}" stroke="${line}"/>`).join("");
  return `${grid}<line x1="${x}" y1="${y + height}" x2="${x + width}" y2="${y + height}" stroke="${ink}" stroke-width="2"/>
    <line x1="${x}" y1="${y}" x2="${x}" y2="${y + height}" stroke="${ink}" stroke-width="2"/>
    ${points.map((point) => `<circle cx="${sx(point.x)}" cy="${sy(point.y)}" r="10" fill="${color}" stroke="${paper}" stroke-width="4"/>${point.label ? text(sx(point.x) + 14, sy(point.y) - 10, point.label, 14, { color: muted, weight: 700 }) : ""}`).join("")}
    ${text(x + width / 2, y + height + 48, xLabel, 16, { color: muted, anchor: "middle", weight: 700 })}
    ${text(x - 18, y - 18, yLabel, 16, { color: muted, weight: 700 })}`;
}

const hm = data.half_marathons;
const halfEvents = hm.events;
const halfRoutes = routes.half_marathons;
const fastestRoute = halfRoutes.find((route) => String(route.id) === String(hm.fastest.id));
const highestEffort = routes.top_efforts[0];
const longestRoute = routes.records.longest_distance;
const climbRoute = routes.records.biggest_climb;
const favoriteRoutes = routes.favorite_routes;
const maxYear = Math.max(...data.years.map((year) => year.distance_km));
const cards = [];

cards.push({
  file: "01-archive-summary.png",
  title: "Archive summary",
  caption: "929 activities across 4.4 years: 23,956 km, 1,469 moving hours and 184,721 metres climbed.",
  svg: frame(1, "Full archive", ["Four years of movement,", "measured end to end"], `
    ${text(70, 435, number.format(data.totals.distance_km), 118, { weight: 790, spacing: -4 })}
    ${text(74, 482, "TOTAL KILOMETRES", 18, { color: teal, weight: 800, spacing: 2 })}
    ${metric(70, 550, 292, "Activities", number.format(data.totals.activities), "entries", teal)}
    ${metric(394, 550, 292, "Moving time", number.format(data.totals.moving_h), "hours", blue)}
    ${metric(718, 550, 292, "Elevation", number.format(data.totals.elevation_m), "metres", rust)}
    ${metric(70, 728, 292, "Active days", number.format(data.totals.active_days), "days", gold)}
    ${metric(394, 728, 292, "Longest streak", number.format(data.totals.longest_streak_days), "days", teal)}
    ${metric(718, 728, 292, "Energy", number.format(data.totals.calories), "kcal", rust)}
    ${text(70, 959, "19 MAR 2022", 22, { weight: 800 })}${text(1010, 959, "02 AUG 2026", 22, { weight: 800, anchor: "end" })}
    <line x1="70" y1="1001" x2="1010" y2="1001" stroke="${ink}" stroke-width="5"/><circle cx="70" cy="1001" r="10" fill="${teal}"/><circle cx="1010" cy="1001" r="10" fill="${rust}"/>
    ${text(70, 1060, "The archive is dominated by cycling, with running becoming the defining", 24, { color: muted, weight: 500 })}
    ${text(70, 1096, "story in 2026: seven half-marathon-distance runs in seventy days.", 24, { color: muted, weight: 500 })}`),
});

cards.push({
  file: "02-year-by-year.png",
  title: "Year-by-year distance",
  caption: "Annual distance climbed from 3,400 km in 2022 to 8,524 km in 2024; 2026 is a partial year and increasingly run-led.",
  svg: frame(2, "Annual volume", ["Distance grew fast—then", "the sport mix changed"], `
    ${data.years.map((year, index) => {
      const x = 95 + index * 185;
      const height = year.distance_km / maxYear * 530;
      const color = year.year === 2026 ? rust : teal;
      return `<rect x="${x}" y="${960 - height}" width="112" height="${height}" rx="8" fill="${color}" opacity="${year.year === 2026 ? 1 : .82}"/>${text(x + 56, 1005, year.year, 20, { anchor: "middle", weight: 800 })}${text(x + 56, 934 - height, number.format(year.distance_km), 20, { color, anchor: "middle", weight: 800 })}${text(x + 56, 1038, "KM", 14, { color: muted, anchor: "middle", weight: 700, spacing: 1 })}`;
    }).join("")}
    ${text(70, 1110, `${number.format(data.years.find((year) => year.year === 2024).elevation_m)} m climbed in the 2024 peak year`, 25, { weight: 750 })}
    ${text(70, 1152, "2026 is year-to-date through 02 August, so it is not a full-year comparison.", 20, { color: muted, weight: 500 })}`),
});

const sportEntries = Object.entries(data.sports).filter(([, value]) => value.activities);
const sportColors = [teal, blue, rust, gold];
cards.push({
  file: "03-discipline-mix.png",
  title: "Discipline mix",
  caption: "Cycling accounts for 22,224 km, while 52 runs now include seven half-marathon-distance efforts.",
  svg: frame(3, "Sport profile", ["Cycling built the base;", "running changed the story"], `
    ${sportEntries.map(([name, sport], index) => {
      const y = 382 + index * 184;
      const share = sport.distance_km / data.totals.distance_km * 100;
      return `<rect x="70" y="${y}" width="940" height="152" rx="12" fill="${white}" stroke="${line}"/><rect x="70" y="${y}" width="10" height="152" rx="5" fill="${sportColors[index]}"/>${text(102, y + 43, name, 24, { weight: 800 })}${text(102, y + 103, number.format(sport.distance_km), 45, { weight: 780, spacing: -1 })}${text(269, y + 101, "KM", 16, { color: sportColors[index], weight: 800, spacing: 1 })}${text(515, y + 58, `${number.format(sport.activities)} activities`, 20, { color: muted })}${text(515, y + 96, `${number.format(sport.moving_h)} moving hours`, 20, { color: muted })}${text(976, y + 91, `${one.format(share)}%`, 38, { color: sportColors[index], weight: 800, anchor: "end" })}`;
    }).join("")}
    ${text(70, 1148, "The distance split is not the performance split: running supplies the recent", 22, { color: muted, weight: 500 })}
    ${text(70, 1181, "consistency milestones and the highest relative-effort activities.", 22, { color: muted, weight: 500 })}`),
});

const runYears = data.years.filter((year) => year.run_km > 0);
const maxRunYear = Math.max(...runYears.map((year) => year.run_km));
cards.push({
  file: "04-running-transition.png",
  title: "Running transition",
  caption: `Running rose to ${one.format(data.years.at(-1).run_km)} km by 2 August 2026, including 152.5 km of half-marathon-distance runs.`,
  svg: frame(4, "Recent shift", ["Running moved from a side", "note to the main plot"], `
    ${runYears.map((year, index) => {
      const y = 404 + index * 126;
      return horizontalBar(190, y, 690, year.run_km, maxRunYear, String(year.year), `${one.format(year.run_km)} km`, year.year === 2026 ? rust : teal);
    }).join("")}
    <rect x="70" y="936" width="940" height="205" rx="14" fill="${ink}"/>
    ${text(104, 985, "2026 HALF-MARATHON-DISTANCE RUNS", 16, { color: "#bdc9cb", weight: 800, spacing: 1.4 })}
    ${text(104, 1064, hm.count, 72, { color: white, weight: 790 })}
    ${text(248, 1060, `${one.format(hm.total_distance_km)} km`, 39, { color: "#a8d0c5", weight: 760 })}
    ${text(565, 1060, `${one.format(hm.total_moving_h)} h`, 39, { color: "#dba692", weight: 760 })}
    ${text(104, 1112, "Five consecutive Saturdays ended with another 21.1 km+ run.", 21, { color: "#d7dcdb", weight: 500 })}`),
});

cards.push({
  file: "05-half-marathon-summary.png",
  title: "Half-marathon summary",
  caption: "Seven half-marathon-distance runs total 152.5 km and 16.7 hours, with five consecutive Saturdays in July–August.",
  svg: frame(5, "Half-marathon focus", ["Seven long runs formed", "a seventy-day series"], `
    ${text(70, 470, hm.count, 128, { color: rust, weight: 790, spacing: -5 })}
    ${text(240, 425, "RUNS ≥ 21.0975 KM", 22, { color: muted, weight: 800, spacing: 1.3 })}
    ${text(240, 472, `${one.format(hm.total_distance_km)} km · ${one.format(hm.total_moving_h)} h`, 34, { weight: 760 })}
    ${metric(70, 553, 292, "Calories", number.format(hm.total_calories), "kcal", rust)}
    ${metric(394, 553, 292, "Elevation", number.format(hm.total_elevation_m), "metres", teal)}
    ${metric(718, 553, 292, "Saturday run", hm.saturday_streak, "weeks", blue)}
    ${halfEvents.map((event, index) => {
      const x = 92 + index * 146;
      return `<circle cx="${x}" cy="866" r="${index >= 1 && index !== 4 ? 16 : 11}" fill="${index >= 1 && index !== 4 ? rust : teal}"/><line x1="${index ? x - 146 : x}" y1="866" x2="${x}" y2="866" stroke="${line}" stroke-width="5"/>${text(x, 917, dateLabel(event.date), 14, { anchor: "middle", weight: 750 })}${text(x, 944, pace(event.pace_sec_km), 15, { color: muted, anchor: "middle", weight: 700 })}`;
    }).join("")}
    ${text(70, 1042, "FIRST", 14, { color: muted, weight: 800, spacing: 1.2 })}${text(70, 1081, dateLabel(hm.first_date, true), 27, { weight: 800 })}
    ${text(1010, 1042, "LATEST", 14, { color: muted, weight: 800, spacing: 1.2, anchor: "end" })}${text(1010, 1081, dateLabel(hm.last_date, true), 27, { weight: 800, anchor: "end" })}
    ${text(70, 1162, "Official threshold used throughout: 21.0975 km.", 20, { color: muted, weight: 500 })}`),
});

cards.push({
  file: "06-half-marathon-routes.png",
  title: "Half-marathon route atlas",
  caption: "The true normalized traces of all seven half-marathon-distance runs, labelled with date, distance and pace.",
  svg: frame(6, "Route atlas", ["Seven recorded routes,", "shown on equal canvases"], `
    ${halfRoutes.map((route, index) => {
      const column = index % 4;
      const row = Math.floor(index / 4);
      const x = 70 + column * 240;
      const y = 366 + row * 395;
      return `${routePath(route.path, x, y, 220, 250, { color: index === 1 ? rust : teal, strokeWidth: 5 })}${text(x, y + 288, dateLabel(route.date), 17, { weight: 800 })}${text(x + 220, y + 288, `${one.format(route.distance_km)} km`, 16, { color: index === 1 ? rust : muted, anchor: "end", weight: 750 })}${text(x, y + 319, `${pace(route.pace_sec_km)}/km`, 16, { color: muted, weight: 650 })}`;
    }).join("")}
    <rect x="790" y="761" width="220" height="250" rx="14" fill="${paleRust}"/>
    ${text(810, 817, "SERIES TOTAL", 14, { color: rust, weight: 800, spacing: 1.2 })}
    ${text(810, 887, one.format(hm.total_distance_km), 48, { weight: 780 })}
    ${text(810, 918, "KILOMETRES", 15, { color: muted, weight: 800, spacing: 1 })}
    ${text(810, 974, "Start •", 16, { color: ink, weight: 700 })}${text(910, 974, "Finish ○", 16, { color: rust, weight: 700 })}
    ${text(70, 1167, `Route coverage: ${routes.coverage.routes_parsed} of ${routes.coverage.activity_files} files decoded across GPX, TCX and FIT.`, 20, { color: muted, weight: 500 })}`),
});

cards.push({
  file: "07-half-marathon-ledger.png",
  title: "Half-marathon ledger",
  caption: "A row-by-row view of the seven runs: distance, moving time, pace, average heart rate and recorded temperature.",
  svg: frame(7, "Event table", ["Every half marathon,", "one line at a time"], `
    ${tableHeader(388, [{ x: 90, label: "Date" }, { x: 325, label: "Km", anchor: "end" }, { x: 455, label: "Time", anchor: "end" }, { x: 595, label: "Pace", anchor: "end" }, { x: 750, label: "Avg HR", anchor: "end" }, { x: 910, label: "Temp", anchor: "end" }])}
    ${halfEvents.map((event, index) => {
      const y = 464 + index * 96;
      return `<rect x="70" y="${y - 45}" width="940" height="78" rx="8" fill="${index % 2 ? white : "#ece9e1"}"/>${text(90, y, dateLabel(event.date, true), 20, { weight: 750 })}${text(325, y, one.format(event.distance_km), 20, { anchor: "end", weight: 750 })}${text(455, y, duration(event.moving_h), 20, { anchor: "end", weight: 700 })}${text(595, y, pace(event.pace_sec_km), 20, { color: event.id === hm.fastest.id ? rust : ink, anchor: "end", weight: 800 })}${text(750, y, number.format(event.avg_hr), 20, { anchor: "end" })}${text(910, y, `${one.format(event.temp_c)}°C`, 20, { anchor: "end" })}`;
    }).join("")}
    ${text(70, 1179, "Fastest pace is highlighted. Temperature comes from the activity export.", 20, { color: muted, weight: 500 })}`),
});

const saturdayEvents = halfEvents.filter((event) => event.weekday === "Saturday" && event.date >= "2026-07-04");
cards.push({
  file: "08-five-saturday-block.png",
  title: "Five-Saturday block",
  caption: "From 4 July to 1 August: five consecutive Saturday half-marathon-distance runs, 109.4 km at a narrow 6:27–6:44/km pace range.",
  svg: frame(8, "Consistency block", ["Five Saturdays,", "five half marathons"], `
    <line x1="175" y1="438" x2="175" y2="1040" stroke="${line}" stroke-width="7"/>
    ${saturdayEvents.map((event, index) => {
      const y = 438 + index * 150;
      return `<circle cx="175" cy="${y}" r="21" fill="${rust}" stroke="${paper}" stroke-width="7"/>${text(230, y - 16, dateLabel(event.date, true), 19, { color: muted, weight: 800 })}${text(230, y + 34, `${one.format(event.distance_km)} km`, 34, { weight: 780 })}${text(540, y + 34, `${pace(event.pace_sec_km)}/km`, 30, { color: teal, weight: 760 })}${text(830, y + 34, `${number.format(event.avg_hr)} bpm`, 25, { color: muted, weight: 700 })}`;
    }).join("")}
    ${metric(70, 1082, 292, "Distance", one.format(saturdayEvents.reduce((sum, event) => sum + event.distance_km, 0)), "km", rust, 132)}
    ${metric(394, 1082, 292, "Pace spread", "0:17", "min/km", teal, 132)}
    ${metric(718, 1082, 292, "Effort total", number.format(saturdayEvents.reduce((sum, event) => sum + event.effort, 0)), "relative", blue, 132)}`),
});

cards.push({
  file: "09-fastest-half-marathon.png",
  title: "Fastest half marathon",
  caption: "4 July 2026: 23.45 km at 6:27/km, the fastest and longest run in the half-marathon series.",
  svg: frame(9, "Best pace", ["The quickest half marathon", "was also the longest"], `
    ${routePath(fastestRoute.path, 70, 374, 565, 590, { color: rust, strokeWidth: 9 })}
    ${text(690, 423, dateLabel(hm.fastest.date, true), 20, { color: muted, weight: 800 })}
    ${text(690, 510, pace(hm.fastest.pace_sec_km), 76, { color: rust, weight: 790, spacing: -2 })}
    ${text(694, 545, "MIN / KM", 16, { color: muted, weight: 800, spacing: 1.5 })}
    ${text(690, 638, one.format(hm.fastest.distance_km), 48, { weight: 780 })}${text(895, 638, "KM", 16, { color: teal, weight: 800 })}
    ${text(690, 720, duration(hm.fastest.moving_h), 48, { weight: 780 })}${text(895, 720, "MOVING", 16, { color: teal, weight: 800 })}
    ${text(690, 802, number.format(hm.fastest.avg_hr), 48, { weight: 780 })}${text(895, 802, "AVG BPM", 16, { color: teal, weight: 800 })}
    ${text(690, 884, one.format(hm.fastest.temp_c), 48, { weight: 780 })}${text(895, 884, "°C", 16, { color: teal, weight: 800 })}
    ${metric(70, 1010, 292, "Relative effort", number.format(hm.fastest.effort), "score", rust)}
    ${metric(394, 1010, 292, "Calories", number.format(hm.fastest.calories), "kcal", teal)}
    ${metric(718, 1010, 292, "Elevation", number.format(hm.fastest.elevation_m), "metres", blue)}`),
});

const hmHrPoints = halfEvents.map((event) => ({ x: event.avg_hr, y: event.pace_sec_km / 60, label: dateLabel(event.date) }));
cards.push({
  file: "10-pace-heart-rate.png",
  title: "Pace and heart rate",
  caption: "The seven half marathons cluster tightly in pace despite average heart rate ranging from 146 to 156 bpm.",
  svg: frame(10, "Physiology", ["Similar pace arrived at", "different heart-rate cost"], `
    ${scatter(hmHrPoints, 125, 420, 800, 480, [144, 158], [6.4, 6.8], { color: rust, xLabel: "AVERAGE HEART RATE · BPM", yLabel: "PACE · MIN/KM" })}
    ${metric(70, 1000, 292, "HR range", `${Math.min(...halfEvents.map((event) => event.avg_hr))}–${Math.max(...halfEvents.map((event) => event.avg_hr))}`, "bpm", rust)}
    ${metric(394, 1000, 292, "Pace range", `${pace(Math.min(...halfEvents.map((event) => event.pace_sec_km)))}–${pace(Math.max(...halfEvents.map((event) => event.pace_sec_km)))}`, "min/km", teal)}
    ${metric(718, 1000, 292, "Lowest HR", dateLabel(halfEvents.reduce((best, event) => event.avg_hr < best.avg_hr ? event : best).date), "event", blue)}
    ${text(70, 1188, "Association is descriptive; terrain, fatigue, hydration and intent are not controlled.", 18, { color: muted, weight: 500 })}`),
});

const environmentalById = new Map(environment.activities.map((activity) => [String(activity.id), activity]));
const conditionPoints = halfEvents.map((event) => {
  const matched = environmentalById.get(String(event.id));
  return { x: matched?.weather?.temperature_mean_c ?? event.temp_c, y: event.pace_sec_km / 60, label: dateLabel(event.date) };
});
cards.push({
  file: "11-half-marathon-conditions.png",
  title: "Half-marathon conditions",
  caption: "The series spans 13.8–22.2°C in the export observations; the chart pairs each run’s temperature and pace.",
  svg: frame(11, "Environmental context", ["The same distance landed", "in very different conditions"], `
    ${scatter(conditionPoints, 125, 420, 800, 480, [12, 24], [6.4, 6.8], { color: teal, xLabel: "TEMPERATURE · °C", yLabel: "PACE · MIN/KM" })}
    ${metric(70, 1000, 292, "Coolest", `${one.format(Math.min(...conditionPoints.map((point) => point.x)))}°`, "celsius", blue)}
    ${metric(394, 1000, 292, "Warmest", `${one.format(Math.max(...conditionPoints.map((point) => point.x)))}°`, "celsius", rust)}
    ${metric(718, 1000, 292, "Humidity range", `${Math.min(...halfEvents.map((event) => event.humidity_pct))}–${Math.max(...halfEvents.map((event) => event.humidity_pct))}`, "percent", teal)}
    ${text(70, 1188, environment.coverage.api_weather_activities ? "Open-Meteo hourly values matched to each activity window." : "Local build uses export observations; deployment refreshes time-matched Open-Meteo data.", 18, { color: muted, weight: 500 })}`),
  note: "WEATHER: STRAVA EXPORT + OPEN-METEO DEPLOYMENT MATCH",
});

cards.push({
  file: "12-top-effort-routes.png",
  title: "Top relative-effort routes",
  caption: "The five highest relative-effort activities with recorded tracks; four are runs from the 2026 half-marathon block.",
  svg: frame(12, "Effort ranking", ["The hardest files in", "the archive have a shape"], `
    ${routes.top_efforts.slice(0, 5).map((route, index) => {
      const y = 370 + index * 165;
      return `${routePath(route.path, 70, y, 180, 135, { color: index === 0 ? rust : teal, strokeWidth: 4 })}${text(282, y + 31, `#${index + 1} · ${dateLabel(route.date, true)}`, 17, { color: muted, weight: 800 })}${text(282, y + 70, route.name.length > 33 ? `${route.name.slice(0, 31)}…` : route.name, 23, { weight: 760 })}${text(282, y + 111, `${one.format(route.distance_km)} km · ${duration(route.moving_h)} · ${route.avg_hr ? `${number.format(route.avg_hr)} bpm` : "HR n/a"}`, 18, { color: muted, weight: 600 })}${text(960, y + 76, number.format(route.effort), 44, { color: index === 0 ? rust : teal, anchor: "end", weight: 790 })}${text(960, y + 107, "EFFORT", 13, { color: muted, anchor: "end", weight: 800, spacing: 1 })}`;
    }).join("")}
    ${text(70, 1191, "Relative effort is Strava’s activity-level intensity score from the export.", 18, { color: muted, weight: 500 })}`),
});

cards.push({
  file: "13-highest-effort.png",
  title: "Highest-effort activity",
  caption: `20 June 2026: ${one.format(highestEffort.distance_km)} km, effort 514 and 170 bpm average—highest relative effort in the archive.`,
  svg: frame(13, "Archive maximum", ["A hot June run set", "the effort ceiling"], `
    ${routePath(highestEffort.path, 70, 374, 565, 590, { color: rust, strokeWidth: 9 })}
    ${text(690, 423, dateLabel(highestEffort.date, true), 20, { color: muted, weight: 800 })}
    ${text(690, 521, number.format(highestEffort.effort), 94, { color: rust, weight: 790, spacing: -3 })}
    ${text(695, 558, "RELATIVE EFFORT", 16, { color: muted, weight: 800, spacing: 1.4 })}
    ${text(690, 658, `${one.format(highestEffort.distance_km)} km`, 39, { weight: 780 })}
    ${text(690, 729, `${pace(highestEffort.pace_sec_km)}/km`, 39, { weight: 780 })}
    ${text(690, 800, `${number.format(highestEffort.avg_hr)} / ${number.format(highestEffort.max_hr)} bpm`, 35, { weight: 780 })}
    ${text(690, 871, `${one.format(activityById(highestEffort.id)?.temp_c)}°C`, 39, { weight: 780 })}
    ${metric(70, 1010, 292, "Moving time", duration(highestEffort.moving_h), "h:mm", rust)}
    ${metric(394, 1010, 292, "Elevation", number.format(highestEffort.elevation_m), "metres", teal)}
    ${metric(718, 1010, 292, "Max HR", number.format(highestEffort.max_hr), "bpm", blue)}`),
});

cards.push({
  file: "14-longest-ride.png",
  title: "Longest ride",
  caption: `${dateLabel(longestRoute.date, true)}: ${one.format(longestRoute.distance_km)} km and ${duration(longestRoute.moving_h)} moving time—the archive distance record.`,
  svg: frame(14, "Distance record", ["The longest day covered", `${one.format(longestRoute.distance_km)} kilometres`], `
    ${routePath(longestRoute.path, 70, 374, 940, 635, { color: blue, strokeWidth: 9 })}
    ${metric(70, 1055, 292, "Distance", one.format(longestRoute.distance_km), "km", blue)}
    ${metric(394, 1055, 292, "Moving time", duration(longestRoute.moving_h), "h:mm", teal)}
    ${metric(718, 1055, 292, "Elevation", number.format(longestRoute.elevation_m), "metres", rust)}`),
});

cards.push({
  file: "15-biggest-climb.png",
  title: "Biggest climbing day",
  caption: `${dateLabel(climbRoute.date, true)}: ${number.format(climbRoute.elevation_m)} metres climbed across ${one.format(climbRoute.distance_km)} km.`,
  svg: frame(15, "Elevation record", ["Gerecse 50 produced", "the biggest vertical total"], `
    ${routePath(climbRoute.path, 70, 374, 940, 635, { color: gold, strokeWidth: 9 })}
    ${metric(70, 1055, 292, "Elevation", number.format(climbRoute.elevation_m), "metres", gold)}
    ${metric(394, 1055, 292, "Distance", one.format(climbRoute.distance_km), "km", teal)}
    ${metric(718, 1055, 292, "Moving time", duration(climbRoute.moving_h), "h:mm", blue)}`),
});

favoriteRoutes.slice(0, 3).forEach((route, index) => {
  const accent = [teal, blue, rust][index];
  cards.push({
    file: `${16 + index}-${["most-repeated-route", "second-repeated-route", "third-repeated-route"][index]}.png`,
    title: `Repeated route #${index + 1}`,
    caption: `${route.label}: ${route.repeat_count} matched activities, ${one.format(route.total_distance_km)} km total and ${one.format(route.average_distance_km)} km per outing.`,
    svg: frame(16 + index, "Favourite by frequency", [route.label.length > 28 ? `${route.label.slice(0, 27)}…` : route.label, `${route.repeat_count} matched activities`], `
      ${routePath(route.path, 70, 374, 620, 660, { color: accent, strokeWidth: 10 })}
      ${text(750, 430, `#${index + 1}`, 92, { color: accent, weight: 790, spacing: -2 })}
      ${text(750, 468, "REPEAT RANK", 15, { color: muted, weight: 800, spacing: 1.2 })}
      ${text(750, 596, number.format(route.repeat_count), 72, { weight: 790 })}${text(752, 628, "ACTIVITIES", 15, { color: muted, weight: 800, spacing: 1.2 })}
      ${text(750, 731, one.format(route.total_distance_km), 51, { weight: 780 })}${text(752, 763, "TOTAL KM", 15, { color: muted, weight: 800, spacing: 1.2 })}
      ${text(750, 865, one.format(route.average_distance_km), 51, { weight: 780 })}${text(752, 897, "AVERAGE KM", 15, { color: muted, weight: 800, spacing: 1.2 })}
      ${metric(70, 1072, 292, "Date range", dateLabel(route.first_date), `to ${dateLabel(route.last_date)}`, accent)}
      ${metric(394, 1072, 292, "Average climb", number.format(route.average_elevation_m), "metres", teal)}
      ${metric(718, 1072, 292, "Average time", duration(route.average_moving_h), "h:mm", blue)}`),
  });
});

const weatherBuckets = data.weather.run_buckets;
const maxBucketPace = Math.max(...weatherBuckets.map((bucket) => bucket.pace_min_km));
cards.push({
  file: "19-temperature-response.png",
  title: "Running in the heat",
  caption: "Across 49 runs with weather data, pace slows from 6.19 min/km in cool conditions to 6.75 min/km at 22°C+; correlation r=0.31.",
  svg: frame(19, "Weather association", ["Warmer runs tended", "to be slower"], `
    ${weatherBuckets.map((bucket, index) => {
      const y = 412 + index * 150;
      return horizontalBar(190, y, 680, bucket.pace_min_km, maxBucketPace, bucket.label, `${bucket.pace_min_km.toFixed(2)} min/km`, [blue, teal, gold, rust][index]);
    }).join("")}
    ${metric(70, 1030, 292, "Run sample", data.weather.run_samples, "activities", teal)}
    ${metric(394, 1030, 292, "Temp / pace", `r = ${data.weather.temperature_pace_correlation.toFixed(2)}`, "correlation", rust)}
    ${metric(718, 1030, 292, "Wind / pace", `r = ${data.weather.wind_pace_correlation.toFixed(2)}`, "correlation", blue)}
    ${text(70, 1204, "Descriptive only: route, workout purpose, stops and fatigue are not controlled.", 18, { color: muted, weight: 500 })}`),
  note: "49 RUNS WITH WEATHER DATA · ASSOCIATION IS NOT CAUSATION",
});

const airActivities = environment.activities.filter((activity) => activity.air_quality);
const aqiValues = airActivities.map((activity) => activity.air_quality.european_aqi_mean).filter(Number.isFinite);
cards.push({
  file: "20-environmental-context.png",
  title: "Environmental context",
  caption: airActivities.length
    ? `${airActivities.length} selected activities matched to Open-Meteo/CAMS; European AQI across the matched windows ranged ${Math.min(...aqiValues)}–${Math.max(...aqiValues)}.`
    : "Weather is available for 635 archive activities; deployment adds Open-Meteo/CAMS activity-window matches, alongside clearly scoped traffic and air context.",
  svg: frame(20, "External data", ["Weather and air quality", "add context—not excuses"], `
    ${metric(70, 382, 292, "Weather coverage", number.format(data.coverage.weather_observations), "activities", teal, 155)}
    ${metric(394, 382, 292, "API matches", number.format(environment.coverage.api_weather_activities), "selected", blue, 155)}
    ${metric(718, 382, 292, "Air matches", number.format(environment.coverage.api_air_quality_activities), "selected", rust, 155)}
    <rect x="70" y="590" width="940" height="225" rx="14" fill="${white}" stroke="${line}"/>
    ${text(102, 635, "ROUTE / TIME MATCHING", 15, { color: teal, weight: 800, spacing: 1.4 })}
    ${text(102, 685, "Open-Meteo historical weather · 9 km model grid", 24, { weight: 750 })}
    ${text(102, 727, "CAMS European air quality · approximately 11 km model grid", 24, { weight: 750 })}
    ${text(102, 774, "Hourly values are averaged over each activity window.", 20, { color: muted, weight: 500 })}
    <rect x="70" y="854" width="450" height="285" rx="14" fill="${paleTeal}"/>
    ${text(102, 901, "TRAFFIC BACKGROUND", 15, { color: teal, weight: 800, spacing: 1.4 })}
    ${text(102, 974, `${one.format(data.context.traffic_benchmark.congestion_pct)}%`, 55, { weight: 790 })}
    ${text(102, 1011, "Budapest 2025 congestion", 20, { weight: 700 })}
    ${text(102, 1055, `${data.context.traffic_benchmark.rush_hours_lost} hours lost in rush traffic`, 19, { color: muted })}
    ${text(102, 1095, "Regional benchmark; not route-matched.", 17, { color: muted, italic: true, weight: 500 })}
    <rect x="560" y="854" width="450" height="285" rx="14" fill="${paleRust}"/>
    ${text(592, 901, "AIR BACKGROUND", 15, { color: rust, weight: 800, spacing: 1.4 })}
    ${text(592, 974, `${one.format(data.context.air_snapshot.pm25_ug_m3)}`, 55, { weight: 790 })}
    ${text(592, 1011, "µg/m³ PM2.5 · Tatabánya", 20, { weight: 700 })}
    ${text(592, 1055, dateLabel(data.context.air_snapshot.captured, true), 19, { color: muted })}
    ${text(592, 1095, "Current snapshot; not historic exposure.", 17, { color: muted, italic: true, weight: 500 })}
    ${text(70, 1202, "Historical traffic is not estimated without a reliable licensed data source.", 18, { color: muted, weight: 500 })}`),
  note: "OPEN-METEO · CAMS · TOMTOM REGIONAL CONTEXT · MUNICIPAL AIR DATA",
});

function activityById(id) {
  return data.activities.find((activity) => String(activity.id) === String(id));
}

if (cards.length !== 20) throw new Error(`Expected 20 cards, generated ${cards.length}`);

for (const card of cards) {
  await sharp(Buffer.from(card.svg)).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(resolve(outputDirectory, card.file));
}

const readme = [
  "ÁKOS · PERFORMANCE REPORT — 20 SHARE CARDS",
  "",
  "All files are 1080 × 1350 PNGs. Captions below are factual summaries from the Strava export.",
  "Route drawings preserve each recorded track's shape but are normalized and contain no published latitude/longitude.",
  "",
  ...cards.flatMap((card, index) => [`${String(index + 1).padStart(2, "0")}. ${card.title}`, card.caption, ""]),
].join("\n");
await writeFile(resolve(outputDirectory, "README.txt"), readme, "utf8");
console.log(`Generated ${cards.length} performance cards in ${outputDirectory}`);
