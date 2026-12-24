"""The fast search gives exactly what the plain loop over all segments gives."""
import random
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'generator'))
from near_segments import NearSegments, nearest_of, segments  # noqa: E402


class NearSegmentsTest(unittest.TestCase):
    def test_same_answer_as_the_plain_loop(self):
        rng = random.Random(7)
        lines = []
        for owner in range(300):
            x, z = rng.uniform(-400, 400), rng.uniform(-400, 400)
            points = [(x, z)]
            for _ in range(rng.randrange(0, 6)):
                x, z = x + rng.choice((0, 0, rng.uniform(-60, 60))), z + rng.uniform(-60, 60)
                points.append((x, z))
            lines.append((owner, points))
        rows, index = segments(lines), NearSegments(lines)
        for _ in range(2000):
            x, z = rng.uniform(-500, 500), rng.uniform(-500, 500)
            far = rng.choice((5.0, 40.0, 1e9))
            self.assertEqual(index.nearest(x, z, far), nearest_of(rows, x, z, far))

    def test_the_first_of_equal_ones_wins(self):
        lines = [('a', [(0, 0), (10, 0)]), ('b', [(10, 0), (20, 0)]), ('c', [(10, 0), (10, 9)])]
        self.assertEqual(NearSegments(lines).nearest(10, -3)[1], 'a')
        self.assertEqual(NearSegments(lines[1:]).nearest(10, -3)[1], 'b')

    def test_nothing_near(self):
        self.assertIsNone(NearSegments([]).nearest(0, 0))
        self.assertIsNone(NearSegments([('dot', [(1, 1), (1, 1)])]).nearest(0, 0))
        self.assertIsNone(NearSegments([('a', [(0, 0), (1, 0)])]).nearest(0, 9, 9.0))


if __name__ == '__main__':
    unittest.main()
