from __future__ import annotations

import csv
import io
import json
import math
import statistics
import sys
import zipfile
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from pathlib import Path


OUTPUT = Path(__file__).resolve().parents[1] / "app" / "activity-data.json"


def as_float(value: str | None) -> float | None:
    if value is None:
        return None
    value = value.strip()
    if not value:
        return None
    try:
        result = float(value)
    except ValueError:
        return None
    return result if math.isfinite(result) else None


def pearson(xs: list[float], ys: list[float]) -> float | None:
    if len(xs) < 8 or len(xs) != len(ys):
        return None
    mx, my = statistics.fmean(xs), statistics.fmean(ys)
    numerator = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    dx = math.sqrt(sum((x - mx) ** 2 for x in xs))
    dy = math.sqrt(sum((y - my) ** 2 for y in ys))
    return numerator / (dx * dy) if dx and dy else None


def round_or_none(value: float | None, digits: int = 1):
    return round(value, digits) if value is not None else None


def date_key(dt: datetime) -> str:
    return dt.date().isoformat()


def sport_group(activity_type: str) -> str:
    lower = activity_type.lower()
    if "run" in lower:
        return "Run"
    if "ride" in lower or "bike" in lower or "cycling" in lower:
        return "Ride"
    if "walk" in lower or "hike" in lower:
        return "Walk / Hike"
    if "swim" in lower:
        return "Swim"
    return "Other"


def get_value(row: list[str], indexes: dict[str, list[int]], name: str, prefer_last=True):
    positions = indexes.get(name, [])
    if prefer_last:
        positions = list(reversed(positions))
    for position in positions:
        if position < len(row) and row[position].strip():
            return row[position].strip()
    return ""


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python scripts/analyze_archive.py <strava-export.zip>")
    archive = Path(sys.argv[1]).expanduser().resolve()
    if not archive.is_file():
        raise SystemExit(f"Archive not found: {archive}")

    with zipfile.ZipFile(archive) as export_zip:
        raw = export_zip.read("activities.csv").decode("utf-8-sig", errors="replace")

    rows = csv.reader(io.StringIO(raw))
    header = next(rows)
    indexes: dict[str, list[int]] = defaultdict(list)
    for index, name in enumerate(header):
        indexes[name].append(index)

    activities: list[dict] = []
    for row in rows:
        if not row or not row[0].strip():
            continue
        try:
            dt = datetime.strptime(row[1].strip(), "%b %d, %Y, %I:%M:%S %p")
        except (ValueError, IndexError):
            continue

        distance_m = as_float(get_value(row, indexes, "Distance")) or 0.0
        moving_s = as_float(get_value(row, indexes, "Moving Time"))
        elapsed_s = as_float(get_value(row, indexes, "Elapsed Time")) or 0.0
        if not moving_s:
            moving_s = elapsed_s
        activity_type = get_value(row, indexes, "Activity Type", prefer_last=False)
        weather_temp = as_float(get_value(row, indexes, "Weather Temperature"))
        humidity_raw = as_float(get_value(row, indexes, "Humidity"))
        humidity = humidity_raw * 100 if humidity_raw is not None and humidity_raw <= 1 else humidity_raw

        activities.append(
            {
                "id": row[0].strip(),
                "date": dt,
                "name": get_value(row, indexes, "Activity Name", prefer_last=False) or activity_type,
                "type": activity_type,
                "sport": sport_group(activity_type),
                "distance_km": distance_m / 1000,
                "moving_h": moving_s / 3600,
                "elapsed_h": elapsed_s / 3600,
                "elevation_m": as_float(get_value(row, indexes, "Elevation Gain")) or 0.0,
                "calories": as_float(get_value(row, indexes, "Calories")) or 0.0,
                "avg_hr": as_float(get_value(row, indexes, "Average Heart Rate")),
                "max_hr": as_float(get_value(row, indexes, "Max Heart Rate")),
                "effort": as_float(get_value(row, indexes, "Relative Effort")),
                "training_load": as_float(get_value(row, indexes, "Training Load")),
                "temp_c": weather_temp,
                "humidity_pct": humidity,
                "wind_mps": as_float(get_value(row, indexes, "Wind Speed")),
                "precip_mm_h": as_float(get_value(row, indexes, "Precipitation Intensity")),
                "condition": get_value(row, indexes, "Weather Condition"),
                "commute": get_value(row, indexes, "Commute").lower() == "true",
            }
        )

    activities.sort(key=lambda item: item["date"])
    if not activities:
        raise RuntimeError("No activities found in archive")

    by_sport: dict[str, dict] = defaultdict(lambda: {"activities": 0, "distance_km": 0.0, "moving_h": 0.0, "elevation_m": 0.0, "calories": 0.0})
    by_year: dict[int, dict] = defaultdict(lambda: {"activities": 0, "distance_km": 0.0, "moving_h": 0.0, "elevation_m": 0.0, "run_km": 0.0, "ride_km": 0.0, "walk_km": 0.0})
    by_month: dict[str, dict] = defaultdict(lambda: {"activities": 0, "distance_km": 0.0, "moving_h": 0.0, "elevation_m": 0.0})
    by_weekday = [{"activities": 0, "distance_km": 0.0} for _ in range(7)]
    by_hour = [{"activities": 0, "distance_km": 0.0} for _ in range(24)]
    activity_days: set[str] = set()

    for item in activities:
        for bucket in (by_sport[item["sport"]], by_year[item["date"].year], by_month[item["date"].strftime("%Y-%m")]):
            bucket["activities"] += 1
            bucket["distance_km"] += item["distance_km"]
            bucket["moving_h"] += item["moving_h"]
            bucket["elevation_m"] += item["elevation_m"]
        by_sport[item["sport"]]["calories"] += item["calories"]
        year_bucket = by_year[item["date"].year]
        if item["sport"] == "Run":
            year_bucket["run_km"] += item["distance_km"]
        elif item["sport"] == "Ride":
            year_bucket["ride_km"] += item["distance_km"]
        elif item["sport"] == "Walk / Hike":
            year_bucket["walk_km"] += item["distance_km"]
        weekday = by_weekday[item["date"].weekday()]
        weekday["activities"] += 1
        weekday["distance_km"] += item["distance_km"]
        hour = by_hour[item["date"].hour]
        hour["activities"] += 1
        hour["distance_km"] += item["distance_km"]
        activity_days.add(date_key(item["date"]))

    sorted_days = sorted(datetime.fromisoformat(day).date() for day in activity_days)
    longest_streak = current_streak = 1
    for previous, current in zip(sorted_days, sorted_days[1:]):
        if current - previous == timedelta(days=1):
            current_streak += 1
            longest_streak = max(longest_streak, current_streak)
        else:
            current_streak = 1

    latest = activities[-1]["date"]
    recent_start = latest - timedelta(days=364)
    prior_start = latest - timedelta(days=729)

    def period_summary(start: datetime, end: datetime) -> dict:
        subset = [a for a in activities if start <= a["date"] <= end]
        return {
            "activities": len(subset),
            "distance_km": round(sum(a["distance_km"] for a in subset), 1),
            "moving_h": round(sum(a["moving_h"] for a in subset), 1),
            "elevation_m": round(sum(a["elevation_m"] for a in subset)),
            "active_days": len({date_key(a["date"]) for a in subset}),
        }

    records = {}
    record_specs = {
        "longest_distance": (lambda a: a["distance_km"], "distance_km"),
        "biggest_climb": (lambda a: a["elevation_m"], "elevation_m"),
        "longest_time": (lambda a: a["moving_h"], "moving_h"),
        "highest_effort": (lambda a: a["effort"] or -1, "effort"),
    }
    for key, (score, metric) in record_specs.items():
        winner = max(activities, key=score)
        records[key] = {
            "id": winner["id"],
            "name": winner["name"],
            "date": winner["date"].date().isoformat(),
            "sport": winner["sport"],
            "value": round_or_none(winner[metric], 1),
        }

    weather_buckets = [
        {"label": "Cold · <5°C", "min": -99, "max": 5},
        {"label": "Cool · 5–15°C", "min": 5, "max": 15},
        {"label": "Mild · 15–22°C", "min": 15, "max": 22},
        {"label": "Hot · 22°C+", "min": 22, "max": 99},
    ]
    weather_run = []
    for bucket in weather_buckets:
        subset = [
            a for a in activities
            if a["sport"] == "Run" and a["distance_km"] >= 3 and a["temp_c"] is not None
            and bucket["min"] <= a["temp_c"] < bucket["max"]
        ]
        total_distance = sum(a["distance_km"] for a in subset)
        total_minutes = sum(a["moving_h"] * 60 for a in subset)
        weather_run.append(
            {
                "label": bucket["label"],
                "activities": len(subset),
                "distance_km": round(total_distance, 1),
                "pace_min_km": round(total_minutes / total_distance, 2) if total_distance else None,
                "avg_hr": round(statistics.fmean(a["avg_hr"] for a in subset if a["avg_hr"] is not None), 1)
                if any(a["avg_hr"] is not None for a in subset) else None,
            }
        )

    run_weather = [a for a in activities if a["sport"] == "Run" and a["distance_km"] >= 3 and a["temp_c"] is not None and a["moving_h"] > 0]
    run_paces = [a["moving_h"] * 60 / a["distance_km"] for a in run_weather]
    temp_values = [a["temp_c"] for a in run_weather]
    humidity_pairs = [(a["humidity_pct"], a["moving_h"] * 60 / a["distance_km"]) for a in run_weather if a["humidity_pct"] is not None]
    wind_pairs = [(a["wind_mps"], a["moving_h"] * 60 / a["distance_km"]) for a in run_weather if a["wind_mps"] is not None]

    traffic_windows = [
        ("Pre-dawn", 2, 6),
        ("AM window", 6, 10),
        ("Midday", 10, 14),
        ("PM window", 14, 18),
    ]
    ride_traffic = []
    for label, start_hour, end_hour in traffic_windows:
        subset = [
            a for a in activities
            if a["sport"] == "Ride" and a["date"].weekday() < 5
            and start_hour <= a["date"].hour < end_hour and a["moving_h"] > 0
        ]
        distance = sum(a["distance_km"] for a in subset)
        moving_h = sum(a["moving_h"] for a in subset)
        ride_traffic.append({
            "label": label,
            "activities": len(subset),
            "distance_km": round(distance, 1),
            "avg_speed_kmh": round(distance / moving_h, 1) if moving_h else None,
        })

    early_distance = sum(a["distance_km"] for a in activities if 4 <= a["date"].hour < 9)

    # Recent 12 completed weeks plus the current partial week.
    monday = (latest - timedelta(days=latest.weekday())).date()
    weekly = []
    for offset in range(12, -1, -1):
        start = monday - timedelta(days=offset * 7)
        end = start + timedelta(days=6)
        subset = [a for a in activities if start <= a["date"].date() <= end]
        weekly.append(
            {
                "week": start.isoformat(),
                "distance_km": round(sum(a["distance_km"] for a in subset), 1),
                "moving_h": round(sum(a["moving_h"] for a in subset), 1),
                "effort": round(sum(a["effort"] or 0 for a in subset)),
                "activities": len(subset),
            }
        )

    totals = {
        "activities": len(activities),
        "distance_km": round(sum(a["distance_km"] for a in activities), 1),
        "moving_h": round(sum(a["moving_h"] for a in activities), 1),
        "elevation_m": round(sum(a["elevation_m"] for a in activities)),
        "calories": round(sum(a["calories"] for a in activities)),
        "active_days": len(activity_days),
        "longest_streak_days": longest_streak,
    }

    def activity_detail(activity: dict) -> dict:
        pace_sec_km = (
            activity["moving_h"] * 3600 / activity["distance_km"]
            if activity["sport"] == "Run" and activity["distance_km"] > 0
            else None
        )
        return {
            "id": activity["id"],
            "date": activity["date"].date().isoformat(),
            "started_local": activity["date"].isoformat(timespec="minutes"),
            "weekday": activity["date"].strftime("%A"),
            "name": activity["name"],
            "sport": activity["sport"],
            "distance_km": round(activity["distance_km"], 2),
            "moving_h": round(activity["moving_h"], 3),
            "elapsed_h": round(activity["elapsed_h"], 3),
            "pace_sec_km": round_or_none(pace_sec_km, 0),
            "elevation_m": round(activity["elevation_m"]),
            "calories": round(activity["calories"]),
            "avg_hr": round_or_none(activity["avg_hr"], 0),
            "max_hr": round_or_none(activity["max_hr"], 0),
            "effort": round_or_none(activity["effort"], 0),
            "temp_c": round_or_none(activity["temp_c"], 1),
            "humidity_pct": round_or_none(activity["humidity_pct"], 0),
            "wind_mps": round_or_none(activity["wind_mps"], 1),
            "condition": activity["condition"] or None,
        }

    half_marathon_runs = [
        activity for activity in activities
        if activity["sport"] == "Run" and activity["distance_km"] >= 21.0975
    ]
    saturday_half_dates = sorted({
        activity["date"].date() for activity in half_marathon_runs
        if activity["date"].weekday() == 5
    })
    saturday_streak = current_saturday_streak = 0
    previous_saturday = None
    for half_date in saturday_half_dates:
        current_saturday_streak = (
            current_saturday_streak + 1
            if previous_saturday and half_date - previous_saturday == timedelta(days=7)
            else 1
        )
        saturday_streak = max(saturday_streak, current_saturday_streak)
        previous_saturday = half_date

    fastest_half = min(
        half_marathon_runs,
        key=lambda activity: activity["moving_h"] / activity["distance_km"],
    )
    longest_half = max(half_marathon_runs, key=lambda activity: activity["distance_km"])
    warmest_half = max(
        (activity for activity in half_marathon_runs if activity["temp_c"] is not None),
        key=lambda activity: activity["temp_c"],
    )
    half_marathons = {
        "definition": "Runs of at least the official half-marathon distance of 21.0975 km.",
        "count": len(half_marathon_runs),
        "total_distance_km": round(sum(activity["distance_km"] for activity in half_marathon_runs), 1),
        "total_moving_h": round(sum(activity["moving_h"] for activity in half_marathon_runs), 1),
        "total_elevation_m": round(sum(activity["elevation_m"] for activity in half_marathon_runs)),
        "total_calories": round(sum(activity["calories"] for activity in half_marathon_runs)),
        "first_date": half_marathon_runs[0]["date"].date().isoformat(),
        "last_date": half_marathon_runs[-1]["date"].date().isoformat(),
        "saturday_streak": saturday_streak,
        "fastest": activity_detail(fastest_half),
        "longest": activity_detail(longest_half),
        "warmest": activity_detail(warmest_half),
        "events": [activity_detail(activity) for activity in half_marathon_runs],
    }

    report = {
        "profile": {"first_name": "Ákos", "home_region": "Tatabánya, Hungary"},
        "coverage": {
            "first_activity": activities[0]["date"].date().isoformat(),
            "last_activity": latest.date().isoformat(),
            "weather_observations": sum(a["temp_c"] is not None for a in activities),
        },
        "totals": totals,
        "sports": {name: {key: round(value, 1) if isinstance(value, float) else value for key, value in bucket.items()} for name, bucket in by_sport.items()},
        "years": [{"year": year, **{key: round(value, 1) if isinstance(value, float) else value for key, value in values.items()}} for year, values in sorted(by_year.items())],
        "months": [{"month": month, **{key: round(value, 1) if isinstance(value, float) else value for key, value in values.items()}} for month, values in sorted(by_month.items())],
        "weekday": [{"day": day, "activities": value["activities"], "distance_km": round(value["distance_km"], 1)} for day, value in zip(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], by_weekday)],
        "hours": [{"hour": hour, "activities": value["activities"], "distance_km": round(value["distance_km"], 1)} for hour, value in enumerate(by_hour)],
        "recent_12_months": period_summary(recent_start, latest),
        "previous_12_months": period_summary(prior_start, recent_start - timedelta(seconds=1)),
        "records": records,
        "half_marathons": half_marathons,
        "weekly": weekly,
        "weather": {
            "run_buckets": weather_run,
            "run_samples": len(run_weather),
            "temperature_pace_correlation": round_or_none(pearson(temp_values, run_paces), 2),
            "humidity_pace_correlation": round_or_none(pearson([p[0] for p in humidity_pairs], [p[1] for p in humidity_pairs]), 2),
            "wind_pace_correlation": round_or_none(pearson([p[0] for p in wind_pairs], [p[1] for p in wind_pairs]), 2),
            "note": "Associations are descriptive and do not isolate terrain, workout intent, fatigue, or stops.",
        },
        "context": {
            "early_start_distance_share_pct": round(early_distance / totals["distance_km"] * 100, 1),
            "weekday_ride_windows": ride_traffic,
            "traffic_benchmark": {
                "place": "Budapest city",
                "year": 2025,
                "congestion_pct": 61.9,
                "rush_hours_lost": 131,
                "ten_km_time": "28m 26s",
                "morning_rush_speed_kmh": 18.1,
                "evening_rush_speed_kmh": 16.4,
                "scope_note": "Regional context only; it is not matched to the activity routes.",
                "source": "https://www.tomtom.com/traffic-index/city/budapest/",
            },
            "air_snapshot": {
                "place": "Tatabánya municipal monitoring",
                "captured": "2026-08-04",
                "pm25_ug_m3": 3.77,
                "pm10_ug_m3": 4.04,
                "scope_note": "A current local snapshot, not a reconstruction of past activity exposure.",
                "source": "https://www.tatabanya.hu/aktualis-levegominosegi-adatok",
            },
            "air_history_note": "CAMS European air-quality reanalysis is available from 2013 at roughly 11 km resolution, but this dashboard does not claim route-level exposure without exact activity-to-grid matching.",
            "air_history_source": "https://open-meteo.com/en/docs/air-quality-api",
        },
        "activities": [activity_detail(activity) for activity in reversed(activities)],
    }

    OUTPUT.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({
        "output": str(OUTPUT),
        "coverage": report["coverage"],
        "totals": totals,
        "sports": report["sports"],
        "recent": report["recent_12_months"],
        "previous": report["previous_12_months"],
        "records": records,
        "weather": report["weather"],
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
