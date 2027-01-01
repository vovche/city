"""Does the furniture of the streets make sense? Reads street-layout.json, needs no pictures.

    python street_audit.py <street-layout.json> [--out report.json] [--street "назва"]

Every finding names its street, so two layouts can be compared street by street. Pure numbers: what
blocks a gate, which way a sign looks, where paving lies in a lane too narrow for it.
"""
import argparse
import collections
import json
import math

import shapely
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon

import priority_signs
import street_class

SIGN_REACH_M = 4.5          # a sign farther from the asphalt belongs to nobody
SIGN_TURN = math.cos(math.radians(30))
TRAFFIC_SIGNS = {'give_way', 'stop', '50', '30', 'children', 'crossing', 'main', 'main_end', 'no_entry'}
AXIS_M = 0.3                # a centre dash lies on the axis of its own road
GATE_SIDE_M = 0.3           # free room beside a gate
TREE_HIDES_M = 1.3
SHORE_M = 22.0
SAME_FENCES = 5


def tree_of(points):
    return STRtree(shapely.points(points)) if points else None


def hits(tree, shape):
    return [] if tree is None else [int(i) for i in tree.query(shape, predicate='intersects')]


class Streets:
    """The drivable roads of a layout and the nearest one to a point."""

    def __init__(self, layout, kinds=street_class.DRIVEN):
        self.roads = [road for road in layout['roads'] if road['kind'] in kinds]
        self.lines = [LineString(road['pts']) for road in self.roads]
        self.tree = STRtree(self.lines)

    def near(self, x, z, reach=30.0):
        """[(metres to the asphalt, road, unit tangent, point on the axis)], nearest first."""
        at, found = Point(x, z), []
        for i in self.tree.query(at, predicate='dwithin', distance=reach + 12):
            line, road = self.lines[int(i)], self.roads[int(i)]
            s = line.project(at)
            p, q = line.interpolate(max(0.0, s - 0.5)), line.interpolate(min(line.length, s + 0.5))
            length = math.hypot(q.x - p.x, q.y - p.y) or 1.0
            foot = line.interpolate(s)
            found.append((line.distance(at) - road['width'] / 2, road,
                          ((q.x - p.x) / length, (q.y - p.y) / length), (foot.x, foot.y)))
        return sorted((row for row in found if row[0] <= reach), key=lambda row: row[0])


def right_of(x, z, nx, nz, foot):
    """Positive when (x, z) is on the right of the driver who looks at the face (nx, nz) from the road."""
    return (x - foot[0]) * nz + (z - foot[1]) * -nx


def beside_arm(x, z, nx, nz, road, want):
    """The sign stands along the arm, bends included, and faces those who come to the junction on it."""
    line = LineString(road['pts'][want['idx']::want['step']])
    s = line.project(Point(x, z))
    if s <= 0 or line.distance(Point(x, z)) > road['width'] / 2 + SIGN_REACH_M:
        return False
    p, q = line.interpolate(max(0.0, s - 0.5)), line.interpolate(min(line.length, s + 0.5))
    length = math.hypot(q.x - p.x, q.y - p.y) or 1.0
    return (nx * (q.x - p.x) + nz * (q.y - p.y)) / length > 0.8


def runs_through(roads, x, z):
    """The dash lies on the axis of a road that only lesser ones cross here: its centre line goes on."""
    at = Point(x, z)
    name = lambda road: road['name'] or road['id']
    rank = street_class.MARKING_RANK
    return any(LineString(own['pts']).distance(at) <= AXIS_M
               and all(name(other) == name(own) or rank[other['kind']] > rank[own['kind']] for other in roads)
               for own in roads)


def audit(layout):
    streets = Streets(layout)
    findings = []

    def report(rule, x, z, road, note=''):
        findings.append({'rule': rule, 'x': round(x, 1), 'z': round(z, 1), 'note': note,
                         'street': road['name'] or road['id'] if road else '', 'road': road['id'] if road else ''})

    for road, line in zip(streets.roads, streets.lines):
        middle = line.interpolate(0.5, normalized=True)
        if road.get('class') == 'lane':
            if road['walk'] == 'paved':
                report('lane-paved-walk', middle.x, middle.y, road)
            # Asphalt that OSM names, or a passage between blocks of flats, is no mistake.
            if road['surface'] in ('road_minor', 'road_major') and not road.get('mapped'):
                report('lane-asphalt', middle.x, middle.y, road)

    fences, gates = [], []
    for plot in layout['plots']:
        if 'a' in plot:
            fences.append(LineString([plot['a'], plot['b']]))
            if plot['gated']:
                gates.append(plot)
    fence_tree = STRtree(fences)

    things = [('pole', p[0], p[1]) for p in layout['poles']] + [('lamp', p[0], p[1]) for p in layout['lamps']]
    things += [('tree', p[0], p[1]) for p in layout['trees']] + [('sign', p[0], p[1]) for p in layout['signs']]
    things += [('bench', p[0], p[1]) for p in layout['gateBenches']]
    thing_tree = tree_of([(x, z) for _, x, z in things])
    cars = [Polygon([(c[0] + c[2] * a - c[3] * b, c[1] + c[3] * a + c[2] * b)
                     for a, b in ((c[4] / 2, c[5] / 2), (c[4] / 2, -c[5] / 2), (-c[4] / 2, -c[5] / 2), (-c[4] / 2, c[5] / 2))])
            for c in layout['cars']]
    car_tree = STRtree(cars)
    for plot in gates:
        mx, mz = plot['gate_mid']
        near = streets.near(mx, mz)
        if not near:
            continue
        edge, road, _, (px, pz) = near[0]
        ox, oz = plot['out']
        far = math.hypot(px - mx, pz - mz) or 1.0
        if (ox * (px - mx) + oz * (pz - mz)) / far < 0.7:
            report('gate-aside', mx, mz, road)
            continue
        way_in = LineString([plot['gate_a'], plot['gate_b']])
        reach = max(edge, 0.5)
        ring = [plot['gate_a'], plot['gate_b'], (plot['gate_b'][0] + ox * reach, plot['gate_b'][1] + oz * reach),
                (plot['gate_a'][0] + ox * reach, plot['gate_a'][1] + oz * reach)]
        approach = Polygon(ring).union(way_in).buffer(GATE_SIDE_M)
        for i in hits(thing_tree, approach):
            report('gate-blocked', mx, mz, road, things[i][0])
        for _ in hits(car_tree, approach.buffer(-GATE_SIDE_M)):
            report('gate-blocked', mx, mz, road, 'car')

    for car in layout['cars']:
        near = streets.near(car[0], car[1], 6.0)
        if near and hits(fence_tree, LineString([(car[0], car[1]), near[0][3]])):
            report('car-in-yard', car[0], car[1], near[0][1])

    # Neighbours with one and the same fence: a few are a family, a whole side of a street is a mistake.
    rows = collections.defaultdict(list)
    for plot in layout['plots']:
        near = streets.near(plot['x'], plot['z'], 25.0) if plot.get('kit') else []
        if near:
            _, road, (tx, tz), (px, pz) = near[0]
            line = LineString(road['pts'])
            right = (plot['x'] - px) * -tz + (plot['z'] - pz) * tx > 0
            rows[road['id'], right].append((line.project(Point(px, pz)), plot, road))
    for row in rows.values():
        row.sort(key=lambda item: item[0])
        run = 0
        for (_, one, road), (_, two, _road) in zip(row, row[1:]):
            run = run + 1 if one['kit'] == two['kit'] else 0
            if run == SAME_FENCES:
                report('fence-monotone', two['x'], two['z'], road, two['kit'])

    yards = Streets(layout, {'service'})   # a level crossing of a works road has its signs too
    tall = [(p[0], p[1]) for p in layout['trees']]
    tall_tree = tree_of(tall)
    for x, z, nx, nz, kind in layout['signs']:
        if kind not in TRAFFIC_SIGNS:
            continue
        near = streets.near(x, z, 60.0)
        if not near:
            continue
        # A sign at a corner or between two carriageways stands near two streets: it belongs to one it looks
        # along, and of those to one on whose right-hand side it is (the driver looks against the face).
        along = [row for row in near if row[0] <= SIGN_REACH_M and abs(row[2][0] * nx + row[2][1] * nz) >= SIGN_TURN]
        if not along and near[0][0] > SIGN_REACH_M:
            along = [row for row in yards.near(x, z, SIGN_REACH_M) if abs(row[2][0] * nx + row[2][1] * nz) >= SIGN_TURN]
        edge, road, (tx, tz), (px, pz) = next((row for row in along if right_of(x, z, nx, nz, row[3]) >= 0),
                                              (along or near)[0])
        if near[0][0] < 0:
            report('sign-on-road', x, z, near[0][1], kind)
        if edge > SIGN_REACH_M:
            report('sign-far', x, z, road, f'{kind} {edge:.0f} m')
            continue
        if abs(tx * nx + tz * nz) < SIGN_TURN:
            report('sign-turned', x, z, road, kind)
            continue
        if right_of(x, z, nx, nz, (px, pz)) < 0:
            report('sign-left', x, z, road, kind)
        if hits(fence_tree, LineString([(x, z), (px, pz)])):
            report('sign-behind-fence', x, z, road, kind)
        if hits(tall_tree, LineString([(x + nx * 1.0, z + nz * 1.0), (x + nx * 14, z + nz * 14)]).buffer(TREE_HIDES_M)):
            report('sign-hidden', x, z, road, kind)

    # Every minor arm of a junction with a main road says so, and never says the opposite.
    lights = [head[:2] for head in layout['signals']]
    roads = [dict(road, drawWidth=road['width']) for road in layout['roads']]
    hidden = [tuple(node) for node in layout.get('undrawn', ())]   # junctions the package does not draw
    for want in priority_signs.plan(roads, lights):
        if want['kind'] not in ('give_way', 'main') or want['node'] in hidden:
            continue
        mine = {kind for x, z, nx, nz, kind in layout['signs']
                if math.dist((x, z), want['node']) < priority_signs.REACH_M
                and (nx * want['dir'][0] + nz * want['dir'][1] > 0.8
                     and abs((x - want['node'][0]) * nz - (z - want['node'][1]) * nx) < 14
                     or beside_arm(x, z, nx, nz, roads[want['road']], want))}
        if want['kind'] == 'give_way' and not mine & {'give_way', 'stop'}:
            report('priority-missing', *want['node'], roads[want['road']])
        elif want['kind'] == 'main' and 'give_way' in mine and 'main' not in mine:
            report('priority-wrong', *want['node'], roads[want['road']])

    named = collections.defaultdict(list)
    for road in streets.roads:
        named[road['name']].append(LineString(road['pts']))
    for x, z, nx, nz, name in layout['plates']:
        at = Point(x, z)
        line = min(named[name], key=at.distance, default=None)
        if line is None:
            continue
        foot = line.interpolate(line.project(at))
        if (foot.x - x) * nx + (foot.y - z) * nz <= 0:
            report('plate-away', x, z, {'name': name, 'id': name})

    asphalt = [line.buffer(road['width'] / 2, cap_style=2) for road, line in zip(streets.roads, streets.lines)]
    asphalt_tree = STRtree(asphalt)
    for x, z in layout['dashes']:
        over = [streets.roads[i] for i in hits(asphalt_tree, Point(x, z))]
        own = [road for road in over if road['kind'] in street_class.MARKED]
        if any(road['surface'] in ('road_dirt', 'road_gravel') for road in own):
            report('dash-on-dirt', x, z, own[0])
        elif len({road['name'] or road['id'] for road in own}) > 1 and not runs_through(own, x, z):
            report('dash-in-junction', x, z, own[0])

    rivers = [shapely.make_valid(Polygon(ring)) for rings in layout['rivers'] for ring in rings]
    if rivers:
        water = shapely.union_all(rivers)
        shore = water.boundary
        for k in range(int(shore.length // 40)):
            at = shore.interpolate((k + 0.5) * 40)
            if not hits(tall_tree, at.buffer(SHORE_M)):
                report('shore-bare', at.x, at.y, None)
    return findings


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('layout')
    parser.add_argument('--out')
    parser.add_argument('--street')
    args = parser.parse_args()
    findings = audit(json.load(open(args.layout, encoding='utf-8')))
    if args.street:
        findings = [row for row in findings if args.street in (row['street'], row['road'])]
        for row in findings:
            print(row['rule'], row['x'], row['z'], row['note'])
    counts = collections.Counter(row['rule'] for row in findings)
    notes = collections.Counter(f"{row['rule']}:{row['note'].split()[0]}" for row in findings if row['note'])
    print(json.dumps({'total': len(findings), 'rules': dict(counts.most_common()), 'notes': dict(notes.most_common(20))},
                     ensure_ascii=False, indent=1))
    if args.out:
        json.dump(findings, open(args.out, 'w', encoding='utf-8'), ensure_ascii=False)


if __name__ == '__main__':
    main()
