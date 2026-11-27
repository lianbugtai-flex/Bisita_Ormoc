import argparse
import gzip
import json
import os
import time
import urllib.request
from pathlib import Path

import osmium

from routing_common import distance_meters, is_within_ormoc, load_ormoc_boundary


DATA_DIR = Path(__file__).resolve().parent / "data"
PBF_PATH = DATA_DIR / "philippines-latest.osm.pbf"
GRAPH_PATH = DATA_DIR / "ormoc-roads.json.gz"
PBF_URL = "https://download.geofabrik.de/asia/philippines-latest.osm.pbf"
HIGHWAY_SPEED_KMH = {
    "bridleway": 4.0,
    "cycleway": 5.0,
    "footway": 4.5,
    "living_street": 4.0,
    "path": 4.0,
    "pedestrian": 4.5,
    "primary": 3.5,
    "primary_link": 3.5,
    "residential": 4.5,
    "road": 4.0,
    "secondary": 4.0,
    "secondary_link": 4.0,
    "service": 4.0,
    "steps": 2.5,
    "tertiary": 4.5,
    "tertiary_link": 4.0,
    "track": 3.5,
    "unclassified": 4.0,
}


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


class OrmocRoadHandler(osmium.SimpleHandler):
    def __init__(self, boundary):
        super().__init__()
        self.boundary = boundary
        self.min_longitude = min(point[0] for point in boundary)
        self.max_longitude = max(point[0] for point in boundary)
        self.min_latitude = min(point[1] for point in boundary)
        self.max_latitude = max(point[1] for point in boundary)
        self.nodes = {}
        self.ways = []

    def node(self, node):
        if not node.location.valid():
            return
        latitude = node.location.lat
        longitude = node.location.lon
        if not (
            self.min_latitude <= latitude <= self.max_latitude
            and self.min_longitude <= longitude <= self.max_longitude
        ):
            return
        if is_within_ormoc(latitude, longitude, self.boundary):
            self.nodes[str(node.id)] = [latitude, longitude]

    def way(self, way):
        highway = way.tags.get("highway")
        if highway not in HIGHWAY_SPEED_KMH or way.tags.get("area") == "yes":
            return
        foot_access = way.tags.get("foot")
        general_access = way.tags.get("access")
        if foot_access in {"no", "private"}:
            return
        if general_access in {"no", "private"} and foot_access not in {"yes", "designated", "permissive"}:
            return

        references = [str(node.ref) for node in way.nodes]
        if len(references) < 2 or not any(reference in self.nodes for reference in references):
            return
        self.ways.append(
            (
                str(way.id),
                references,
                highway,
                way.tags.get("name", ""),
                HIGHWAY_SPEED_KMH[highway],
            )
        )


def build_graph(pbf_path, graph_path, boundary):
    handler = OrmocRoadHandler(boundary)
    print("Reading the OSM extract and selecting walkable Ormoc roads...")
    handler.apply_file(str(pbf_path), locations=False)

    edges = []
    for way_id, references, highway, name, speed_kmh in handler.ways:
        for start, end in zip(references, references[1:]):
            first = handler.nodes.get(start)
            second = handler.nodes.get(end)
            if first is None or second is None:
                continue
            length = distance_meters(first, second)
            if length <= 0 or length > 2000:
                continue
            duration = length / (speed_kmh * 1000 / 3600)
            edges.append(
                [start, end, round(length, 2), round(duration, 2), way_id, name, highway]
            )

    if not handler.nodes or not edges:
        raise RuntimeError("No walkable road graph was found inside the Ormoc boundary.")

    graph_path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = graph_path.with_suffix(graph_path.suffix + ".tmp")
    graph = {
        "attribution": "© OpenStreetMap contributors",
        "node_count": len(handler.nodes),
        "edge_count": len(edges),
        "nodes": handler.nodes,
        "edges": edges,
    }
    try:
        with gzip.open(temporary_path, "wt", encoding="utf-8", compresslevel=6) as output:
            json.dump(graph, output, separators=(",", ":"))
        os.replace(temporary_path, graph_path)
    except Exception:
        temporary_path.unlink(missing_ok=True)
        raise

    return len(handler.nodes), len(edges)


def main():
    parser = argparse.ArgumentParser(description="Build a local Ormoc walking road graph.")
    parser.add_argument("--pbf", type=Path, default=PBF_PATH, help="Local OSM PBF extract.")
    parser.add_argument("--output", type=Path, default=GRAPH_PATH, help="Output graph file.")
    parser.add_argument("--keep-pbf", action="store_true", help="Keep the large PBF after graph generation.")
    args = parser.parse_args()

    if not args.output.exists() and not args.pbf.exists():
        print("Downloading the Philippines OSM extract (about 615 MB)...")
        download_extract(args.pbf)
    if not args.pbf.exists() and not args.output.exists():
        raise FileNotFoundError(f"OSM extract not found: {args.pbf}")
    if args.output.exists() and not args.pbf.exists():
        print(f"Local road graph already exists: {args.output}")
        return

    boundary = load_ormoc_boundary()
    start_time = time.monotonic()
    node_count, edge_count = build_graph(args.pbf, args.output, boundary)
    if not args.keep_pbf:
        args.pbf.unlink()
    elapsed = time.monotonic() - start_time
    print(
        f"Built {node_count:,} road nodes and {edge_count:,} walkable edges "
        f"in {elapsed:.1f}s: {args.output}"
    )


if __name__ == "__main__":
    main()
