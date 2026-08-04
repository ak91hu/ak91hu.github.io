#!/usr/bin/env python3
"""Extract privacy-safe route shapes from a Strava export.

The public JSON contains only normalized x/y paths. Exact latitude/longitude
samples are written to the ignored work directory for time-matched API lookups.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import io
import json
import math
import statistics
import zipfile
from collections import Counter
from datetime import datetime
from pathlib import Path
from xml.etree import ElementTree


FIT_EPOCH_UNIX = 631065600
GENERIC_NAMES = {
    "morning ride", "afternoon ride", "evening ride", "lunch ride",
    "morning run", "afternoon run", "evening run", "lunch run",
    "morning walk", "afternoon walk", "evening walk", "lunch walk",
}


def number(value, default=0.0):
    try:
        return float(str(value).replace(",", "."))
    except (TypeError, ValueError):
        return default


def haversine(a, b):
    lat1, lon1 = map(math.radians, a)
    lat2, lon2 = map(math.radians, b)
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 6371.0088 * 2 * math.asin(math.sqrt(h))


def path_distance(points):
    return sum(haversine(a, b) for a, b in zip(points, points[1:]))


def parse_gpx(payload):
    points = []
    for _, element in ElementTree.iterparse(io.BytesIO(payload), events=("end",)):
        if element.tag.rsplit("}", 1)[-1] == "trkpt":
            try:
                points.append((float(element.attrib["lat"]), float(element.attrib["lon"])))
            except (KeyError, ValueError):
                pass
            element.clear()
    return points


def parse_tcx(payload):
    points = []
    for _, element in ElementTree.iterparse(io.BytesIO(payload), events=("end",)):
        if element.tag.rsplit("}", 1)[-1] == "Trackpoint":
            latitude = None
            longitude = None
            for descendant in element.iter():
                name = descendant.tag.rsplit("}", 1)[-1]
                if name == "LatitudeDegrees":
                    latitude = descendant.text
                elif name == "LongitudeDegrees":
                    longitude = descendant.text
            if latitude is not None and longitude is not None:
                try:
                    points.append((float(latitude), float(longitude)))
                except ValueError:
                    pass
            element.clear()
    return points


def decode_fit_integer(raw, base_type, endian):
    base = base_type & 0x1F
    widths = {0: 1, 1: 1, 2: 1, 3: 2, 4: 2, 5: 4, 6: 4, 10: 1, 11: 2, 12: 4, 13: 1, 14: 8, 15: 8, 16: 8}
    width = widths.get(base)
    if not width or len(raw) < width:
        return None
    signed = base in {1, 3, 5, 14}
    value = int.from_bytes(raw[:width], endian, signed=signed)
    if base in {10, 11, 12, 16}:
        return None if value == 0 else value
    if signed:
        return None if value == (1 << (width * 8 - 1)) - 1 else value
    return None if value == (1 << (width * 8)) - 1 else value


def parse_fit(payload):
    if len(payload) < 12 or payload[8:12] != b".FIT":
        return []
    header_size = payload[0]
    data_size = int.from_bytes(payload[4:8], "little")
    cursor = header_size
    data_end = min(len(payload), header_size + data_size)
    definitions = {}
    points = []

    while cursor < data_end:
        header = payload[cursor]
        cursor += 1
        compressed = bool(header & 0x80)
        if compressed:
            local_message = (header >> 5) & 0x03
        else:
            local_message = header & 0x0F
            if header & 0x40:
                if cursor + 5 > data_end:
                    break
                cursor += 1  # reserved
                endian = "big" if payload[cursor] else "little"
                cursor += 1
                global_message = int.from_bytes(payload[cursor:cursor + 2], endian)
                cursor += 2
                field_count = payload[cursor]
                cursor += 1
                fields = []
                if cursor + field_count * 3 > data_end:
                    break
                for _ in range(field_count):
                    fields.append((payload[cursor], payload[cursor + 1], payload[cursor + 2]))
                    cursor += 3
                developer_sizes = []
                if header & 0x20:
                    if cursor >= data_end:
                        break
                    developer_count = payload[cursor]
                    cursor += 1
                    if cursor + developer_count * 3 > data_end:
                        break
                    for _ in range(developer_count):
                        developer_sizes.append(payload[cursor + 1])
                        cursor += 3
                definitions[local_message] = (global_message, endian, fields, developer_sizes)
                continue

        definition = definitions.get(local_message)
        if not definition:
            break
        global_message, endian, fields, developer_sizes = definition
        values = {}
        malformed = False
        for field_number, field_size, base_type in fields:
            # In a compressed timestamp record, the timestamp is encoded in the
            # record header and its usual field bytes are omitted.
            if compressed and field_number == 253:
                continue
            if cursor + field_size > data_end:
                malformed = True
                break
            raw = payload[cursor:cursor + field_size]
            cursor += field_size
            if global_message == 20 and field_number in {0, 1, 253}:
                values[field_number] = decode_fit_integer(raw, base_type, endian)
        if malformed:
            break
        developer_bytes = sum(developer_sizes)
        if cursor + developer_bytes > data_end:
            break
        cursor += developer_bytes

        if global_message == 20:
            lat = values.get(0)
            lon = values.get(1)
            if lat is not None and lon is not None:
                points.append((lat * 180.0 / 2**31, lon * 180.0 / 2**31))
    return points


def remove_duplicate_points(points):
    clean = []
    for point in points:
        if not clean or point != clean[-1]:
            clean.append(point)
    return clean


def normalized_points(points):
    mean_latitude = math.radians(sum(point[0] for point in points) / len(points))
    projected = [(point[1] * math.cos(mean_latitude), point[0]) for point in points]
    min_x = min(point[0] for point in projected)
    max_x = max(point[0] for point in projected)
    min_y = min(point[1] for point in projected)
    max_y = max(point[1] for point in projected)
    width = max_x - min_x
    height = max_y - min_y
    span = max(width, height, 1e-9)
    x_pad = (1 - width / span) / 2
    y_pad = (1 - height / span) / 2
    return [(x_pad + (x - min_x) / span, y_pad + (max_y - y) / span) for x, y in projected]


def perpendicular_distance(point, start, end):
    dx = end[0] - start[0]
    dy = end[1] - start[1]
    if dx == 0 and dy == 0:
        return math.dist(point, start)
    return abs(dy * point[0] - dx * point[1] + end[0] * start[1] - end[1] * start[0]) / math.hypot(dx, dy)


def rdp(points, epsilon):
    if len(points) < 3:
        return points
    farthest = max(range(1, len(points) - 1), key=lambda index: perpendicular_distance(points[index], points[0], points[-1]))
    distance = perpendicular_distance(points[farthest], points[0], points[-1])
    if distance <= epsilon:
        return [points[0], points[-1]]
    return rdp(points[:farthest + 1], epsilon)[:-1] + rdp(points[farthest:], epsilon)


def simplify_path(points, maximum=180):
    projected = normalized_points(points)
    # Long Garmin tracks can contain tens of thousands of samples. A uniform
    # pre-pass keeps RDP deterministic and fast without changing card-scale
    # geometry.
    if len(projected) > 1200:
        indexes = [round(index * (len(projected) - 1) / 1199) for index in range(1200)]
        projected = [projected[index] for index in indexes]
    simplified = rdp(projected, 0.0025)
    if len(simplified) > maximum:
        indexes = [round(index * (len(simplified) - 1) / (maximum - 1)) for index in range(maximum)]
        simplified = [simplified[index] for index in indexes]
    return [[round(x, 4), round(y, 4)] for x, y in simplified]


def resample(path, count=24):
    if len(path) <= 1:
        return path
    indexes = [round(index * (len(path) - 1) / (count - 1)) for index in range(count)]
    return [path[index] for index in indexes]


def shape_distance(left, right):
    left_sample = resample(left)
    right_sample = resample(right)
    forward = math.sqrt(sum(math.dist(a, b) ** 2 for a, b in zip(left_sample, right_sample)) / len(left_sample))
    reverse = math.sqrt(sum(math.dist(a, b) ** 2 for a, b in zip(left_sample, reversed(right_sample))) / len(left_sample))
    return min(forward, reverse)


def route_samples(points, count=5):
    indexes = sorted({round(index * (len(points) - 1) / (count - 1)) for index in range(count)})
    return [[round(points[index][0], 5), round(points[index][1], 5)] for index in indexes]


def public_activity(activity, route):
    return {
        "id": activity["id"],
        "date": activity["date"],
        "started_local": activity.get("started_local"),
        "name": activity["name"],
        "sport": activity["sport"],
        "distance_km": activity["distance_km"],
        "moving_h": activity["moving_h"],
        "pace_sec_km": activity.get("pace_sec_km"),
        "elevation_m": activity["elevation_m"],
        "avg_hr": activity.get("avg_hr"),
        "max_hr": activity.get("max_hr"),
        "effort": activity.get("effort"),
        "route_distance_km": round(route["route_distance_km"], 1),
        "path": route["path"],
    }


def label_for_cluster(cluster, rank):
    names = Counter(member["activity"]["name"].strip() for member in cluster["members"] if member["activity"]["name"].strip())
    useful = [(name, count) for name, count in names.most_common() if name.lower() not in GENERIC_NAMES]
    if useful and useful[0][1] >= 2:
        return useful[0][0]
    sport = cluster["representative"]["activity"]["sport"].lower()
    return f"Repeated {sport} route {rank}"


def cluster_routes(routes):
    clusters = []
    eligible = [route for route in routes.values() if route["activity"]["sport"] in {"Ride", "Run", "Walk / Hike"} and route["activity"]["distance_km"] >= 3]
    for route in sorted(eligible, key=lambda item: (item["activity"]["sport"], item["activity"]["distance_km"], item["activity"]["date"])):
        match = None
        for cluster in clusters:
            representative = cluster["representative"]
            if route["activity"]["sport"] != representative["activity"]["sport"]:
                continue
            distance_ratio = abs(route["activity"]["distance_km"] - representative["activity"]["distance_km"]) / max(route["activity"]["distance_km"], representative["activity"]["distance_km"])
            if distance_ratio > 0.13:
                continue
            if haversine(route["start"], representative["start"]) > 1.6 or haversine(route["end"], representative["end"]) > 1.6:
                continue
            if shape_distance(route["path"], representative["path"]) > 0.085:
                continue
            match = cluster
            break
        if match:
            match["members"].append(route)
        else:
            clusters.append({"representative": route, "members": [route]})
    return sorted(clusters, key=lambda cluster: (len(cluster["members"]), sum(member["activity"]["distance_km"] for member in cluster["members"])), reverse=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("--data", type=Path, default=Path("app/activity-data.json"))
    parser.add_argument("--output", type=Path, default=Path("app/route-data.json"))
    parser.add_argument("--api-output", type=Path, default=Path("work/route-api-input.json"))
    arguments = parser.parse_args()

    source = json.loads(arguments.data.read_text(encoding="utf-8"))
    activities = {str(activity["id"]): activity for activity in source["activities"]}
    filename_by_id = {}
    with zipfile.ZipFile(arguments.archive) as archive:
        csv_payload = archive.read("activities.csv").decode("utf-8-sig")
        for row in csv.DictReader(io.StringIO(csv_payload)):
            identifier = str(row.get("Activity ID", "")).strip()
            filename = str(row.get("Filename", "")).strip()
            if identifier and filename:
                filename_by_id[identifier] = filename

        routes = {}
        errors = []
        gpx_count = 0
        fit_count = 0
        tcx_count = 0
        for file_index, (identifier, filename) in enumerate(filename_by_id.items(), 1):
            activity = activities.get(identifier)
            if not activity:
                continue
            try:
                payload = archive.read(filename)
                lower = filename.lower()
                if lower.endswith(".gpx"):
                    points = parse_gpx(payload)
                    kind = "gpx"
                elif lower.endswith(".fit.gz"):
                    points = parse_fit(gzip.decompress(payload))
                    kind = "fit"
                elif lower.endswith(".fit"):
                    points = parse_fit(payload)
                    kind = "fit"
                elif lower.endswith(".tcx.gz"):
                    points = parse_tcx(gzip.decompress(payload))
                    kind = "tcx"
                elif lower.endswith(".tcx"):
                    points = parse_tcx(payload)
                    kind = "tcx"
                else:
                    continue
                points = remove_duplicate_points(points)
                if len(points) < 2:
                    continue
                route = {
                    "activity": activity,
                    "filename": filename,
                    "kind": kind,
                    "points": points,
                    "path": simplify_path(points),
                    "route_distance_km": path_distance(points),
                    "start": points[0],
                    "end": points[-1],
                }
                routes[identifier] = route
                if kind == "gpx":
                    gpx_count += 1
                elif kind == "tcx":
                    tcx_count += 1
                else:
                    fit_count += 1
            except Exception as error:  # keep the export analysis resilient
                errors.append({"id": identifier, "file": filename, "error": str(error)})
            if file_index % 150 == 0:
                print(f"Decoded {file_index}/{len(filename_by_id)} activity files...", flush=True)

    clusters = cluster_routes(routes)
    favorite_clusters = [cluster for cluster in clusters if len(cluster["members"]) >= 3][:6]
    favorite_routes = []
    for rank, cluster in enumerate(favorite_clusters, 1):
        members = cluster["members"]
        median_distance = statistics.median(member["activity"]["distance_km"] for member in members)
        representative = min(members, key=lambda member: abs(member["activity"]["distance_km"] - median_distance))
        cluster["representative"] = representative
        dates = sorted(member["activity"]["date"] for member in members)
        favorite_routes.append({
            "rank": rank,
            "label": label_for_cluster(cluster, rank),
            "sport": representative["activity"]["sport"],
            "repeat_count": len(members),
            "total_distance_km": round(sum(member["activity"]["distance_km"] for member in members), 1),
            "average_distance_km": round(statistics.mean(member["activity"]["distance_km"] for member in members), 1),
            "average_moving_h": round(statistics.mean(member["activity"]["moving_h"] for member in members), 2),
            "average_elevation_m": round(statistics.mean(member["activity"]["elevation_m"] for member in members), 0),
            "first_date": dates[0],
            "last_date": dates[-1],
            "representative_id": representative["activity"]["id"],
            "path": representative["path"],
        })

    half_marathons = []
    for event in source["half_marathons"]["events"]:
        route = routes.get(str(event["id"]))
        if route:
            half_marathons.append(public_activity(activities[str(event["id"])], route))

    top_efforts = []
    effort_activities = sorted((activity for activity in activities.values() if activity.get("effort") and str(activity["id"]) in routes), key=lambda activity: activity["effort"], reverse=True)
    for activity in effort_activities[:10]:
        top_efforts.append(public_activity(activity, routes[str(activity["id"])]))

    records = {}
    for key, record in source["records"].items():
        identifier = str(record["id"])
        if identifier in routes:
            records[key] = public_activity(activities[identifier], routes[identifier])

    output = {
        "method": {
            "public_geometry": "Routes are true recorded shapes normalized to a unit square; exact coordinates are not published.",
            "favorite_definition": "Most-repeated routes clustered by sport, distance, start/end proximity and path-shape similarity.",
        },
        "coverage": {
            "activity_files": len(filename_by_id),
            "routes_parsed": len(routes),
            "gpx_routes": gpx_count,
            "fit_routes": fit_count,
            "tcx_routes": tcx_count,
            "parse_errors": len(errors),
        },
        "half_marathons": half_marathons,
        "top_efforts": top_efforts,
        "records": records,
        "favorite_routes": favorite_routes,
    }
    arguments.output.parent.mkdir(parents=True, exist_ok=True)
    arguments.output.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")

    chosen = []
    chosen_ids = []
    for activity in half_marathons + top_efforts[:3]:
        identifier = str(activity["id"])
        if identifier not in chosen_ids:
            chosen_ids.append(identifier)
    chosen_ids.extend(str(item["representative_id"]) for item in favorite_routes[:3] if str(item["representative_id"]) not in chosen_ids)
    for identifier in chosen_ids:
        route = routes.get(identifier)
        if route:
            activity = route["activity"]
            chosen.append({
                "id": activity["id"],
                "date": activity["date"],
                "started_local": activity.get("started_local"),
                "name": activity["name"],
                "sport": activity["sport"],
                "samples": route_samples(route["points"]),
            })
    arguments.api_output.parent.mkdir(parents=True, exist_ok=True)
    arguments.api_output.write_text(json.dumps({"activities": chosen, "parse_errors": errors[:25]}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(output["coverage"], indent=2))
    print(f"Favorite route cluster counts: {[item['repeat_count'] for item in favorite_routes]}")


if __name__ == "__main__":
    main()
