"""What stands round the Potters' tower: door, timber bridge, low walls, the paved yard and its railing. See
honchar_tower.py. `at(s, o)`: s metres to the right of the axis of the door (south), o from the middle of the tower."""
import math

from sight_kit import UP, Frame
from castle_parts import polar
from honchar_tower_wall import DOOR, DOOR_HALF, PALE, STONE, STONE_LOW, tuft

RAILS = 'wood_raw__735549'
PLANKS = 'wood_planks__7d6e5e'
OAK = 'door_oak__4d3f31'
IRON = 'metal_painted__26272a'
GREY, RED, KERB = 'floor_cobble_setts__98958d', 'floor_cobble_setts__a06b5e', 'floor_stone_plinth__8f8a7e'
END = 9.5                                                 # street end of the bridge
FIRST, LAST = 1.45, 14.7                                  # the yard: from the bridge to the house in the south
STEPS = ((12.6, .11), (13.65, .22))                       # two red steps along the house
CURB = ((1.2, 9.55), (3.0, 9.6), (5.0, 9.4), (7.0, 8.8), (9.8, 8.64), (LAST, 8.35))
RAIL = ((5.55, 3.1), (LAST, 4.32))


def axes(c):
    d = math.radians(DOOR)
    out, along = (math.cos(d), math.sin(d)), (math.sin(d), -math.cos(d))
    return out, along, lambda s, o: (c[0] + out[0] * o + along[0] * s, c[1] + out[1] * o + along[1] * s)


def ground_top(grade, x, z):
    """The higher one of the two ways to split a square of the terrain into triangles."""
    g = grade.g
    i, j = math.floor((x - g['x0']) / g['step']), math.floor((z - g['z0']) / g['step'])
    u, v = (x - g['x0']) / g['step'] - i, (z - g['z0']) / g['step'] - j
    (a, b), (e, f) = (g['rows'][j + k][i:i + 2] for k in (0, 1))
    one = a + u * (b - a) + v * (f - b) if v <= u else a + v * (e - a) + u * (f - e)
    two = a + u * (b - a) + v * (e - a) if u + v <= 1 else f + (1 - u) * (e - f) + (1 - v) * (b - f)
    return max(one, two)


def along_line(line, s):
    """o of a line of (s, o) at s."""
    for (s0, o0), (s1, o1) in zip(line, line[1:]):
        if s <= s1:
            return o0 + (o1 - o0) * (s - s0) / (s1 - s0)
    return line[-1][1]


def door(m, at, out, along, wall, sill):
    """Two oak leaves in the arch."""
    p3 = lambda s, o, y: (at(s, o)[0], y, at(s, o)[1])
    for s0, s1 in ((-1.0, -.012), (.012, 1.0)):
        steps = [s0 + (s1 - s0) * k / 6 for k in range(7)]
        curve = [(s, 1.4 + math.sqrt(max(0, 1 - s * s))) for s in steps]
        for (a, ya), (b, yb) in zip(curve, curve[1:]):
            m.face(OAK, [p3(a, wall - .4, sill), p3(b, wall - .4, sill), p3(b, wall - .4, sill + yb),
                         p3(a, wall - .4, sill + ya)], (out[0], 0, out[1]),
                   [(a - s0, 0), (b - s0, 0), (b - s0, -yb), (a - s0, -ya)])
    for s in (-.14, .14):
        m.box(IRON, at(s, wall - .37), along, .06, .05, sill + 1.2, sill + 1.36, bottom=True)


def bridge(m, c, r, sill, grade):
    """The door, the timber bridge over the hollow before it and the low wall north of it."""
    out, along, at = axes(c)
    wall = r * math.cos(math.radians(DOOR_HALF)) - .02
    if m.full:
        door(m, at, out, along, wall, sill)
    foot = wall - .55
    far = max(sill + (ground_top(grade, *at(s, o)) + .1 - sill) * (END - foot) / (o - foot)
              for s in (-1.05, -.5, 0, .5, 1.05) for o in (7.5, 8, 8.5, 9, 9.25, END))
    deck = Frame(at(0, foot), at(0, END))
    height = lambda s: sill + (far - sill) * (s / deck.length + .5) - .02
    ground = lambda s: min(grade(*deck.at(s, o)) for o in (-1, 0, 1)) - .8
    parts = max(1, round(deck.length / .2)) if m.full else 1
    for k in range(parts):
        s0, s1 = (-deck.length / 2 + deck.length * q / parts for q in (k, k + 1))
        gap, y = (.012 if m.full else 0), height((s0 + s1) / 2)
        m.box(PLANKS, deck.at((s0 + s1) / 2), deck.d, (s1 - s0) / 2 - gap, .99, y - .08, y, bottom=True)
    m.deck(.95, (*at(0, wall - .5), sill), (*at(0, END), far))
    first = -deck.length / 2 + .75
    for o in (-1.02, 1.02):
        a, b = deck.at(first, o), deck.at(deck.length / 2, o)
        m.beam(RAILS, (a[0], height(first) - .07, a[1]), (b[0], height(deck.length / 2) - .07, b[1]), .1, .2)
        m.beam(RAILS, (a[0], height(first) + .95, a[1]), (b[0], height(deck.length / 2) + .95, b[1]), .1, .12)
        m.solid(a, b, .06, sill - 1, sill + 1.1)
        for k in range(3):
            s = first + .06 + (deck.length / 2 - first - .12) * k / 2
            m.box(RAILS, deck.at(s, o), deck.d, .055, .055, ground(s), height(s) + .9)
    line = split([at(-1.2, END), at(-2.2, END - .15), at(-3.2, END - .7)], .9)
    low_wall(m, line, .42, lambda p: ground_top(grade, *p) + .38, grade)
    for a, b in zip(line, line[1:]):
        m.solid(a, b, .21, grade(*a) - 1, max(ground_top(grade, *p) for p in (a, b)) + .38)


def split(line, step):
    parts = [(a, b, max(1, round(math.dist(a, b) / step))) for a, b in zip(line, line[1:])]
    return [line[0]] + [tuple(p + (q - p) * k / n for p, q in zip(a, b)) for a, b, n in parts for k in range(1, n + 1)]


def low_wall(m, line, width, top, grade):
    """Low masonry with mitred corners; `top`: its height at a point of the line."""
    normals = [Frame(a, b).out for a, b in zip(line, line[1:])]
    corners = []
    for i, p in enumerate(line):
        a, b = normals[max(0, i - 1)], normals[min(i, len(normals) - 1)]
        x, z = a[0] + b[0], a[2] + b[2]
        long = width / (x * a[0] + z * a[2])
        corners.append([(p[0] + x * long * sign, p[1] + z * long * sign) for sign in (-.5, .5)])
    high = [top(p) for p in line]
    foot = [min(grade(*q) for q in pair) - .8 for pair in corners]
    for i, n in enumerate(normals):
        (a0, a1), (b0, b1) = corners[i:i + 2]
        for sign, a, b in ((-1, a0, b0), (1, a1, b1)):
            m.face(STONE, [(a[0], foot[i], a[1]), (b[0], foot[i + 1], b[1]), (b[0], high[i + 1], b[1]), (a[0], high[i], a[1])],
                   (n[0] * sign, 0, n[2] * sign))
        ring = [(a0[0], high[i], a0[1]), (b0[0], high[i + 1], b0[1]), (b1[0], high[i + 1], b1[1]), (a1[0], high[i], a1[1])]
        m.face(PALE, ring[:3], UP)
        m.face(PALE, [ring[0], *ring[2:]], UP)
    for i, j in ((0, 1), (len(line) - 1, len(line) - 2)):
        a, b = corners[i]
        m.face(STONE, [(a[0], foot[i], a[1]), (b[0], foot[i], b[1]), (b[0], high[i], b[1]), (a[0], high[i], a[1])],
               (line[i][0] - line[j][0], 0, line[i][1] - line[j][1]))


def yard(m, c, r, sill, grade):
    """Grey paving level with the sill between the tower, the curb at the street, the house and the railing; two red steps
    along the house. It rises to the street where the terrain does."""
    _, along, at = axes(c)
    lift = lambda s: max([0] + [h for q, h in STEPS if s > q])

    def floor(s, o):
        near = max(ground_top(grade, *at(s + p, o + q)) for p, q in ((0, 0), (.5, 0), (-.5, 0), (0, .5), (0, -.5)))
        return max(sill - .15 * max(0, s - 6) / 9, near + .04)

    def edges(s):
        near = math.sqrt(max(0, (r - .15) ** 2 - s * s)) if s < RAIL[0][0] else along_line(RAIL, s)
        return near, along_line(CURB, s)
    columns = 8

    def row(s, up):
        near, far = edges(s)
        cells = [near + (far - near) * k / columns for k in range(columns + 1)]
        return [(at(s, o)[0], floor(s, o) + up, at(s, o)[1]) for o in cells]
    marks = [FIRST + (STEPS[0][0] - FIRST) * k / 12 for k in range(13)]
    bands = [(a, b, 0, GREY) for a, b in zip(marks, marks[1:])]
    for (s, up), end in zip(STEPS, (STEPS[1][0], LAST)):
        bands += [(s, s + .13, up, KERB), (s + .13, end, up, RED)]
    for s0, s1, up, mat in bands:
        a, b = row(s0, up), row(s1, up)
        for k in range(columns):
            m.face(mat, [a[k], a[k + 1], b[k + 1]], UP, None, [UP] * 3)
            m.face(mat, [a[k], b[k + 1], b[k]], UP, None, [UP] * 3)
    for s, up in STEPS:
        a, b = row(s, up - .11), row(s, up)
        for k in range(columns):
            m.face(PALE, [a[k], a[k + 1], b[k + 1], b[k]], (-along[0], 0, -along[1]))
    ends = [(p, q, sign) for s, up, sign in ((FIRST, 0, -1), (LAST, STEPS[1][1], 1)) for p, q in zip(row(s, up), row(s, up)[1:])]
    for p, q, sign in ends:
        low = [min(p[1], grade(p[0], p[2])) - .9, min(q[1], grade(q[0], q[2])) - .9]
        m.face(STONE_LOW, [(p[0], low[0], p[2]), (q[0], low[1], q[2]), q, p],
               (along[0] * sign, 0, along[1] * sign))
    walks = [1.05 + (STEPS[0][0] - 1.05) * k / 12 for k in range(13)] + [STEPS[1][0], LAST]
    for s0, s1 in zip(walks, walks[1:]):
        s = (s0 + s1) / 2
        near, far = edges(s)
        m.deck((s1 - s0) / 2 + .02, *((*at(s, o), floor(s, o) + lift(s)) for o in
                                      (near + (far - near) * k / 4 for k in range(5))))
    low_wall(m, split([at(*p) for p in CURB], 1.2), .3, lambda p: max(ground_top(grade, *p) + .16, curb_top(p, c, floor)), grade)
    railing(m, [at(*p) for p in RAIL], lambda s, o: floor(s, o) + lift(s), grade)
    if m.full:
        for k, (s, o) in enumerate(((1.28, 7.0), (1.3, 7.6), (1.27, 8.3), (-1.35, 7.2), (-1.5, 8.1))):
            p = at(s, o)
            tuft(m, (p[0], max(grade(*p) + .1, sill - .25), p[1]), math.radians(DOOR + 180 * (s < 0) - 90), .32, 40 + k)


def curb_top(p, c, floor):
    """A hand over the paving inside."""
    out, along, _ = axes(c)
    x, z = p[0] - c[0], p[1] - c[1]
    return floor(x * along[0] + z * along[1], x * out[0] + z * out[1]) + .12


def railing(m, ends, floor, grade):
    """Iron sheets on the retaining wall over the slope, from the tower to the house."""
    count = 5
    line = split(ends, math.dist(*ends) / count)
    tops = [floor(RAIL[0][0] + (LAST - RAIL[0][0]) * k / count, RAIL[0][1] + (RAIL[1][1] - RAIL[0][1]) * k / count) + .14
            for k in range(count + 1)]
    low_wall(m, line, .4, lambda p: tops[line.index(p)], grade)
    for k, (p, q) in enumerate(zip(line, line[1:])):
        y0, y1 = tops[k:k + 2]
        m.beam(IRON, (p[0], y0 + .5, p[1]), (q[0], y1 + .5, q[1]), .04, .8)
        m.solid(p, q, .2, min(grade(*p), grade(*q)) - 1, max(y0, y1) + 1.1)
        if m.full:
            m.beam(IRON, (p[0], y0 + .95, p[1]), (q[0], y1 + .95, q[1]), .07, .05)
            m.box(IRON, p, (1, 0), .035, .035, y0 - .1, y0 + .97)
