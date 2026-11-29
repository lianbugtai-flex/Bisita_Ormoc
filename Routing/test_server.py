import sqlite3
import tempfile
import unittest
from pathlib import Path

from build_graph import initialize_graph_database
from routing_common import is_within_philippines
from server import (
    build_spatial_index,
    load_graph,
    nearest_node,
    parse_route_path,
    route_for_coordinates,
)


class LocalRouterTests(unittest.TestCase):
    def setUp(self):
        self.start = [11.0045944, 124.6089007]
        self.end = [11.008, 124.603]
        self.nodes = {
            "start": self.start,
            "north": [11.006, 124.609],
            "west": [11.005, 124.606],
            "end": self.end,
        }
        self.adjacency = {
            "start": [
                ("north", 100, 100, 45, "slow-a", "Long Way", "residential", True, True),
                ("west", 70, 40, 60, "fast-a", "Short Way", "residential", True, True),
            ],
            "north": [
                ("start", 100, 100, 45, "slow-a", "Long Way", "residential", True, True),
                ("end", 100, 100, 45, "slow-b", "Long Way", "residential", True, True),
            ],
            "west": [
                ("start", 70, 40, 60, "fast-a", "Short Way", "residential", True, True),
                ("end", 70, 40, 60, "fast-b", "Another Way", "residential", True, True),
            ],
            "end": [
                ("north", 100, 100, 45, "slow-b", "Long Way", "residential", True, True),
                ("west", 70, 40, 60, "fast-b", "Another Way", "residential", True, True),
            ],
        }

    def test_returns_fastest_walking_route_and_an_alternative(self):
        response = route_for_coordinates(
            self.start,
            self.end,
            self.nodes,
            self.adjacency,
            profile="walking",
        )

        self.assertEqual(response["code"], "Ok")
        self.assertEqual(len(response["routes"]), 2)
        self.assertEqual(response["routes"][0]["distance"], 140)
        self.assertEqual(response["routes"][0]["duration"], 80)
        self.assertEqual(response["routes"][1]["distance"], 200)
        self.assertEqual(
            response["routes"][0]["geometry"]["coordinates"],
            [
                [self.start[1], self.start[0]],
                [self.nodes["west"][1], self.nodes["west"][0]],
                [self.end[1], self.end[0]],
            ],
        )
        self.assertEqual(response["routes"][0]["legs"][0]["steps"][-1]["maneuver"]["type"], "arrive")

    def test_returns_driving_route_duration(self):
        response = route_for_coordinates(
            self.start,
            self.end,
            self.nodes,
            self.adjacency,
            profile="driving",
        )

        self.assertEqual(response["code"], "Ok")
        self.assertEqual(response["routes"][0]["distance"], 200)
        self.assertEqual(response["routes"][0]["duration"], 90)

    def test_rejects_points_outside_philippines(self):
        response = route_for_coordinates(
            [22.0, 124.6],
            self.end,
            self.nodes,
            self.adjacency,
        )
        self.assertEqual(response["code"], "InvalidUrl")

    def test_accepts_walking_and_driving_osrm_route_urls(self):
        self.assertEqual(
            parse_route_path(
                "/route/v1/walking/124.6089007,11.0045944;124.603,11.008?steps=true"
            ),
            (tuple(self.start), tuple(self.end)),
        )
        self.assertEqual(
            parse_route_path("/route/v1/driving/124.6089007,11.0045944;124.603,11.008"),
            (tuple(self.start), tuple(self.end)),
        )
        self.assertIsNone(parse_route_path("/route/v1/cycling/124.6,11;124.7,11"))

    def test_sqlite_graph_supports_indexed_nearest_nodes_and_one_way_edges(self):
        with tempfile.TemporaryDirectory() as directory:
            graph_path = Path(directory) / "graph.sqlite3"
            connection = sqlite3.connect(graph_path)
            initialize_graph_database(connection)
            node_rows = [
                (1, self.start[0], self.start[1]),
                (2, self.end[0], self.end[1]),
                (3, 11.0046, 124.6089),
            ]
            connection.executemany(
                "INSERT INTO nodes (id, latitude, longitude) VALUES (?, ?, ?)",
                node_rows,
            )
            connection.executemany(
                "INSERT INTO node_spatial "
                "(id, min_longitude, max_longitude, min_latitude, max_latitude) "
                "VALUES (?, ?, ?, ?, ?)",
                [
                    (node_id, longitude, longitude, latitude, latitude)
                    for node_id, latitude, longitude in node_rows
                ],
            )
            connection.executemany(
                "INSERT INTO edges "
                "(source, target, distance, walking_duration, driving_duration, "
                "way_id, name, highway, walking_allowed, driving_allowed) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                [
                    (1, 2, 70, 50, 20, 1, "One Way", "primary", 1, 1),
                    (2, 1, 70, 50, 20, 1, "One Way", "primary", 1, 0),
                    (3, 1, 70, 50, 20, 2, "Footpath", "footway", 1, 0),
                    (1, 3, 70, 50, 20, 2, "Footpath", "footway", 1, 0),
                ],
            )
            connection.execute(
                "CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)"
            )
            connection.execute(
                "INSERT INTO metadata (key, value) VALUES ('node_count', '3')"
            )
            connection.commit()
            connection.close()

            graph = load_graph(graph_path)
            self.assertEqual(graph.node_count, 3)
            with graph.open() as session:
                nearest_id, distance = session.nearest_node([11.0046, 124.6089])
                self.assertEqual(nearest_id, 3)
                self.assertLess(distance, 5)
                driving_nearest_id, _ = session.nearest_node(
                    [11.0046, 124.6089],
                    "driving",
                )
                self.assertEqual(driving_nearest_id, 1)
                self.assertEqual(len(session.neighbors(1, "driving")), 1)
                self.assertEqual(len(session.neighbors(2, "driving")), 0)
                self.assertEqual(len(session.neighbors(2, "walking")), 1)
                forward_route = route_for_coordinates(
                    self.start,
                    self.end,
                    session,
                    profile="driving",
                )
                reverse_route = route_for_coordinates(
                    self.end,
                    self.start,
                    session,
                    profile="driving",
                )
                self.assertEqual(forward_route["code"], "Ok")
                self.assertEqual(forward_route["routes"][0]["distance"], 70)
                self.assertEqual(reverse_route["code"], "NoRoute")

    def test_one_way_graph_allows_reverse_walking_but_not_reverse_driving(self):
        one_way_adjacency = {
            "start": [
                ("end", 70, 50, 20, "one-way", "One Way", "primary", True, True)
            ],
            "end": [
                ("start", 70, 50, 20, "one-way", "One Way", "primary", True, False)
            ],
        }

        walking_route = route_for_coordinates(
            self.end,
            self.start,
            self.nodes,
            one_way_adjacency,
            profile="walking",
        )
        driving_route = route_for_coordinates(
            self.end,
            self.start,
            self.nodes,
            one_way_adjacency,
            profile="driving",
        )
        self.assertEqual(walking_route["code"], "Ok")
        self.assertEqual(driving_route["code"], "NoRoute")

    def test_spatial_index_finds_nearest_node_within_local_cells(self):
        spatial_index = build_spatial_index(self.nodes)
        nearest_id, distance = nearest_node(
            [11.0046, 124.6089],
            self.nodes,
            spatial_index,
        )
        self.assertEqual(nearest_id, "start")
        self.assertLess(distance, 5)

    def test_philippines_location_guard_uses_country_bounds(self):
        self.assertTrue(is_within_philippines(11.0, 124.6))
        self.assertFalse(is_within_philippines(35.0, 139.0))


if __name__ == "__main__":
    unittest.main()
