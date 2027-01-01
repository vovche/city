"""Shop signs of Kamianets: words from the map, boards on free wall, readable from the street."""
import json
import math
import sys
import unittest
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import Point, Polygon

MAP = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(MAP / 'generator'), str(MAP / 'kamianets')]
import place_list  # noqa: E402
import sign_list  # noqa: E402
import signs  # noqa: E402
from sign_sight import Sight  # noqa: E402
from sign_walls import Scene, Wall  # noqa: E402

PLACE = MAP.parents[2] / 'world/cities/kamianets/map'


def quad(x0, x1, y0, y1, z):
    a, b, c, d = (x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)
    return np.array([[a, b, c], [a, c, d]], float)


def street_wall(*extra):
    """A wall 20 m long that looks south (+z), with ground before it."""
    ground = np.array([[(-5, 0, 0), (25, 0, 0), (25, 0, 9)], [(-5, 0, 0), (25, 0, 9), (-5, 0, 9)]], float)
    scene = Scene([('plaster', quad(0, 20, -1, 7, 0)), ('ground_grass_0', ground), *extra], [(0, -1, 20, 1)])
    wall = Wall((0, 0), (20, 0), (0, 1))
    wall.survey(scene, scene.near(-1, -1, 21, 3))
    return wall


def outer(relation):
    return next(member['geometry'] for member in relation['members'] if member['role'] == 'outer')


class ShopSigns(unittest.TestCase):
    def test_words(self):
        named = {'type': 'node', 'id': 1, 'tags': {'shop': 'convenience', 'name': 'Гастроном "Ранок"'}}
        self.assertEqual(sign_list.words(named), ('Гастроном «Ранок»', True))
        self.assertEqual(sign_list.words({'type': 'node', 'id': 2, 'tags': {'shop': 'bicycle'}}), ('ВЕЛОСИПЕДИ', False))

    def test_the_committed_list_is_the_one_of_the_map(self):
        listed = json.loads((PLACE / 'signs/signs.json').read_text(encoding='utf-8'))['signs']
        fresh = sign_list.signs(json.loads((PLACE / 'inputs/osm.json').read_text(encoding='utf-8'))['elements'])
        self.assertEqual([{k: v for k, v in s.items() if k not in ('sheet', 'box', 'key', 'across')} for s in listed], fresh)
        for sign in listed:
            x, y, w, h = sign['box']
            self.assertTrue(0 <= x and 0 <= y and x + w <= 1024 and y + h <= 1024, sign['osm'])
            self.assertTrue((PLACE / f"signs/sheet-{sign['sheet']}.png").is_file())

    def test_the_sheets_leave_room_for_other_pictures(self):
        # The game has 24 layers for the pictures of a map; about ten go to fences, roads and rooms.
        self.assertLessEqual(len(list((PLACE / 'signs').glob('sheet-*.png'))), 11)

    def test_fixed_boards_look_away_from_the_house(self):
        elements = {f"{e['type']}/{e['id']}": e for e in json.loads((PLACE / 'inputs/osm.json').read_text(encoding='utf-8'))['elements']}
        for house, fixed in sign_list.FIXED.items():
            if isinstance(house, int):  # stands on no outline of the map
                continue
            outline = elements[{'node/8111375725': 'way/103475116'}.get(house, house)]      # a restaurant and its house
            (ax, az), (bx, bz) = fixed['front']
            length = math.dist((ax, az), (bx, bz))
            x, z = (ax + bx) / 2, (az + bz) / 2
            nx, nz = (bz - az) / length, -(bx - ax) / length
            ring = Polygon([((p['lon'] - 26.57424) * 111320 * math.cos(math.radians(48.6765)), (48.6765 - p['lat']) * 110574)
                            for p in outline.get('geometry') or outer(outline)])
            self.assertFalse(ring.contains(Point(x + nx * 2, z + nz * 2)), house)
            self.assertTrue(ring.contains(Point(x - nx * 2, z - nz * 2)), house)

    def test_right_hand_side_of_the_reader(self):
        # Facing a wall that looks south, the reader looks north and has the east on the right.
        for a, b in (((0, 0), (20, 0)), ((20, 0), (0, 0))):
            wall = Wall(a, b, (0, 1))
            self.assertEqual(tuple(wall.a), (0, 0))
            self.assertEqual(tuple(wall.d), (1, 0))

    def test_a_board_keeps_off_windows(self):
        windows = [('window_glass', quad(x, x + 1.4, 0.9, 3.3, 0.02)) for x in range(1, 19, 3)]
        wall = street_wall(*windows)
        _, middle, foot, depth = wall.places(4, 0.72, 10, 2.2, 5.0)
        self.assertGreaterEqual(foot, 3.2)
        self.assertLess(foot + 0.72, 7)
        self.assertLess(abs(middle - 10), 1)
        self.assertAlmostEqual(depth, 0, places=3)

    def test_two_shops_do_not_share_a_place(self):
        wall = street_wall()
        first = wall.places(4, 0.72, 10, 2.2, 5.0)
        wall.occupy(first[1], first[2], 4, 0.72)
        second = wall.places(4, 0.72, 10, 2.2, 5.0)
        self.assertTrue(abs(first[1] - second[1]) >= 4 or abs(first[2] - second[2]) >= 0.72)

    def test_no_wall_no_board(self):
        self.assertIsNone(street_wall().places(21, 0.72, 10, 2.2, 5.0))
        self.assertIsNone(street_wall(('window_glass', quad(0, 20, 0, 7, 0.02))).places(4, 0.72, 10, 2.2, 5.0))

    def test_a_door_of_the_house_serves_the_shop(self):
        wall = street_wall(('door_wood', quad(9, 10, 0, 2.2, 0.05)))
        self.assertTrue(wall.has_door(10, 3))
        self.assertFalse(wall.has_door(17, 3))
        self.assertAlmostEqual(wall.ground_at(5), 0)

    def test_trees_before_the_wall(self):
        wall = Wall((0, 0), (20, 0), (0, 1))
        found = signs.trunks(np.array([[5.0, 4.0], [5.0, -4.0], [9.0, 30.0]]), wall)
        self.assertEqual(found.tolist(), [5.0])

    def test_places_say_their_name_or_their_trade(self):
        elements = [{'type': 'node', 'id': 1, 'tags': {'amenity': 'cafe', 'name': 'Зерно'}}, {'type': 'node', 'id': 2, 'tags': {'amenity': 'pharmacy'}},
                    {'type': 'node', 'id': 3, 'tags': {'amenity': 'bench'}}, {'type': 'way', 'id': 4, 'tags': {'amenity': 'university', 'name': 'Поле'}}]
        rows = [row for row in place_list.places(elements) if row[0] not in place_list.HOUSES]
        self.assertEqual([(row[0], row[1], row[4]) for row in rows], [('node/1', 'Зерно', "КАВ'ЯРНЯ"), ('node/2', None, 'АПТЕКА')])

    def test_the_lists_of_places_name_what_is_on_the_map(self):
        elements = {f"{e['type']}/{e['id']}": e for e in json.loads((PLACE / 'inputs/osm.json').read_text(encoding='utf-8'))['elements']}
        for osm in place_list.LEFT_OUT | set(place_list.WORDS) | set(place_list.EMBLEMS) | set(place_list.HOUSE_OF):
            self.assertIsNotNone(place_list.trade(elements[osm]['tags']), osm)
        for house in [*place_list.HOUSES, *place_list.HOUSE_OF.values()]:
            self.assertIn('building', elements[house]['tags'], house)
        self.assertFalse(place_list.LEFT_OUT & (set(place_list.WORDS) | set(place_list.HOUSES)))

    def test_shops_that_came_later_have_no_board(self):
        elements = json.loads((PLACE / 'inputs/osm.json').read_text(encoding='utf-8'))['elements']
        shops = {f"{e['type']}/{e['id']}" for e in elements if 'shop' in (e.get('tags') or {})}
        self.assertLessEqual(place_list.LATER, shops)
        self.assertFalse(place_list.LATER & {row['osm'] for row in sign_list.signs(elements)})

    def test_a_crown_or_a_house_hides_the_board(self):
        class Town:
            def __init__(self, *houses):
                self.houses = list(enumerate(houses))
                self.tree = shapely.STRtree([house for _, house in self.houses])
        own, across = Polygon([(0, -8), (20, -8), (20, 0), (0, 0)]), Polygon([(-20, 4), (40, 4), (40, 9), (-20, 9)])
        wall = Wall((0, 0), (20, 0), (0, 1))
        wall.base = 0.0
        species = {'species': ['oak'], 'trees': []}
        self.assertEqual(Sight(Town(own), species).hidden(wall, 10, own), 0)
        self.assertEqual(Sight(Town(own, across), species).hidden(wall, 10, own), 1)
        near = Sight(Town(own), {'species': ['oak'], 'trees': [[5, 0, 3, 1, 0, 0]]})
        self.assertGreater(near.hidden(wall, 5, own), 0.5)
        self.assertEqual(near.hidden(wall, 18, own), 0)
        self.assertGreater(near.along(wall, own)[1].max(), 0)

    def test_a_hidden_place_is_the_last_choice(self):
        wall = street_wall()
        free = wall.places(4, 0.72, 10, 2.2, 5.0)
        moved = wall.places(4, 0.72, 10, 2.2, 5.0, hidden=([0, 13, 13.1, 20], [7, 7, 0, 0]))
        self.assertAlmostEqual(free[1], 10, delta=0.2)
        self.assertGreater(moved[1], 13)


if __name__ == '__main__':
    unittest.main()
