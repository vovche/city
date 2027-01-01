"""Saint Josaphat's church (the former church of the Trinitarians) over Zamkova Street: the painted front
with scrolls and statues, the body with its metal roof and the turret at the back of the ridge.
The bell gate, the fence, the stairs and the rubble wall are in josaphat_yard.py.
Photographs jos_000 ... jos_019; the west side after y_001 (2021, over the canyon): pale, tall windows, one broad pilaster,
the back gable at two thirds of the length and a lower hipped roof over the chancel behind it, a lean-to at its foot.
A guess: the window behind the tree, the depth of the lean-to, the plain back wall.
"""
import math

import josaphat_yard
import old_houses
import old_roofs
from town_kit import GLASS, PALE, STATUE, WHITE, Frame, Hole, balustrade, ball, cross, lathe, statue, vase

PINK, CREAM, PALE_SIDE = 'plaster_worn__d3b5a3', 'plaster_worn__e2cfa6', 'plaster_worn__d8c3a0'
ROOF, GREEN, PIPE = 'roof_seam__7f8486', 'metal_painted__2c3f38', 'metal_painted__8b8d8c'
RING = [(-299.2, 327.9), (-303.4, 355.6), (-282.9, 358.6), (-278.7, 330.9)]
WALL, CORNICE = 13.4, .8
NAVE = .72                                                # the part of the length before the back gable
PROFILE = [(0, 0), (3.4, 3.5), (10.4, 7.1)]


def church(m, grade):
    base = max(grade(*p) for p in RING) - 1.4
    eave = base + WALL
    front = Frame(RING[3], RING[0])                       # seen from the street: east is on the left
    half = front.length / 2
    low = min(grade(*p) for p in RING) - 1.2
    sides = [(RING[0], RING[1], PALE_SIDE), (RING[1], RING[2], CREAM), (RING[2], RING[3], CREAM)]
    for k, (a, b, mat) in enumerate(sides):
        f = Frame(a, b)
        holes = [Hole(s, base + 7.7, 1.25, 3.2, .55, back=GLASS, deep=.45) for s in (-8.5, -2.5, 3.5)] if k == 2 else []
        if k == 0:                                        # a blind niche beside the front, windows high in the wall
            holes = [Hole(-f.length / 2 + 3.2, base + .6, 1.3, 2.7, .6, back=PALE_SIDE, deep=.12, trim=WHITE)]
            holes += [Hole(s - f.length / 2, eave - 5.4, 1.75, 3.7, .35, back=GLASS, deep=.4) for s in (7.6, 14.0)]
            holes.append(Hole(22.3 - f.length / 2, eave - 4.3, 1.9, 2.5, .35, back=GLASS, deep=.4, trim=WHITE))
        f.wall(m, mat, -f.length / 2, f.length / 2, low, eave, 0, holes)
        old_houses.band(m, mat if k else CREAM, a, b, f.at, f.length, eave - .8, .8, .35, True)
        if k != 1:                                        # the corner pilaster turns to the side
            s = (k - 1) * (f.length / 2 - .5)
            f.block(m, WHITE, s - .45, s + .45, low, eave - .7, 0, .16)
        if k == 0:
            f.block(m, WHITE, 11.0 - f.length / 2, 12.1 - f.length / 2, low, eave - .7, 0, .16)
            lean_to(m, f, 22.4 - f.length / 2, low, eave - 7.0)
        pipes = (8.9, 17.9, f.length - .6) if k == 0 else (1.25, f.length / 2 + .6, f.length - 1.25)
        for s in [p - f.length / 2 for p in pipes] if m.full and k != 1 else ():
            m.beam(PIPE, f.p(s, max(low + 1, base - 1), .14), f.p(s, eave - .9, .14), .13)
            m.beam(PIPE, f.p(s, eave - .9, .14), f.p(s, eave - .1, .5), .13)
    for a, b in zip(RING, RING[1:] + RING[:1]):
        m.solid(a, b, .5, low, eave)
    part = lambda a, b: (a[0] + (b[0] - a[0]) * NAVE, a[1] + (b[1] - a[1]) * NAVE)
    back = Frame(part(RING[0], RING[1]), part(RING[3], RING[2]))      # the roof ends behind the two gables
    inner = [front.at(half, -.6), back.at(-half, -.7), back.at(half, -.7), front.at(-half, -.6)]
    ends = [i for i, s in enumerate(old_roofs.Roof(inner, PROFILE).sides) if s[2] < 24]
    roof = old_roofs.Roof(inner, PROFILE, .35, ends)
    for i, face in roof.faces():
        n = roof.sides[i][4]
        m.face(ROOF, [(x, eave + y, z) for x, y, z in face], (n[0] * .5, 1, n[1] * .5))
    back_gable(m, back, eave, half)
    chancel(m, back, eave, half, math.dist(RING[1], RING[2]) / 2, (1 - NAVE) * math.dist(RING[0], RING[1]))
    facade(m, front, base, low, eave, half)
    turret(m, back.at(0, 1.1), eave + 5.8)
    return front, base


def back_gable(m, f, eave, half):
    """The yellow gable behind the roof rises over it with its own scrolls and two vases."""
    side = [(half, eave), (half, eave + 1.9), (half - 1.5, eave + 2.1), (half - 3.2, eave + 4.0), (half - 4.6, eave + 5.3),
            (half - 6.0, eave + 5.5), (half - 6.0, eave + 6.0), (0, eave + 8.0)]
    f.shape(m, CREAM, side + [(-s, h) for s, h in reversed(side[:-1])], .05, .6)
    for sign in (-1, 1):
        for p, q in zip(side[1:], side[2:]):
            m.beam(CREAM, f.p(sign * p[0], p[1], -.25), f.p(sign * q[0], q[1], -.25), .95, .22)
        vase(m, f.at(sign * (half - .8), -.25), eave + 2.0, 1.3)


def chancel(m, f, eave, half, end, deep):
    """The hipped roof behind the back gable, lower than the one over the nave."""
    side, back = (half + .35, end + .35), deep + .35
    corners = [f.p(-side[0], eave, 0), f.p(side[0], eave, 0), f.p(side[1], eave, back), f.p(-side[1], eave, back)]
    ridge = [f.p(0, eave + 4.6, 0), f.p(0, eave + 4.5, 1.6)]
    m.face(ROOF, [corners[0], ridge[0], ridge[1], corners[3]], (-f.d[0], 1.5, -f.d[1]))
    m.face(ROOF, [corners[1], ridge[0], ridge[1], corners[2]], (f.d[0], 1.5, f.d[1]))
    m.face(ROOF, [corners[3], ridge[1], corners[2]], (f.n[0], 1.5, f.n[1]))


def lean_to(m, f, s, low, eave):
    """The small room at the west side of the chancel under a metal roof."""
    f.block(m, PALE_SIDE, s - 2.4, s + 2.4, low, eave, -.1, 2.4)
    f.block(m, WHITE, s - 2.5, s + 2.5, eave - .3, eave, -.1, 2.55)
    a, b, c, d = f.p(s - 2.7, eave, 2.8), f.p(s + 2.7, eave, 2.8), f.p(s + 1.3, eave + 2.2, .02), f.p(s - 1.3, eave + 2.2, .02)
    m.face(ROOF, [a, b, c, d], (f.n[0], 1.2, f.n[1]))
    for u, p, q in ((-1, a, d), (1, b, c)):
        m.face(ROOF, [p, q, f.p(s + u * 2.7, eave, .02)], (f.d[0] * u, 1, f.d[1] * u))
    m.solid(f.at(s - 2.4, 1.2), f.at(s + 2.4, 1.2), 1.2, low, eave)


def turret(m, c, y):
    """An open lantern of eight posts under a small dome, behind the back gable: seen over the roof from the street."""
    lathe(m, GREEN, c, y, [(1.15, -1.4), (1.15, .5), (1.3, .55), (1.3, .75)], 8)
    for k in range(8 if m.full else 4):
        a = math.pi * k / (4 if m.full else 2)
        m.box(GREEN, (c[0] + .98 * math.cos(a), c[1] + .98 * math.sin(a)), (1, 0), .1, .1, y + .7, y + 2.6)
    lathe(m, GREEN, c, y, [(.95, 2.45), (1.35, 2.5), (1.4, 2.75), (1.2, 3.1), (.95, 3.75), (.55, 4.2), (.22, 4.45), (.14, 4.9),
                           (.24, 5.1), (.03, 5.4)], 8)
    lathe(m, 'metal_painted__5a4a2c', c, y, [(.4, 1.5), (.3, 1.75), (.24, 2.1), (.1, 2.5)])
    cross(m, c, y + 5.3, 1.7)


def bust(m, c, y, k=1.0):
    lathe(m, STATUE, c, y, [(r * k, h * k) for r, h in
                         ((.26, 0), (.13, .12), (.16, .35), (.46, .6), (.4, .95), (.15, 1.08))])
    ball(m, STATUE, (c[0], y + 1.25 * k, c[1]), .21 * k, 8 if m.full else 5)


def surround(m, f, s, y0, y1, w, o, arch=.5, ears=.22):
    """White frame round an opening: wider at the top, a keystone, a raised head."""
    h = w / 2
    for sign in (-1, 1):
        a, b = sorted((s + sign * (h + .02), s + sign * (h + .55)))
        f.block(m, WHITE, a, b, y0, y1 - .6, o, o + .13)
        a, b = sorted((s + sign * (h + .02), s + sign * (h + .55 + ears)))
        f.block(m, WHITE, a, b, y1 - .6, y1 + .3, o, o + .17)
    steps = [math.pi * k / 6 for k in range(7)]
    inner = [(s + h * math.cos(t), y1 - arch + arch * math.sin(t)) for t in steps]
    top = [(s + (h + .03) * math.cos(t), y1 + .3 + (.32 if arch > .45 else .02) * math.sin(t)) for t in steps]
    for p, q, u, v in zip(inner, inner[1:], top, top[1:]):
        f.shape(m, WHITE, [p, u, v, q], o + .15, .15 if m.full else 0)
    f.block(m, WHITE, s - .16, s + .16, y1 - .05, y1 + .68, o, o + .26)


def pilaster(m, f, s, w, y0, y1, o, plinth, low):
    """Shaft, plinth, a moulded band under the frieze and the piece of cornice that steps out over it."""
    f.block(m, WHITE, s - w, s + w, y0, y1, o, o + .22)
    f.block(m, WHITE, s - w - .1, s + w + .1, low, y0 + plinth, o, o + .34)
    f.block(m, WHITE, s - w - .1, s + w + .1, y1 - 2.75, y1 - 2.55, o, o + .34)
    f.block(m, WHITE, s - w - .16, s + w + .16, y1 - 2.55, y1 - 2.4, o, o + .42)


def facade(m, f, base, low, eave, half):
    """Three bays between paired pilasters, a storey with scrolls over the cornice, a pediment."""
    y = lambda h: base + h
    mid, out = 4.45, .6                                   # the middle bay steps forward
    small = [Hole(s, y(6.05), 1.2, 2.25, .22, back=GLASS, deep=.4) for s in (-7.4, 7.4)]
    for sign, hole in zip((-1, 1), small):
        a, b = sorted((sign * half, sign * mid))
        centre = Frame(f.at(a), f.at(b))
        hole.s -= (a + b) / 2
        centre.wall(m, PINK, -centre.length / 2, centre.length / 2, low, eave, .25, [hole])
        f.block(m, PINK, sign * mid - .04, sign * mid + .04, low, eave, .1, out - .02)
        m.panel(WHITE, *((f.at(sign * half, .25), f.at(sign * half, 0))[::sign]), low, eave)
    f.wall(m, PINK, -mid, mid, low, eave, out, [
        Hole(0, y(.1), 2.1, 3.1, .6, back='wood_planks__3b2a22', deep=.6), Hole(0, y(6.3), 2.05, 3.2, .45, back=GLASS, deep=.45)])
    for sign in (-1, 1):
        for s, w, o in ((9.5, .68, .25), (5.55, .6, .25), (3.55, .6, out)):
            pilaster(m, f, sign * s, w, low, eave - .4, o, y(.7) - low, low)
            f.block(m, WHITE, sign * s - w - .1, sign * s + w + .1, eave - .55, eave - .3, o, o + .36)
            f.block(m, WHITE, sign * s - w - .25, sign * s + w + .25, eave - .3, eave + .08, o, o + .75)
        s = sign * 7.4
        f.block(m, WHITE, s - .8, s + .8, y(5.85), y(6.0), .25, .5)
        rail(m, f, s, .62, y(6.0), .95, .36)
        f.block(m, WHITE, s - .7, s + .7, y(9.1), y(10.25), .25, .33)
        f.block(m, WHITE, s - .78, s + .78, y(.7), y(5.2), .25, .33)
        a, b = sorted((sign * 6.15, sign * 8.8))
        f.block(m, WHITE, a, b, eave - 1.75, eave - 1.62, .25, .31)
    f.block(m, WHITE, -2.95, 2.95, eave - 1.75, eave - 1.62, out, out + .06)
    surround(m, f, 0, y(6.15), y(9.5), 2.05, out, .45)
    f.block(m, WHITE, -1.75, 1.75, y(6.0), y(6.2), out, out + .28)
    rail(m, f, 0, 1.03, y(6.25), 1.0, out + .02)
    surround(m, f, 0, y(0), y(3.2), 2.1, out, .6, .1)
    door_head(m, f, y(3.75), out)
    top = eave + CORNICE
    for a, b, o in ((-half - .1, -mid, .25), (-mid, mid, out), (mid, half + .1, .25)):
        f.block(m, WHITE, a, b, eave - .34, eave + .03, -.2, o + .5)
        f.block(m, WHITE, a + .15 * (a < -mid), b - .15 * (b > mid), eave + .03, top, -.3, o + .12)
    upper(m, f, top, half)


def rail(m, f, s, w, y, h, o):
    """A small balustrade that stands in the foot of a window."""
    if m.full:
        balustrade(m, WHITE, f.at(s - w, o), f.at(s + w, o), y, h, 2 * w, False)
        for e in (-1, 1):
            f.block(m, WHITE, s + e * w - .06, s + e * w + .06, y, y + h, o - .12, o + .12)
    else:
        f.block(m, WHITE, s - w, s + w, y, y + h, o - .1, o + .1)


def door_head(m, f, y, o):
    """A broken pediment of two curved pieces with a carved shield between them."""
    for sign in (-1, 1):
        line = [(sign * (1.95 - 1.35 * math.sin(t)), y + .55 + 1.15 * (1 - math.cos(t))) for t in (0, .4, .8, 1.2, 1.55)]
        for p, q in zip(line, line[1:]):
            m.beam(WHITE, f.p(*p, o + .2), f.p(*q, o + .2), .45, .2)
        f.block(m, WHITE, sign * 1.7 - .3, sign * 1.7 + .3, y + .3, y + .52, o, o + .4)
        f.block(m, STATUE, sign * 1.7 - .2, sign * 1.7 + .2, y - .2, y + .3, o, o + .3)
        if m.full:
            m.beam(PALE, f.p(sign * .35, y + .15, o + .2), f.p(sign * 1.1, y + .5, o + .2), .2)
    shield = [(-.55, .05), (0, -.3), (.55, .05), (.62, .55), (.3, .85), (-.3, .85), (-.62, .55)]
    f.shape(m, PALE, [(s, y + h) for s, h in shield], o + .28, .28)


def upper(m, f, top, half):
    """The storey over the cornice between two scrolls."""
    o, ent = .3, top + 5.3
    curve = [(half - .45, top + 2.0), (half - 1.1, top + 2.5), (half - 2.5, top + 2.55), (half - 4.1, top + 3.2),
             (half - 5.1, top + 4.2), (4.8, ent)]
    m_out = [(half - .35, top)] + curve
    f.shape(m, PINK, m_out + [(-s, h) for s, h in reversed(m_out)], .1, .55)
    for sign in (-1, 1):
        for p, q in zip(curve[1:], curve[2:]):
            m.beam(WHITE, f.p(sign * p[0], p[1], -.1), f.p(sign * q[0], q[1], -.1), .8, .3)
        c = (sign * (half - 1.35), top + 1.35)
        disc = [(c[0] + 1.25 * math.cos(math.pi * k / 8), c[1] + 1.25 * math.sin(math.pi * k / 8)) for k in range(16)]
        f.shape(m, WHITE, disc, .3, .85)
        turns = 13 if m.full else 7                       # the spiral of the scroll
        spiral = [(c[0] + sign * r * math.cos(t), c[1] + r * math.sin(t)) for r, t in
                  ((.92 - .7 * k / (turns - 1), 1.9 - 8.2 * k / (turns - 1)) for k in range(turns))]
        for p, q in zip(spiral, spiral[1:]):
            m.beam(PINK, f.p(*p, .31), f.p(*q, .31), .1, .2)
        bust(m, f.at(sign * (half - 1.9), -.1), top + 2.6)
        f.block(m, WHITE, sign * 3.55 - .55, sign * 3.55 + .55, top, ent, .1, .42)
        f.block(m, WHITE, sign * 3.55 - .64, sign * 3.55 + .64, top, top + .75, .1, .52)
        f.block(m, WHITE, sign * 3.55 - .64, sign * 3.55 + .64, ent - 1.25, ent - 1.08, .1, .52)
        vase(m, f.at(sign * 4.75, .1), ent + .95, 1.35)
        statue(m, f.at(sign * 2.75, .1), ent + 2.05, 1.6, look=f.n)
    f.wall(m, PINK, -3.0, 3.0, top, ent, o, [Hole(0, top + .5, 1.9, 3.1, .4, back=GLASS, deep=.15)])
    for s in (-3.0, 3.0):
        f.block(m, PINK, s - .04, s + .04, top, ent, .05, o - .02)
    f.block(m, WHITE, -2.9, 2.9, ent - 1.23, ent - 1.12, o, o + .06)
    surround(m, f, 0, top + .4, top + 3.6, 1.9, o, .4)
    f.block(m, WHITE, -1.6, 1.6, top + .15, top + .45, o, o + .2)
    rail(m, f, 0, .95, top + .5, .95, o + .02)
    f.block(m, WHITE, -5.05, 5.05, ent, ent + .3, -.4, .6)
    f.block(m, WHITE, -5.35, 5.35, ent + .3, ent + .55, -.45, .8)
    peak = ent + 3.2
    f.shape(m, PINK, [(-4.8, ent + .55), (4.8, ent + .55), (0, peak)], .3, .7)
    for s in (-1, 1):
        m.beam(WHITE, f.p(s * 5.3, ent + .72, .15), f.p(0, peak + .2, .15), 1.15, .42)
    count = 16 if m.full else 0                           # the sun of the pediment
    for k in range(count):
        t, r = 2 * math.pi * k / count, .72 if k % 2 else .95
        ray = ((.13, t - 1.2), (r, t), (.13, t + 1.2))
        f.shape(m, WHITE, [(q * math.cos(v), ent + 1.55 + q * math.sin(v)) for q, v in ray], .36)
    f.block(m, WHITE, -.55, .55, peak - .2, peak + .95, -.35, .65)
    f.block(m, WHITE, -.75, .75, peak + .95, peak + 1.15, -.55, .85)
    statue(m, f.at(0, .15), peak + 1.15, 2.9, look=f.n)


def build(m, grade):
    front, _ = church(m, grade)
    josaphat_yard.build(m, grade, front)
