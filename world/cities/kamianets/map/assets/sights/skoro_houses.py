"""Builds the houses of skoro_rows.py: walls and roofs by old_houses.py, porches and small things here.

guess: all that is drawn here (see skoro_rows.py); no photograph shows these houses.
"""
import math
from functools import lru_cache

import old_houses
from old_roofs import edges, outward
from sight_kit import Frame, Hole, Sight, flight, outline, ways
from skoro_kit import GLASS, Face
from skoro_rows import CONCRETE, DARK, GROUPS, HOUSES, WHITE

# The middle of the street, metres of the map.
AXIS = ((-277.5, -1101), (-304.4, -992.2), (-321.3, -923.8), (-352.5, -796.7), (-369, -733.7), (-390.6, -653.6), (-409, -603.9),
        (-417.4, -590.4), (-458.9, -476.8), (-531.7, -276.4), (-557.8, -210.8), (-592.1, -115), (-612.7, -42.5))
GAS, IRON, POST = 'metal_painted__d3a92f', 'metal_painted__3a3d40', 'metal_painted__7c7f80'
LANDING, STEP_M = 1.5, .3
DRIVEN = ('residential', 'tertiary', 'secondary', 'unclassified', 'service')


def to_street(c, axis=AXIS):
    """Unit direction from c to the nearest point of the street `axis`, and how far it is."""
    best = None
    for a, b in zip(axis, axis[1:]):
        d = (b[0] - a[0], b[1] - a[1])
        t = min(max(((c[0] - a[0]) * d[0] + (c[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2), 0), 1)
        q = (a[0] + d[0] * t, a[1] + d[1] * t)
        if best is None or math.dist(c, q) < best[0]:
            best = (math.dist(c, q), q)
    return ((best[1][0] - c[0]) / best[0], (best[1][1] - c[1]) / best[0]), best[0]


@lru_cache(1)
def buildings():
    """Way, first corner and outline of every building of the map."""
    from shapely.geometry import Polygon
    return [(i, outline(i)[0], Polygon(outline(i)).buffer(0)) for i, w in ways().items()
            if 'building' in (w.get('tags') or {}) and len(outline(i)) > 3]


def neighbours(way):
    """Outlines of the houses that may stand against this one."""
    from shapely.geometry import Polygon
    ring = outline(way)
    own = Polygon(ring).buffer(2)
    return [p for i, corner, p in buildings() if i != way and math.dist(corner, ring[0]) < 90 and p.intersects(own)]


@lru_cache(1)
def driven():
    """Every street a car takes: its middle and whether it is a service road."""
    from shapely.geometry import LineString
    return [(LineString(outline(i)), w['tags']['highway'] == 'service') for i, w in ways().items()
            if (w.get('tags') or {}).get('highway') in DRIVEN and len(outline(i)) > 1]


def off_road(side, reach=2.6, half=4.6):
    """Whether a porch on this wall keeps off the streets and their pavements."""
    from shapely.geometry import Point
    a, b, _, _, n = side
    p = Point((a[0] + b[0]) / 2 + n[0] * reach, (a[1] + b[1]) / 2 + n[1] * reach)
    return all(p.distance(line) > (2.5 if service else half) for line, service in driven())


class Plan:
    """Which walls face the street, stand against a neighbour, take the door."""

    def __init__(self, way, spec, axis=AXIS):
        from shapely.geometry import Point
        self.ring = outward(outline(way))
        self.sides = edges(self.ring)
        near = neighbours(way)
        self.street, self.party = set(), set()
        self.facing = []
        for k, (a, b, length, _, n) in enumerate(self.sides):
            c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            u, _ = to_street(c, axis)
            self.facing.append(u[0] * n[0] + u[1] * n[1])
            if self.facing[-1] > .7:
                self.street.add((a, b))
            if any(p.distance(Point(c[0] + n[0] * .5, c[1] + n[1] * .5)) < .3 for p in near):
                self.party.add((a, b))
        free = [k for k, s in enumerate(self.sides) if s[:2] not in self.party]
        free = [k for k in free if off_road(self.sides[k]) and not any(
            p.distance(Point(*self.outside(k, 2.2))) < 1 for p in near)] or free
        want = (lambda k: self.facing[k] > .7) if spec['door'] == 'front' else (lambda k: abs(self.facing[k]) < .6)
        pick = [k for k in free if want(k) and self.sides[k][2] > 3] or [k for k in free if self.sides[k][2] > 3] or free
        self.door = spec.get('door_wall', max(pick, key=lambda k: self.sides[k][2]))

    def outside(self, k, far):
        a, b, _, _, n = self.sides[k]
        return (a[0] + b[0]) / 2 + n[0] * far, (a[1] + b[1]) / 2 + n[1] * far


def bays_of(spec, length, public):
    """The same division of a wall into windows as in old_walls.wall."""
    margin = min(1.1, length * .16)
    count = max(1, round((length - 2 * margin) / (spec['step'] * (1 if public else 1.3))))
    if length < 2.4:
        count = 1
    return count, lambda i: -length / 2 + margin + (length - 2 * margin) / count * (i + .5)


def house(m, way, grade, table=HOUSES, axis=AXIS):
    rules = table[way]
    spec = {k: v for k, v in rules.items()
            if k not in ('door', 'door_wall', 'door_kind', 'door_bay', 'add') and (v is not None or k == 'trim')}
    plan = Plan(way, rules, axis)
    a, b, length, _, _ = plan.sides[plan.door]
    count, place = bays_of(spec, length, (a, b) in plan.street)
    bay = rules.get('door_bay', count // 2)
    faces = {str(k): {'doors': {}} for k in range(len(plan.sides))}
    faces[str(plan.door)] = {'doors': {bay: rules.get('door_kind', 'door')}}
    foot, floor, eave, top = old_houses.house(
        m, plan.ring, {**spec, 'faces': faces}, grade, lambda p, q: int((p, q) in plan.street),
        lambda p, q: (p, q) in plan.party, Hole)
    for p, q, n, _, _ in plan.sides:
        if n > .6:
            m.solid(p, q, .25, foot, eave)
    for name in rules['add']:
        EXTRAS[name](m, plan, rules, grade, place(bay), (foot, floor, eave, top))
    if 'porch' not in rules['add'] and 'terrace' not in rules['add'] and rules.get('door_kind') != 'gate':
        stoop(m, Frame(a, b), grade, place(bay), floor, .75, .8)


def stoop(m, f, grade, s, floor, half, deep):
    """A landing before the door and steps from it down to the ground."""
    top = floor - .01
    f.block(m, CONCRETE, s - half, s + half, min(grade(*f.at(s, o)) for o in (0, deep)) - .4, top, 0, deep)
    m.deck(half, (*f.at(s, 0), top), (*f.at(s, deep), top))
    out = deep
    for _ in range(4):                      # the lower the ground, the longer the flight
        out = deep + max(0, top - grade(*f.at(s, out))) / .16 * STEP_M
    low = grade(*f.at(s, out))
    if top - low > .1:
        flight(m, CONCRETE, f.at(s, deep), f.at(s, out), half, top, low + .02, grade=grade)
    return top, out


def porch(m, plan, spec, grade, s, levels):
    """A stoop under a small roof on two posts, with railings where it stands high."""
    a, b, length, _, _ = plan.sides[plan.door]
    f, floor = Frame(a, b), levels[1]
    public = len(spec['floors']) > 1 or length > 22
    half = 1.5 if public else 1.05
    half = min(half, length / 2 - .1)
    top, _ = stoop(m, f, grade, s, floor, half, LANDING)
    y = floor + 2.75
    for u in (-1, 1):
        x = f.at(s + u * (half - .08), LANDING - .1)
        m.beam(POST if public else 'wood_planks__e2ddd0', (x[0], top, x[1]), (x[0], y, x[1]), .1)
        if m.full and top - grade(*f.at(s + u * half, LANDING / 2)) > .45:
            p, q = f.at(s + u * (half - .06), .05), f.at(s + u * (half - .06), LANDING - .1)
            m.beam(IRON, (p[0], top + .95, p[1]), (q[0], top + .95, q[1]), .05)
            for k in range(1, 9):
                c = tuple(p[i] + (q[i] - p[i]) * k / 9 for i in (0, 1))
                m.beam(IRON, (c[0], top, c[1]), (c[0], top + .95, c[1]), .02)
            m.solid(p, q, .26, top - .3, top + .95)
    out, over = LANDING + .2, half + .2
    ridge = y + .5
    f.block(m, WHITE, s - over, s + over, y - .02, y + .1, .02, out)
    m.face(spec['roof'], [f.p(s - over - .08, y + .1, out + .08), f.p(s + over + .08, y + .1, out + .08),
                          f.p(s + over + .08, ridge, .02), f.p(s - over - .08, ridge, .02)], (f.out[0] * .3, 1, f.out[2] * .3))
    for u in (-1, 1):
        m.face(WHITE, [f.p(s + u * over, y + .1, .02), f.p(s + u * over, y + .1, out), f.p(s + u * over, ridge - .02, .02)],
               (f.d[0] * u, 0, f.d[1] * u))


def gas(m, plan, spec, grade, s, levels):
    """The yellow gas pipe that runs along most private houses, over the windows, and down at a corner with its meter."""
    front = max((k for k, v in enumerate(plan.sides) if v[:2] in plan.street and v[:2] not in plan.party),
                key=lambda k: plan.sides[k][2], default=None)
    if front is None or not m.full:
        return
    f = Frame(*plan.sides[front][:2])
    e, y = f.length / 2, levels[1] + spec['floors'][0] - .32
    line = [(-e + .35, y), (e - .9, y), (e - .9, levels[1] + .75)]
    for (s0, h0), (s1, h1) in zip(line, line[1:]):
        m.beam(GAS, f.p(s0, h0, .13), f.p(s1, h1, .13), .045)
    f.block(m, 'metal_painted__c9cac4', e - 1.12, e - .68, levels[1] + .3, levels[1] + .8, .02, .24)


def ledges(m, plan, spec, grade, s, levels):
    """Straight heads over the windows of a street front of one storey."""
    if not spec.get('trim') or not m.full:
        return
    for k, side in enumerate(plan.sides):
        if side[:2] not in plan.street or side[:2] in plan.party or side[2] < 3:
            continue
        f = Face(*side[:2], levels[1])
        count, place = bays_of(spec, side[2], True)
        w, h = spec['window']
        high = spec['floors'][0]
        h = min(h, high - 1.35)
        head = min(.95, (high - h) * .45) + h + .2
        for i in range(count):
            if k == plan.door and i == spec.get('door_bay', count // 2):
                continue
            f.slab(m, spec['trim'], place(i) - w / 2 - .25, place(i) + w / 2 + .25, head, head + .13, .16)
            f.slab(m, spec['trim'], place(i) - w / 2 - .12, place(i) + w / 2 + .12, .12, .5, .035)


def attic(m, plan, spec, grade, s, levels):
    """A window in each gable."""
    if len(plan.sides) != 4:
        return
    for k in sorted(range(4), key=lambda i: plan.sides[i][2])[:2]:
        a, b, length, _, _ = plan.sides[k]
        rise = length / 2 * math.tan(math.radians(spec['pitch']))
        if rise < 1.9 or (a, b) in plan.party:
            continue
        f, h, w = Face(a, b, levels[2]), min(1.2, rise * .42), .5
        f.slab(m, spec.get('trim') or WHITE, -w - .12, w + .12, .38, .5 + h + .12, .05)
        f.quad(m, GLASS, -w, w, .5, .5 + h, .06)
        for u in (0,) if m.full else ():
            f.slab(m, WHITE, u - .035, u + .035, .5, .5 + h, .075, .05)
            f.slab(m, WHITE, -w, w, .5 + h * .66, .56 + h * .66, .075, .05)


def terrace(m, plan, spec, grade, s, levels):
    """A low wooden floor before the cafe with two tables."""
    a, b, length, _, _ = plan.sides[plan.door]
    f, top, e, deep = Frame(a, b), levels[1] - .01, length / 2 - .4, 2.6
    low = min(grade(*f.at(u, o)) for u in (-e, 0, e) for o in (0, deep))
    f.block(m, 'wood_planks__7b5a3f', -e, e, low - .3, top, 0, deep)
    m.deck(deep / 2, (*f.at(-e, deep / 2), top), (*f.at(e, deep / 2), top))
    end = deep
    for _ in range(4):
        end = deep + max(0, top - grade(*f.at(s, end))) / .16 * STEP_M
    if end > deep + .15:
        flight(m, CONCRETE, f.at(s, deep), f.at(s, end), 1.0, top, grade(*f.at(s, end)) + .02, grade=grade)
    for u in (-e * .62, e * .62):
        c = f.at(u, 1.75)
        m.box(DARK, c, f.d, .06, .06, top, top + .72)
        m.box('wood_planks__9a7146', c, f.d, .4, .4, top + .72, top + .77, bottom=True)


EXTRAS = {'porch': porch, 'gas': gas, 'ledges': ledges, 'attic': attic, 'terrace': terrace}


def row(members, table=HOUSES, axis=AXIS):
    def build(m, grade):
        for way in members:
            house(m, way, grade, table, axis)
    return build


SIGHTS = {aid: Sight(name, members[0], row(members), replaces=members, reach=95.0) for aid, (name, members) in GROUPS.items()}
