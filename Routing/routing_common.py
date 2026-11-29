import json
import math
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BOUNDARY_SOURCE = ROOT / "Frontend" / "src" / "data" / "ormocPlaces.js"
PHILIPPINES_BOUNDS = (116.0, 4.0, 127.5, 21.5)


def is_within_philippines(latitude, longitude):
    min_longitude, min_latitude, max_longitude, max_latitude = PHILIPPINES_BOUNDS
    return (
        math.isfinite(latitude)
        and math.isfinite(longitude)
        and min_latitude <= latitude <= max_latitude
        and min_longitude <= longitude <= max_longitude
    )


def load_ormoc_boundary():
    source = BOUNDARY_SOURCE.read_text(encoding="utf-8")
    match = re.search(
        r"export\s+const\s+ormocBoundary\s*=\s*(\[[\s\S]*?\])\s*;",
        source,
    )
    if not match:
        raise RuntimeError(f"Could not find Ormoc boundary in {BOUNDARY_SOURCE}.")
    boundary_json = re.sub(r",\s*([\]}])", r"\1", match.group(1))
    boundary = json.loads(boundary_json)
    if len(boundary) < 3:
        raise RuntimeError("The Ormoc boundary must contain at least three points.")
    return boundary


def is_within_ormoc(latitude, longitude, boundary):
    if not math.isfinite(latitude) or not math.isfinite(longitude):
        return False

    inside = False
    for index, (current_longitude, current_latitude) in enumerate(boundary):
        previous_longitude, previous_latitude = boundary[index - 1]
        crosses_latitude = (current_latitude > latitude) != (previous_latitude > latitude)
        if crosses_latitude:
            crossing_longitude = (
                (previous_longitude - current_longitude)
                * (latitude - current_latitude)
                / (previous_latitude - current_latitude)
                + current_longitude
            )
            if longitude < crossing_longitude:
                inside = not inside
    return inside


def distance_meters(first, second):
    first_latitude, first_longitude = first
    second_latitude, second_longitude = second
    radians = math.radians
    latitude_delta = radians(second_latitude - first_latitude)
    longitude_delta = radians(second_longitude - first_longitude)
    first_latitude = radians(first_latitude)
    second_latitude = radians(second_latitude)
    value = (
        math.sin(latitude_delta / 2) ** 2
        + math.cos(first_latitude)
        * math.cos(second_latitude)
        * math.sin(longitude_delta / 2) ** 2
    )
    return 6371000 * 2 * math.atan2(math.sqrt(value), math.sqrt(1 - value))
