import argparse
import os
import sqlite3
import time
import urllib.request
from pathlib import Path

import osmium

from routing_common import distance_meters


DATA_DIR = Path(__file__).resolve().parent / "data"
PBF_PATH = DATA_DIR / "philippines-latest.osm.pbf"
GRAPH_PATH = DATA_DIR / "philippines-roads.sqlite3"
PBF_URL = "https://download.geofabrik.de/asia/philippines-latest.osm.pbf"
MIN_LONGITUDE, MIN_LATITUDE, MAX_LONGITUDE, MAX_LATITUDE = 116.0, 4.0, 127.5, 21.5
WALK_SPEED_KMH = {
    "bridleway": 4.0,
    "cycleway": 4.5,
    "footway": 4.5,
    "living_street": 4.0,
    "path": 4.0,
    "pedestrian": 4.5,
    "primary": 4.5,
    "primary_link": 4.0,
    "residential": 4.5,
    "road": 4.0,
    "secondary": 4.5,
    "secondary_link": 4.0,
    "service": 4.0,
    "steps": 2.5,
    "tertiary": 4.5,
    "tertiary_link": 4.0,
    "track": 3.5,
    "trunk": 4.5,
    "trunk_link": 4.0,
    "unclassified": 4.0,
    "ferry": 4.0,
}
DRIVE_SPEED_KMH = {
    "living_street": 20.0,
    "motorway": 80.0,
    "motorway_link": 40.0,
    "primary": 50.0,
    "primary_link": 35.0,
    "residential": 30.0,
    "road": 25.0,
    "secondary": 40.0,
    "secondary_link": 30.0,
    "service": 20.0,
    "tertiary": 35.0,
    "tertiary_link": 25.0,
    "track": 15.0,
    "trunk": 60.0,
    "trunk_link": 35.0,
    "unclassified": 25.0,
    "ferry": 20.0,
}
ACCESS_PERMISSIONS = {"yes", "designated", "permissive"}
DENIED_ACCESS = {"no", "private"}
ONEWAY_FORWARD = {"yes", "1", "true"}
ONEWAY_REVERSE = {"-1", "reverse"}
DATABASE_BATCH_SIZE = 20000


def download_extract(destination):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    temporary_path = destination.with_suffix(destination.suffix + ".part")
    request = urllib.request.Request(
        PBF_URL,
        headers={"User-Agent": "BisitaOrmocLocalRouter/1.0"},
    )
    downloaded = 0
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            expected_size = response.headers.get("Content-Length")
            expected_size = int(expected_size) if expected_size else None
            with temporary_path.open("wb") as output:
                while True:
                    chunk = response.read(1024 * 1024)
                    if not chunk:
                        break
                    output.write(chunk)
                    downloaded += len(chunk)
                    if downloaded % (25 * 1024 * 1024) < len(chunk):
                        if expected_size:
                            percent = downloaded * 100 / expected_size
                            print(f"Downloaded {downloaded:,} of {expected_size:,} bytes ({percent:.1f}%).")
                        else:
                            print(f"Downloaded {downloaded:,} bytes.")
        if expected_size is not None and downloaded != expected_size:
            raise RuntimeError(
                f"Extract download was incomplete: received {downloaded} of {expected_size} bytes."
            )
        temporary_path.replace(destination)
    except Exception:
        temporary_path.unlink(missing_ok=True)
        raise


def allowed_mode(general_access, specific_access):
    if specific_access in DENIED_ACCESS:
        return False
    if specific_access in ACCESS_PERMISSIONS:
        return True
    return general_access not in DENIED_ACCESS


class PhilippinesRoadHandler(osmium.SimpleHandler):
    def __init__(self, connection):
        super().__init__()
        self.connection = connection
        self.nodes = {}
        self.edges = []

    def flush(self):
        if self.nodes:
            nodes = [
                (node_id, point[0], point[1])
                for node_id, point in self.nodes.items()
            ]
            self.connection.executemany(
                "INSERT OR IGNORE INTO nodes (id, latitude, longitude) VALUES (?, ?, ?)",
                nodes,
            )
            self.connection.executemany(
                "INSERT OR IGNORE INTO node_spatial "
                "(id, min_longitude, max_longitude, min_latitude, max_latitude) "
                "VALUES (?, ?, ?, ?, ?)",
                [
                    (node_id, longitude, longitude, latitude, latitude)
                    for node_id, latitude, longitude in nodes
                ],
            )
            self.nodes.clear()
        if self.edges:
            self.connection.executemany(
                "INSERT INTO edges "
                "(source, target, distance, walking_duration, driving_duration, "
                "way_id, name, highway, walking_allowed, driving_allowed) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                self.edges,
            )
            self.edges.clear()
        self.connection.commit()

    def way(self, way):
        highway = way.tags.get("highway")
        if way.tags.get("route") == "ferry":
            highway = "ferry"
        if highway not in WALK_SPEED_KMH and highway not in DRIVE_SPEED_KMH:
            return
        if way.tags.get("area") == "yes":
            return

        access = way.tags.get("access")
        walk_allowed = highway in WALK_SPEED_KMH and allowed_mode(
            access, way.tags.get("foot")
        )
        drive_access = way.tags.get("motor_vehicle", way.tags.get("vehicle"))
        drive_allowed = highway in DRIVE_SPEED_KMH and allowed_mode(
            access, drive_access
        )
        if not walk_allowed and not drive_allowed:
            return

        references = []
        for node in way.nodes:
            if not node.location.valid():
                references.append(None)
                continue
            latitude = node.location.lat
            longitude = node.location.lon
            if not (
                MIN_LATITUDE <= latitude <= MAX_LATITUDE
                and MIN_LONGITUDE <= longitude <= MAX_LONGITUDE
            ):
                references.append(None)
                continue
            references.append((int(node.ref), latitude, longitude))
        if len(references) < 2:
            return

        oneway = way.tags.get("oneway:motor_vehicle", way.tags.get("oneway", ""))
        foot_oneway = way.tags.get("oneway:foot", "")
        if not oneway and way.tags.get("junction") == "roundabout":
            oneway = "yes"
        walk_forward = walk_allowed and foot_oneway not in ONEWAY_REVERSE
        walk_reverse = walk_allowed and foot_oneway not in ONEWAY_FORWARD
        drive_forward = drive_allowed and oneway not in ONEWAY_REVERSE
        drive_reverse = drive_allowed and oneway not in ONEWAY_FORWARD
        if (
            highway in {"motorway", "motorway_link"}
            and "oneway" not in way.tags
            and "oneway:motor_vehicle" not in way.tags
        ):
            drive_forward = drive_allowed
            drive_reverse = False

        way_id = int(way.id)
        name = way.tags.get("name", "")
        for first, second in zip(references, references[1:]):
            if first is None or second is None:
                continue
            start, first_latitude, first_longitude = first
            end, second_latitude, second_longitude = second
            first_point = [first_latitude, first_longitude]
            second_point = [second_latitude, second_longitude]
            distance = distance_meters(first_point, second_point)
            if distance <= 0 or (distance > 5000 and highway != "ferry"):
                continue

            walk_duration = (
                distance / (WALK_SPEED_KMH[highway] * 1000 / 3600)
                if walk_allowed
                else 0
            )
            drive_duration = (
                distance / (DRIVE_SPEED_KMH[highway] * 1000 / 3600)
                if drive_allowed
                else 0
            )
            self.nodes[start] = (first_latitude, first_longitude)
            self.nodes[end] = (second_latitude, second_longitude)
            edge_data = (
                round(distance, 2),
                round(walk_duration, 2),
                round(drive_duration, 2),
                way_id,
                name,
                highway,
            )
            if walk_forward or drive_forward:
                self.edges.append(
                    (start, end, *edge_data, int(walk_forward), int(drive_forward))
                )
            if walk_reverse or drive_reverse:
                self.edges.append(
                    (end, start, *edge_data, int(walk_reverse), int(drive_reverse))
                )

            if len(self.edges) >= DATABASE_BATCH_SIZE:
                self.flush()


def initialize_graph_database(connection):
    connection.execute("PRAGMA journal_mode = OFF")
    connection.execute("PRAGMA synchronous = OFF")
    connection.execute("PRAGMA temp_store = FILE")
    connection.execute(
        "CREATE TABLE nodes (id INTEGER PRIMARY KEY, latitude REAL NOT NULL, longitude REAL NOT NULL)"
    )
    connection.execute(
        "CREATE VIRTUAL TABLE node_spatial USING rtree("
        "id, min_longitude, max_longitude, min_latitude, max_latitude)"
    )
    connection.execute(
        "CREATE TABLE edges ("
        "source INTEGER NOT NULL, target INTEGER NOT NULL, distance REAL NOT NULL, "
        "walking_duration REAL NOT NULL, driving_duration REAL NOT NULL, "
        "way_id INTEGER NOT NULL, name TEXT NOT NULL, highway TEXT NOT NULL, "
        "walking_allowed INTEGER NOT NULL, driving_allowed INTEGER NOT NULL)"
    )


def build_graph(pbf_path, graph_path):
    graph_path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = graph_path.with_suffix(graph_path.suffix + ".tmp")
    temporary_path.unlink(missing_ok=True)
    connection = sqlite3.connect(temporary_path)
    try:
        initialize_graph_database(connection)
        handler = PhilippinesRoadHandler(connection)
        print("Reading the OSM extract and selecting walkable and drivable Philippines roads...")
        handler.apply_file(str(pbf_path), locations=True, idx="sparse_file_array")
        handler.flush()
        connection.execute("CREATE INDEX edges_by_source ON edges (source)")
        connection.execute("CREATE INDEX edges_by_target ON edges (target)")
        connection.commit()
        node_count = connection.execute("SELECT COUNT(*) FROM nodes").fetchone()[0]
        edge_count = connection.execute("SELECT COUNT(*) FROM edges").fetchone()[0]
        if not node_count or not edge_count:
            raise RuntimeError(
                "No walkable or drivable road graph was found in the Philippines extract."
            )
        connection.execute(
            "CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)"
        )
        connection.executemany(
            "INSERT INTO metadata (key, value) VALUES (?, ?)",
            [
                ("attribution", "© OpenStreetMap contributors"),
                (
                    "region",
                    f"{MIN_LONGITUDE},{MIN_LATITUDE},{MAX_LONGITUDE},{MAX_LATITUDE}",
                ),
                ("node_count", str(node_count)),
                ("edge_count", str(edge_count)),
            ],
        )
        connection.commit()
    except Exception:
        connection.close()
        temporary_path.unlink(missing_ok=True)
        raise
    connection.close()
    os.replace(temporary_path, graph_path)
    return node_count, edge_count


def main():
    parser = argparse.ArgumentParser(description="Build a Philippines-wide walking and driving road graph.")
    parser.add_argument("--pbf", type=Path, default=PBF_PATH, help="Local OSM PBF extract.")
    parser.add_argument("--output", type=Path, default=GRAPH_PATH, help="Output graph database.")
    parser.add_argument("--keep-pbf", action="store_true", help="Keep the large PBF after graph generation.")
    args = parser.parse_args()

    if not args.output.exists() and not args.pbf.exists():
        print("Downloading the Philippines OSM extract (about 615 MB)...")
        download_extract(args.pbf)
    if not args.pbf.exists() and not args.output.exists():
        raise FileNotFoundError(f"OSM extract not found: {args.pbf}")
    if args.output.exists() and not args.pbf.exists():
        print(f"Local Philippines road graph already exists: {args.output}")
        return

    start_time = time.monotonic()
    node_count, edge_count = build_graph(args.pbf, args.output)
    if not args.keep_pbf:
        args.pbf.unlink()
    elapsed = time.monotonic() - start_time
    print(
        f"Built {node_count:,} road nodes and {edge_count:,} directed walking/driving edges "
        f"in {elapsed:.1f}s: {args.output}"
    )


if __name__ == "__main__":
    main()
