import math
import sys
import unittest
from pathlib import Path

from shapely.geometry import LineString, Polygon, box

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import village_halls as halls  # noqa: E402
import village_houses as vh  # noqa: E402
import village_yards as yards  # noqa: E402

CORNERS = [(0.0, 0.0), (10.0, 0.0), (10.0, 7.0), (0.0, 7.0)]


def road_at(z):
    return lambda x, _z: (x, z)


def build(corners=CORNERS, area=70.0, roads=road_at(30.0), blocked=lambda ring: False):
    return vh.build(corners, area, [10.0, 10.2, 10.1, 10.0], roads, blocked)


def door_outs(parts):
    """Outward normals of the walls that carry the door."""
    return [out for *_, out, uv in parts[vh.WALL] if int(uv[0][0]) // vh.KIND_STEP == vh.COTTAGE_DOOR]


class VillageHouses(unittest.TestCase):
    def test_same_footprint_same_house(self):
        self.assertEqual(build(), build())

    def test_one_door_and_pitched_roof(self):
        parts, top = build()
        self.assertEqual(len(door_outs(parts)), 2)  # the two triangles of one wall
        self.assertTrue(any(name.startswith('roof_') for name in parts))
        self.assertGreater(top, 13.5)

    def test_door_faces_the_road_or_a_side_never_the_back(self):
        for x in range(0, 400, 37):
            corners = [(x + a, b) for a, b in CORNERS]
            parts, _ = build(corners, roads=road_at(30.0))
            self.assertGreaterEqual(door_outs(parts)[0][2], -0.01, x)

    def test_nothing_in_front_of_a_blocked_porch(self):
        free, _ = build()
        shut, _ = build(blocked=lambda ring: True)
        self.assertNotIn(vh.CONCRETE, shut)
        self.assertIn(vh.CONCRETE, free)

    def test_porch_is_outside_the_door_wall(self):
        parts, _ = build()
        nx, _, nz = door_outs(parts)[0]
        for tri in parts[vh.CONCRETE]:
            for x, _, z in tri[:3]:
                out = (x - 5.0) * nx + (z - 3.5) * nz
                self.assertGreaterEqual(out, (5.0 if abs(nx) > 0.5 else 3.5) - 0.01)

    def test_walls_are_wound_as_the_shader_reads_them(self):
        parts, _ = build()
        for p0, p1, p2, (nx, _, nz), uv in parts[vh.WALL]:
            for a, b, ua, ub in ((p0, p1, uv[0], uv[1]), (p1, p2, uv[1], uv[2])):
                along = (b[0] - a[0]) * nz - (b[2] - a[2]) * nx
                if abs(along) > 0.1:
                    self.assertGreater((ub[0] - ua[0]) * along, 0)

    def test_small_footprint_is_a_shed(self):
        parts, _ = build([(0, 0), (6, 0), (6, 4), (0, 4)], 24.0)
        self.assertNotIn(vh.WALL, parts)
        self.assertNotIn(vh.CONCRETE, parts)

    def test_stays_on_the_footprint_apart_from_eaves_and_porch(self):
        parts, _ = build()
        reach = box(-0.5, -0.5, 10.5, 7.5).buffer(vh.PORCH_DEPTH_M)
        for tris in parts.values():
            for tri in tris:
                for x, _, z in tri[:3]:
                    self.assertTrue(reach.covers(LineString([(x, z), (x, z)]).centroid))

    def test_only_villages_and_only_known_tags(self):
        villages = [{'id': 'v', 'x': 0, 'z': 0, 'radius': 100}]
        self.assertTrue(vh.wanted(villages, None, 5, 3))
        self.assertFalse(vh.wanted(villages, 'church', 5, 3))
        self.assertFalse(vh.wanted(villages, None, 500, 3))


class Plot(unittest.TestCase):
    ROAD = ((5.0, 20.0), (1.0, 0.0), 2.8)

    def test_fence_stands_between_house_and_asphalt_with_a_gate_gap(self):
        runs, gate = yards.plot_lines(CORNERS, self.ROAD, [])
        for line in runs + [gate]:
            for _, z in line.coords:
                self.assertLessEqual(z, 20.0 - 2.8 - yards.FENCE_BEHIND_ROAD_M + 0.01)
        for line in runs:
            self.assertLess(line.intersection(gate).length, 0.01)

    def test_house_far_from_the_road_has_no_fence(self):
        self.assertEqual(yards.plot_lines(CORNERS, ((5.0, 60.0), (1.0, 0.0), 2.8), []), (None, None))

    def test_neighbour_shares_the_room_between(self):
        neighbour = [(x + 16.0, z) for x, z in CORNERS]
        runs, _ = yards.plot_lines(CORNERS, self.ROAD, [neighbour])
        self.assertLessEqual(max(x for line in runs for x, _ in line.coords), 13.01)



class Painted(unittest.TestCase):
    def test_painted_surfaces_carry_coordinates(self):
        for x in range(0, 300, 23):
            parts, _ = build([(x + a, b) for a, b in CORNERS])
            for name, tris in parts.items():
                if '__' in name:
                    self.assertTrue(all(tri[4] for tri in tris), name)



class Orchard(unittest.TestCase):
    def test_trees_stand_behind_the_house_and_only_on_free_ground(self):
        trees = yards.orchard(5.0, 3.5, (5.0, 20.0), 4.0, lambda x, z: True)
        self.assertEqual(len(trees), yards.FRUIT_TREES)
        self.assertTrue(all(z < 3.5 - 4.0 for _, z, _ in trees))
        self.assertEqual(yards.orchard(5.0, 3.5, (5.0, 20.0), 4.0, lambda x, z: False), [])



L_SHAPE = Polygon([(0, 0), (30, 0), (30, 10), (12, 10), (12, 26), (0, 26)])


class Halls(unittest.TestCase):
    def test_l_shape_is_two_wings_inside_the_outline(self):
        parts = halls.wings(L_SHAPE)
        self.assertEqual(len(parts), 2)
        for corners in parts:
            self.assertLess(Polygon(corners).difference(L_SHAPE.buffer(0.1)).area, 0.5)
        self.assertGreater(sum(Polygon(c).area for c in parts), 0.95 * L_SHAPE.area)

    def test_what_a_large_footprint_is(self):
        self.assertEqual(halls.classify('ruins', 400, 30, 13, 20, False), 'ruin')
        self.assertEqual(halls.classify(None, 360, 30, 12, 25, True), 'flats')
        self.assertEqual(halls.classify(None, 900, 70, 13, 100, False), 'farm')
        self.assertEqual(halls.classify(None, 360, 22, 17, 20, False), 'shop')
        self.assertEqual(halls.classify(None, 900, 33, 30, 20, False), 'public')

    def test_every_kind_has_walls_and_winged_houses_one_door(self):
        for kind in ('flats', 'farm', 'shop', 'public', 'ruin'):
            parts, top, rects = halls.build(L_SHAPE, kind, [10.0] * 4, road_at(40.0))
            self.assertEqual(len(rects), 2, kind)
            self.assertGreater(top, 10.5, kind)
            self.assertEqual(any(n.startswith('roof') for n in parts), kind != 'ruin', kind)
        parts, _, _ = halls.build(L_SHAPE, 'house', [10.0] * 4, road_at(40.0))
        self.assertEqual(len(door_outs(parts)), 2)


class Fences(unittest.TestCase):
    def test_gate_leaves_swing_into_the_yard_and_leave_the_way_open(self):
        leaves = yards.open_gate(LineString([(0, 10), (3.2, 10)]), 1.0, 0.0)
        for leaf in leaves:
            self.assertLess(leaf.coords[1][1], 10)
        self.assertEqual({leaf.coords[0][0] for leaf in leaves}, {0.0, 3.2})


if __name__ == '__main__':
    unittest.main()
