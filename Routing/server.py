import gzip
import heapq
import json
import math
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from routing_common import distance_meters, is_within_ormoc, load_ormoc_boundary


ROOT_DIR = Path(__file__).resolve().parent
GRAPH_PATH = ROOT_DIR / "data" / "ormoc-roads.json.gz"
HOST = "127.0.0.1"
PORT = int(os.environ.get("ROUTING_PORT", "5002"))
MAX_SNAP_DISTANCE_METERS = 1500


def load_graph(path=GRAPH_PATH):
    if not path.exists():
        raise FileNotFoundError(
            f"Road graph not found at {path}. Run `python build_graph.py` first."
        )
    with gzip.open(path, "rt", encoding="utf-8") as source:
        data = json.load(source)
    edge_data = data["edges"]
    routable_node_ids = {
        node_id
        for edge in edge_data
        for node_id in edge[:2]
    }
    nodes = {
        node_id: coordinates
        for node_id, coordinates in data["nodes"].items()
        if node_id in routable_node_ids
    }
    adjacency = {node_id: [] for node_id in nodes}
    for start, end, distance, duration, way_id, name, highway in edge_data:
        edge = (end, distance, duration, way_id, name, highway)
        reverse_edge = (start, distance, duration, way_id, name, highway)
        adjacency[start].append(edge)
        adjacency[end].append(reverse_edge)
    if not nodes or not any(adjacency.values()):
        raise ValueError(f"Road graph is empty: {path}")
    return nodes, adjacency


def nearest_node(point, nodes):
    nearest_id = None
    nearest_distance = math.inf
    for node_id, coordinates in nodes.items():
        distance = distance_meters(point, coordinates)
        if distance < nearest_distance:
            nearest_id = node_id
            nearest_distance = distance
    if nearest_id is None or nearest_distance > MAX_SNAP_DISTANCE_METERS:
        return None, nearest_distance
    return nearest_id, nearest_distance


def find_path(start_id, end_id, adjacency):
    queue = [(0.0, start_id)]
    best_duration = {start_id: 0.0}
    previous = {}

    while queue:
        duration, node_id = heapq.heappop(queue)
        if duration != best_duration.get(node_id):
            continue
        if node_id == end_id:
            break
        for edge in adjacency.get(node_id, []):
            next_id, _distance, edge_duration = edge[:3]
            candidate = duration + edge_duration
            if candidate < best_duration.get(next_id, math.inf):
                best_duration[next_id] = candidate
                previous[next_id] = (node_id, edge)
                heapq.heappush(queue, (candidate, next_id))

    if end_id not in best_duration:
        return None, None

    node_ids = [end_id]
    edges = []
    current = end_id
    while current != start_id:
        parent, edge = previous[current]
        node_ids.append(parent)
        edges.append(edge)
        current = parent
    node_ids.reverse()
    edges.reverse()
    return node_ids, edges


def turn_modifier(previous, current, following):
    latitude = math.radians(current[0])
    incoming_x = (current[1] - previous[1]) * math.cos(latitude)
    incoming_y = current[0] - previous[0]
    outgoing_x = (following[1] - current[1]) * math.cos(latitude)
    outgoing_y = following[0] - current[0]
    cross = incoming_x * outgoing_y - incoming_y * outgoing_x
    dot = incoming_x * outgoing_x + incoming_y * outgoing_y
    angle = math.degrees(math.atan2(cross, dot))
    if abs(angle) >= 150:
        return "uturn"
    if angle >= 30:
        return "left"
    if angle <= -30:
        return "right"
    return "straight"


def route_steps(node_ids, edges, nodes):
    if not edges:
        location = [nodes[node_ids[0]][1], nodes[node_ids[0]][0]]
        return [
            {"distance": 0, "duration": 0, "name": "", "maneuver": {"type": "depart", "location": location}},
            {"distance": 0, "duration": 0, "name": "", "maneuver": {"type": "arrive", "location": location}},
        ]

    groups = []
    for index, edge in enumerate(edges):
        way_id, name = edge[3], edge[4]
        if groups and groups[-1]["way_id"] == way_id:
            groups[-1]["distance"] += edge[1]
            groups[-1]["duration"] += edge[2]
        else:
            groups.append(
                {
                    "way_id": way_id,
                    "name": name,
                    "start": index,
                    "distance": edge[1],
                    "duration": edge[2],
                }
            )

    steps = []
    for index, group in enumerate(groups):
        start_node_index = group["start"]
        start_coordinates = nodes[node_ids[start_node_index]]
        if index == 0:
            maneuver = {"type": "depart", "modifier": "straight"}
        else:
            previous_coordinates = nodes[node_ids[start_node_index - 1]]
            next_coordinates = nodes[node_ids[start_node_index + 1]]
            maneuver = {
                "type": "turn",
                "modifier": turn_modifier(
                    previous_coordinates,
                    start_coordinates,
                    next_coordinates,
                ),
            }
        maneuver["location"] = [start_coordinates[1], start_coordinates[0]]
        steps.append(
            {
                "distance": round(group["distance"], 2),
                "duration": round(group["duration"], 2),
                "name": group["name"],
                "maneuver": maneuver,
            }
        )

    end_coordinates = nodes[node_ids[-1]]
    steps.append(
        {
            "distance": 0,
            "duration": 0,
            "name": "",
            "maneuver": {
                "type": "arrive",
                "location": [end_coordinates[1], end_coordinates[0]],
            },
        }
    )
    return steps


def route_for_coordinates(origin, destination, nodes, adjacency, boundary):
    for point in (origin, destination):
        if not is_within_ormoc(point[0], point[1], boundary):
            return {"code": "InvalidUrl", "message": "Both route endpoints must be inside Ormoc City."}
    start_id, start_snap = nearest_node(origin, nodes)
    end_id, end_snap = nearest_node(destination, nodes)
    if start_id is None or end_id is None:
        return {"code": "NoSegment", "message": "No walkable road was found near a route endpoint."}

    node_ids, edges = find_path(start_id, end_id, adjacency)
    if node_ids is None:
        return {"code": "NoRoute", "message": "No walking route connects these locations."}

    coordinates = [[nodes[node_id][1], nodes[node_id][0]] for node_id in node_ids]
    if len(coordinates) == 1:
        coordinates.append(coordinates[0])
    distance = sum(edge[1] for edge in edges)
    duration = sum(edge[2] for edge in edges)
    steps = route_steps(node_ids, edges, nodes)
    return {
        "code": "Ok",
        "routes": [
            {
                "distance": round(distance, 2),
                "duration": round(duration, 2),
                "geometry": {"type": "LineString", "coordinates": coordinates},
                "legs": [
                    {
                        "distance": round(distance, 2),
                        "duration": round(duration, 2),
                        "steps": steps,
                    }
                ],
            }
        ],
        "waypoints": [
            {
                "name": "",
                "location": [nodes[start_id][1], nodes[start_id][0]],
                "distance": round(start_snap, 2),
            },
            {
                "name": "",
                "location": [nodes[end_id][1], nodes[end_id][0]],
                "distance": round(end_snap, 2),
            },
        ],
    }


def parse_route_path(path):
    parts = urlsplit(path).path.split("/")
    if len(parts) != 5 or parts[1:3] != ["route", "v1"]:
        return None
    profile = parts[3]
    if profile != "walking":
        return None
    points = parts[4].split(";")
    if len(points) != 2:
        return None
    try:
        origin_lon, origin_lat = (float(value) for value in points[0].split(","))
        destination_lon, destination_lat = (float(value) for value in points[1].split(","))
    except ValueError:
        return None
    values = (origin_lat, origin_lon, destination_lat, destination_lon)
    if not all(math.isfinite(value) for value in values):
        return None
    if not (-90 <= origin_lat <= 90 and -90 <= destination_lat <= 90):
        return None
    if not (-180 <= origin_lon <= 180 and -180 <= destination_lon <= 180):
        return None
    return (origin_lat, origin_lon), (destination_lat, destination_lon)


def make_handler(nodes, adjacency, boundary):
    class RoutingHandler(BaseHTTPRequestHandler):
        def send_json(self, status, payload):
            body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if urlsplit(self.path).path == "/health":
                self.send_json(
                    200,
                    {"ok": True, "profile": "walking", "nodes": len(nodes)},
                )
                return

            points = parse_route_path(self.path)
            if points is None:
                self.send_json(
                    404,
                    {
                        "code": "NotFound",
                        "message": "Use /route/v1/walking/{originLon},{originLat};{destinationLon},{destinationLat}.",
                    },
                )
                return

            result = route_for_coordinates(points[0], points[1], nodes, adjacency, boundary)
            status = 200 if result["code"] in {"Ok", "NoRoute", "NoSegment"} else 400
            self.send_json(status, result)

        def log_message(self, _format, *_args):
            return

    return RoutingHandler


def main():
    boundary = load_ormoc_boundary()
    nodes, adjacency = load_graph()
    server = ThreadingHTTPServer((HOST, PORT), make_handler(nodes, adjacency, boundary))
    print(f"Local walking router ready at http://{HOST}:{PORT}")
    server.serve_forever()


if __name__ == "__main__":
    main()
