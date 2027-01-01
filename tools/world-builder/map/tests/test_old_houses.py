"""Old town houses: roofs cover any footprint, walls carry openings, nothing depends on chance."""
import hashlib
import math
import sys
import unittest
from pathlib import Path

from shapely.geometry import Polygon

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import old_houses  # noqa: E402
import old_roofs  # noqa: E402
import old_streets  # noqa: E402
import old_walls  # noqa: E402

BOX = [(0, 0), (20, 0), (20, 10), (0, 10)]
ELL = [(0, 0), (30, 0), (30, 9), (10, 9), (10, 25), (0, 25)]
SKEW = [(0, 0), (22, 3), (20, 14), (-1, 11)]


class OldHouses(unittest.TestCase):
    def test_hip_roof_covers_its_house(self):
        for ring in (BOX, SKEW):
            roof = old_roofs.Roof(ring, [(0, 0), (1, 0.5)])
            flat = sum(Polygon([(x, z) for x, _, z in face]).area for _, face in roof.faces())
            self.assertAlmostEqual(flat, Polygon(ring).area, delta=0.05)
        self.assertAlmostEqual(old_roofs.Roof(BOX, [(0, 0), (1, 0.5)]).top(), 2.5, places=3)

    def test_gable_rises_to_the_ridge(self):
        roof = old_roofs.Roof(BOX, [(0, 0), (1, 0.5)], gables=(1,) if old_roofs.outward(BOX)[1][0] else (0,))
        side = next(iter(roof.gables))
        self.assertGreater(max(h for _, h in roof.gable(side)), 2.0)

    def test_wings_cover_a_corner_house(self):
        parts = old_roofs.wings(Polygon(ELL))
        self.assertEqual(len(parts), 2)
        left = Polygon(ELL)
        for part in parts:
            left = left.difference(Polygon(part))
        self.assertLess(left.area, 1)

    def test_walls_are_seen_from_outside(self):
        for a, b, n, d, out in old_roofs.edges(old_roofs.outward(ELL)):
            p = ((a[0] + b[0]) / 2 + out[0] * .1, (a[1] + b[1]) / 2 + out[1] * .1)
            from shapely.geometry import Point
            self.assertFalse(Polygon(ELL).contains(Point(p)))

    def test_passage_reaches_the_street(self):
        for kind in ('round', 'square'):
            spec = dict(old_houses.guess(3, 200, 20), passage=kind)
            mesh = old_houses.Flat()
            old_houses.house(mesh, BOX, spec, lambda x, z: 2, lambda a, b: a[1] == b[1] == 10)
            points = [p for tri in mesh.groups[old_walls.PASSAGE] for p in tri]
            width = max(x for x, _, _ in points) - min(x for x, _, _ in points)
            self.assertTrue(2.6 <= width <= 3.0)
            self.assertLessEqual(min(y for _, y, _ in points), 2)
            self.assertTrue(all(z >= 10.08 for _, _, z in points))

    def test_flat_balcony(self):
        mesh = old_houses.Flat()
        old_walls.balcony(mesh, lambda s, o: (s, o), (1, 0), (0, 1), 0, 4)
        self.assertIn(old_walls.IRON, mesh.groups)
        self.assertIn('stone_plinth__bdb6a4', mesh.groups)
        self.assertLessEqual(sum(map(len, mesh.groups.values())), 40)

    def test_neighbour_paint(self):
        for seed in range(100):
            first = old_houses.guess(seed, 200, 20)['wall']
            second = old_houses.guess(seed, 200, 20, avoid={first})
            self.assertNotEqual(first, second['wall'])
            self.assertEqual(second, old_houses.guess(seed, 200, 20, avoid=[first]))

    def test_lower_storey_paint(self):
        specs = [old_houses.guess(seed, 200, 20, levels=2) for seed in range(5000)]
        painted = [s for s in specs if s.get('ground') in old_houses.GROUND]
        self.assertAlmostEqual(len(painted) / len(specs), .45, delta=.03)
        self.assertTrue(all(s['belt'] and s['trim'] == old_walls.TRIM for s in painted))
        self.assertLessEqual(sum(s.get('ground', s['wall']) == old_walls.STONE for s in specs), 500)
        self.assertLessEqual(sum(s['wall'] in (old_walls.STONE, old_walls.BRICK) for s in specs), 300)

    def test_dress_keeps_the_other_rules(self):
        kept = ('wall', 'roof', 'floors', 'passage', 'shops', 'ground', 'dormers')
        plain, dress = [], old_houses.old_dress.dress
        specs = [old_houses.guess(seed, 200, 20) for seed in range(2000)]
        old_houses.old_dress.dress = lambda spec, *_: spec
        try:
            plain = [old_houses.guess(seed, 200, 20) for seed in range(2000)]
        finally:
            old_houses.old_dress.dress = dress
        self.assertEqual([[s.get(k) for k in kept] for s in plain], [[s.get(k) for k in kept] for s in specs])
        for key, share in (('pipes', .65), ('hood', .35), ('bars', .15), ('pairs', .14)):
            self.assertAlmostEqual(sum(bool(s.get(key)) for s in specs) / len(specs), share, delta=.05)

    def test_attic_stands_over_the_street_wall(self):
        spec = dict(old_houses.guess(3, 200, 20, levels=2), attic='gable', trim=old_walls.TRIM, dormers=0)
        bare = {k: v for k, v in spec.items() if k != 'attic'}
        size = []
        for look in (spec, bare):
            mesh = old_houses.Flat()
            old_houses.house(mesh, BOX, look, lambda x, z: 2, lambda a, b: a[1] == b[1] == 10)
            size.append(sum(map(len, mesh.groups.values())))
        self.assertTrue(0 < size[0] - size[1] < 80)

    def test_streets_are_found_in_metres(self):
        from shapely.geometry import Point
        xy = lambda lon, lat: ((lon - 26.5) * 73000, (48.6 - lat) * 111000)
        tree = old_streets.street_tree([[(26.5, 48.6), (26.501, 48.6)]], xy)
        self.assertEqual(list(tree.query_nearest(Point(30, 8), max_distance=24)), [0])
        self.assertEqual(len(tree.query_nearest(Point(30, 80), max_distance=24)), 0)

    def test_authored_house(self):
        spec = dict(wall='plaster', trim='trim', roof='roof', floors=[3.5, 3.3], step=3, window=[1, 1.6],
                    doors={2: 'gate'}, belt=True, storeys={'1': {'balconies': [2]}})
        mesh = old_houses.Flat()
        old_houses.house(mesh, BOX, spec, lambda x, z: 0)
        # The mesh of the rules before guesses had passages and balconies of their own.
        rows = sorted((name, [[round(v, 3) + 0.0 for v in p] for tri in tris for p in tri]) for name, tris in mesh.groups.items())
        self.assertEqual(hashlib.sha256(repr(rows).encode()).hexdigest(),
                         '58a0d7521f871f1eeb1701f93c7b467bdab518b0b4bf096529001946eb016b4e')

    def test_every_guess_builds(self):
        for seed in range(60):
            for ring in (BOX, ELL, SKEW, [(0, 0), (7, 0), (7, 6), (0, 6)]):
                mesh = old_houses.Flat()
                area = Polygon(ring).area
                spec = old_houses.guess(seed, area, 20)
                foot, floor, eave, top = old_houses.house(mesh, ring, spec, lambda x, z: 0.1 * x)
                self.assertTrue(foot < floor < eave < top < 25)
                self.assertTrue(all(math.isfinite(v) for rows in mesh.groups.values() for t in rows for p in t for v in p))
                self.assertIn(old_houses.GLASS, mesh.groups)
                self.assertEqual(spec, old_houses.guess(seed, area, 20))


if __name__ == '__main__':
    unittest.main()
