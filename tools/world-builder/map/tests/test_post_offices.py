"""Post offices of Kamianets: the list, the doors other parts of the game rely on, the red fronts."""
import json
import math
import sys
import unittest
from pathlib import Path

import shapely
from shapely.geometry import Point, Polygon

MAP = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(MAP / 'generator'), str(MAP / 'kamianets')]
import place_list  # noqa: E402
import post_fronts  # noqa: E402
from sign_walls import Wall  # noqa: E402

PLACE = MAP.parents[2] / 'world/cities/kamianets/map'
WIDE = 111320 * math.cos(math.radians(48.6765))


def load(name):
    return json.loads((PLACE / name).read_text(encoding='utf-8'))


def metres(point):
    return (point['lon'] - 26.57424) * WIDE, (48.6765 - point['lat']) * 110574


class PostOffices(unittest.TestCase):
    def setUp(self):
        offices = load('post-offices.json')
        self.main, self.branches = offices['ukrposhta'][0], offices['novaPoshta']
        self.houses = {f"way/{e['id']}": Polygon([metres(p) for p in e['geometry']]) for e in load('inputs/osm.json')['elements']
                       if e['type'] == 'way' and 'building' in (e.get('tags') or {}) and len(e['geometry']) > 3}

    def test_every_branch_of_the_town_is_listed_once(self):
        self.assertEqual([row['number'] for row in self.branches if 'town' not in row], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14])
        self.assertEqual([(row['town'], row['number']) for row in self.branches if 'town' in row], [('Довжок', 1), ("Кам'янка", 1)])
        for row in self.branches:
            self.assertTrue(row['address'] and 48.6 < row['lat'] < 48.8 and 26.5 < row['lon'] < 26.7, row)

    def test_a_branch_on_the_map_has_an_entrance_and_the_others_have_none(self):
        half = load('site.json')['halfM']
        for row in self.branches:
            inside = max(map(abs, metres(row))) < half
            self.assertEqual([key in row for key in ('osm', 'house', 'door', 'entrance')], [inside] * 4, row['number'])

    def test_a_visitor_stands_outside_and_looks_at_the_house(self):
        walls = shapely.STRtree(shapes := list(self.houses.values()))
        for row in [self.main, *(row for row in self.branches if 'entrance' in row)]:
            x, z, yaw = (row['entrance'][key] for key in ('x', 'z', 'yaw'))
            house, ahead = self.houses[row['house']], (-math.sin(yaw), -math.cos(yaw))
            self.assertTrue(shapely.LineString([(x, z), (x + 4 * ahead[0], z + 4 * ahead[1])]).intersects(house), row['number'])
            if row is not self.main:          # the porch of the main office is under the house
                self.assertGreater(min(shapes[i].distance(Point(x, z)) for i in walls.query(Point(x, z).buffer(30))), 0.5, row['number'])

    def test_the_board_carries_the_number_of_the_branch(self):
        signs = {sign['osm']: sign for sign in load('signs/signs.json')['signs'] if 'НОВА ПОШТА' in sign['text'].upper()}
        self.assertEqual(set(signs), set(place_list.POST))      # and no board of a branch that moved away
        for osm, sign in signs.items():
            self.assertEqual(sign['office'], place_list.POST[osm]['number'])
            self.assertTrue(sign['text'].endswith(f"№ {sign['office']}"))
            self.assertIn('across', sign)

    def test_a_path_over_the_grass_begins_before_a_door(self):
        doors = [(row['entrance']['x'], row['entrance']['z']) for row in self.branches if 'entrance' in row]
        for path in load('edits/post-paths.json')['roads']:
            self.assertLess(min(math.dist(path['pts'][0], door) for door in doors), 1.0, path['id'])
            line = shapely.LineString(path['pts'])
            self.assertFalse(any(house.intersects(line) for house in self.houses.values()), path['id'])

    def test_the_entrance_is_before_the_door_and_a_moved_door_is_seen(self):
        wall = Wall((0, 0), (20, 0), (0, 1))
        found = post_fronts.entrance(wall, 8)
        self.assertEqual((found['x'], found['z']), (8, post_fronts.BEFORE))
        self.assertAlmostEqual(found['yaw'], 0)     # looks at -z, at the wall
        self.assertEqual(post_fronts.moved({'entrance': found}, found), 0)
        self.assertGreater(post_fronts.moved({'entrance': found}, post_fronts.entrance(wall, 9)), post_fronts.DRIFT)

    def test_a_front_has_its_faces_outwards(self):
        wall = Wall((0, 0), (20, 0), (0, 1))
        for _, corners, normal in post_fronts.boxes(wall, 10, 0, 0.0):
            self.assertAlmostEqual(math.hypot(*normal), 1)
            self.assertTrue(all(8 <= x <= 12 and z >= -0.05 for x, _, z in corners))


if __name__ == '__main__':
    unittest.main()
