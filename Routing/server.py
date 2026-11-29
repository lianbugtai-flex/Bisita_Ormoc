import heapq
import json
import math
import os
import sqlite3
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from routing_common import distance_meters, is_within_philippines


ROOT_DIR = Path(__file__).resolve().parent
GRAPH_PATH = ROOT_DIR / "data" / "philippines-roads.sqlite3"
HOST = "127.0.0.1"
PORT = int(os.environ.get("ROUTING_PORT", "5002"))
MAX_SNAP_DISTANCE_METERS = 2500
SPATIAL_CELL_DEGREES = 0.1
SUPPORTED_PROFILES = {"walking", "driving"}
MAX_ROUTING_SPEED_METERS_PER_SECOND = {
    "walking": 5 * 1000 / 3600,
    "driving": 85 * 1000 / 3600,
}


class SQLiteRoadGraph:
    def __init__(self, path):
        self.path = Path(path)
        if not self.path.exists():
            raise FileNotFoundError(
                f"Road graph not found at {self.path}. Run `python build_graph.py` first."
            )
        connection = sqlite3.connect(self.path)
        try:
            row = connection.execute(
                "SELECT value FROM metadata WHERE key = 'node_count'"
            ).fetchone()
            if row is None:
                raise ValueError(f"Road graph metadata is missing: {self.path}")
            self.node_count = int(row[0])
        finally:
            connection.close()

    def open(self):
        uri = f"{self.path.resolve().as_uri()}?mode=ro"
        return SQLiteGraphSession(sqlite3.connect(uri, uri=True))


class SQLiteGraphSession:
    def __init__(self, connection):
        self.connection = connection

    def close(self):
        self.connection.close()

    def __enter__(self):
        return self

    def __exit__(self, _exception_type, _exception, _traceback):
        self.close()

    def nearest_node(self, point, profile="walking"):
        latitude, longitude = point
        latitude_radius = MAX_SNAP_DISTANCE_METERS / 111320
        longitude_radius = latitude_radius / max(math.cos(math.radians(latitude)), 0.05)
        candidates = self.connection.execute(
            "SELECT nodes.id, nodes.latitude, nodes.longitude "
            "FROM node_spatial "
            "JOIN nodes ON nodes.id = node_spatial.id "
            "WHERE node_spatial.min_longitude <= ? "
            "AND node_spatial.max_longitude >= ? "
            "AND node_spatial.min_latitude <= ? "
            "AND node_spatial.max_latitude >= ?",
            (
                longitude + longitude_radius,
                longitude - longitude_radius,
                latitude + latitude_radius,
                latitude - latitude_radius,
            ),
        )
        allowed_column = "walking_allowed" if profile == "walking" else "driving_allowed"
        nearest_id = None
        nearest_distance = math.inf
        while True:
            batch = candidates.fetchmany(500)
            if not batch:
                break
            placeholders = ",".join("?" for _ in batch)
            node_ids = tuple(row[0] for row in batch)
            connected_ids = {
                row[0]
                for row in self.connection.execute(
                    "SELECT source FROM edges "
                    f"WHERE {allowed_column} = 1 AND source IN ({placeholders}) "
                    "UNION SELECT target FROM edges "
                    f"WHERE {allowed_column} = 1 AND target IN ({placeholders})",
                    node_ids + node_ids,
                )
            }
            for node_id, node_latitude, node_longitude in batch:
                if node_id not in connected_ids:
                    continue
                distance = distance_meters(
                    point,
                    (node_latitude, node_longitude),
                )
                if distance < nearest_distance:
                    nearest_id = node_id
                    nearest_distance = distance
        if nearest_id is None or nearest_distance > MAX_SNAP_DISTANCE_METERS:
            return None, nearest_distance
        return nearest_id, nearest_distance

    def neighbors(self, node_id, profile):
        allowed_column = "walking_allowed" if profile == "walking" else "driving_allowed"
        rows = self.connection.execute(
            "SELECT edges.target, edges.distance, edges.walking_duration, "
            "edges.driving_duration, edges.way_id, edges.name, edges.highway, "
            "edges.walking_allowed, edges.driving_allowed, "
            "nodes.latitude, nodes.longitude "
            "FROM edges JOIN nodes ON nodes.id = edges.target "
            f"WHERE edges.source = ? AND edges.{allowed_column} = 1",
            (node_id,),
        )
        return [tuple(row) for row in rows]

    def reverse_neighbors(self, node_id, profile):
        allowed_column = "walking_allowed" if profile == "walking" else "driving_allowed"
        rows = self.connection.execute(
            "SELECT edges.source, edges.distance, edges.walking_duration, "
            "edges.driving_duration, edges.way_id, edges.name, edges.highway, "
            "edges.walking_allowed, edges.driving_allowed, "
            "nodes.latitude, nodes.longitude "
            "FROM edges JOIN nodes ON nodes.id = edges.source "
            f"WHERE edges.target = ? AND edges.{allowed_column} = 1",
            (node_id,),
        )
        return [tuple(row) for row in rows]

    def coordinates_for(self, node_ids):
        unique_ids = set(node_ids)
        coordinates = {}
        while unique_ids:
            batch = tuple(unique_ids.pop() for _ in range(min(500, len(unique_ids))))
            placeholders = ",".join("?" for _ in batch)
            rows = self.connection.execute(
                f"SELECT id, latitude, longitude FROM nodes WHERE id IN ({placeholders})",
                batch,
            )
            coordinates.update(
                (node_id, (latitude, longitude))
                for node_id, latitude, longitude in rows
            )
        return coordinates


def load_graph(path=GRAPH_PATH):
    return SQLiteRoadGraph(path)


def build_spatial_index(nodes):
    spatial_index = {}
    for node_id, coordinates in nodes.items():
        latitude, longitude = coordinates
        cell = (
            math.floor(latitude / SPATIAL_CELL_DEGREES),
            math.floor(longitude / SPATIAL_CELL_DEGREES),
        )
        spatial_index.setdefault(cell, []).append(node_id)
    return spatial_index


def nearest_node(point, nodes, spatial_index=None):
    if hasattr(nodes, "nearest_node"):
        return nodes.nearest_node(point)
    nearest_id = None
    nearest_distance = math.inf
    if spatial_index is None:
        candidates = nodes.items()
    else:
        latitude, longitude = point
        latitude_radius = math.ceil(
            MAX_SNAP_DISTANCE_METERS / (111320 * SPATIAL_CELL_DEGREES)
        )
        longitude_scale = max(math.cos(math.radians(latitude)), 0.05)
        longitude_radius = math.ceil(
            MAX_SNAP_DISTANCE_METERS
            / (111320 * longitude_scale * SPATIAL_CELL_DEGREES)
        )
        latitude_cell = math.floor(latitude / SPATIAL_CELL_DEGREES)
        longitude_cell = math.floor(longitude / SPATIAL_CELL_DEGREES)
        candidates = (
            (node_id, nodes[node_id])
            for latitude_offset in range(-latitude_radius, latitude_radius + 1)
            for longitude_offset in range(-longitude_radius, longitude_radius + 1)
            for node_id in spatial_index.get(
                (latitude_cell + latitude_offset, longitude_cell + longitude_offset),
                (),
            )
        )
    for node_id, coordinates in candidates:
        distance = distance_meters(point, coordinates)
        if distance < nearest_distance:
            nearest_id = node_id
            nearest_distance = distance
    if nearest_id is None or nearest_distance > MAX_SNAP_DISTANCE_METERS:
        return None, nearest_distance
    return nearest_id, nearest_distance


def edge_duration(edge, profile):
    allowed_index, duration_index = (7, 2) if profile == "walking" else (8, 3)
    if not edge[allowed_index]:
        return None
    return edge[duration_index]


def find_path(
    start_id,
    end_id,
    adjacency,
    profile,
    coordinates=None,
    banned_nodes=None,
    banned_edges=None,
):
    banned_nodes = banned_nodes or set()
    banned_edges = banned_edges or set()
    coordinates = coordinates or {}
    start_coordinates = coordinates.get(start_id)
    goal_coordinates = coordinates.get(end_id)
    if start_coordinates is None or goal_coordinates is None:
        return None, None

    max_speed = MAX_ROUTING_SPEED_METERS_PER_SECOND[profile]

    def potential(point):
        return (
            distance_meters(point, goal_coordinates)
            - distance_meters(start_coordinates, point)
        ) / (2 * max_speed)

    if hasattr(adjacency, "reverse_neighbors"):
        reverse_adjacency = None
    else:
        reverse_adjacency = {}
        for source_id, edges in adjacency.items():
            for edge in edges:
                reverse_edge = (source_id, *edge[1:])
                reverse_adjacency.setdefault(edge[0], []).append(reverse_edge)

    def edges_from(node_id, reverse=False):
        if reverse:
            if reverse_adjacency is not None:
                return reverse_adjacency.get(node_id, [])
            return adjacency.reverse_neighbors(node_id, profile)
        if hasattr(adjacency, "neighbors"):
            return adjacency.neighbors(node_id, profile)
        return adjacency.get(node_id, [])

    sequence = 0
    forward_queue = [(0.0, sequence, start_id, start_coordinates, potential(start_coordinates))]
    backward_queue = [(0.0, sequence, end_id, goal_coordinates, potential(goal_coordinates))]
    forward_distances = {start_id: 0.0}
    backward_distances = {end_id: 0.0}
    forward_previous = {}
    backward_next = {}
    best_distance = math.inf
    meeting_id = None

    while forward_queue and backward_queue:
        while forward_queue and forward_queue[0][0] != forward_distances.get(
            forward_queue[0][2]
        ):
            heapq.heappop(forward_queue)
        while backward_queue and backward_queue[0][0] != backward_distances.get(
            backward_queue[0][2]
        ):
            heapq.heappop(backward_queue)
        if not forward_queue or not backward_queue:
            break
        if forward_queue[0][0] + backward_queue[0][0] >= best_distance:
            break

        reverse = backward_queue[0][0] < forward_queue[0][0]
        queue = backward_queue if reverse else forward_queue
        own_distances = backward_distances if reverse else forward_distances
        other_distances = forward_distances if reverse else backward_distances
        _distance, _sequence, node_id, node_coordinates, node_potential = heapq.heappop(queue)

        for edge in edges_from(node_id, reverse):
            next_id = edge[0]
            weight = edge_duration(edge, profile)
            edge_source = next_id if reverse else node_id
            edge_target = node_id if reverse else next_id
            if (
                weight is None
                or next_id in banned_nodes
                or (edge_source, edge_target, edge[4]) in banned_edges
            ):
                continue
            next_coordinates = (
                (edge[9], edge[10])
                if len(edge) >= 11
                else coordinates.get(next_id)
            )
            if next_coordinates is None:
                continue
            next_potential = potential(next_coordinates)
            reduced_weight = (
                weight + node_potential - next_potential
                if reverse
                else weight + next_potential - node_potential
            )
            candidate = own_distances[node_id] + reduced_weight
            if candidate >= own_distances.get(next_id, math.inf):
                continue

            own_distances[next_id] = candidate
            if reverse:
                backward_next[next_id] = (node_id, edge)
            else:
                forward_previous[next_id] = (node_id, edge)
            sequence += 1
            heapq.heappush(
                queue,
                (candidate, sequence, next_id, next_coordinates, next_potential),
            )
            if next_id in other_distances:
                combined = candidate + other_distances[next_id]
                if combined < best_distance:
                    best_distance = combined
                    meeting_id = next_id

    if meeting_id is None:
        return None, None

    node_ids = [meeting_id]
    edges = []
    current = meeting_id
    while current != start_id:
        parent, edge = forward_previous[current]
        node_ids.append(parent)
        edges.append(edge)
        current = parent
    node_ids.reverse()
    edges.reverse()
    current = meeting_id
    while current != end_id:
        following, edge = backward_next[current]
        node_ids.append(following)
        edges.append(edge)
        current = following
    return node_ids, edges


def find_alternative_paths(
    start_id,
    end_id,
    adjacency,
    profile,
    limit=3,
    coordinates=None,
):
    first_nodes, first_edges = find_path(
        start_id,
        end_id,
        adjacency,
        profile,
        coordinates=coordinates,
    )
    if first_nodes is None:
        return []

    accepted = [(first_nodes, first_edges)]
    candidate_queue = []
    queued_signatures = set()
    accepted_signatures = {
        tuple((edge[0], edge[4]) for edge in first_edges)
    }
    sequence = 0

    while len(accepted) < limit:
        previous_nodes, previous_edges = accepted[-1]
        spur_count = len(previous_nodes) - 1
        spur_step = max(1, math.ceil(spur_count / 12))
        spur_indices = range(0, spur_count, spur_step)
        for spur_index in spur_indices:
            root_nodes = previous_nodes[: spur_index + 1]
            root_edges = previous_edges[:spur_index]
            banned_edges = set()
            for path_nodes, path_edges in accepted:
                if (
                    len(path_nodes) > spur_index + 1
                    and path_nodes[: spur_index + 1] == root_nodes
                ):
                    banned_edges.add(
                        (
                            path_nodes[spur_index],
                            path_nodes[spur_index + 1],
                            path_edges[spur_index][4],
                        )
                    )

            spur_nodes, spur_edges = find_path(
                root_nodes[-1],
                end_id,
                adjacency,
                profile,
                coordinates=coordinates,
                banned_nodes=set(root_nodes[:-1]),
                banned_edges=banned_edges,
            )
            if spur_nodes is None:
                continue
            candidate_nodes = root_nodes[:-1] + spur_nodes
            candidate_edges = root_edges + spur_edges
            signature = tuple((edge[0], edge[4]) for edge in candidate_edges)
            if signature in accepted_signatures or signature in queued_signatures:
                continue
            duration = sum(edge_duration(edge, profile) for edge in candidate_edges)
            sequence += 1
            heapq.heappush(
                candidate_queue,
                (duration, sequence, candidate_nodes, candidate_edges, signature),
            )
            queued_signatures.add(signature)

        if not candidate_queue:
            break
        _duration, _sequence, next_nodes, next_edges, signature = heapq.heappop(candidate_queue)
        queued_signatures.discard(signature)
        accepted_signatures.add(signature)
        accepted.append((next_nodes, next_edges))

    return accepted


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


def route_steps(node_ids, edges, nodes, profile):
    if not edges:
        location = [nodes[node_ids[0]][1], nodes[node_ids[0]][0]]
        return [
            {"distance": 0, "duration": 0, "name": "", "maneuver": {"type": "depart", "location": location}},
            {"distance": 0, "duration": 0, "name": "", "maneuver": {"type": "arrive", "location": location}},
        ]

    groups = []
    for index, edge in enumerate(edges):
        way_id, name = edge[4], edge[5]
        if groups and groups[-1]["way_id"] == way_id:
            groups[-1]["distance"] += edge[1]
            groups[-1]["duration"] += edge_duration(edge, profile)
        else:
            groups.append(
                {
                    "way_id": way_id,
                    "name": name,
                    "start": index,
                    "distance": edge[1],
                    "duration": edge_duration(edge, profile),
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


def route_for_coordinates(
    origin,
    destination,
    nodes,
    adjacency=None,
    profile="walking",
    alternative_count=3,
):
    if profile not in SUPPORTED_PROFILES:
        return {"code": "InvalidOptions", "message": "Use the walking or driving profile."}
    for point in (origin, destination):
        if not is_within_philippines(point[0], point[1]):
            return {
                "code": "InvalidUrl",
                "message": "Both route endpoints must be inside the Philippines.",
            }
    if adjacency is None:
        adjacency = nodes
        start_id, start_snap = nodes.nearest_node(origin, profile)
        end_id, end_snap = nodes.nearest_node(destination, profile)
    else:
        start_id, start_snap = nearest_node(origin, nodes)
        end_id, end_snap = nearest_node(destination, nodes)
    if start_id is None or end_id is None:
        return {
            "code": "NoSegment",
            "message": f"No {profile} road was found within 2.5 km of a route endpoint.",
        }

    node_coordinates = (
        nodes.coordinates_for({start_id, end_id})
        if hasattr(nodes, "coordinates_for")
        else nodes
    )
    paths = find_alternative_paths(
        start_id,
        end_id,
        adjacency,
        profile,
        limit=max(1, min(int(alternative_count), 3)),
        coordinates=node_coordinates,
    )
    if not paths:
        return {"code": "NoRoute", "message": f"No {profile} route connects these locations."}

    route_node_ids = {
        node_id
        for node_ids, _edges in paths
        for node_id in node_ids
    }
    if hasattr(nodes, "coordinates_for"):
        node_coordinates = nodes.coordinates_for(route_node_ids)
    routes = []
    for node_ids, edges in paths:
        coordinates = [
            [node_coordinates[node_id][1], node_coordinates[node_id][0]]
            for node_id in node_ids
        ]
        if len(coordinates) == 1:
            coordinates.append(coordinates[0])
        distance = sum(edge[1] for edge in edges)
        duration = sum(edge_duration(edge, profile) for edge in edges)
        routes.append(
            {
                "distance": round(distance, 2),
                "duration": round(duration, 2),
                "geometry": {"type": "LineString", "coordinates": coordinates},
                "legs": [
                    {
                        "distance": round(distance, 2),
                        "duration": round(duration, 2),
                        "steps": route_steps(node_ids, edges, node_coordinates, profile),
                    }
                ],
            }
        )
    return {
        "code": "Ok",
        "routes": routes,
        "waypoints": [
            {
                "name": "",
                "location": [node_coordinates[start_id][1], node_coordinates[start_id][0]],
                "distance": round(start_snap, 2),
            },
            {
                "name": "",
                "location": [node_coordinates[end_id][1], node_coordinates[end_id][0]],
                "distance": round(end_snap, 2),
            },
        ],
    }


def parse_route_path(path):
    parts = urlsplit(path).path.split("/")
    if len(parts) != 5 or parts[1:3] != ["route", "v1"]:
        return None
    profile = parts[3]
    if profile not in SUPPORTED_PROFILES:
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


def make_handler(graph):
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
                    {
                        "ok": True,
                        "profiles": sorted(SUPPORTED_PROFILES),
                        "nodes": graph.node_count,
                    },
                )
                return

            points = parse_route_path(self.path)
            if points is None:
                self.send_json(
                    404,
                    {
                        "code": "NotFound",
                        "message": "Use /route/v1/{walking|driving}/{originLon},{originLat};{destinationLon},{destinationLat}.",
                    },
                )
                return

            profile = urlsplit(self.path).path.split("/")[3]
            route_graph = graph.open()
            try:
                result = route_for_coordinates(
                    points[0],
                    points[1],
                    route_graph,
                    profile=profile,
                )
            finally:
                route_graph.close()
            status = 200 if result["code"] in {"Ok", "NoRoute", "NoSegment"} else 400
            self.send_json(status, result)

        def log_message(self, _format, *_args):
            return

    return RoutingHandler


def main():
    graph = load_graph()
    server = ThreadingHTTPServer(
        (HOST, PORT),
        make_handler(graph),
    )
    print(f"Local Philippines walking/driving router ready at http://{HOST}:{PORT}")
    server.serve_forever()


if __name__ == "__main__":
    main()
