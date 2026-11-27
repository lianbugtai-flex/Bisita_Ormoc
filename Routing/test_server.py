import gzip
import json
import tempfile
import unittest
from pathlib import Path

from routing_common import load_ormoc_boundary
from server import load_graph, parse_route_path, route_for_coordinates


class LocalRouterTests(unittest.TestCase):
    def setUp(self):
        self.boundary = load_ormoc_boundary()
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
                ("north", 100, 100, "slow-a", "Long Way", "residential"),
                ("west", 70, 40, "fast-a", "Short Way", "residential"),
            ],
            "north": [
                ("start", 100, 100, "slow-a", "Long Way", "residential"),
                ("end", 100, 100, "slow-b", "Long Way", "residential"),
            ],
            "west": [
                ("start", 70, 40, "fast-a", "Short Way", "residential"),
                ("end", 70, 40, "fast-b", "Another Way", "residential"),
            ],
            "end": [
                ("north", 100, 100, "slow-b", "Long Way", "residential"),
                ("west", 70, 40, "fast-b", "Another Way", "residential"),
            ],
        }

    def test_returns_fastest_walkable_road_geometry_and_steps(self):
        response = route_for_coordinates(
            self.start,
            self.end,
            self.nodes,
            self.adjacency,
            self.boundary,
        )

        self.assertEqual(response["code"], "Ok")
        self.assertEqual(response["routes"][0]["distance"], 140)
        self.assertEqual(response["routes"][0]["duration"], 80)
        self.assertEqual(
            response["routes"][0]["geometry"]["coordinates"],
            [
                [self.start[1], self.start[0]],
                [self.nodes["west"][1], self.nodes["west"][0]],
                [self.end[1], self.end[0]],
            ],
        )
        self.assertEqual(response["routes"][0]["legs"][0]["steps"][-1]["maneuver"]["type"], "arrive")

    def test_rejects_points_outside_ormoc(self):
        response = route_for_coordinates(
            [11.3, 124.6],
            self.end,
            self.nodes,
            self.adjacency,
            self.boundary,
        )
        self.assertEqual(response["code"], "InvalidUrl")

    def test_parses_osrm_walking_route_url(self):
        self.assertEqual(
            parse_route_path(
                "/route/v1/walking/124.6089007,11.0045944;124.603,11.008?steps=true"
            ),
            (tuple(self.start), tuple(self.end)),
        )
        self.assertIsNone(parse_route_path("/route/v1/driving/124.6,11;124.7,11"))

    def test_load_graph_excludes_nodes_not_used_by_walkable_edges(self):
        graph = {
            "nodes": {
                "start": self.start,
                "end": self.end,
                "unused": [11.0045, 124.6088],
            },
            "edges": [["start", "end", 70, 50, "road", "Road", "residential"]],
        }
        with tempfile.TemporaryDirectory() as directory:
            graph_path = Path(directory) / "graph.json.gz"
            with gzip.open(graph_path, "wt", encoding="utf-8") as output:
                json.dump(graph, output)

            nodes, adjacency = load_graph(graph_path)

        self.assertEqual(set(nodes), {"start", "end"})
        self.assertNotIn("unused", adjacency)


if __name__ == "__main__":
    unittest.main()
