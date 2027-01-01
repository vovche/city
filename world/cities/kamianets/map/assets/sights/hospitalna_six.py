"""'hospitalna-6': Hospitalna 6, the long white house under a red roof.

The outline has no number on the map. It is this one: number 4 stands beside it on the same side, the photographer of
governor/05 stood 7 m from its south corner, and the odd roof of 05 fits it alone: the sheets follow the yard wall, the street
wall runs askew to them by 13.6 degrees, so the eaves form 13 teeth along 30 m; past the bend they are straight (00, 06).
A camera fitted to 05: wall top 5.3 m over the eye at the south corner, a metre lower at the bend, six windows. 00 (2015):
the north-west corner 3.9 m high with a moulded cornice, a lean-to 3.7 m long with a green door, a pane, a boarded opening.
guess: the yard sides, the pitch of the roof, the wing to the yard. The street plate is left out.
"""
import math

import old_roofs
from hospitalna_houses_parts import IRON, creeper, guard, patch, plate, quad, rising, window
from sight_kit import Frame, Hole, bush, leaves, walls

WAY = 274565499
S, A, B, C = (-186.39, 469.07), (-179.32, 464.42), (-195.33, 438.9), (-205.12, 428.87)
WEST, WING, NOTCH = (-218.95, 441.9), (-210.11, 451.51), (-207.3, 448.82)
WALL, PINK, BARE = 'plaster_worn__dad6cc', 'plaster_worn__d3c8c0', 'plaster_worn__a59683'
RUBBLE, CORNICE = 'stone_rubble__968d7d', 'plaster_worn__d6d1b9'
RED, GUTTER, UNDER, RAFTER = 'roof_metal_tile__8a3030', 'metal_painted__5e2226', 'metal_painted__8b8f90', 'wood_raw__7a4a34'
TEAL, SHEET, BOARD = 'metal_painted__1f4f4c', 'plain__4d4943', 'wood_planks__a9a297'
RISE = .42
AXIS = Frame(NOTCH, S)                             # the yard wall: the roof follows it
LEAN = 3.67                                        # length of the lean-to on the street


def along(x, z):
    """Metres from the south corner along the axis of the roof."""
    return (x - S[0]) * -AXIS.d[0] + (z - S[1]) * -AXIS.d[1]


def top(x, z):
    """The walls end on one plane that sinks to the north-west."""
    return 51.6 - .032 * along(x, z)


def spot(u, k):
    """`u` metres along the axis, `k` metres from the yard wall towards the street."""
    return S[0] - AXIS.d[0] * u - AXIS.n[0] * k, S[1] - AXIS.d[1] * u - AXIS.n[1] * k


def house(m, grade):
    assert {A, B, C, S} <= set(walls(WAY))
    base = min(grade(*p) for p in walls(WAY)) - 1.0
    street, north = Frame(A, B), Frame(B, C)
    joint = north.length / 2 - LEAN
    corner = north.at(joint)
    street_wall(m, grade, street, base)
    north_wall(m, grade, north, joint, base)
    yard(m, base, corner)
    ring = [S, A, B, corner, spot(along(*corner), 0)]
    roof(m, ring)
    lean_to(m, grade, north, joint, base)
    ring = (S, A, B, C, WEST, WING, NOTCH)
    guard(m, zip(ring, ring[1:] + ring[:1]), base, 49.0)
    for s, o, high in ((-2.6, 1.6, 4.0), (0, 2.3, 4.0), (2.8, 1.7, 4.0), (4.6, 2.4, 3.2)):
        bush(m, Frame(S, A).at(s, o), high)
    for s, o, high in ((-15.6, 1.9, 3.0), (-8.6, 1.5, 2.6), (-6.0, 1.7, 2.8), (-3.2, 1.5, 2.2)):
        bush(m, street.at(s, o), high)
    for k in range(7):
        c = north.at(-5.8 + 1.5 * k, .55)
        leaves(m, c, grade(*c) - .07, .28, .3, 'plain__5d7f3a')


def moulding(m, f, s0, s1, mat=CORNICE):
    """The cornice under the eaves in three steps; its top stays under the sheet, which falls .42 on a metre."""
    line = lambda s: top(*f.at(s))
    for drop, high, out in ((.51, .1, .1), (.39, .16, .18), (.24, .16, .28)) if m.full else ((.31, .34, .2),):
        m.beam(mat, f.p(s0, line(s0) - drop, out / 2 - .02), f.p(s1, line(s1) - drop, out / 2 - .02), out + .04, high)


def street_wall(m, grade, f, base):
    h = f.length / 2
    line = lambda s: top(*f.at(s))
    holes = []
    for x in (2.5, 5.95, 9.6, 12.8, 19.4, 23.2):
        holes.append(window(m, f, x - h, 48.8 - .028 * x, .98, 1.32, 'wood_planks__5f564b', .3, .66))
    rising(m, WALL, f, -h, h, base, line, holes)
    moulding(m, f, -h - .1, h + .05)
    f.block(m, WALL, 15.6 - h, 16.1 - h, base, line(16.1 - h) - .5, -.02, .09)
    foot = lambda x: grade(*f.at(x - h, 0))
    for k, (x, up, w, d, mat) in enumerate(((1.0, 1.2, 1.7, 2.4, RUBBLE), (4.2, .7, 2.6, 1.5, BARE), (7.4, .6, 3.0, 1.3, RUBBLE),
                                            (11, .5, 3.2, 1.1, BARE), (18, .5, 3.4, 1.0, BARE), (25, .4, 3.8, .9, BARE),
                                            (8.0, 2.6, .8, 1.2, 'plaster_worn__bdb6a6'), (21.4, 2.3, .9, 1.4,
                                                                                          'plaster_worn__c2bbad'))):
        patch(m, f, mat, x - h, foot(x) + up, w, d, k + 5, .01 + .002 * k)
    creeper(m, f, -h, 1.5 - h, base + 1, 0, 520, 7, lambda s: line(s) - .55 - .9 * max(0, s + h))
    creeper(m, f, 3.55 - h, 4.35 - h, base + 1, 0, 150, 8, lambda s: 49.3)
    if m.full:                                     # an iron frame that once held a lamp or a sign
        s, y = 6.0 - h, 49.6
        tip, low = f.p(s + .35, y - .1, .95), f.p(s + .1, y - .65, .55)
        for a, b in ((f.p(s - .3, y, .02), tip), (f.p(s - .3, y - .5, .02), tip), (f.p(s + .1, y, .02), low), (tip, low),
                     (f.p(s - .3, y, .02), low)):
            m.beam(IRON, a, b, .035)
    end = Frame(S, A)
    h = end.length / 2
    rising(m, RUBBLE, end, -h, h, base, lambda s: top(*end.at(s)))
    moulding(m, end, -h, h)
    creeper(m, end, -h, h, base + 1, 0, 2300, 9, lambda s: top(*end.at(s)) - .25)


def north_wall(m, grade, f, joint, base):
    """The straight end of the street front, as in 00."""
    h = f.length / 2
    rising(m, PINK, f, -h, joint, base, lambda s: top(*f.at(s)))
    moulding(m, f, -h, joint)
    y = grade(*f.at(joint))
    for k, (s, up, w, d, mat) in enumerate(((-.75, .45, 1.6, 1.0, BARE), (-2.0, .15, 1.6, .6, BARE), (-.9, 1.95, .35, .45,
                                                                                                      'plaster_worn__bcafa6'),
                                            (-3.1, 2.4, .4, .2, 'plaster_worn__bdb0a4'), (-5, .3, 2.2, .7, BARE))):
        patch(m, f, mat, joint + s, y + up, w, d, k + 61, .01 + .002 * k)


def roof(m, ring):
    """Hipped, metal tile; teeth along the street wall, brown gutters, grey sheet and rafters seen from below."""
    r, wide = old_roofs.Roof(ring, [(0, 0), (30, 30 * RISE)], .35), old_roofs.Roof(ring, [(0, 0), (30, 30 * RISE)], .85)
    y = lambda x, z, d: top(x, z) + .07 - RISE * d
    for i, face in r.faces():
        n = r.sides[i][4]
        m.face(RED, [(x, top(x, z) + .07 + h, z) for x, h, z in face], (n[0] * RISE, 1, n[1] * RISE))
    inner, outer = r.outline(), wide.outline()
    for i, (a, b, long, d, n) in enumerate(r.sides):
        p, q, u, v = inner[i], inner[(i + 1) % len(inner)], outer[i], outer[(i + 1) % len(outer)]
        if long < 30 or math.dist(b, B) > .1 and math.dist(a, B) > .1 or math.dist(a, A) > .1:
            strips = [(p, q, v, u, .85, .85)]
        else:
            strips, count = [], 13 if m.full else 5
            for k in range(count):
                e, g = ((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) for t in (k / count, (k + 1) / count))
                start = u if not k else (e[0] + n[0] * .57, e[1] + n[1] * .57)
                strips.append((e, g, (g[0] + n[0] * .04, g[1] + n[1] * .04), start, .39, .85 if not k else .92))
        m.face(UNDER, [(v[0], y(*v, w) - .09, v[1]) for v, w in ((a, 0), (b, 0), (q, .35), (p, .35))], (-n[0] * RISE, -1,
                                                                                                        -n[1] * RISE))
        for e, g, w, s, dw, ds in strips:
            strip(m, y, n, e, g, w, s, dw, ds, len(strips) > 1)
        count = round(long / .8) if m.full else 0
        for k in range(count):                     # rafters
            t = (k + .5) / count
            c = (a[0] + d[0] * long * t, a[1] + d[1] * long * t)
            reach = .74 if len(strips) == 1 else .8 - .5 * (t * 13 % 1)
            o = (c[0] + n[0] * reach, c[1] + n[1] * reach)
            m.beam(RAFTER, (c[0], y(*c, 0) - .16, c[1]), (o[0], y(*o, reach) - .16, o[1]), .07, .12)
    hips(m, r)


def strip(m, y, n, e, g, w, s, dw, ds, tooth):
    """One piece of the overhang: tile above, grey sheet below, a gutter along its edge, a board on its near side."""
    top_ = [(e[0], y(*e, .35), e[1]), (g[0], y(*g, .35), g[1]), (w[0], y(*w, dw), w[1]), (s[0], y(*s, ds), s[1])]
    m.face(RED, top_, (n[0] * RISE, 1, n[1] * RISE))
    m.face(UNDER, [(a, b - .09, c) for a, b, c in top_], (-n[0] * RISE, -1, -n[1] * RISE))
    low = lambda p: (p[0] + n[0] * .03, p[1] - .06, p[2] + n[1] * .03)
    m.beam(GUTTER, low(top_[3]), low(top_[2]), .13, .13)
    if tooth:
        m.beam(GUTTER, (top_[0][0], top_[0][1] - .05, top_[0][2]), (top_[3][0], top_[3][1] - .05, top_[3][2]), .05, .13)


def hips(m, r):
    """Ridge caps where two slopes meet."""
    if not m.full:
        return
    seen = {}
    for i, face in r.faces():
        for p, q in zip(face, face[1:] + face[:1]):
            key = tuple(sorted(tuple(round(v, 1) for v in e) for e in (p, q)))
            if key in seen and seen[key] != i and math.dist(p, q) > .3:
                a, b = ((v[0], top(v[0], v[2]) + .1 + v[1], v[2]) for v in (p, q))
                m.beam(GUTTER, a, b, .24, .07)
            seen[key] = i


def yard(m, base, corner):
    """guess: a plain back on a rubble foot; a low wing continues its slope."""
    back = AXIS
    h, u1 = back.length / 2, along(*corner)
    line = lambda s: top(*back.at(s))
    holes = [window(m, back, s, 48.1, 1.0, 1.4, 'wood_planks__5f564b', .25, .66) for s in (-11.6, -7.4, -3.2, 1.0, 5.2, 9.4)]
    rising(m, WALL, back, -h, h, base, line, holes)
    back.wall(m, RUBBLE, -h, h, base, 46.3, .05)
    m.face(RUBBLE, [back.p(-h, 46.3, .05), back.p(h, 46.3, .05), back.p(h, 46.3, 0), back.p(-h, 46.3, 0)], (0, 1, 0))
    slope = lambda x, z: top(x, z) - .1 - RISE * depth(x, z)
    front, low, end = Frame(C, WEST), Frame(WEST, WING), Frame(WING, NOTCH)
    h = low.length / 2
    under = lambda f: lambda s: slope(*f.at(s)) - .07
    rising(m, WALL, low, -h, h, base, under(low), [window(m, low, s, 46.9, .9, 1.0, 'wood_planks__5f564b', .2) for s in (-3.6,
                                                                                                                         3.4)]
           + [Hole(0, 45.6, 1.1, 2.1, back='wood_planks__54463a', deep=.2)])
    rising(m, WALL, end, -end.length / 2, end.length / 2, base, under(end))
    ridge = spot(along(*WEST), 0)
    part = Frame(ridge, WEST)
    rising(m, WALL, part, -part.length / 2, part.length / 2, base, under(part))
    step = Frame(ridge, spot(u1, 0))               # the end of the wing over the lean-to
    step = step if (step.n[0] * AXIS.n[0] + step.n[1] * AXIS.n[1]) < 0 else Frame(spot(u1, 0), ridge)
    rising(m, WALL, step, -step.length / 2, step.length / 2, 48.4, under(step))
    u0, u2 = along(*WING) - .3, along(*WEST) + .35
    plate(m, RED, [spot(u0, 0), spot(u2, 0), spot(u2, -3.5), spot(u0, -4.3)], slope, .07, GUTTER)


def depth(x, z):
    """Metres from the yard wall outwards into the yard."""
    return (x - S[0]) * AXIS.n[0] + (z - S[1]) * AXIS.n[1]


def cross_at(f, o, g, q):
    """Where the line `o` metres before wall f meets the line `q` metres before wall g."""
    p, r = f.at(0, o), g.at(0, q)
    t = ((r[0] - p[0]) * g.n[0] + (r[1] - p[1]) * g.n[1]) / (f.d[0] * g.n[0] + f.d[1] * g.n[1])
    return p[0] + f.d[0] * t, p[1] + f.d[1] * t


def lean_to(m, grade, f, joint, base):
    """Wall in line with the front, roof falling to the north-west; heights over the paving after 00."""
    y, h = top(*f.at(joint)) - 3.9, f.length / 2
    high = lambda s: y + 3.4 - .205 * (s - joint)
    holes = [Hole(joint + 2.73, y + .02, 1.12, 2.0, back=TEAL, deep=.1),
             window(m, f, joint + 1.06, y + 1.25, .5, .46, TEAL, .14, sashes=1)]
    rising(m, PINK, f, joint, h, base, lambda s: high(s) + .05, holes)
    f.block(m, 'wood_planks__9a5a34', joint + .4, joint + 1.26, y + 2.36, y + 2.86, -.02, .05)
    quad(m, f, 'wood_planks__5f3a26', joint + .47, joint + 1.19, y + 2.43, y + 2.79, .056)
    if m.full:
        f.block(m, TEAL, joint + 2.17, joint + 2.24, y + .02, y + 2.02, -.08, .03)
        f.block(m, TEAL, joint + 3.22, joint + 3.29, y + .02, y + 2.02, -.08, .03)
        f.block(m, IRON, joint + 2.3, joint + 2.36, y + .95, y + 1.07, -.1, -.04)
        for k in range(6):                         # the crack between the two walls
            a, b = ((joint + .035 * (-1) ** (k + e), y + 3.3 - .42 * (k + e)) for e in (0, 1))
            m.beam('plain__6d6058', f.p(*a, .004), f.p(*b, .004), .012, .018)
    patch(m, f, BARE, joint + .28, y + .9, .6, 1.3, 71)
    patch(m, f, BARE, joint + .5, y + .25, .9, .6, 72, .014)
    main = Frame(f.at(joint), spot(along(*f.at(joint)), 0))
    rising(m, WALL, main, -main.length / 2, main.length / 2, 48.5, lambda s: top(*main.at(s)))
    fall = lambda x, z: high(joint + along(x, z) - along(*f.at(joint))) + .1
    front = Frame(C, spot(along(*WEST), 0))
    rising(m, WALL, front, -front.length / 2, front.length / 2, base, lambda s: fall(*front.at(s)) - .05)
    n = f.n
    a = f.at(joint + .02, .16)
    # The far wall runs askew to the axis: the edge of the sheet keeps .25 m before it.
    b, c = (cross_at(front, .25, g, o) for g, o in ((f, .16), (AXIS, -.02)))
    d = spot(along(*a), .02)
    plate(m, SHEET, [a, b, c, d], fall, .06)
    m.beam(BOARD, (a[0] + n[0] * -.06, fall(*a) - .14, a[1] - n[1] * .06), (b[0] - n[0] * .06, fall(*b) - .14,
                                                                            b[1] - n[1] * .06), .12, .13)
