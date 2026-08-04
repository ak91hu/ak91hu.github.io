import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import sharp from "sharp";

const data = JSON.parse(await readFile(resolve("app", "activity-data.json"), "utf8"));
const outputDirectory = resolve("public", "cards");
await mkdir(outputDirectory, { recursive: true });

const W = 1080;
const H = 1350;
const ink = "#081015";
const panel = "#101a20";
const paper = "#f3f0e8";
const muted = "#89969c";
const lime = "#b7ff3c";
const coral = "#ff7044";
const blue = "#70b7ff";
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const one = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

const escapeXml = (value) => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");

const pace = (seconds) => seconds == null
  ? "—"
  : `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;

const duration = (hours) => {
  const totalMinutes = Math.round(hours * 60);
  return `${Math.floor(totalMinutes / 60)}:${String(totalMinutes % 60).padStart(2, "0")}`;
};

const dateLabel = (value, withYear = false) => new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  ...(withYear ? { year: "numeric" } : {}),
}).format(new Date(`${value}T12:00:00`)).toUpperCase();

function text(x, y, value, size, options = {}) {
  const {
    color = paper,
    weight = 700,
    anchor = "start",
    spacing = 0,
    family = "Arial, Helvetica, sans-serif",
    opacity = 1,
  } = options;
  return `<text x="${x}" y="${y}" fill="${color}" font-family="${family}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" letter-spacing="${spacing}" opacity="${opacity}">${escapeXml(value)}</text>`;
}

function metric(x, y, width, label, value, unit, accent = lime) {
  return `
    <rect x="${x}" y="${y}" width="${width}" height="154" rx="6" fill="${panel}" stroke="${accent}" stroke-opacity=".35"/>
    ${text(x + 24, y + 35, label.toUpperCase(), 18, { color: muted, spacing: 2 })}
    ${text(x + 24, y + 102, value, 54, { weight: 900, family: "Arial Black, Arial" })}
    ${text(x + width - 22, y + 135, unit.toUpperCase(), 16, { color: accent, anchor: "end", spacing: 1 })}`;
}

function bar(x, y, width, value, maximum, label, valueLabel, accent = lime) {
  const fillWidth = Math.max(4, width * value / maximum);
  return `
    ${text(x, y, label, 22, { color: paper, weight: 700 })}
    ${text(x + width, y, valueLabel, 22, { color: accent, weight: 800, anchor: "end" })}
    <rect x="${x}" y="${y + 18}" width="${width}" height="18" fill="#223038"/>
    <rect x="${x}" y="${y + 18}" width="${fillWidth}" height="18" fill="${accent}"/>`;
}

function frame(index, kicker, titleLines, body, accent = lime, subline = "") {
  const grid = Array.from({ length: 16 }, (_, i) => `<line x1="70" y1="${286 + i * 61}" x2="1010" y2="${286 + i * 61}" stroke="${paper}" stroke-opacity=".035"/>`).join("");
  const title = titleLines.map((line, i) => text(70, 190 + i * 76, line, 66, {
    weight: 900,
    family: "Arial Black, Arial",
    spacing: -1,
  })).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" fill="${ink}"/>
    <path d="M-80 260 C240 110 390 380 700 210 S1110 250 1210 40" fill="none" stroke="${accent}" stroke-width="70" opacity=".035"/>
    ${grid}
    <rect x="70" y="58" width="118" height="8" fill="${accent}"/>
    ${text(70, 105, "ÁKOS / MOVEMENT LOG", 22, { spacing: 3 })}
    ${text(1010, 105, `${String(index).padStart(2, "0")} / 10`, 20, { color: muted, anchor: "end", spacing: 2 })}
    ${text(70, 145, kicker.toUpperCase(), 18, { color: accent, spacing: 3 })}
    ${title}
    ${subline ? text(70, 285, subline, 20, { color: muted }) : ""}
    ${body}
    <rect x="70" y="1261" width="940" height="2" fill="${paper}" opacity=".22"/>
    ${text(70, 1302, "7 HALF-MARATHON+ RUNS · FIVE CONSECUTIVE SATURDAYS", 18, { color: accent, spacing: 1 })}
    ${text(1010, 1302, "GPS REMOVED", 16, { color: muted, anchor: "end", spacing: 1 })}
  </svg>`;
}

const hm = data.half_marathons;
const halfEvents = hm.events;
const maxYear = Math.max(...data.years.map((item) => item.distance_km));
const latestYear = data.years.find((item) => item.year === 2026);
const priorYear = data.years.find((item) => item.year === 2025);
const fastest = hm.fastest;
const warmest = hm.warmest;

const cards = [
  {
    file: "01-four-years-in-motion.png",
    title: "FOUR YEARS IN MOTION",
    caption: "23,956 km across 929 Strava activities — and 2026 became my half-marathon era.",
    svg: frame(1, "Archive overview", ["FOUR YEARS", "IN MOTION"], `
      ${text(70, 480, number.format(data.totals.distance_km), 164, { weight: 900, family: "Arial Black, Arial", spacing: -5 })}
      ${text(715, 480, "KM", 42, { color: lime, weight: 900 })}
      ${text(72, 535, "19 MAR 2022 — 02 AUG 2026", 22, { color: muted, spacing: 2 })}
      ${metric(70, 620, 290, "Activities", number.format(data.totals.activities), "logged")}
      ${metric(395, 620, 290, "Moving time", number.format(data.totals.moving_h), "hours", blue)}
      ${metric(720, 620, 290, "Elevation", number.format(data.totals.elevation_m), "m up", coral)}
      <rect x="70" y="835" width="940" height="300" rx="8" fill="${lime}"/>
      ${text(105, 910, "2026 RUNNING BREAKTHROUGH", 22, { color: ink, spacing: 2 })}
      ${text(105, 1030, `${hm.count} HALF`, 100, { color: ink, weight: 900, family: "Arial Black, Arial", spacing: -3 })}
      ${text(105, 1110, "MARATHON+ RUNS", 50, { color: ink, weight: 900, family: "Arial Black, Arial" })}
      ${text(962, 1110, `${one.format(hm.total_distance_km)} KM`, 28, { color: ink, weight: 900, anchor: "end" })}
    `),
  },
  {
    file: "02-annual-distance-arc.png",
    title: "ANNUAL DISTANCE ARC",
    caption: "The archive peaked at 8,524 km in 2024. In 2026, the focus shifted from cycling volume to running depth.",
    svg: frame(2, "Performance arc", ["ANNUAL", "DISTANCE ARC"], `
      ${data.years.map((item, index) => bar(120, 400 + index * 125, 790, item.distance_km, maxYear, String(item.year), `${number.format(item.distance_km)} KM`, item.year === 2026 ? coral : lime)).join("")}
      ${text(70, 1085, "PEAK YEAR", 18, { color: muted, spacing: 2 })}
      ${text(70, 1160, "2024 · 8,524 KM", 50, { weight: 900, family: "Arial Black, Arial" })}
      ${text(1010, 1160, "2026 = RUN-LED", 26, { color: coral, anchor: "end", weight: 900 })}
    `, lime, "Five calendar years · 2026 through 2 August"),
  },
  {
    file: "03-discipline-mix.png",
    title: "DISCIPLINE MIX",
    caption: "Cycling built the base: 22,224 km. Running now supplies the new challenge, led by seven half-marathon+ efforts.",
    svg: frame(3, "Endurance profile", ["THE BASE.", "THE SHIFT."], `
      ${bar(70, 405, 940, data.sports.Ride.distance_km, data.totals.distance_km, "RIDE", `${number.format(data.sports.Ride.distance_km)} KM · ${data.sports.Ride.activities} ACTIVITIES`, lime)}
      ${bar(70, 545, 940, data.sports.Run.distance_km, data.totals.distance_km, "RUN", `${number.format(data.sports.Run.distance_km)} KM · ${data.sports.Run.activities} ACTIVITIES`, coral)}
      ${bar(70, 685, 940, data.sports["Walk / Hike"].distance_km, data.totals.distance_km, "WALK / HIKE", `${number.format(data.sports["Walk / Hike"].distance_km)} KM · ${data.sports["Walk / Hike"].activities} ACTIVITIES`, blue)}
      <rect x="70" y="830" width="940" height="315" rx="8" fill="${panel}" stroke="${coral}" stroke-opacity=".4"/>
      ${text(105, 900, "RUNNING IN 2026", 20, { color: coral, spacing: 2 })}
      ${text(105, 1010, `${number.format(latestYear.run_km)} KM`, 92, { weight: 900, family: "Arial Black, Arial" })}
      ${text(105, 1070, `UP ${Math.round((latestYear.run_km / priorYear.run_km - 1) * 100)}% VS ALL OF 2025`, 24, { color: coral, weight: 800 })}
      ${text(975, 1070, `${hm.count} HM+`, 38, { color: lime, weight: 900, anchor: "end" })}
    `, coral),
  },
  {
    file: "04-half-marathon-era.png",
    title: "HALF-MARATHON ERA",
    caption: "Seven runs at or beyond 21.0975 km in 71 days: 152.5 km, 16.7 hours and 12,690 calories.",
    svg: frame(4, "2026 breakthrough", ["HALF-MARATHON", "ERA"], `
      ${text(70, 520, String(hm.count), 240, { weight: 900, family: "Arial Black, Arial", color: coral, spacing: -8 })}
      ${text(350, 470, "RUNS ≥", 34, { color: muted, weight: 800 })}
      ${text(350, 525, "21.0975 KM", 54, { color: paper, weight: 900, family: "Arial Black, Arial" })}
      ${metric(70, 650, 290, "Total distance", one.format(hm.total_distance_km), "km", coral)}
      ${metric(395, 650, 290, "Moving time", one.format(hm.total_moving_h), "hours", lime)}
      ${metric(720, 650, 290, "Calories", number.format(hm.total_calories), "kcal", blue)}
      ${text(70, 895, "FIRST", 18, { color: muted, spacing: 2 })}
      ${text(70, 945, dateLabel(hm.first_date, true), 34, { weight: 900 })}
      ${text(1010, 895, "LATEST", 18, { color: muted, anchor: "end", spacing: 2 })}
      ${text(1010, 945, dateLabel(hm.last_date, true), 34, { weight: 900, anchor: "end" })}
      <line x1="70" y1="995" x2="1010" y2="995" stroke="${coral}" stroke-width="6"/>
      ${text(70, 1075, `${hm.saturday_streak} CONSECUTIVE SATURDAYS`, 46, { weight: 900, family: "Arial Black, Arial" })}
      ${text(70, 1130, "PLUS A SUNDAY BONUS · 18–19 JUL DOUBLE", 23, { color: coral, spacing: 1 })}
    `, coral),
  },
  {
    file: "05-five-saturdays.png",
    title: "FIVE SATURDAYS",
    caption: "Five consecutive Saturdays, five half-marathon+ runs — with a sixth one added on Sunday 19 July.",
    svg: frame(5, "Consistency block", ["FIVE", "SATURDAYS"], `
      ${halfEvents.filter((event) => event.weekday === "Saturday" && event.date >= "2026-07-04").map((event, index) => {
        const y = 390 + index * 150;
        return `<circle cx="120" cy="${y}" r="37" fill="${index === 4 ? coral : lime}"/>
          ${text(120, y + 9, String(index + 1), 24, { color: ink, weight: 900, anchor: "middle" })}
          ${text(190, y - 8, dateLabel(event.date), 22, { color: muted, spacing: 2 })}
          ${text(190, y + 39, `${event.distance_km.toFixed(2)} KM`, 40, { weight: 900, family: "Arial Black, Arial" })}
          ${text(960, y + 10, `${duration(event.moving_h)}  ·  ${pace(event.pace_sec_km)}/KM`, 28, { color: index === 4 ? coral : lime, weight: 900, anchor: "end" })}`;
      }).join("")}
      <rect x="70" y="1110" width="940" height="78" fill="${panel}"/>
      ${text(105, 1160, "6 HM+ RUNS IN 29 DAYS", 30, { color: coral, weight: 900 })}
      ${text(975, 1160, "152.5 KM TOTAL SERIES", 22, { color: muted, anchor: "end" })}
    `, lime, "4 July — 1 August 2026"),
  },
  {
    file: "06-half-marathon-ledger.png",
    title: "HALF-MARATHON LEDGER",
    caption: "Every half-marathon+ run in the archive, with distance, moving time, pace, heart rate, temperature and relative effort.",
    svg: frame(6, "Complete ledger", ["ALL SEVEN", "IN DETAIL"], `
      ${text(70, 360, "DATE", 16, { color: muted, spacing: 1 })}
      ${text(235, 360, "DISTANCE", 16, { color: muted, spacing: 1 })}
      ${text(410, 360, "TIME", 16, { color: muted, spacing: 1 })}
      ${text(535, 360, "PACE", 16, { color: muted, spacing: 1 })}
      ${text(675, 360, "HR AVG/MAX", 16, { color: muted, spacing: 1 })}
      ${text(835, 360, "TEMP", 16, { color: muted, spacing: 1 })}
      ${text(1010, 360, "EFFORT", 16, { color: muted, spacing: 1, anchor: "end" })}
      ${halfEvents.map((event, index) => {
        const y = 430 + index * 102;
        const rowColor = index % 2 === 0 ? panel : "#0c151a";
        return `<rect x="60" y="${y - 49}" width="960" height="88" fill="${rowColor}"/>
          ${text(78, y, dateLabel(event.date), 21, { weight: 800 })}
          ${text(235, y, event.distance_km.toFixed(2), 25, { color: coral, weight: 900 })}
          ${text(410, y, duration(event.moving_h), 23, { weight: 800 })}
          ${text(535, y, `${pace(event.pace_sec_km)}/K`, 23, { weight: 800 })}
          ${text(675, y, `${event.avg_hr}/${event.max_hr}`, 23, { weight: 800 })}
          ${text(835, y, event.temp_c == null ? "—" : `${event.temp_c}°C`, 23, { weight: 800 })}
          ${text(993, y, event.effort ?? "—", 24, { color: index === halfEvents.length - 1 ? coral : lime, weight: 900, anchor: "end" })}`;
      }).join("")}
      ${text(70, 1178, "OFFICIAL THRESHOLD: 21.0975 KM", 18, { color: muted, spacing: 1 })}
      ${text(1010, 1178, "MOVING-TIME PACE", 18, { color: muted, anchor: "end", spacing: 1 })}
    `, coral),
  },
  {
    file: "07-fastest-half-marathon.png",
    title: "FASTEST HALF-MARATHON",
    caption: `My fastest half-marathon+ pace was ${pace(fastest.pace_sec_km)}/km across ${fastest.distance_km.toFixed(2)} km on 4 July 2026.`,
    svg: frame(7, "Best half-marathon+ pace", ["FASTEST", "OF THE SEVEN"], `
      ${text(70, 520, pace(fastest.pace_sec_km), 190, { weight: 900, family: "Arial Black, Arial", color: lime, spacing: -5 })}
      ${text(650, 520, "/ KM", 42, { color: paper, weight: 900 })}
      ${text(70, 575, `${dateLabel(fastest.date, true)} · ${fastest.distance_km.toFixed(2)} KM`, 28, { color: muted, spacing: 1 })}
      ${metric(70, 675, 290, "Moving time", duration(fastest.moving_h), "h:mm", lime)}
      ${metric(395, 675, 290, "Heart rate", `${fastest.avg_hr}/${fastest.max_hr}`, "avg/max", coral)}
      ${metric(720, 675, 290, "Effort", fastest.effort, "relative", blue)}
      ${text(70, 935, "THE LONGEST HM+ WAS ALSO THE FASTEST", 30, { color: lime, weight: 900 })}
      ${bar(70, 1010, 940, fastest.distance_km, 25, "DISTANCE", `${fastest.distance_km.toFixed(2)} KM`, lime)}
      ${text(70, 1135, `${fastest.temp_c}°C · ${fastest.elevation_m} M UP · ${number.format(fastest.calories)} KCAL`, 25, { color: muted, spacing: 1 })}
    `, lime),
  },
  {
    file: "08-record-days.png",
    title: "RECORD DAYS",
    caption: "A 238.5 km longest ride, a 1,448 m biggest climb and a 514 relative-effort running day.",
    svg: frame(8, "Personal records", ["DAYS THAT", "MOVED THE CEILING"], `
      <rect x="70" y="380" width="940" height="245" rx="8" fill="${lime}"/>
      ${text(105, 430, "LONGEST ACTIVITY", 19, { color: ink, spacing: 2 })}
      ${text(105, 545, `${data.records.longest_distance.value} KM`, 92, { color: ink, weight: 900, family: "Arial Black, Arial" })}
      ${text(970, 575, "05 JUL 2025 · 12.3 H", 23, { color: ink, weight: 800, anchor: "end" })}
      <rect x="70" y="665" width="450" height="360" rx="8" fill="${panel}" stroke="${blue}" stroke-opacity=".45"/>
      ${text(105, 720, "BIGGEST CLIMB", 19, { color: blue, spacing: 2 })}
      ${text(105, 850, number.format(data.records.biggest_climb.value), 100, { weight: 900, family: "Arial Black, Arial" })}
      ${text(105, 905, "METRES UP", 28, { color: blue, weight: 900 })}
      ${text(105, 970, dateLabel(data.records.biggest_climb.date, true), 20, { color: muted })}
      <rect x="560" y="665" width="450" height="360" rx="8" fill="${panel}" stroke="${coral}" stroke-opacity=".45"/>
      ${text(595, 720, "HIGHEST EFFORT", 19, { color: coral, spacing: 2 })}
      ${text(595, 850, number.format(data.records.highest_effort.value), 100, { weight: 900, family: "Arial Black, Arial" })}
      ${text(595, 905, "RELATIVE EFFORT", 28, { color: coral, weight: 900 })}
      ${text(595, 970, dateLabel(data.records.highest_effort.date, true), 20, { color: muted })}
      ${text(70, 1125, "THE HALF-MARATHON SERIES BUILDS ON THIS ENDURANCE BASE.", 22, { color: lime, weight: 900 })}
    `, blue),
  },
  {
    file: "09-heat-tax.png",
    title: "HEAT TAX",
    caption: "Across 49 weather-matched runs, pace above 22°C was about 34 sec/km slower than at 5–15°C. Descriptive, not causal.",
    svg: frame(9, "Running in the conditions", ["THE", "HEAT TAX"], `
      ${text(70, 510, "+34", 190, { weight: 900, family: "Arial Black, Arial", color: coral, spacing: -5 })}
      ${text(560, 510, "SEC / KM", 40, { color: paper, weight: 900 })}
      ${text(70, 565, "HOT ≥22°C VS COOL 5–15°C", 25, { color: muted, spacing: 2 })}
      ${data.weather.run_buckets.map((bucket, index) => bar(70, 690 + index * 105, 820, bucket.pace_min_km ?? 0, 7, bucket.label.toUpperCase(), `${pace((bucket.pace_min_km ?? 0) * 60)}/KM`, index === 3 ? coral : lime)).join("")}
      <rect x="70" y="1115" width="940" height="76" fill="${panel}"/>
      ${text(100, 1164, `WARMEST HM+: ${warmest.temp_c}°C · ${dateLabel(warmest.date)} · EFFORT ${warmest.effort}`, 24, { color: coral, weight: 900 })}
    `, coral, "49 runs with distance ≥3 km and weather observations"),
  },
  {
    file: "10-running-shift.png",
    title: "RUNNING SHIFT",
    caption: "2026 running distance reached 305 km by 2 August — 79% above all of 2025 — with seven half-marathon+ runs driving the change.",
    svg: frame(10, "2026 transition", ["THE VOLUME", "CHANGED SHAPE"], `
      ${text(70, 500, number.format(latestYear.run_km), 190, { weight: 900, family: "Arial Black, Arial", color: coral, spacing: -5 })}
      ${text(540, 500, "RUN KM", 42, { color: paper, weight: 900 })}
      ${text(70, 555, `THROUGH 02 AUG · +${Math.round((latestYear.run_km / priorYear.run_km - 1) * 100)}% VS 2025`, 25, { color: muted, spacing: 1 })}
      ${bar(70, 670, 940, priorYear.run_km, latestYear.run_km, "2025 RUNNING", `${one.format(priorYear.run_km)} KM`, blue)}
      ${bar(70, 800, 940, latestYear.run_km, latestYear.run_km, "2026 RUNNING", `${one.format(latestYear.run_km)} KM`, coral)}
      <rect x="70" y="940" width="940" height="235" rx="8" fill="${coral}"/>
      ${text(105, 1005, "THE SIGNATURE BLOCK", 20, { color: ink, spacing: 2 })}
      ${text(105, 1100, `${hm.count} HM+ · ${one.format(hm.total_distance_km)} KM`, 58, { color: ink, weight: 900, family: "Arial Black, Arial" })}
      ${text(105, 1150, `${hm.saturday_streak} CONSECUTIVE SATURDAYS · ${number.format(hm.total_calories)} KCAL`, 23, { color: ink, weight: 800 })}
    `, coral),
  },
];

for (const card of cards) {
  const pngPath = join(outputDirectory, card.file);
  await sharp(Buffer.from(card.svg))
    .png({ compressionLevel: 9, palette: true, quality: 100 })
    .toFile(pngPath);
}

const readme = [
  "ÁKOS / MOVEMENT LOG — SOCIAL CARDS",
  "",
  "Ready for a Reddit gallery or Instagram carousel. Recommended order:",
  ...cards.map((card, index) => `${index + 1}. ${card.file} — ${card.title}`),
  "",
  "Suggested Reddit title:",
  "I analysed 929 Strava activities — 23,956 km, a 238 km ride, and my 2026 half-marathon era",
  "",
  "Suggested caption:",
  "Four years of Strava data, analysed. The big shift in 2026: seven half-marathon+ runs in 71 days, including five consecutive Saturdays. Swipe for the full ledger, pace, heart rate, temperature, records and training trends. All cards exclude GPS traces and home coordinates.",
  "",
  "CARD CAPTIONS",
  ...cards.flatMap((card, index) => ["", `${index + 1}. ${card.title}`, card.caption]),
].join("\n");

await writeFile(join(outputDirectory, "README.txt"), `${readme}\n`, "utf8");
console.log(`Generated ${cards.length} social cards in ${outputDirectory}`);
