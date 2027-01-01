"""The Orthodox church of Saints Peter and Paul on Tatarska Street, with the stone gateway of its yard.

OpenStreetMap way 274541050: a narrow nave 13 m long whose west end is the bell tower, a wider middle part and
a sanctuary. Photograph peter-paul/22 shows the west front over the yard wall: rubble masonry under steep
shingle roofs, an arched gate with a white rim, two lanterns, two boards (left blank here), and north of the
tower a low annex with an arched window framed in rough stone and a chimney. Photograph 21 is the inside:
a narrow vaulted nave that opens into the wider part before the icon wall.
guess: everything behind the tower (heights, windows, roofs), the depth of the annex (it is not on the map),
the wall beyond 4 m on either side of the gate, which runs to the corners of the neighbouring houses.
The mapped street (7 m wide) leaves 1.8 m before the tower: the gate, its step and the wall keep behind its edge,
so the paved rise behind the gate is shorter here than in the photograph, and the door sill is lower.
"""
import math

import old_roofs
from petropavlivska_parts import DARK, GLASS, GREEN, IRON, SILL, STONE, WALL, WHITE, arc, guard, pipe, tower
from sight_kit import DOWN, UP, Frame, Hole, Sight, flight, lathe, ring, walls

WAY = 274541050
ROUGH, BLOCK = 'stone_rubble__a08b67', 'stone_plinth__9d8a6a'
SHINGLE, RIDGE = 'wood_shingle__6f5e52', 'wood_shingle__4a3d36'
PAVING, STEP = 'floor_stone_rubble__b5ab9b', 'floor_stone_plinth__8b8980'
WORN = 'floor_stone_plinth__9d8a6a'
GATE, DEEP = 1.74, .5                                           # the outer face of the gateway, its thickness


def build(m, grade):
    f = Frame((-50.21, -291.46), (-52.3, -286.12))
    y = round(grade(*f.at(0, 3.3)), 2)                              # the street at the gate
    half = f.length / 2
    tower(m, grade, f, y, half)
    church(m, grade, f, y, half)
    annex(m, grade, f, y, half)
    gate(m, grade, f, y)
    yard(m, grade, f, y)
    fence(m, grade, f, y)


def church(m, grade, f, y, half):
    """Nave, the wider middle part and the sanctuary on the outline of the map."""
    pts = walls(WAY)
    near = lambda x, z: min(pts, key=lambda p: math.dist(p, (x, z)))
    n1, n2, n3 = near(-37.8, -286.6), near(-37.2, -288.4), near(-31.5, -286.5)
    e1, e2, e3 = near(-32, -285.1), near(-29.3, -284.2), near(-31.5, -277.8)
    s1, s2, s3, s4 = near(-33.5, -278.7), near(-34.1, -277.6), near(-40, -280), near(-39.6, -281.4)
    back = [f.at(-half, -2 * half), f.at(half, -2 * half)]
    windows = {(n1, back[0]): (-2.1, 1.6), (s4, s3): (), (n3, n2): (-1.4, 1.4), (s3, s2): (-1.5, 1.5),
               (e3, e2): (0,), (back[1], s4): (-1.6, 2.1)}
    run = [n1, back[0], None, back[1], s4, s3, s2, s1, e3, e2, e1, n3, n2, n1]
    for a, b in zip(run, run[1:]):
        if a and b:
            side(m, grade, Frame(a, b), y, 6.1 if e2 in (a, b) or (a, b) == (s1, e3) else 6.5, windows.get((a, b), ()),
                 b not in (s4, s1, e1, n1, back[0]))
    axis = Frame(f.at(0, -2 * half), f.at(0, -40)).d
    into = lambda p, d: (p[0] + axis[0] * d, p[1] + axis[1] * d)
    west = [into(p, .28) for p in back]                         # the sheets stop at the tower
    roof(m, [*west, into(s4, 3.2), into(n1, 3.2)], y + 6.5, .52, .3, ends=True)
    roof(m, [n2, n3, into(s2, .3), s3], y + 6.5, .52, .32)
    roof(m, [into(e1, -3), e2, e3, into(s1, -3)], y + 6.1, .5, .3, ends='west')


def side(m, grade, w, y, eave, windows, corner):
    """A wall with arched windows, a rubble foot and a plain cornice; `corner`: its right end stands out."""
    h, ground = w.length / 2, [grade(*w.at(s, o)) for s in (-w.length / 2, 0, w.length / 2) for o in (0, .6)]
    low, foot = min(ground) - 1, max(y + 1.75, max(ground) + .45)
    w.wall(m, WALL, -h, h, low, y + eave, 0,
           [Hole(s, y + 3.4, .95, 1.9, .45, back=GLASS, deep=.35, trim=WHITE, sill=True) for s in windows])
    w.block(m, STONE, -h, h + .07 * corner, low, foot, -.05, .08)
    w.block(m, WHITE, -h, h + .06 * corner, y + eave - .52, y + eave - .4, -.05, .07)
    w.block(m, WHITE, -h, h + .15 * corner, y + eave - .32, y + eave - .1, -.05, .16)
    guard(m, w, h, low, y + eave)
    for s in windows if m.full else ():
        w.block(m, WHITE, s - .025, s + .025, y + 3.4, y + 5.28, -.34, -.29)
        for t in (.6, 1.2):
            w.block(m, WHITE, s - .47, s + .47, y + 3.38 + t, y + 3.42 + t, -.34, -.3)


def roof(m, corners, eave, pitch, over, ends=False):
    """A sheet roof over four corners; `ends`: both short walls, or only the west one, carry no slope."""
    r = old_roofs.Roof(corners, [(0, 0), (1, pitch)], over)
    if ends:
        across = lambda i: r.sides[i][4][0]
        order = sorted(range(4), key=across)
        r = old_roofs.Roof(corners, [(0, 0), (1, pitch)], over, [order[0], order[3]] if ends is True else [order[0]])
    for i, face in r.faces():
        n = r.sides[i][4]
        m.face(GREEN, [(x, eave + .1 + h, z) for x, h, z in face], (n[0] * .4, 1, n[1] * .4))
    edge, low = r.outline(), eave + .1 - over * pitch
    m.lid(WHITE, edge, low - .06, DOWN)
    for a, b in zip(edge, edge[1:] + edge[:1]):
        m.panel(GREEN, a, b, low - .06, low)
    return r


def annex(m, grade, f, y, half):
    """The low annex north of the tower: a window under a ring of rough stones, a chimney with smoke holes."""
    west, east, north, eave = -.12, -4.7, -half - 3.05, y + 5.42
    a, b, c, d = f.at(north, west), f.at(-half, west), f.at(-half, east), f.at(north, east)
    low = min(grade(*p) for p in (a, b, c, d)) - 1
    for p, q in ((a, b), (c, d), (d, a)):
        w = Frame(p, q)
        h, front = w.length / 2, (p, q) == (a, b)
        window = Hole(.3, y + 2.9, .95, 1.35, .47, back='wood_planks__4a342a', deep=.3)
        w.wall(m, WALL, -h, h, low, eave, 0, [window] if front else ())
        w.block(m, WHITE, -h - .07, h if front else h + .07, eave - .2, eave, -.05, .08)
        w.block(m, STONE, -h - .06, h + .06, low, y + 1.0, -.05, .07)
        guard(m, w, h, low, eave)
        if front:
            voussoirs(m, w, .3, y + 3.78, .475, .68, 11 if m.full else 5, .05)
            w.block(m, BLOCK, -.32, .92, y + 2.72, y + 2.87, -.05, .1)
    b, c = f.at(-half - .23, west), f.at(-half - .23, east)     # no overhang along the tower
    r = old_roofs.Roof([a, b, c, d], [(0, 0), (1, .13)], .25, [1])
    for i, face in r.faces():
        n = r.sides[i][4]
        m.face(GREEN, [(x, eave + .06 + h, z) for x, h, z in face], (n[0] * .2, 1, n[1] * .2))
    edge = r.outline()
    m.lid(WHITE, edge, eave - .03, DOWN)
    for p, q in zip(edge, edge[1:] + edge[:1]):
        m.panel(GREEN, p, q, eave - .03, eave + .03)
    s, o = -half - .98, -1.7
    f.block(m, WALL, s - .32, s + .32, eave, y + 7.15, o - .32, o + .32)
    f.block(m, WHITE, s - .36, s + .36, y + 7.15, y + 7.52, o - .36, o + .36)
    for k in (-.15, .15) if m.full else ():
        for t in (o - .37, o + .34):
            f.block(m, DARK, s + k - .09, s + k + .09, y + 7.24, y + 7.42, t, t + .03)
    f.block(m, GREEN, s - .43, s + .43, y + 7.52, y + 7.58, o - .43, o + .43)
    pipe(m, [f.p(north - .2, eave - .02, west + .2),
             f.p(north - .02, eave - .35, west + .1), f.p(north - .02, grade(*f.at(north, .1)) + .25, west + .1)])


def voussoirs(m, f, s, y, r0, r1, count, o, spread=0.0):
    """Rough stones set on edge round an arch, no two of one length."""
    for k in range(count):
        a, b = (-spread + (math.pi + 2 * spread) * (k + t) / count for t in (.04, .96))
        top = r1 + (((k * 37) % 11) / 10 - .5) * .14 * (r1 - r0) * 2
        out = o + ((k * 23) % 5) * .008
        stone = [(s + r * math.cos(t), y + r * math.sin(t)) for r, t in ((r0, a), (top, a), (top, b), (r0, b))]
        f.shape(m, BLOCK if k % 3 else ROUGH, stone, out, out + .06)


def shingles(m, eave, ridge, y0, y1, courses, thick=.05):
    """A steep roof in overlapping courses between two rings of (x, z)."""
    courses = courses if m.full else 1
    mix = lambda t: [(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) for p, q in zip(eave, ridge)]
    for k in range(courses):
        low, high = mix(k / courses), mix((k + 1) / courses)
        h0, h1 = (y0 + (y1 - y0) * (k + t) / courses for t in (0, 1))
        for i in range(4):
            j = (i + 1) % 4
            f = Frame(low[i], low[j])
            m.face(SHINGLE, [(*low[i][:1], h0 + thick, low[i][1]), (low[j][0], h0 + thick, low[j][1]),
                             (high[j][0], h1, high[j][1]), (high[i][0], h1, high[i][1])], (f.out[0], .6, f.out[2]))
            m.panel(RIDGE, low[i], low[j], h0 - .02 * (k == 0), h0 + thick)
    m.lid(RIDGE, eave, y0 - .02, DOWN)


def rect(f, s0, s1, o0, o1):
    return [f.at(s0, o1), f.at(s1, o1), f.at(s1, o0), f.at(s0, o0)]


def gate(m, grade, f, y):
    """The gateway: a block of masonry with an arched passage 1.44 m wide under its own hipped roof."""
    half, top, back, sill = 2.08, y + 4.0, GATE - DEEP, y + .5
    face = GATE
    low = min(grade(*f.at(s, o)) for s in (-half, half) for o in (back, face)) - 1
    front, rear = Frame(f.at(-half, face), f.at(half, face)), Frame(f.at(half, back), f.at(-half, back))
    way = lambda: Hole(0, sill, 1.44, 2.56, .72, back='open', deep=(face - back) / 2)
    for w in (front, rear):
        w.wall(m, STONE, -half, half, low, top, 0, [way()] if m.full else ())
        if m.full:
            rim(m, w, sill, .72, .98)
            voussoirs(m, w, 0, sill + 1.84, .98, 1.4, 19, .03, .12)
        else:
            w.shape(m, 'plain__b5ab9b', [(-.72, sill + .02), (.72, sill + .02)] + arc(0, sill + 1.84, .72, 6), .05)
            rim(m, w, sill, .72, .98, 6)
    for s, a, b in ((-half, back, face), (half, face, back)):
        m.panel(STONE, f.at(s, a), f.at(s, b), low, top)
    for s in (-1, 1):
        m.solid(f.at(s * .74, (back + face) / 2), f.at(s * half, (back + face) / 2), (face - back) / 2, low, top)
    shingles(m, rect(f, -half - .27, half + .27, back - .4, face + .34),
             rect(f, -1.7, 1.7, GATE - .38, GATE - .18), top - .02, y + 5.2, 5)
    f.block(m, RIDGE, -1.81, 1.81, y + 5.14, y + 5.36, GATE - .44, GATE - .12)
    if m.full:
        fittings(m, front, y)


def rim(m, w, sill, r0, r1, steps=14):
    """The white plastered edge of the passage."""
    c = sill + 1.84
    edge = [(r1, sill), *arc(0, c, r1, steps), (-r1, sill), (-r0, sill), *arc(0, c, r0, steps)[::-1], (r0, sill)]
    w.shape(m, WHITE, edge, .07, .07)


def fittings(m, w, y):
    """Two lanterns on brackets and two boards; their lettering is left out."""
    for s in (-1.5, 1.39):
        m.beam(IRON, w.p(s, y + 3.6, 0), w.p(s, y + 3.6, .24), .035)
        m.beam(IRON, w.p(s, y + 3.38, 0), w.p(s, y + 3.6, .2), .025)
        c = w.at(s, .24)
        ring(m, 'glass__c9c4ae', c, [(.07, y + 3.06), (.115, y + 3.32)], 6, smooth=False)
        lathe(m, IRON, c, y + 3.31, [(.15, 0), (.1, .09), (.04, .14), (.03, .26), (.01, .34)], 6)
        lathe(m, IRON, c, y + 2.98, [(.01, 0), (.05, .03), (.075, .09)], 6)
        for k in range(6):
            a = math.pi * k / 3
            p = lambda r, h: (c[0] + r * math.cos(a), y + h, c[1] + r * math.sin(a))
            m.beam(IRON, p(.074, 3.06), p(.12, 3.32), .014)
    w.block(m, 'metal_painted__dcdad6', -2.36, -1.47, y + 1.97, y + 2.63, .06, .09)
    w.block(m, 'metal_painted__2c6a3c', 1.39, 2.35, y + 1.99, y + 2.69, .06, .09)


def yard(m, grade, f, y):
    """Worn stones in the gate, a paved rise, three steps to the door; steps down to the yard on the north."""
    back, foot, rise, top = GATE - DEEP, .58, y + SILL - .54, y + .515
    low = min(grade(*f.at(s, o)) for s in (-1.6, 2.3) for o in (0, back)) - .8
    f.block(m, WORN, -1.08, 1.08, y - .8, y + .26, GATE - .1, GATE + .175)
    f.block(m, WORN, -1.05, 1.05, y + .1, top, GATE - .04, GATE + .025)
    f.block(m, WORN, -.715, .715, y + .1, top, GATE - .24, GATE - .04)
    f.block(m, PAVING, -.715, .715, y + .1, top, back - .015, GATE - .24)
    m.face(PAVING, [f.p(-1.35, top, back), f.p(1.35, top, back), f.p(1.35, rise, foot), f.p(-1.35, rise, foot)], UP)
    for s, end in ((-1.35, -1.6), (1.35, 2.3)):
        k = 1 if s > 0 else -1
        f.block(m, PAVING, min(s, end), max(s, end), low, top, -.02, back + .02)
        m.face(STONE, [f.p(s, top, back), f.p(s, top, foot), f.p(s, rise, foot)], (f.d[0] * k, 0, f.d[1] * k))
    for k in range(3):
        wide = 1.35 + .02 * k
        f.block(m, STEP, -wide, wide, y, y + SILL - .18 * k, -.38 if k == 0 else -.03, foot - .2 * (2 - k))
    m.deck(.72, (*f.at(0, GATE + .24), y + .13), (*f.at(0, GATE + .1), y + .26), (*f.at(0, GATE - .04), top),
           (*f.at(0, back), top))
    m.deck(1.35, (*f.at(0, back), top), (*f.at(0, foot), rise), (*f.at(0, .18), y + SILL), (*f.at(0, 0), y + SILL))
    m.deck(.6, (*f.at(1.3, .6), top), (*f.at(2.3, .6), top), (*f.at(2.6, .6), grade(*f.at(2.6, .6))))
    m.deck(.6, (*f.at(-1.6, .6), top), (*f.at(-1.3, .6), top))
    flight(m, STEP, f.at(-3.28, .54), f.at(-1.6, .54), .56, grade(*f.at(-3.28, .54)), top, grade=grade)


def fence(m, grade, f, y):
    """The yard wall under its own shingle roof, along the edge of the street; known 4 m either side of the gate."""
    line = lambda s: f.at(s, 1.45 + (s - 1.9) * .17 if s > 0 else 1.45 + (s + 1.9) * .1 if s > -5 else 1.14 + (s + 5) * .1235)
    stops = [6.9, 2.06], [-2.06, -5.0], [-5.0, -8.4], [-8.4, -11.8], [-11.8, -15.2], [-15.2, -18.6], [-18.6, -21.8]
    for right, left in stops:
        w = Frame(line(left), line(right))
        h = w.length / 2
        drop = 0 if left > -6 else max(grade(*w.at(s)) for s in (-h, h)) - y + .55
        low = min(grade(*w.at(s, o)) for s in (-h, h) for o in (-.3, .3)) - 1
        top = y + min(0, drop) + 2.9
        w.block(m, STONE, -h, h, low, top, -.23, .23)
        m.solid(w.a, w.b, .24, low, top + .6)
        shingles(m, rect(w, -h - .03, h + .03, -.46, .46), rect(w, -h - .03, h + .03, -.06, .06), top - .1, top + .6, 4)
        w.block(m, RIDGE, -h - .05, h + .05, top + .56, top + .66, -.12, .12)


SIGHTS = {'petropavlivska-church': Sight('Петропавлівська церква', WAY, build, replaces=(WAY,))}
