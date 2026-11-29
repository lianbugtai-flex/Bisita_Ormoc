import unittest

from build_graph import allowed_mode


class GraphBuildAccessTests(unittest.TestCase):
    def test_denies_restricted_access_unless_mode_is_explicitly_permitted(self):
        self.assertFalse(allowed_mode("private", None))
        self.assertTrue(allowed_mode("private", "yes"))
        self.assertFalse(allowed_mode(None, "no"))

    def test_general_access_applies_when_mode_specific_access_is_missing(self):
        self.assertTrue(allowed_mode("yes", None))
        self.assertFalse(allowed_mode("private", None))


if __name__ == "__main__":
    unittest.main()
