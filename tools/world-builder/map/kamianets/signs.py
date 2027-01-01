"""Hangs the shop signs of Kamianets on the walls of the finished map.

    python signs.py --world world/cities/kamianets --work <build>

Runs after `assets`: takes the boards of map/signs (sign_list.py, sign_sheets.ts), finds for every shop
its house and the wall to the street, and adds the boards to okhtyrka.glb. The blank boards that the
generator hangs on any house go away: the game would letter them with trades nobody has there.
signs-report.json tells where every sign went, or why it did not.
"""
import argparse
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np
import shapely
import shapely.ops
from shapely.geometry import Point, Polygon

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import assets  # noqa: E402

import place_list  # noqa: E402
import post_fronts  # noqa: E402
from sign_sight import Sight  # noqa: E402
from sign_walls import Scene, Wall  # noqa: E402

HOUSE_M = 6.0                 # a shop mapped farther from any house stays without a sign
HEIGHTS = (0.85, 0.72, 0.6, 0.5, 0.42, 0.36)
BLANKS = 'static/okhtyrka/shop_sign'
PLAQUES = {'school', 'ticket', 'kindergarten', 'university', 'college', 'hospital', 'clinic', 'townhall', 'police', 'fire_station', 'toilets', 'park'}  # no door of their own
CASE, CASE_PAINT = 'metal_painted__2c2b2a', (0.0252, 0.0242, 0.0232, 1.0)
THICK = 0.09
# Windows and doors that are cells of the kit sheet, not materials of their own (build_kit_atlas.py).
KIT_OPENINGS = [19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 60, 61]
DOOR_M, DOOR_REACH = (1.5, 2.55), 4.0
STREETS = {'primary': 0, 'secondary': 0, 'tertiary': 0, 'residential': 1, 'living_street': 1, 'pedestrian': 0,
           'unclassified': 1, 'service': 5, 'footway': 6}


def read_parts(doc, blob):
    """(name of the material, triangles) of every primitive of the map."""
    def column(index, width, kinds={5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}):
        a = doc['accessors'][index]
        view = doc['bufferViews'][a['bufferView']]
        start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(blob, kinds[a['componentType']], a['count'] * width, start).reshape(-1, width)
    for node in doc['nodes']:
        if 'mesh' not in node or node.get('name') == BLANKS:
            continue
        for prim in doc['meshes'][node['mesh']]['primitives']:
            at = column(prim['attributes']['POSITION'], 3)
            name, index = doc['materials'][prim['material']]['name'], column(prim['indices'], 1).reshape(-1, 3)
            if name == 'kit_atlas':
                cell = np.floor(column(prim['attributes']['TEXCOORD_0'], 2)[index].mean(axis=1) * 8).astype(int)
                opening = np.isin(cell[:, 1] * 8 + cell[:, 0], KIT_OPENINGS)
                yield 'kit_window', at[index[opening]]
                index = index[~opening]
            yield name, at[index]


def full_models(work):
    """Models the game swaps in near the player: a board must stand clear of them, too."""
    places = {p['id']: p for p in json.loads((work / 'assets.json').read_text())['assets']}
    for record in assets.load_assets():
        place = places.get(record['id'])
        if place is None or not record['lod']:
            continue
        doc, blob = assets.read_glb(record['model'].read_bytes())
        c, s = math.cos(place['yaw']), math.sin(place['yaw'])
        for name, tris in read_parts(doc, blob):
            x, y, z = tris[..., 0], tris[..., 1], tris[..., 2]
            yield name, np.stack([place['x'] + c * x - s * z, place['y'] + y, place['z'] + s * x + c * z], axis=-1)


class Town:
    def __init__(self, world):
        site = json.loads((world / 'map/site.json').read_text(encoding='utf-8'))
        wide = 111320.0 * math.cos(math.radians(site['lat0']))
        self.xy = lambda p: ((p['lon'] - site['lon0']) * wide, (site['lat0'] - p['lat']) * 110574.0)
        self.elements = json.loads((world / 'map/inputs/osm.json').read_text(encoding='utf-8'))['elements']
        self.by_id = {f"{e['type']}/{e['id']}": e for e in self.elements}
        self.houses = [(f"{e['type']}/{e['id']}", shape) for e in self.elements
                       if 'building' in (e.get('tags') or {}) and (shape := self.outline(e)) is not None]
        self.numbers = {name: n for n, (name, _) in enumerate(self.houses)}
        self.tree = shapely.STRtree([shape for _, shape in self.houses])
        self.streets = [(shapely.LineString([self.xy(p) for p in e['geometry']]), STREETS[e['tags']['highway']]) for e in self.elements
                        if e['type'] == 'way' and (e.get('tags') or {}).get('highway') in STREETS and len(e.get('geometry') or ()) > 1]
        self.street_tree = shapely.STRtree([line for line, _ in self.streets])

    def outline(self, element):
        if element['type'] == 'way' and len(element.get('geometry') or ()) > 3:
            shape = Polygon([self.xy(p) for p in element['geometry']]).buffer(0)
        elif element['type'] == 'relation':
            lines = [shapely.LineString([self.xy(p) for p in m['geometry'] if p]) for m in element['members']
                     if m.get('role') != 'inner' and len(m.get('geometry') or ()) > 1]
            shape = shapely.unary_union(list(shapely.polygonize(lines).geoms))
        else:
            return None
        if shape.geom_type == 'MultiPolygon':
            shape = max(shape.geoms, key=lambda g: g.area)
        return shape if shape.geom_type == 'Polygon' and shape.area > 3 else None

    def house_of(self, point):
        near = [(self.houses[i][1].distance(point), self.houses[i][1].area, i) for i in self.tree.query(point.buffer(HOUSE_M))]
        near = [row for row in near if row[0] <= HOUSE_M]
        return min(near)[2] if near else None

    def fronts(self, house, point, toward=None):
        """Walls of a house, the likeliest front of this shop first: (cost, wall, s of the shop)."""
        shape = shapely.geometry.polygon.orient(self.houses[house][1].simplify(0.35), 1.0)
        ring = list(shape.exterior.coords)
        rows = []
        for a, b in zip(ring, ring[1:]):
            length = math.dist(a, b)
            if length < 2.0:
                continue
            wall = Wall(a, b, ((b[1] - a[1]) / length, -(b[0] - a[0]) / length))
            middle = Point(wall.at(length / 2, 0.3))
            before = [Point(wall.at(length * t, 2.0)) for t in (0.2, 0.5, 0.8)] + [Point(wall.at(length / 2, 6.0))]
            closed = sum(any(self.houses[i][1].contains(p) for i in self.tree.query(p)) for p in before)
            street = 40.0
            for i in self.street_tree.query(middle.buffer(35)):
                line, rank = self.streets[i]
                to = shapely.ops.nearest_points(line, middle)[0]
                away = math.hypot(to.x - middle.x, to.y - middle.y)
                ahead = ((to.x - middle.x) * wall.n[0] + (to.y - middle.y) * wall.n[1]) / max(away, 0.1)
                street = min(street, away + rank + (0 if ahead > 0.5 else 14 if ahead > 0.1 else 28))
            if toward:
                to = np.array(toward) - wall.at(length / 2)
                if to @ wall.n < 0:
                    continue
                street = 30 - 30 * float(to @ wall.n) / math.hypot(*to)
            along = float(np.clip((np.array((point.x, point.y)) - wall.a) @ wall.d, 0, length))
            own = Point(wall.at(along)).distance(point)
            rows.append((0.9 * own + 0.6 * street + 14 * closed - 0.12 * min(length, 25), wall, along))
        return sorted(rows, key=lambda row: row[0])


def trunks(trees, wall):
    """Trees between the wall and the street, metres along the wall."""
    rel = trees - wall.a
    s, o = rel @ wall.d, rel @ wall.n
    return s[(o > 0.5) & (o < 9) & (s > -3) & (s < wall.length + 3)]


def hang(town, scene, boards, trees, sight=None):
    """Places of the boards, and a line of the report for every shop."""
    walls, placed, doors, report, seen = {}, [], [], [], {}
    for board in boards:
        element = town.by_id[board['osm']]
        point = Point(board['at']) if 'at' in board else Point(town.xy(element)) if element['type'] == 'node' else town.outline(element).representative_point()
        line = {'osm': board['osm'], 'text': board['text'], 'shop': [round(point.x, 1), round(point.y, 1)]}
        report.append(line)
        office = place_list.POST.get(board['osm'])
        if 'fixed' in board:
            (a, b), foot, height = board['fixed']['front'], board['fixed']['foot'], board['fixed']['height']
            length, width = math.dist(a, b), board['box'][2] / board['box'][3] * board['fixed']['height']
            wall = Wall(a, b, ((b[1] - a[1]) / length, -(b[0] - a[0]) / length))
            placed.append((board, wall, length / 2, foot, width, height, 0.03))
            x, z = wall.at(length / 2, 0.03)
            line.update(at=[round(float(x), 2), foot + height / 2, round(float(z), 2)], facing=[round(float(v), 3) for v in wall.n],
                        size=[round(width, 2), height], above=2.1)
            if office:                # a door of the model
                front = wall, float((np.array(office['door']) - wall.a) @ wall.d), None, None
                line.update(post_fronts.hang(office, board, wall, front, (length / 2, foot, width, height, 0.0), placed, doors))
            continue
        house = town.numbers.get(board.get('house', board['osm']))
        house = town.house_of(point) if house is None else house
        if house is None:
            line['skipped'] = 'no house on the map within 6 m'
            continue
        name, shape = town.houses[house]
        line['house'] = name
        x0, z0, x1, z1 = shape.bounds
        subset = scene.near(x0 - 4, z0 - 4, x1 + 4, z1 + 4)
        aspect = board['box'][2] / board['box'][3]
        best = front = None
        for cost, wall, along in town.fronts(house, point, board.get('toward'))[:4]:
            key = (name, tuple(np.round(wall.a, 1)), tuple(np.round(wall.d, 2)))
            if key not in walls:
                wall.survey(scene, subset)
                walls[key] = wall
                seen[key] = sight.along(wall, shape) if sight else None
            wall = walls[key]
            if office:                # the door comes first, the board goes over it
                front = post_fronts.door(wall, along, seen[key])
                if front is None:
                    continue
                along = front[1]
            hidden = None if board['kind'] == 'school' else post_fronts.near_door(along, seen[key]) if office and seen[key] else seen[key]
            tall = (np.isfinite(wall.depth).any(axis=0).nonzero()[0].max(initial=0)) * 0.1 - 1.0
            for step, height in enumerate(HEIGHTS):
                spot = wall.places(aspect * height, height, along, 2.2 if tall > 3.4 else 1.7, 5.0, trees=trunks(trees, wall), hidden=hidden)
                if spot and (best is None or cost + spot[0] + 1.1 * step < best[0]):
                    best = (cost + spot[0] + 1.1 * step, wall, spot, height, front)
            if office and best:       # its wall is known, no other one will do
                break
        if best is None:
            line['skipped'] = 'no free place on the walls'
            continue
        _, wall, (_, middle, foot, depth), height, front = best
        width = aspect * height
        wall.occupy(middle, foot, width, height)
        out = depth + 0.03
        placed.append((board, wall, middle, foot, width, height, out))
        if front:
            line.update(post_fronts.hang(office, board, wall, front, (middle, foot, width, height, depth), placed, doors))
        elif board['kind'] not in PLAQUES and 'modelled' not in board and not wall.has_door(middle, DOOR_REACH):
            spot = wall.places(*DOOR_M, middle, -0.1, 0.4, prefer=0.0)
            ground = wall.ground_at(spot[1]) if spot and abs(spot[1] - middle) < DOOR_REACH else None
            # On a slope the door stands higher than the place it was found for: never before a board.
            if ground is not None and not any(w is wall and abs(m - spot[1]) < (wide + DOOR_M[0]) / 2 and f < ground + DOOR_M[1] - 0.25 for _, w, m, f, wide, *_ in placed):
                wall.occupy(spot[1], ground, *DOOR_M, margin=0.1)
                doors.append((wall, spot[1], ground, spot[3] + 0.02))
                line['door'] = True
        x, z = wall.at(middle, out)
        line.update(at=[round(float(x), 2), round(foot + height / 2, 2), round(float(z), 2)], facing=[round(float(v), 3) for v in wall.n],
                    size=[round(width, 2), height], above=round(foot - wall.base, 2))
    return placed, doors, report


def add_boards(path, placed, doors, folder):
    """Boards and their cases as one more node of the map."""
    doc, blob = assets.read_glb(path.read_bytes())
    binary = bytearray(blob)

    def view(payload, **extra):
        binary.extend(b'\0' * (-len(binary) % 4))
        doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(payload), **extra})
        binary.extend(payload)
        return len(doc['bufferViews']) - 1

    def column(rows, kind, form='<f4', component=5126, **extra):
        data = np.array(rows, form)
        bounds = {'min': data.min(0).tolist(), 'max': data.max(0).tolist()} if extra.pop('bounds', False) else {}
        doc['accessors'].append({'bufferView': view(data.tobytes(), target=extra['target']), 'componentType': component,
                                 'count': len(data), 'type': kind, **bounds})
        return len(doc['accessors']) - 1

    faces = {}
    for board, wall, middle, foot, width, height, out in placed:
        s0, s1, y0, y1 = middle - width / 2, middle + width / 2, foot, foot + height
        corner = lambda s, y, o: (*[wall.at(s, o)[0]], y, wall.at(s, o)[1])
        front = out + THICK
        x, y, w, h = board['box']
        u0, u1, v0, v1 = x / 1024, (x + w) / 1024, y / 1024, (y + h) / 1024
        n = (wall.n[0], 0.0, wall.n[1])
        d = (wall.d[0], 0.0, wall.d[1])
        faces.setdefault(board['sheet'], []).append(
            ([corner(s0, y0, front), corner(s1, y0, front), corner(s1, y1, front), corner(s0, y1, front)], n, [(u0, v1), (u1, v1), (u1, v0), (u0, v0)]))
        back, no_uv = -0.05, [(0.0, 0.0)] * 4
        for a, b, normal in (((s0, y1), (s1, y1), (0, 1, 0)), ((s1, y0), (s0, y0), (0, -1, 0)),
                             ((s0, y0), (s0, y1), tuple(-v for v in d)), ((s1, y1), (s1, y0), d)):
            faces.setdefault('case', []).append(([corner(*a, front), corner(*b, front), corner(*b, back), corner(*a, back)], normal, no_uv))
    for wall, middle, foot, out, build in (door for door in doors if len(door) > 4):
        for paint, corners, normal in build(wall, middle, foot, out):
            faces.setdefault(paint, []).append((corners, normal, [(0.0, 0.0)] * 4))
    for wall, middle, foot, out in (door for door in doors if len(door) == 4):
        front = (wall.n[0], 0.0, wall.n[1])
        for name, half, y0, y1, o in (('landmark_trim', 0.7, 0.1, 2.5, 0.05), ('landmark_glass', 0.6, 0.16, 2.4, 0.08), ('landmark_stone', 0.85, -0.3, 0.1, 0.55)):
            a, b = wall.at(middle - half, out + o), wall.at(middle + half, out + o)
            c, d = wall.at(middle + half, -0.05), wall.at(middle - half, -0.05)
            up = lambda p, y: (p[0], foot + y, p[1])
            rows = faces.setdefault(name, [])
            rows.append(([up(a, y0), up(b, y0), up(b, y1), up(a, y1)], front, [(0.0, 0.0)] * 4))
            if name != 'landmark_glass':
                rows.append(([up(a, y1), up(b, y1), up(c, y1), up(d, y1)], (0, 1, 0), [(0.0, 0.0)] * 4))
                for p, q, sign in ((a, d, -1), (b, c, 1)):
                    rows.append(([up(p, y0), up(q, y0), up(q, y1), up(p, y1)], (sign * wall.d[0], 0.0, sign * wall.d[1]), [(0.0, 0.0)] * 4))
    primitives = []
    known = {m.get('name'): n for n, m in enumerate(doc['materials'])}
    for sheet, quads in sorted(faces.items(), key=lambda item: str(item[0])):
        at, normals, uvs, index = [], [], [], []
        for corners, normal, uv in quads:
            first = len(at)
            turn = np.cross(np.subtract(corners[1], corners[0]), np.subtract(corners[2], corners[0])) @ np.array(normal)
            index += [first + k for k in ((0, 1, 2, 0, 2, 3) if turn > 0 else (0, 2, 1, 0, 3, 2))]
            at += corners
            normals += [normal] * 4
            uvs += uv
        paint = post_fronts.PAINTS.get(sheet, CASE_PAINT)
        material = {'name': sheet if sheet in post_fronts.PAINTS else CASE, 'pbrMetallicRoughness': {'baseColorFactor': paint, 'metallicFactor': 0.0, 'roughnessFactor': 0.5}}
        attributes = {'POSITION': column(at, 'VEC3', target=34962, bounds=True), 'NORMAL': column(normals, 'VEC3', target=34962)}
        if isinstance(sheet, int):
            name = f'shop-sign-atlas-{sheet}'
            doc.setdefault('images', []).append({'name': name, 'mimeType': 'image/png', 'bufferView': view((folder / f'sheet-{sheet}.png').read_bytes())})
            doc.setdefault('samplers', []).append({'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071})
            doc.setdefault('textures', []).append({'name': name, 'source': len(doc['images']) - 1, 'sampler': len(doc['samplers']) - 1})
            material = {'name': 'shop_sign', 'pbrMetallicRoughness': {'baseColorTexture': {'index': len(doc['textures']) - 1}, 'metallicFactor': 0.0, 'roughnessFactor': 0.45}}
            attributes['TEXCOORD_0'] = column(uvs, 'VEC2', target=34962)
        number = known.get(sheet)
        if number is None:
            doc['materials'].append(material)
            number = len(doc['materials']) - 1
        primitives.append({'attributes': attributes, 'material': number, 'mode': 4,
                           'indices': column(index, 'SCALAR', '<u4', 5125, target=34963)})
    scene = doc['scenes'][doc.get('scene', 0)]['nodes']
    for node in doc['nodes']:
        if node.get('name') == BLANKS:
            node.pop('mesh', None)
    doc['meshes'].append({'name': 'static/signs', 'primitives': primitives})
    doc['nodes'].append({'name': 'static/signs', 'mesh': len(doc['meshes']) - 1})
    scene.append(len(doc['nodes']) - 1)
    binary.extend(b'\0' * (-len(binary) % 4))
    doc['buffers'][0]['byteLength'] = len(binary)
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as file:
        file.write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(binary)))
        file.write(struct.pack('<II', len(text), assets.JSON_CHUNK) + text)
        file.write(struct.pack('<II', len(binary), assets.BIN_CHUNK) + bytes(binary))


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--world', required=True, type=Path)
    parser.add_argument('--work', required=True, type=Path)
    parser.add_argument('--dry', action='store_true', help='only the report')
    args = parser.parse_args()
    glb = args.work / 'okhtyrka.glb'
    doc, blob = assets.read_glb(glb.read_bytes())
    if any(node.get('name') == 'static/signs' for node in doc['nodes']):
        raise SystemExit('signs: the map has them already; run the glb and assets steps first')
    folder = args.world / 'map/signs'
    boards = json.loads((folder / 'signs.json').read_text(encoding='utf-8'))['signs']
    town = Town(args.world)
    # Only what stands at the houses with shops: the rest of the map is a hundred times more.
    sites = [town.outline(e) or Point(town.xy(e)) if e['type'] != 'node' else Point(town.xy(e))
             for e in (town.by_id[b['osm']] for b in boards)]
    houses = {town.house_of(p.representative_point()) for p in sites} - {None} | {town.numbers[b['house']] for b in boards if 'house' in b}
    scene = Scene([*read_parts(doc, blob), *full_models(args.work)], [town.houses[i][1].bounds for i in houses])
    grown = json.loads((args.work / 'trees.json').read_text())
    trees = np.array([[t[0], t[2]] for t in grown['trees']])
    placed, doors, report = hang(town, scene, boards, trees, Sight(town, grown))
    (args.work / 'signs-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    if not args.dry:
        add_boards(glb, placed, doors, folder)
    print(f'signs: {len(placed)} of {len(boards)} shops, schools and places have a board, {len(doors)} got a door')
    for line in report:
        if 'skipped' in line:
            print('  without:', line['osm'], line['text'], line['skipped'], line['shop'])


if __name__ == '__main__':
    main()
