import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const offline = process.argv.includes("--offline");
const strict = process.argv.includes("--strict");
const data = JSON.parse(await readFile(resolve("app", "activity-data.json"), "utf8"));
const queries = JSON.parse(await readFile(resolve("app", "environment-queries.json"), "utf8"));
const activityById = new Map(data.activities.map((activity) => [String(activity.id), activity]));
const outputPath = resolve("app", "environment-data.json");

const mean = (values) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const rounded = (value, digits = 1) => value == null ? null : Number(value.toFixed(digits));
const numeric = (values) => values.filter((value) => Number.isFinite(value));

function windowValues(hourly, field, startHour, durationHours) {
  const values = hourly?.[field] || [];
  const times = hourly?.time || [];
  const endHour = startHour + Math.max(1, durationHours);
  return numeric(values.filter((_, index) => {
    const hour = Number(times[index]?.slice(11, 13));
    return Number.isFinite(hour) && hour >= startHour && hour < Math.ceil(endHour);
  }));
}

function fallbackWeather(activity) {
  return {
    source: "Strava export activity metadata",
    temperature_mean_c: activity.temp_c == null ? null : activity.temp_c,
    apparent_temperature_mean_c: null,
    humidity_mean_pct: activity.humidity_pct == null ? null : activity.humidity_pct,
    precipitation_mm: null,
    wind_speed_mean_kmh: activity.wind_mps == null ? null : rounded(activity.wind_mps * 3.6),
    wind_gust_max_kmh: null,
    condition: activity.condition || null,
  };
}

async function fetchJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.json();
}

async function enrich(query) {
  const activity = activityById.get(String(query.id));
  if (!activity) throw new Error(`Unknown activity ${query.id}`);
  const durationHours = activity.moving_h;
  const common = new URLSearchParams({
    latitude: String(query.area_grid[0]),
    longitude: String(query.area_grid[1]),
    start_date: query.date,
    end_date: query.date,
    timezone: "Europe/Budapest",
  });
  const weatherParameters = new URLSearchParams(common);
  weatherParameters.set("hourly", "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,wind_speed_10m,wind_gusts_10m,weather_code");
  const airParameters = new URLSearchParams(common);
  airParameters.set("hourly", "pm10,pm2_5,nitrogen_dioxide,ozone,european_aqi");

  const base = {
    id: activity.id,
    date: activity.date,
    name: activity.name,
    sport: activity.sport,
    distance_km: activity.distance_km,
    moving_h: activity.moving_h,
    pace_sec_km: activity.pace_sec_km,
    effort: activity.effort,
    query_area_precision: "activity area rounded to a 0.1-degree grid",
  };

  if (offline) {
    return { ...base, weather: fallbackWeather(activity), air_quality: null, api_status: "offline fallback" };
  }

  let weather = fallbackWeather(activity);
  let airQuality = null;
  const errors = [];
  try {
    const response = await fetchJson(`https://archive-api.open-meteo.com/v1/archive?${weatherParameters}`);
    const temperatures = windowValues(response.hourly, "temperature_2m", query.start_hour, durationHours);
    const apparent = windowValues(response.hourly, "apparent_temperature", query.start_hour, durationHours);
    const humidity = windowValues(response.hourly, "relative_humidity_2m", query.start_hour, durationHours);
    const precipitation = windowValues(response.hourly, "precipitation", query.start_hour, durationHours);
    const wind = windowValues(response.hourly, "wind_speed_10m", query.start_hour, durationHours);
    const gusts = windowValues(response.hourly, "wind_gusts_10m", query.start_hour, durationHours);
    weather = {
      source: "Open-Meteo Historical Weather API",
      temperature_mean_c: rounded(mean(temperatures)),
      temperature_min_c: temperatures.length ? rounded(Math.min(...temperatures)) : null,
      temperature_max_c: temperatures.length ? rounded(Math.max(...temperatures)) : null,
      apparent_temperature_mean_c: rounded(mean(apparent)),
      humidity_mean_pct: rounded(mean(humidity), 0),
      precipitation_mm: rounded(precipitation.reduce((sum, value) => sum + value, 0)),
      wind_speed_mean_kmh: rounded(mean(wind)),
      wind_gust_max_kmh: gusts.length ? rounded(Math.max(...gusts)) : null,
      condition: activity.condition || null,
    };
  } catch (error) {
    errors.push(`weather: ${error.message}`);
  }

  try {
    const response = await fetchJson(`https://air-quality-api.open-meteo.com/v1/air-quality?${airParameters}`);
    const aqi = windowValues(response.hourly, "european_aqi", query.start_hour, durationHours);
    const pm25 = windowValues(response.hourly, "pm2_5", query.start_hour, durationHours);
    const pm10 = windowValues(response.hourly, "pm10", query.start_hour, durationHours);
    const no2 = windowValues(response.hourly, "nitrogen_dioxide", query.start_hour, durationHours);
    const ozone = windowValues(response.hourly, "ozone", query.start_hour, durationHours);
    airQuality = {
      source: "Open-Meteo Air Quality API / CAMS European model",
      european_aqi_mean: rounded(mean(aqi), 0),
      european_aqi_max: aqi.length ? rounded(Math.max(...aqi), 0) : null,
      pm2_5_mean_ug_m3: rounded(mean(pm25)),
      pm10_mean_ug_m3: rounded(mean(pm10)),
      nitrogen_dioxide_mean_ug_m3: rounded(mean(no2)),
      ozone_mean_ug_m3: rounded(mean(ozone)),
    };
  } catch (error) {
    errors.push(`air: ${error.message}`);
  }

  if (strict && errors.length) throw new Error(`${activity.id}: ${errors.join("; ")}`);
  return { ...base, weather, air_quality: airQuality, api_status: errors.length ? errors.join("; ") : "complete" };
}

const activities = await Promise.all(queries.map(enrich));
const apiWeatherCount = activities.filter((activity) => activity.weather.source.startsWith("Open-Meteo")).length;
const airCount = activities.filter((activity) => activity.air_quality).length;
const halfIds = new Set(data.half_marathons.events.map((event) => String(event.id)));
const halfConditions = activities.filter((activity) => halfIds.has(String(activity.id)));
const aqiValues = halfConditions.flatMap((activity) => activity.air_quality?.european_aqi_mean == null ? [] : [activity.air_quality.european_aqi_mean]);
const temperatureValues = halfConditions.flatMap((activity) => activity.weather.temperature_mean_c == null ? [] : [activity.weather.temperature_mean_c]);

const output = {
  generated_at: new Date().toISOString(),
  methodology: {
    spatial_match: "Each selected activity is matched to a 0.1-degree rounded activity-area grid, appropriate to the 9–11 km source grids.",
    temporal_match: "Hourly values are averaged over the activity's local start-to-finish window; precipitation is summed and gust/AQI peaks are retained.",
    limitation: "Modelled historical conditions are context, not on-body or roadside sensor measurements. Historical traffic was not inferred without a reliable licensed source.",
  },
  sources: {
    weather: "https://open-meteo.com/en/docs/historical-weather-api",
    air_quality: "https://open-meteo.com/en/docs/air-quality-api",
    air_model: "CAMS European air-quality model via Open-Meteo",
  },
  coverage: {
    selected_activities: activities.length,
    api_weather_activities: apiWeatherCount,
    api_air_quality_activities: airCount,
    archive_weather_observations: data.coverage.weather_observations,
  },
  half_marathon_summary: {
    events: halfConditions.length,
    temperature_range_c: temperatureValues.length ? [rounded(Math.min(...temperatureValues)), rounded(Math.max(...temperatureValues))] : null,
    european_aqi_range: aqiValues.length ? [Math.min(...aqiValues), Math.max(...aqiValues)] : null,
  },
  activities,
};

await writeFile(outputPath, `${JSON.stringify(output, null, 2)}\n`, "utf8");
console.log(`Environment data: ${apiWeatherCount}/${activities.length} API weather, ${airCount}/${activities.length} API air-quality matches.`);
