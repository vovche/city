"""Houses of an old Podillian town: rows of plastered stone houses of one to three storeys.

The rules come from photographs of Kamianets-Podilskyi (world/cities/kamianets/README.md): windows
at an even step with pale surrounds, a cornice, a string course between storeys, a stone socle that
follows the slope, hipped roofs of sheet metal, slate or red tile with chimneys and dormers.
`house` draws one on a mesh with the methods of `Flat` (old_walls.py); a model that is seen from close by
gives a mesh whose openings have depth. All coordinates are map metres.
"""
import math
import random

import old_dress
from old_kit import BRICK, GLASS, STONE, TRIM, UP, Flat, band, box, opening  # noqa: F401
from old_roofs import Roof, edges, outward, wings
from old_walls import wall

# Colours of the walls and roofs, as often as they are met in the street.
# Sunlit plaster in t_010, s_014, t_014, s_090 and t_075, with the brightest ochres toned down.
WALLS = tuple('plaster_worn__' + colour for colour in (
    'caafa4', 'c4aeae', 'dfbeb4', 'eac8a6', 'ead8b8', 'efdfbf', 'e4dcc8', 'd4cfc5',
    'd6b77f', 'd9bf92', 'e4cda0', 'ccc4b6', 'e0dcd2', 'd7c7b1', 'e6d3bc', 'e8d9c5'))
GROUND = ('plaster_worn__c49290', 'plaster_worn__b77f69', 'plaster_worn__86afa7', 'plaster_worn__cba568')
ROOFS = ('roof_seam__85898a', 'roof_seam__85898a', 'roof_seam__6d7274', 'roof_slate__8b8b86', 'roof_slate__8b8b86',
         'roof_metal_tile__8d4031', 'roof_metal_tile__7a3a2e', 'roof_seam__7b4436')

PEELING_M = 8.0       # the picture of peeled plaster repeats on longer walls


def wall_colour(seed, avoid=()):
    """Independent of area, level tags and the order in which tiles are drawn."""
    r = random.Random(seed)
    palette = (STONE, BRICK) if r.random() < 0.05 else WALLS
    first = r.choice(palette)
    if first not in avoid:
        return first
    return r.choice([m for m in palette if m not in avoid] or [m for m in WALLS if m not in avoid] or WALLS)


def guess(seed, area, long, levels=None, stories=(1, 2, 2, 2, 3), avoid=(), central=False):
    """Rules for a house nobody photographed: everything follows from its size and its number."""
    r = random.Random(seed * 2654435761 % 2 ** 32)
    small = area < 75
    floors = levels or (1 if small else min(2, r.choice(stories)) if area < 170 else max(2, r.choice(stories)))
    wall = wall_colour(seed, avoid)
    spec = {
        'floors': [3.0 if small else r.choice((3.5, 3.7, 3.9))] + [r.choice((3.3, 3.5))] * (floors - 1),
        'wall': wall, 'trim': None if wall not in WALLS or small and r.random() < 0.5 else TRIM,
        'roof': r.choice(ROOFS), 'step': r.choice((2.7, 2.9, 3.2)), 'window': [r.choice((1.0, 1.1)), r.choice((1.6, 1.75))],
        'arch': 0.0, 'pitch': r.choice((26, 28, 32)),
        'chimneys': 1 if small else r.choice((1, 2, 2)) + (long > 28), 'dormers': 0, 'cornice': 0.28 if small else 0.42,
    }
    if small:
        spec.update(window=[0.95, 1.25], step=3.0)
    if r.random() < 0.45:
        spec['yard'] = r.choice((STONE, 'plaster_worn__aaa59c'))
    if r.random() < 0.25:
        spec['wide'] = True
    if long > 15 and r.random() < 0.4:
        spec['passage'] = r.choice(('round', 'square'))
    if central and r.random() < 0.35:
        spec['shops'] = r.randint(1, 3)
    if floors > 1:
        spec['belt'] = True
        paint = r.random()
        if wall in WALLS and paint < 0.48:
            spec['ground'] = r.choice(GROUND)
        elif wall in WALLS and paint < 0.53:
            spec['ground'] = STONE
        if r.random() < 0.35:
            spec['ironBalcony'] = True
        if r.random() < 0.20:
            spec['upperArch'] = 0.32
        if r.random() < 0.30:
            spec['panels'] = True
        if spec['roof'].startswith('roof_metal_tile') and r.random() < 0.6:
            spec['dormers'] = max(1, round(long / 6))
    return old_dress.dress(spec, seed, long, small)


def profile(spec):
    if 'profile' in spec:
        return [tuple(p) for p in spec['profile']]
    slope = math.tan(math.radians(spec.get('pitch', 28)))
    return [(0.0, 0.0), (1.0, slope)] if spec.get('kind') != 'mansard' else [(0.0, 0.0), (1.1, 2.7), (4.0, 3.9)]


def house(m, ring, spec, grade, street=None, shared=lambda a, b: False, hole=opening):
    """Draws a house. `grade(x, z)`: height of the ground; `street(a, b)`: 1 for a wall that faces a
    street, 0 for one that looks into a yard; `shared(a, b)`: whether a wall stands against the next
    house. Returns (foot, floor, eave, top)."""
    ring = outward([tuple(p) for p in ring])
    sides = edges(ring)
    street = street or (lambda a, b: 1)
    levels = [grade(a[0] + d[0] * n * k / 4, a[1] + d[1] * n * k / 4) for a, _, n, d, _ in sides for k in range(5)]
    low, high = min(levels), max(levels)
    base = spec.get('base', max(low + 0.15, high - 0.35))
    foot, floor = low - 0.8, base + spec.get('socle', 0.45)
    tops = [floor]
    for storey in spec['floors']:
        tops.append(tops[-1] + storey)
    eave = tops[-1]
    walls = spec.get('faces', {})
    # The door opens on the street, in the middle of the longest wall there.
    long = [k for k, (a, b, n, _, _) in enumerate(sides) if n > 3 and not shared(a, b)]
    front = max(long, key=lambda k: (street(*sides[k][:2]), sides[k][2]), default=None)
    for k, (a, b, length, d, n) in enumerate(sides):
        own = {**spec, **walls.get(str(k), {})}
        blind = shared(a, b) or length < 1.6 or own.get('blind')
        public = bool(street(a, b))
        if not public and own.get('yard'):
            own.update(wall=own['yard'], trim=None, step=own['step'] * 1.8, belt=False, panels=False)
            own.pop('ground', None)
            if spec.get('peeling') and length <= PEELING_M:
                own['wall'] = spec['peeling']
        wall(m, own, a, b, length, d, n, foot, tops, blind, public, k == front and 'doors' not in own, hole, grade)
    top = roofs(m, ring, spec, eave, sides, street, hole)
    return foot, floor, eave, top


def roofs(m, ring, spec, eave, sides, street, hole):
    from shapely.geometry import Polygon
    mat, over = spec['roof'], spec.get('overhang', 0.42)
    line, highest = profile(spec), eave
    for n, wing in enumerate(wings(Polygon(ring))):
        walls = edges(outward(wing))
        gables = ()
        if spec.get('kind') == 'gable' and len(walls) == 4:
            order = sorted(range(4), key=lambda i: walls[i][2])
            gables = order[:2] if not spec.get('across') else order[2:]
        roof = Roof(wing, line, over, gables)
        for i, face in roof.faces():
            out = roof.sides[i][4]
            m.face(mat, [(x, eave + y + 0.04, z) for x, y, z in face], (out[0] * 0.4, 1.0, out[1] * 0.4))
        edge = roof.outline()
        low = eave + roof.rise(-over)
        for a, b in zip(edge, edge[1:] + edge[:1]):
            m.panel(mat, a, b, low - 0.1, low + 0.04) if not gables else None
        for i in gables:
            a, _, length, d, normal = roof.sides[i]
            line_up = roof.gable(i)
            m.face(spec['wall'], [(a[0], eave, a[1]), (a[0] + d[0] * length, eave, a[1] + d[1] * length)]
                   + [(a[0] + d[0] * s, eave + h, a[1] + d[1] * s) for s, h in reversed(line_up[1:-1])],
                   (normal[0], 0.0, normal[1]))
        top = roof.top()
        highest = max(highest, eave + top)
        if n == 0:
            chimneys(m, roof, spec, eave, top)
        for i in roof.slopes:
            a, b, length, d, normal = roof.sides[i]
            count = spec.get('dormers', 0)
            if count and street(a, b) and length > 6 and length >= 0.45 * max(e[2] for e in roof.sides):
                count = max(1, round(count * length / max(e[2] for e in roof.sides)))
                for k in range(count):
                    dormer(m, roof, spec, a, d, normal, length * (k + 1) / (count + 1), eave, hole)
    return highest


def chimneys(m, roof, spec, eave, top):
    long = max(roof.sides, key=lambda e: e[2])
    centre = [sum(p[k] for p in roof.ring) / len(roof.ring) for k in (0, 1)]
    count, d, n = spec.get('chimneys', 1), long[3], long[4]
    for k in range(count):
        s = ((k + 0.5) / count - 0.5) * long[2] * 0.72
        p = (centre[0] + d[0] * s + n[0] * 0.9, centre[1] + d[1] * s + n[1] * 0.9)
        y = eave + roof.height(p)
        box(m, spec.get('chimney', BRICK), p, d, 0.42, 0.3, y - 0.4, eave + top + 0.75)
        box(m, 'stone_plinth__bdb6a4', p, d, 0.5, 0.38, eave + top + 0.75, eave + top + 0.87)


def dormer(m, roof, spec, a, d, n, s, eave, hole, half=0.8, wall=1.35, back=0.55, rise=0.75):
    """A little house on the slope with a window to the street."""
    at = lambda u, o: (a[0] + d[0] * (s + u) - n[0] * o, a[1] + d[1] * (s + u) - n[1] * o)
    foot = eave + roof.rise(back)
    top, ridge = foot + wall, foot + wall + rise
    reach = lambda y: next((o / 10 for o in range(int(back * 10), 90) if eave + roof.rise(o / 10) >= y), 9.0)
    deep, far = reach(top), reach(ridge)
    p, q = at(-half, back), at(half, back)
    m.panel(spec.get('dormerWall', spec['wall']), p, q, foot, top, [hole(0, foot + 0.2, 0.85, 1.0, back=GLASS, deep=0.12, trim=TRIM)])
    front = (n[0], 0.0, n[1])
    m.face(spec['wall'], [(p[0], top, p[1]), (q[0], top, q[1]), (*at(0, back)[:1], ridge, at(0, back)[1])], front)
    for u in (-1, 1):
        x, y = at(u * half, back), at(u * half, deep)
        m.face(spec['wall'], [(x[0], foot, x[1]), (x[0], top, x[1]), (y[0], top, y[1])], (d[0] * u, 0.0, d[1] * u))
        e, r = at(u * (half + 0.18), back - 0.2), at(0, back - 0.2)
        g, t = at(u * (half + 0.18), deep), at(0, far)
        m.face(spec['roof'], [(e[0], top - 0.14, e[1]), (r[0], ridge + 0.04, r[1]), (t[0], ridge + 0.04, t[1]),
                              (g[0], top - 0.14, g[1])], (d[0] * u * 0.5, 1.0, d[1] * u * 0.5))
