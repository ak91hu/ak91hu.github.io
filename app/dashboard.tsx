"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import activityData from "./activity-data.json";
import routeData from "./route-data.json";
import environmentData from "./environment-data.json";

type Activity = {
  id: string;
  date: string;
  name: string;
  sport: string;
  distance_km: number;
  moving_h: number;
  elevation_m: number;
  avg_hr: number | null;
  effort: number | null;
  temp_c: number | null;
};

type CardKind = "lifetime" | "half-marathon" | "big-day" | "heat";
type CardRatio = "portrait" | "landscape";

const data = activityData;
const routes = routeData;
const environment = environmentData;
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

function formatDate(value: string, includeYear = true) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    ...(includeYear ? { year: "numeric" } : {}),
  }).format(new Date(`${value}T12:00:00`));
}

function formatPace(value: number | null) {
  if (!value) return "—";
  const mins = Math.floor(value);
  const secs = Math.round((value - mins) * 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatPaceSeconds(value: number | null) {
  if (value === null) return "—";
  return `${Math.floor(value / 60)}:${String(Math.round(value % 60)).padStart(2, "0")}`;
}

function formatDuration(value: number) {
  const minutes = Math.round(value * 60);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

function delta(current: number, previous: number) {
  if (!previous) return 0;
  return Math.round(((current - previous) / previous) * 100);
}

function Stat({ label, value, suffix, tone = "lime" }: { label: string; value: string; suffix?: string; tone?: "lime" | "coral" | "paper" }) {
  return (
    <div className={`stat-card stat-${tone}`}>
      <span className="eyebrow">{label}</span>
      <strong>{value}</strong>
      {suffix && <span className="stat-suffix">{suffix}</span>}
    </div>
  );
}

function SectionHeading({ kicker, title, note }: { kicker: string; title: string; note?: string }) {
  return (
    <div className="section-heading">
      <div>
        <span className="eyebrow">{kicker}</span>
        <h2>{title}</h2>
      </div>
      {note && <p>{note}</p>}
    </div>
  );
}

function MiniBars({ values, labels, accent = "lime" }: { values: number[]; labels: string[]; accent?: "lime" | "coral" | "blue" }) {
  const maximum = Math.max(...values, 1);
  return (
    <div className={`mini-bars bars-${accent}`} aria-label="Bar chart">
      {values.map((value, index) => (
        <div className="mini-bar-column" key={`${labels[index]}-${index}`}>
          <div className="bar-track">
            <div className="bar-fill" style={{ height: `${Math.max(2, (value / maximum) * 100)}%` }} />
          </div>
          <span>{labels[index]}</span>
        </div>
      ))}
    </div>
  );
}

function RouteTrace({ path, label }: { path: number[][]; label: string }) {
  const points = path.map(([x, y]) => `${5 + x * 90},${5 + y * 90}`).join(" ");
  return (
    <svg className="route-trace" viewBox="0 0 100 100" role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
      <line x1="5" y1="50" x2="95" y2="50" />
      <line x1="50" y1="5" x2="50" y2="95" />
      <polyline points={points} />
      <circle className="route-start" cx={5 + path[0][0] * 90} cy={5 + path[0][1] * 90} r="2" />
      <circle className="route-finish" cx={5 + path.at(-1)![0] * 90} cy={5 + path.at(-1)![1] * 90} r="2.6" />
    </svg>
  );
}

function drawShareCard(canvas: HTMLCanvasElement, kind: CardKind, ratio: CardRatio) {
  const width = ratio === "portrait" ? 1080 : 1200;
  const height = ratio === "portrait" ? 1350 : 675;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const ink = "#081015";
  const paper = "#f3f0e8";
  const lime = "#b7ff3c";
  const coral = "#ff7044";
  const pad = ratio === "portrait" ? 76 : 62;

  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "rgba(183,255,60,.08)";
  ctx.lineWidth = 2;
  for (let y = -height; y < height * 2; y += 54) {
    ctx.beginPath();
    for (let x = 0; x <= width; x += 24) {
      const yy = y + Math.sin(x / 92 + y / 170) * 18 + x * 0.18;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  ctx.fillStyle = lime;
  ctx.fillRect(pad, pad, ratio === "portrait" ? 150 : 132, 10);
  ctx.fillStyle = paper;
  ctx.font = `700 ${ratio === "portrait" ? 28 : 24}px Arial`;
  ctx.letterSpacing = "4px";
  ctx.fillText("ÁKOS / MOVEMENT LOG", pad, pad + 54);

  const titleY = ratio === "portrait" ? 250 : 195;
  const titleSize = ratio === "portrait" ? 190 : 130;
  ctx.font = `900 ${titleSize}px Impact, Arial Black, Arial`;
  ctx.letterSpacing = "-3px";

  let headline = "23,956";
  let unit = "KM";
  let descriptor = "FOUR YEARS. ONE BODY OF WORK.";
  let foot = "929 ACTIVITIES  /  184,721 M UP  /  1,469 HOURS";
  let accent = lime;

  if (kind === "half-marathon") {
    headline = "7";
    unit = "HM+ RUNS";
    descriptor = "HALF-MARATHON ERA / 71 DAYS";
    foot = "152.5 KM  /  16.7 HOURS  /  FIVE SATURDAYS";
    accent = coral;
  } else if (kind === "big-day") {
    headline = "238.5";
    unit = "KM";
    descriptor = "LONGEST RIDE / 05 JUL 2025";
    foot = "MEGKERÜLVE  /  12.3 HOURS  /  DOOR TO DOOR";
    accent = coral;
  } else if (kind === "heat") {
    headline = "+34";
    unit = "SEC/KM";
    descriptor = "THE HEAT TAX / ABOVE 22°C";
    foot = "49 RUNS ANALYSED  /  6:11 COOL  →  6:45 HOT";
    accent = coral;
  }

  ctx.fillStyle = paper;
  ctx.fillText(headline, pad, titleY + titleSize);
  const headlineWidth = ctx.measureText(headline).width;
  ctx.fillStyle = accent;
  ctx.font = `900 ${ratio === "portrait" ? 54 : 42}px Arial Black, Arial`;
  ctx.letterSpacing = "1px";
  ctx.fillText(unit, Math.min(width - pad - ctx.measureText(unit).width, pad + headlineWidth + 22), titleY + titleSize - 8);

  const ruleY = ratio === "portrait" ? 555 : 365;
  ctx.fillStyle = accent;
  ctx.fillRect(pad, ruleY, width - pad * 2, 6);

  ctx.fillStyle = paper;
  ctx.font = `800 ${ratio === "portrait" ? 42 : 30}px Arial Black, Arial`;
  ctx.letterSpacing = "2px";
  ctx.fillText(descriptor, pad, ruleY + 78);

  const chartTop = ratio === "portrait" ? 745 : 455;
  const chartHeight = ratio === "portrait" ? 345 : 112;
  const points = [0.12, 0.2, 0.24, 0.38, 0.31, 0.48, 0.56, 0.51, 0.68, 0.62, 0.83, 0.96];
  ctx.strokeStyle = accent;
  ctx.lineWidth = ratio === "portrait" ? 16 : 11;
  ctx.lineCap = "square";
  ctx.lineJoin = "bevel";
  ctx.beginPath();
  points.forEach((point, index) => {
    const x = pad + (index / (points.length - 1)) * (width - pad * 2);
    const y = chartTop + chartHeight - point * chartHeight;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.fillStyle = paper;
  ctx.font = `700 ${ratio === "portrait" ? 25 : 20}px Arial`;
  ctx.letterSpacing = "2px";
  ctx.fillText(foot, pad, height - pad - 36);
  ctx.fillStyle = accent;
  ctx.fillRect(pad, height - pad, width - pad * 2, 4);
}

function ShareStudio() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [kind, setKind] = useState<CardKind>("lifetime");
  const [ratio, setRatio] = useState<CardRatio>("portrait");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (canvasRef.current) drawShareCard(canvasRef.current, kind, ratio);
  }, [kind, ratio]);

  const captions: Record<CardKind, string> = {
    lifetime: "23,956 km across 929 activities. Four years of showing up. 🚴‍♂️🏃‍♂️ #endurance #strava",
    "half-marathon": "Seven half-marathon+ runs in 71 days — including five consecutive Saturdays. 152.5 km of long-run work. 🏃‍♂️ #halfmarathon #strava",
    "big-day": "238.5 km, door to door — my longest ride yet. The kind of day that quietly redraws your limits. 🚴‍♂️",
    heat: "My Strava archive says running above 22°C costs me about 34 sec/km versus cool conditions. Heat tax is real. 🥵",
  };

  function download() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `akos-${kind}-${ratio}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  async function copyCaption() {
    await navigator.clipboard.writeText(captions[kind]);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="share-studio">
      <div className="share-controls">
        <div>
          <span className="control-label">Story</span>
          <div className="segmented" role="group" aria-label="Choose card story">
            {(["lifetime", "half-marathon", "big-day", "heat"] as CardKind[]).map((item) => (
              <button key={item} className={kind === item ? "active" : ""} onClick={() => setKind(item)}>
                {item === "lifetime" ? "Lifetime" : item === "half-marathon" ? "Half marathons" : item === "big-day" ? "Big day" : "Heat tax"}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="control-label">Format</span>
          <div className="segmented" role="group" aria-label="Choose card format">
            <button className={ratio === "portrait" ? "active" : ""} onClick={() => setRatio("portrait")}>4:5 Instagram</button>
            <button className={ratio === "landscape" ? "active" : ""} onClick={() => setRatio("landscape")}>16:9 Reddit</button>
          </div>
        </div>
        <div className="share-actions">
          <button className="button-primary" onClick={download}>Download PNG</button>
          <button className="button-secondary" onClick={copyCaption}>{copied ? "Copied" : "Copy caption"}</button>
        </div>
        <p className="caption-preview">{captions[kind]}</p>
      </div>
      <div className={`canvas-shell canvas-${ratio}`}>
        <canvas ref={canvasRef} aria-label="Share card preview" />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const years = data.years.map((year) => String(year.year)).reverse();
  const [year, setYear] = useState("All");
  const [sport, setSport] = useState("All");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    return (data.activities as Activity[]).filter((activity) => {
      const yearMatches = year === "All" || activity.date.startsWith(year);
      const sportMatches = sport === "All" || activity.sport === sport;
      return yearMatches && sportMatches;
    });
  }, [year, sport]);

  const summary = useMemo(() => ({
    activities: filtered.length,
    distance: filtered.reduce((sum, activity) => sum + activity.distance_km, 0),
    moving: filtered.reduce((sum, activity) => sum + activity.moving_h, 0),
    elevation: filtered.reduce((sum, activity) => sum + activity.elevation_m, 0),
  }), [filtered]);

  const visibleActivities = useMemo(() => filtered
    .filter((activity) => `${activity.name} ${activity.sport}`.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 12), [filtered, query]);

  const monthData = useMemo(() => {
    const months = year === "All" ? data.months.slice(-18) : data.months.filter((month) => month.month.startsWith(year));
    return months;
  }, [year]);

  const current = data.recent_12_months;
  const previous = data.previous_12_months;
  const hot = data.weather.run_buckets.find((bucket) => bucket.label.startsWith("Hot"));
  const cool = data.weather.run_buckets.find((bucket) => bucket.label.startsWith("Cool"));
  const heatCost = hot?.pace_min_km && cool?.pace_min_km ? Math.round((hot.pace_min_km - cool.pace_min_km) * 60) : 0;
  const halfMarathons = data.half_marathons;
  const staticCards = [
    ["01-archive-summary.png", "Archive summary"],
    ["02-year-by-year.png", "Year-by-year distance"],
    ["03-discipline-mix.png", "Discipline mix"],
    ["04-running-transition.png", "Running transition"],
    ["05-half-marathon-summary.png", "Half-marathon summary"],
    ["06-half-marathon-routes.png", "Half-marathon route atlas"],
    ["07-half-marathon-ledger.png", "Half-marathon ledger"],
    ["08-five-saturday-block.png", "Five-Saturday block"],
    ["09-fastest-half-marathon.png", "Fastest half marathon"],
    ["10-pace-heart-rate.png", "Pace and heart rate"],
    ["11-half-marathon-conditions.png", "Half-marathon conditions"],
    ["12-top-effort-routes.png", "Top effort routes"],
    ["13-highest-effort.png", "Highest-effort activity"],
    ["14-longest-ride.png", "Longest ride"],
    ["15-biggest-climb.png", "Biggest climbing day"],
    ["16-most-repeated-route.png", "Most-repeated route"],
    ["17-second-repeated-route.png", "Repeated route #2"],
    ["18-third-repeated-route.png", "Repeated route #3"],
    ["19-temperature-response.png", "Running in the heat"],
    ["20-environmental-context.png", "Environmental context"],
  ];

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Movement Log home"><span>Á</span> MOVEMENT LOG</a>
        <nav aria-label="Dashboard sections">
          <a href="#half-marathons">Half marathons</a>
          <a href="#routes">Routes</a>
          <a href="#progress">Progress</a>
          <a href="#conditions">Conditions</a>
          <a href="#activities">Activities</a>
          <a href="#share">Share</a>
        </nav>
        <span className="range-pill">2022—2026</span>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <span className="eyebrow">7 half-marathon-distance runs · 912 routes decoded</span>
          <h1>Four years<br />in motion.</h1>
          <p className="hero-deck">An evidence-led report on Ákos’s cycling, running and hiking performance—with route patterns, weather, air-quality and traffic context.</p>
          <div className="hero-proof">
            <span><i /> 929 activities verified</span>
            <span>Half-marathon era · May—Aug 2026</span>
          </div>
        </div>
        <div className="hero-number">
          <span className="eyebrow">Total distance</span>
          <strong>23,956</strong>
          <span className="hero-unit">kilometres</span>
          <div className="hero-line" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>
        </div>
      </section>

      <section className="filter-ribbon" aria-label="Dashboard filters">
        <div>
          <label htmlFor="year-filter">Period</label>
          <select id="year-filter" value={year} onChange={(event) => setYear(event.target.value)}>
            <option>All</option>
            {years.map((item) => <option key={item}>{item}</option>)}
          </select>
        </div>
        <div className="sport-filter">
          <span>Activity</span>
          <div className="segmented">
            {["All", "Ride", "Run", "Walk / Hike"].map((item) => (
              <button key={item} className={sport === item ? "active" : ""} onClick={() => setSport(item)}>{item}</button>
            ))}
          </div>
        </div>
        <div className="filter-summary">Showing <strong>{summary.activities}</strong> activities</div>
      </section>

      <section className="stat-grid" aria-label="Selected totals">
        <Stat label="Distance" value={number.format(summary.distance)} suffix="km" />
        <Stat label="Moving time" value={number.format(summary.moving)} suffix="hours" tone="paper" />
        <Stat label="Elevation" value={number.format(summary.elevation)} suffix="metres" tone="coral" />
        <Stat label="Sessions" value={number.format(summary.activities)} suffix="logged" tone="paper" />
      </section>

      <section className="narrative-strip">
        <span className="strip-index">01</span>
        <p><strong>2026 became the half-marathon era.</strong> Seven runs reached at least <em>21.0975 km</em>, including five consecutive Saturdays and a 18–19 July double.</p>
        <span className="strip-marker">7 HM+ · 152.5 KM</span>
      </section>

      <section className="section half-section" id="half-marathons">
        <SectionHeading kicker="2026 breakthrough" title="Seven half-marathons. One unmistakable block." note="Official threshold: runs of at least 21.0975 km. Metrics use Strava moving time." />
        <div className="half-feature">
          <article className="half-score">
            <span className="eyebrow">Half-marathon+ runs</span>
            <strong>{halfMarathons.count}</strong>
            <h3>{oneDecimal.format(halfMarathons.total_distance_km)} km in 71 days</h3>
            <p>{oneDecimal.format(halfMarathons.total_moving_h)} moving hours · {number.format(halfMarathons.total_calories)} kcal · {halfMarathons.saturday_streak} consecutive Saturdays</p>
            <div className="half-callout"><span>Fastest HM+ pace</span><b>{formatPaceSeconds(halfMarathons.fastest.pace_sec_km)}/km</b><small>{halfMarathons.fastest.distance_km.toFixed(2)} km · {formatDate(halfMarathons.fastest.date)}</small></div>
          </article>
          <article className="half-ledger">
            <div className="half-row half-head"><span>Date</span><span>KM</span><span>Time</span><span>Pace</span><span>HR</span><span>Temp</span><span>Effort</span></div>
            {halfMarathons.events.map((event) => (
              <div className="half-row" key={event.id}>
                <strong>{formatDate(event.date, false)}</strong>
                <b>{event.distance_km.toFixed(2)}</b>
                <span>{formatDuration(event.moving_h)}</span>
                <span>{formatPaceSeconds(event.pace_sec_km)}</span>
                <span>{event.avg_hr}/{event.max_hr}</span>
                <span>{event.temp_c}°</span>
                <em>{event.effort}</em>
              </div>
            ))}
          </article>
        </div>
      </section>

      <section className="section route-section" id="routes">
        <SectionHeading kicker="Route analysis" title="Recorded shapes, compared consistently." note={`${routes.coverage.routes_parsed} of ${routes.coverage.activity_files} activity files decoded from GPX, TCX and FIT. Routes are normalized to equal canvases.`} />
        <div className="route-overview">
          <article className="route-atlas-panel">
            <div className="panel-head"><h3>Half-marathon route atlas</h3><span>7 RECORDED TRACKS</span></div>
            <div className="half-route-grid">
              {routes.half_marathons.map((route) => (
                <div className="route-tile" key={route.id}>
                  <RouteTrace path={route.path} label={`Half-marathon route from ${formatDate(route.date)}`} />
                  <strong>{formatDate(route.date, false)}</strong>
                  <span>{oneDecimal.format(route.distance_km)} km · {formatPaceSeconds(route.pace_sec_km)}/km</span>
                </div>
              ))}
            </div>
          </article>
          <article className="favorite-routes-panel">
            <div className="panel-head"><h3>Favourites by repeat count</h3><span>SHAPE CLUSTERS</span></div>
            <div className="favorite-route-grid">
              {routes.favorite_routes.slice(0, 3).map((route) => (
                <div className="favorite-route" key={route.rank}>
                  <RouteTrace path={route.path} label={`${route.label}, repeated ${route.repeat_count} times`} />
                  <div><span>#{route.rank}</span><strong>{route.label}</strong><p>{route.repeat_count} matched activities · {oneDecimal.format(route.total_distance_km)} km total</p></div>
                </div>
              ))}
            </div>
            <p className="method-note">A favourite is defined here by observed repeat frequency: same sport, similar distance, nearby start/end area and similar track shape.</p>
          </article>
        </div>
      </section>

      <section className="section" id="progress">
        <SectionHeading kicker="Performance arc" title="Volume changed. The engine adapted." note="Distance by year and discipline. 2026 is year-to-date through 2 August." />
        <div className="panel-grid progress-grid">
          <article className="panel year-panel">
            <div className="panel-head"><h3>Annual distance mix</h3><span>KM</span></div>
            <div className="year-stack-chart">
              {data.years.map((item) => {
                const max = Math.max(...data.years.map((candidate) => candidate.distance_km));
                const totalWidth = (item.distance_km / max) * 100;
                return (
                  <div className="year-row" key={item.year}>
                    <span>{item.year}</span>
                    <div className="year-track" title={`${oneDecimal.format(item.distance_km)} km`}>
                      <div className="year-total" style={{ width: `${totalWidth}%` }}>
                        <i className="ride" style={{ width: `${(item.ride_km / item.distance_km) * 100}%` }} />
                        <i className="run" style={{ width: `${(item.run_km / item.distance_km) * 100}%` }} />
                        <i className="walk" style={{ width: `${(item.walk_km / item.distance_km) * 100}%` }} />
                      </div>
                    </div>
                    <strong>{number.format(item.distance_km)}</strong>
                  </div>
                );
              })}
            </div>
            <div className="legend"><span><i className="ride" />Ride</span><span><i className="run" />Run</span><span><i className="walk" />Walk / hike</span></div>
          </article>
          <article className="panel comparison-panel">
            <div className="panel-head"><h3>Last 12 months</h3><span>VS PRIOR 12</span></div>
            <strong className="comparison-value">{number.format(current.distance_km)} <small>km</small></strong>
            <div className="delta negative">{delta(current.distance_km, previous.distance_km)}%</div>
            <p>The headline distance is down because cycling volume fell. You still logged <strong>{current.active_days} active days</strong> and shifted the stimulus toward running.</p>
            <div className="compare-rows">
              <div><span>Activities</span><b>{current.activities}</b><small>{delta(current.activities, previous.activities)}%</small></div>
              <div><span>Moving time</span><b>{number.format(current.moving_h)}h</b><small>{delta(current.moving_h, previous.moving_h)}%</small></div>
              <div><span>Elevation</span><b>{number.format(current.elevation_m)}m</b><small>{delta(current.elevation_m, previous.elevation_m)}%</small></div>
            </div>
          </article>
          <article className="panel monthly-panel">
            <div className="panel-head"><h3>Monthly rhythm</h3><span>{year === "All" ? "LAST 18 MONTHS" : year}</span></div>
            <MiniBars values={monthData.map((month) => month.distance_km)} labels={monthData.map((month) => month.month.slice(5))} />
          </article>
        </div>
      </section>

      <section className="section records-section">
        <SectionHeading kicker="Personal records" title="The days that moved the ceiling." />
        <div className="record-grid">
          <article className="record-card feature-record">
            <span className="record-no">R–01</span>
            <span className="eyebrow">Longest activity</span>
            <strong>{data.records.longest_distance.value}</strong><small>km</small>
            <h3>{data.records.longest_distance.name}</h3>
            <p>{formatDate(data.records.longest_distance.date)} · {data.records.longest_time.value} hours moving</p>
          </article>
          <article className="record-card">
            <span className="record-no">R–02</span>
            <span className="eyebrow">Biggest climb</span>
            <strong>{number.format(data.records.biggest_climb.value ?? 0)}</strong><small>m up</small>
            <h3>{data.records.biggest_climb.name}</h3>
            <p>{formatDate(data.records.biggest_climb.date)} · Walk / hike</p>
          </article>
          <article className="record-card coral-card">
            <span className="record-no">R–03</span>
            <span className="eyebrow">Highest relative effort</span>
            <strong>{number.format(data.records.highest_effort.value ?? 0)}</strong><small>effort</small>
            <h3>{data.records.highest_effort.name}</h3>
            <p>{formatDate(data.records.highest_effort.date)} · Run</p>
          </article>
        </div>
      </section>

      <section className="section conditions-section" id="conditions">
        <SectionHeading kicker="Conditions lab" title="The environment leaves fingerprints." note={`Weather observations were present for ${data.coverage.weather_observations} of ${data.totals.activities} activities.`} />
        <div className="conditions-grid">
          <article className="insight-card heat-card">
            <div className="insight-top"><span className="eyebrow">Running · temperature</span><span className="confidence">49 runs</span></div>
            <strong>+{heatCost}<small> sec/km</small></strong>
            <h3>The heat tax</h3>
            <p>Runs above 22°C averaged <b>{formatPace(hot?.pace_min_km ?? null)}/km</b>, versus <b>{formatPace(cool?.pace_min_km ?? null)}/km</b> at 5–15°C.</p>
            <div className="weather-bars">
              {data.weather.run_buckets.map((bucket) => (
                <div key={bucket.label}><span>{bucket.label.split(" · ")[0]}</span><i><b style={{ width: `${((bucket.pace_min_km ?? 0) / 7) * 100}%` }} /></i><strong>{formatPace(bucket.pace_min_km)}</strong></div>
              ))}
            </div>
            <p className="method-note">Moderate descriptive link: r = {data.weather.temperature_pace_correlation}. Route, workout type and fatigue are not controlled.</p>
          </article>
          <article className="insight-card traffic-card">
            <div className="insight-top"><span className="eyebrow">Start time · traffic proxy</span><span className="confidence">Weekday rides</span></div>
            <strong>{data.context.early_start_distance_share_pct}<small>%</small></strong>
            <h3>Early starts are your edge</h3>
            <p>Almost half of all logged distance began from 04:00–08:59. On weekdays, pre-dawn rides averaged <b>20.4 km/h</b> versus <b>16.8 km/h</b> in the later AM window.</p>
            <div className="window-grid">
              {data.context.weekday_ride_windows.map((window) => <div key={window.label}><span>{window.label}</span><b>{window.avg_speed_kmh ?? "—"}</b><small>km/h</small></div>)}
            </div>
            <p className="method-note">Start-time comparison only; routes, stops and workout intent may explain part of the gap.</p>
          </article>
          <article className="context-card air-card">
            <span className="eyebrow">Weather + air · activity windows</span>
            <div className="air-values"><div><strong>{environment.coverage.api_weather_activities}</strong><span>WEATHER</span></div><div><strong>{environment.coverage.api_air_quality_activities}</strong><span>AIR</span></div></div>
            <h3>Route/time API matches</h3>
            <p>Selected long runs are matched to hourly Open-Meteo weather and CAMS European air-quality grids during deployment. Modelled context is not a body-worn exposure measurement.</p>
            <a href={environment.sources.air_quality} target="_blank" rel="noreferrer">Open-Meteo / CAMS method ↗</a>
          </article>
          <article className="context-card city-card">
            <span className="eyebrow">Traffic · regional benchmark</span>
            <strong>{data.context.traffic_benchmark.congestion_pct}<small>%</small></strong>
            <h3>Budapest in 2025</h3>
            <p>Drivers lost an estimated <b>{data.context.traffic_benchmark.rush_hours_lost} hours</b> at rush hour. Your activity archive skews toward earlier starts, but this city benchmark is not route-matched.</p>
            <a href={data.context.traffic_benchmark.source} target="_blank" rel="noreferrer">TomTom methodology ↗</a>
          </article>
        </div>
      </section>

      <section className="section weekly-section">
        <SectionHeading kicker="Current load" title="Thirteen weeks, at a glance." note="The final bar is a partial week ending with the latest archive activity." />
        <article className="panel weekly-panel">
          <MiniBars values={data.weekly.map((week) => week.distance_km)} labels={data.weekly.map((week) => formatDate(week.week, false).replace(" ", "\n"))} accent="blue" />
          <div className="weekly-footer"><span>Latest week</span><strong>{data.weekly.at(-1)?.distance_km} km</strong><span>{data.weekly.at(-1)?.activities} activities</span></div>
        </article>
      </section>

      <section className="section activities-section" id="activities">
        <SectionHeading kicker="Activity log" title="Every session, searchable." note="Activity rows show performance metrics; the route section publishes normalized recorded shapes without latitude or longitude." />
        <div className="activity-tools">
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search activity name or sport…" aria-label="Search activities" />
          <span>Latest 12 matches</span>
        </div>
        <div className="activity-table" role="table" aria-label="Filtered activities">
          <div className="activity-row activity-header" role="row"><span>Date</span><span>Activity</span><span>Sport</span><span>Distance</span><span>Elevation</span><span>Conditions</span></div>
          {visibleActivities.map((activity) => (
            <div className="activity-row" role="row" key={activity.id}>
              <span>{formatDate(activity.date)}</span>
              <strong>{activity.name}</strong>
              <span><i className={`sport-dot ${activity.sport.toLowerCase().replace(" / ", "-")}`} />{activity.sport}</span>
              <b>{oneDecimal.format(activity.distance_km)} km</b>
              <span>{number.format(activity.elevation_m)} m</span>
              <span>{activity.temp_c === null ? "—" : `${activity.temp_c}°C`}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section share-section" id="share">
        <SectionHeading kicker="Downloadable report" title="Twenty performance cards." note="Each card is a 1080×1350 PNG with a fixed title zone, source-aware notes and data checked against the archive." />
        <div className="static-card-grid">
          {staticCards.map(([file, title], index) => (
            <article className="static-card" key={file}>
              <img src={`./cards/${file}`} alt={`${title} performance card`} loading={index < 2 ? "eager" : "lazy"} />
              <div><span>{String(index + 1).padStart(2, "0")}</span><strong>{title}</strong><a href={`./cards/${file}`} download>Download PNG ↓</a></div>
            </article>
          ))}
        </div>
      </section>

      <section className="section methodology-section">
        <div>
          <span className="eyebrow">Read this right</span>
          <h2>Method, scope & privacy</h2>
        </div>
        <div className="method-copy">
          <p>Analysis covers 929 Strava activities from 19 Mar 2022 to 2 Aug 2026. Distances, moving time, elevation, heart rate, effort and 635 weather observations come from the supplied export.</p>
          <p>Weather and start-time relationships are descriptive, not causal. Selected activities are matched during deployment to hourly Open-Meteo weather and CAMS European air-quality grids using a coarse activity-area centroid. Route drawings preserve recorded geometry but are normalized; no latitude, longitude, email address or home coordinate is published.</p>
          <div className="source-links">
            <a href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noreferrer">CAMS / Open-Meteo coverage ↗</a>
            <a href="https://www.tatabanya.hu/aktualis-levegominosegi-adatok" target="_blank" rel="noreferrer">Tatabánya air monitor ↗</a>
            <a href="https://www.tomtom.com/traffic-index/city/budapest/" target="_blank" rel="noreferrer">TomTom Traffic Index ↗</a>
          </div>
        </div>
      </section>

      <footer>
        <div className="brand"><span>Á</span> MOVEMENT LOG</div>
        <p>Built from Ákos’s Strava archive · Route shapes normalized · Updated August 2026</p>
        <a href="#top">Back to top ↑</a>
      </footer>
    </main>
  );
}
