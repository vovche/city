"""Geometry and reproducibility checks for Kamianets schools."""
import hashlib
import itertools
import math
import sys
import unittest
from pathlib import Path

from shapely.geometry import MultiLineString, MultiPoint, Polygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / 'world/cities/kamianets/map/assets/schools'))

from build import HERE, Mesh, SCHOOLS, glb, inputs, read
from castle_kit import DARK
from school_kit import BASE, merged, school
from school_roofs import FELT


class CheckedMesh(Mesh):
    def panel(self, mat, a, b, y0, y1, holes=(), *args, **kwargs):
        for h, k in itertools.combinations(holes, 2):
            if abs(h.s - k.s) < (h.w + k.w) / 2 - 1e-6 and max(h.y, k.y) < min(h.y + h.h, k.y + k.h) - 1e-6:
                raise AssertionError(f'overlap at {a}, {h.s}, {k.s}')
        super().panel(mat, a, b, y0, y1, holes, *args, **kwargs)


def projection(mesh, mat):
    return unary_union([Polygon([(x, z) for (x, y, z), _, _ in tri])
                        for tri in mesh.groups[mat] if tri[0][1][1] > .01])


class SchoolTest(unittest.TestCase):
    def test_schools(self):
        for key in SCHOOLS:
            rings, spec, foot, origin = inputs(key)
            plan = Polygon(rings[0], rings[1:])
            meta = read(HERE / key / 'asset.json')
            for full, field, prefix, limit in [(True, 'model', 'static/asset/', 25000),
                                                (False, 'lod', 'hero_lod_', 1500)]:
                with self.subTest(key=key, full=full):
                    for _ in range(2):
                        mesh = CheckedMesh(full)
                        top = school(mesh, rings, spec, foot)
                        blob, digest, count = glb(mesh, prefix + key, origin)
                        self.assertEqual(digest, meta[field]['sha256'])
                        self.assertLessEqual(count, limit)
                        self.assertAlmostEqual(top, meta['drive']['top'], places=4)
                    self.assertEqual(hashlib.sha256((HERE / key / meta[field]['file']).read_bytes()).hexdigest(),
                                     digest)
                    self.assertNotIn(b'far_window_glass', blob)
                    self.assertIn(b'window_glass', blob)
                    if SCHOOLS[key]['seen']:
                        continue
                    points = {(x, z) for rows in mesh.groups.values() for tri in rows for (x, y, z), _, _ in tri}
                    self.assertTrue(plan.buffer(3.5).covers(MultiPoint(list(points))))
                    lines = []
                    for tri in mesh.groups[BASE]:
                        line = [(x, z) for (x, y, z), _, _ in tri if abs(y - foot + 3) < 1e-6]
                        if len(line) == 2:
                            lines.append(line)
                    base = MultiLineString(lines)
                    self.assertTrue(base.boundary.is_empty)
                    self.assertLess(base.hausdorff_distance(plan.boundary), .1)
                    walls = Polygon(merged(rings[0], True), [merged(r, False) for r in rings[1:]])
                    self.assertLess(plan.boundary.hausdorff_distance(walls.boundary), .01)
                    self.assertLess(walls.symmetric_difference(projection(mesh, FELT)).area, .001)

    def test_seen(self):
        for key, axes in {'special-school': 12, 'special-school-22': 12}.items():
            street = SCHOOLS[key]['spec']['edges'][16 if key == 'special-school' else 0]
            ground = [row for row in street['openings'] if row[1] < 1]
            self.assertEqual(len(ground), axes)  # 25 on the photograph, one of them over the gateway
        floors = {inputs(key)[2] + min(row[0] for row in read(HERE / 'ground.json')[key]) for key in
                  ('special-school', 'special-school-22')}
        self.assertAlmostEqual(min(floors), max(floors))  # one house on the street, one floor
        self.assertEqual({key for key, entry in SCHOOLS.items() if entry['seen']},
                         {'school-1', 'school-5', 'school-8', 'school-9', 'lyceum', 'special-school',
                          'special-school-22', 'sport-school', 'school-11'})

    def test_a_house_round_a_yard_keeps_its_own_collider(self):
        for key, rings in read(HERE / 'plan.json').items():
            self.assertEqual(read(HERE / key / 'asset.json').get('outerRingOnly', False), len(rings) > 1, key)

    def test_gateway(self):
        ring = [(0, 0), (0, 18), (12, 18), (12, 0)]
        mesh = CheckedMesh()
        gate = dict(edge=0, kind='gate', width=3, height=4, arch=1.5, leaf='metal_painted__5a1f27')
        school(mesh, [ring], dict(storeys=2, doors=[gate], edges={0: dict(openings=[])}, ground=lambda p: 0), .7)
        dark = [p for tri in mesh.groups[DARK] for p, _, _ in tri]
        self.assertAlmostEqual(min(y for _, y, _ in dark), 0)
        self.assertAlmostEqual(max(y for _, y, _ in dark), 4)

    def test_hip(self):
        for ring in [[(0, 0), (0, 16), (6, 16), (6, 6), (24, 6), (24, 0)],
                     [(0, 0), (0, 18), (6, 18), (6, 6), (19, 6), (19, 18), (25, 18), (25, 0)]]:
            for angle in (0, .45):
                c, s = math.cos(angle), math.sin(angle)
                rotated = [(x * c - z * s, x * s + z * c) for x, z in ring]
                mesh = CheckedMesh()
                school(mesh, [rotated], dict(storeys=2, roof='hip', doors=[]), .4)
                cover = projection(mesh, 'roof_slate__706b66')
                self.assertLess(Polygon(rotated).difference(cover).area, 1e-6)

    def test_facade(self):
        ring = [(0, 0), (0, 18), (12, 18), (12, 0)]
        mesh = CheckedMesh()
        accent = 'plaster_smooth__deb676'
        spec = dict(storeys=3, doors=[dict(edge=0, s=.5, portico=2, columns=4)],
                    edges={1: dict(blank=True), 2: dict(tall=True),
                           3: dict(count=2, first=3, bay=5, rows=[2])},
                    trim=accent, belt=accent, corner=accent, arch=[2], panels=accent,
                    pipes=True, cornice=[.25, .18], pilasters=accent, roof='gable', chimneys=2)
        school(mesh, [ring], spec, .65)
        glass = [p for tri in mesh.groups['window_glass'] for p, _, _ in tri]
        self.assertFalse(any(abs(p[2] - 17.86) < .001 for p in glass))
        self.assertEqual({round(y, 2) for (x, y, z) in glass if abs(x - 11.86) < .001}, {1.55, 10.05})
        self.assertTrue(all(y > 4 for x, y, z in glass if abs(z - .14) < .001))
        self.assertIn(accent, mesh.groups)

    def test_parts(self):
        whole = [(0, 0), (0, 16), (30, 16), (30, 0)]
        left = [(0, 0), (0, 16), (10, 16), (10, 0)]
        right = [(10, 0), (10, 16), (30, 16), (30, 0)]
        for lower in (right, 'whole'):
            mesh = CheckedMesh()
            parts = [dict(ring=lower, storeys=1), dict(ring=left, storeys=3)]
            school(mesh, [whole], dict(parts=parts, doors=[]), .5)
            shared = [y for tri in mesh.groups['brick_silicate__d2cbb9']
                      if all(abs(p[0] - 10) < 1e-6 for p, _, _ in tri) for (_, y, _), _, _ in tri]
            self.assertAlmostEqual(min(shared), 3.8)
            self.assertAlmostEqual(projection(mesh, FELT).area, 480)


if __name__ == '__main__':
    unittest.main()
