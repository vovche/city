"""The street arcade of the Armenian church: three brick arches on pairs of stone columns between two broken piers, forged
grilles, steps to the gate, and the round wall between the arcade and the bell tower.

Measured on photographs 06 and 09 by the gate (2.4 x 3.85 m): side arches 2.6 m wide, columns 2.6 m to the springing on
plinths of .8 m, crest 4.6 m, piers 6 m over the yard with a blind arch each on the side of the yard. The wicket stands open.
Differences from life: the piers are a metre shorter, for the line of the map is. guess: the back of the round wall's roof.
"""
import math

from sight_kit import Frame, Hole, flight, ring
from armenian_church_ground import LEVEL, WALL, chance
from armenian_church_grilles import gate, grille

F, H = WALL, WALL.length / 2
STONE, RUBBLE, DARK = 'stone_plinth__bdb29b', 'stone_rubble__a0957f', 'stone_plinth__716d65'
PLASTER, BRICK, BLIND = 'plaster_old__cdbb9c', 'brick_old__9a6846', 'plaster_old__c9c5ba'
OCHRE, ROOF, TIMBER = 'plaster_old__c2ac84', 'roof_tin__2b2927', 'wood_raw__4b3a2e'
E = 1.35                                                       # the middle of the gate on the wall
BACK = -.75
Y = lambda h: LEVEL + h
SPRING, GATE, SIDE, AWAY = 2.6, 1.2, 1.3, 3.7                  # springing, half widths, where the side arches stand
NORTH, SOUTH = (-H + 1.9, E - 5.3), (E + 5.3, H)


def arch(c, r, n):
    return [(c + r * math.cos(math.pi * k / n), Y(SPRING) + r * math.sin(math.pi * k / n)) for k in range(n + 1)]


def band(m):
    """The brick wall over the arches with its broken crest."""
    n = 12 if m.full else 5
    low = [(E - 5.3, Y(SPRING))]
    for c, r in ((E - AWAY, SIDE), (E, GATE), (E + AWAY, SIDE)):
        low += list(reversed(arch(c, r, n)))
    low.append((E + 5.3, Y(SPRING)))
    count = 13 if m.full else 2
    crest = [(E + 5.3 - 10.6 * k / count, Y(4.5 + .28 * chance(k, 3))) for k in range(count + 1)]
    F.shape(m, PLASTER, low + crest, 0, -BACK)
    if not m.full:
        for o in (.03, BACK - .03):                            # the brick shows through as one stripe from afar
            F.block(m, BRICK, E - 5, E + 5, Y(4.05), Y(4.35), min(o, o * .5), max(o, o * .5))
        return
    s = E - 5.3
    for k in range(14):                                        # flat slabs on the crest, some of them gone
        wide = min(E + 5.3 - s, .55 + .6 * chance(k, 5))
        if chance(k, 9) > .22 and wide > .2:
            F.block(m, DARK, s + .02, s + wide, Y(4.45), Y(4.68 + .2 * chance(k, 7) ** 2),
                    BACK - .02 - .08 * chance(k, 2), .02 + .08 * chance(k, 8))
        s += wide
    for face, sign in ((0, 1), (BACK, -1)):
        for c, r in ((E - AWAY, SIDE), (E, GATE), (E + AWAY, SIDE)):
            voussoirs(m, c, r, face, sign)
        courses(m, face, sign)


def courses(m, face, sign):
    """The belt of thin brick courses under the crest, whole above, in patches of worn plaster below."""
    out = tuple(sign * q for q in F.out)
    for row in range(9):
        y0, s = 3.67 + .086 * row, E - 5.25 + .125 * (row % 2)
        while s < E + 5.0:
            s0, s1 = s, s + .235
            s += .25
            bare = chance(math.floor((s0 - E) / .8), row // 3, sign) < .12 + .095 * row and chance(s0, row) > .07
            near = min(math.hypot(q - c, y0 - SPRING) - r for c, r in ((E - AWAY, SIDE), (E, GATE), (E + AWAY, SIDE))
                       for q in (s0, s1, c if s0 < c < s1 else s0))
            if not bare or near < .29:
                continue
            at = lambda q, h, d: F.p(q, Y(h), face + sign * d)
            y1 = y0 + .073
            m.face(BRICK, [at(s0, y0, .024), at(s1, y0, .024), at(s1, y1, .024), at(s0, y1, .024)], out)
            m.face(BRICK, [at(s0, y0, 0), at(s1, y0, 0), at(s1, y0, .024), at(s0, y0, .024)], (0, -1, 0))


def voussoirs(m, c, r, face, sign):
    """Thin bricks on edge round an arch where the plaster has gone."""
    n = 50
    for k in range(n):
        if chance(k // 5, c, sign) < .22 or chance(k, c) < .05:
            continue
        a0, a1 = (math.pi * (k + q) / n for q in (.09, .91))
        pts = [(c + q * math.cos(a), Y(SPRING) + q * math.sin(a))
               for q, a in ((r + .01, a0), (r + .26, a0), (r + .26, a1), (r + .01, a1))]
        m.face(BRICK, [F.p(s, y, face + sign * .03) for s, y in pts], tuple(sign * q for q in F.out))
        m.face(BRICK, [F.p(*pts[1], face + sign * .03), F.p(*pts[2], face + sign * .03), F.p(*pts[2], face), F.p(*pts[1], face)],
               (F.d[0] * math.cos(a0), math.sin(a0), F.d[1] * math.cos(a0)))


def columns(m, foot):
    """Pairs of columns on their plinths, half columns at the piers, brackets towards the yard."""
    mid = BACK / 2
    for d in (-1, 1):
        a, b = sorted((E + d * GATE, E + d * (AWAY - SIDE)))
        F.block(m, STONE, a - .02, b + .02, foot, Y(.8), BACK - .12, .1)
        F.block(m, STONE, a + .02, b - .02, Y(SPRING - .06), Y(SPRING + .04), BACK + .06, -.06)
        for s in (E + d * (GATE + .23), E + d * (AWAY - SIDE - .23), E + d * (AWAY + SIDE + .16)):
            c = F.at(s, mid)
            sides = 14 if m.full else 6
            if m.full:
                F.block(m, STONE, s - .27, s + .27, Y(.8), Y(.9), mid - .27, mid + .27)
                ring(m, STONE, c, [(.27, Y(.9)), (.27, Y(.97)), (.215, Y(1.04))], sides)
                ring(m, STONE, c, [(.2, Y(2.18)), (.24, Y(2.2)), (.24, Y(2.25)), (.2, Y(2.27)), (.3, Y(2.44))], sides)
                bracket(m, s)
            ring(m, STONE, c, [(.215, Y(1.04 if m.full else .8)), (.2, Y(2.18 if m.full else 2.44))], sides)
            F.block(m, STONE, s - .31, s + .31, Y(2.44), Y(SPRING - .01), BACK + .02, -.02)
            m.solid(F.at(s - .2, mid), F.at(s + .2, mid), .25, Y(0), Y(SPRING))
        m.solid(F.at(a, mid), F.at(b, mid), .45, foot, Y(1.0))
        a, b = sorted((E + d * (AWAY - SIDE), E + d * 5.4))
        F.block(m, RUBBLE, a - .05, b, foot, Y(.4), BACK - .04, -.04)
        m.solid(F.at(a, mid), F.at(b, mid), .4, foot, Y(3.0))
        F.block(m, STONE, *sorted((E + d * (AWAY + SIDE + .02), E + d * 5.36)), Y(.35), Y(.8), BACK - .08, .06)
        if m.full:
            for k in range(6):                                 # loose courses on the sill and at the foot towards the street
                s = a + .1 + .4 * k
                F.block(m, RUBBLE, s, s + .38, Y(.38), Y(.44 + .1 * chance(k, d)), -.62, -.1 - .1 * chance(k, 2))


            for k in range(5):                                 # broken courses at the foot, each further out than the one above
                e0, e1 = a - .1 + .5 * chance(k, d, 8), b + .1 - .5 * chance(k, d, 3)
                F.block(m, RUBBLE, e0, e1, foot if k == 4 else Y(-.62 - .4 * k), Y(-.1 - .4 * k), -.1,
                        .14 + .1 * k + .05 * chance(k, 3, d))


def bracket(m, s):
    for h0, h1, w, o in ((2.78, 2.9, .07, .1), (2.9, 3.12, .1, .13), (3.12, 3.24, .13, .19)):
        F.block(m, STONE, s - w, s + w, Y(h0), Y(h1), BACK - o, BACK + .02)


def pier(m, span, foot, north):
    """Rubble mass with a blind arch towards the yard and a broken attic of dressed blocks towards the street."""
    a, b = span
    back, crest = -1.15, 4.55
    inner = Frame(F.at(b, back), F.at(a, back))
    niche = .5 * (a + b) - (E - 7.3 if north else E + 7.0)
    F.wall(m, RUBBLE, a, b, foot, Y(crest), 0)
    hole = Hole(max(-.7, min(.7, niche)), Y(.75), 2.1, 3.1, 1.05, back=BLIND, deep=.35)
    m.panel(RUBBLE, F.at(b, back), F.at(a, back), foot, Y(crest), [hole], edge=BLIND)
    for s, sign in ((a, -1), (b, 1)):
        ends = [F.at(s, back), F.at(s, 0)]
        m.panel(RUBBLE, *(ends if sign < 0 else ends[::-1]), foot, Y(crest))
    m.lid(RUBBLE, [F.at(a, 0), F.at(b, 0), F.at(b, back), F.at(a, back)], Y(crest))
    m.solid(F.at(a, back / 2), F.at(b, back / 2), -back / 2, foot, Y(crest))
    # stepped pilasters towards the street under one cornice
    steps = ((a, a + 1.5, .5), (a + 1.5, b - .6, .22)) if north else ((a + .5, a + 1.6, .22), (a + 1.6, b - .3, .32))
    for k, (s0, s1, o) in enumerate(steps):
        F.block(m, RUBBLE, s0 - .02, s1, foot, Y(crest - .2), -.1, o)
        F.block(m, STONE, s0 - .1, s1 + .08, Y(crest - .2), Y(crest - .08), -.1, o + .1)
        F.block(m, DARK, s0 - .16, s1 + .14 + .01 * k, Y(crest - .08), Y(crest + .1), -.4, o + .2)
        F.block(m, DARK, s0, s1, Y(crest + .1), Y(6.0 - .14 * k), -.4, o + .02)
        F.block(m, DARK, s0 - .06, s1 + .05, Y(6.0 - .14 * k), Y(6.12 - .14 * k), -.45, o + .1)
    parts = ((a + .5, a + 1.6, 5.8), (a + 1.6, b, 5.2))
    if north:
        parts = ((a, a + 1.55, 5.7), (a + 1.55, b - 1.35, 4.9), (b - 1.35, b, 5.95))
    for s0, s1, h in parts:
        F.block(m, RUBBLE, s0 + .02, s1, Y(crest - .05), Y(h), back + .03, -.38)
    if m.full:
        inner_trim(m, inner, hole, a, b, north)


def inner_trim(m, inner, hole, a, b, north):
    """Brick over the blind arch, loose stones on the attic, what is left of the walls that met the pier."""
    n = 46
    for k in range(n):
        if chance(k // 5, 5, a) < .15:
            continue
        a0, a1 = (math.pi * (k + q) / n for q in (.09, .91))
        inner.shape(m, BRICK, [(hole.s + r * math.cos(t), Y(2.8) + r * math.sin(t))
                               for r, t in ((1.07, a0), (1.32, a0), (1.32, a1), (1.07, a1))], .04, .06)
    if not north:
        inner.block(m, BRICK, hole.s - 1.0, hole.s - .3, Y(1.05), Y(2.0), -.36, -.325)
    inner.block(m, STONE, hole.s - .4, hole.s + .3, Y(1.75), Y(2.5), -.38, -.29)
    inner.block(m, STONE, hole.s - 1.3, hole.s + 1.3, Y(.55), Y(.775), -.1, .1)
    if hole.s - 1.36 > -inner.length / 2 + .1:
        inner.wall(m, PLASTER, -inner.length / 2 + .02, hole.s - 1.36, Y(.9), Y(4.0), .025)
    for k in range(7):
        s = a + (b - a) * (k + .2) / 7
        F.block(m, RUBBLE, s, s + .4, Y(4.5), Y(5.0 + .9 * chance(k, a)), -1.05 - .1 * chance(k, 2), -.6)
    if north:                                                  # photograph 07: a stub of rubble that steps down into the yard
        for k, (o, h) in enumerate(((1.0, 2.5), (1.9, 1.9), (2.7, 1.35))):
            inner.block(m, RUBBLE, inner.length / 2 - .75, inner.length / 2 - .02, Y(-1.2), Y(h), o - .95, o)
        p, q = inner.at(inner.length / 2 - .38, 0), inner.at(inner.length / 2 - .38, 2.7)
        m.solid(p, q, .37, Y(-1), Y(2.0))
    else:                                                      # corbels, a buttress and ochre plaster towards the street
        for k, (h, o) in enumerate(((2.6, .5), (2.9, .65), (3.25, .8))):
            F.block(m, STONE, b - 1.5 + .12 * k, b - .5 - .1 * k, Y(h), Y(h + .33), .27, o)
        F.block(m, OCHRE, b - 1.4, b - .45, Y(-.4), Y(2.4), .27, .345)
        F.block(m, 'plain__15130f', b - 1.0, b - .7, Y(1.3), Y(1.75), .3, .367)
        F.block(m, RUBBLE, b - 1.55, b - .3, Y(-3.2), Y(-.35), .27, .54)


def steps(m, grade):
    """From the lawn by the street up to the gate, photographs 22 and 23."""
    F.block(m, STONE, E - GATE, E + GATE, Y(-2.4), Y(.03), BACK - .1, .35)
    low = grade(*F.at(E, 2.6))
    flight(m, RUBBLE, F.at(E, 2.6), F.at(E, .33), 1.75, low, Y(-.02), .18, grade)
    m.deck(.6, (*F.at(E, .4), Y(.03)), (*F.at(E, BACK - .6), Y(.03)))
    for d in (-1, 1):
        for k in range(4 if m.full else 1):
            s = E + d * (1.98 + .1 * chance(k, d))
            F.block(m, RUBBLE, *sorted((s - .2, s + .25)), low - .6, Y(-.02 - .27 * k), .1 + .55 * k, .72 + .55 * k)


def round_wall(m, grade):
    """The curved wall from the corner of the tower to the northern pier, with a dark lean-to roof behind its cornice."""
    p, q = (-59.6, 470.0), F.at(-H + 2.1, .1)
    chord = Frame(p, q)
    half, bulge = chord.length / 2, 3.4
    r = (half * half + bulge * bulge) / (2 * bulge)
    sign = 1 if chord.n[0] < 0 else -1
    c = chord.at(0, sign * (bulge - r))
    a0, a1 = (math.atan2(t[1] - c[1], t[0] - c[0]) for t in (p, q))
    while a0 > a1:
        a1 += 2 * math.pi
    if a1 - a0 > 5 or not (a0 < math.atan2(*reversed([k * sign for k in chord.n])) % (2 * math.pi) < a1 or
                           a0 < math.atan2(*reversed([k * sign for k in chord.n])) < a1):
        a0, a1 = a1 - 2 * math.pi, a0
    n = 16 if m.full else 6
    at = lambda k, rad: (c[0] + rad * math.cos(a1 + (a0 - a1) * k / n), c[1] + rad * math.sin(a1 + (a0 - a1) * k / n))
    foot, top = min(grade(*at(k, r + .3)) for k in range(n + 1)) - 1.0, Y(4.2)
    profile = (((r + .02, top - .12), (r + .24, top - .06), STONE), ((r + .24, top - .06), (r + .24, top + .06), STONE),
               ((r + .24, top + .06), (r - .7, top + .14), STONE), ((r - .7, top + .14), (r - .7, top), STONE),
               ((r + .4, top + .2), (r - 1.9, top + 1.15), ROOF), ((r + .4, top + .1), (r - 1.9, top + 1.05), TIMBER),
               ((r + .4, top + .1), (r + .4, top + .2), ROOF), ((r - 1.9, top + 1.05), (r - 1.9, top + 1.15), ROOF))
    for k in range(n):
        a, b, ia, ib = at(k, r), at(k + 1, r), at(k, r - .7), at(k + 1, r - .7)
        wide = math.dist(a, b)
        loops = [Hole(0, Y(2.3 + .5 * (k % 2)), .26, .42, deep=.4)] if m.full and k in (3, 7, 12) else []
        m.panel(RUBBLE, at(k, r + .2), at(k + 1, r + .2), foot, top, loops, a, b, u0=k * wide, axis=c)
        m.panel(RUBBLE, ib, ia, foot, top)
        m.solid(at(k, r - .35), at(k + 1, r - .35), .37, foot, top)
        for (r0, y0), (r1, y1), mat in profile:
            u, v = at(k, r0), at(k + 1, r0)
            w, x = at(k + 1, r1), at(k, r1)
            mid = at(k + .5, 1)
            out = ((mid[0] - c[0]) * (y1 - y0), -(r1 - r0), (mid[1] - c[1]) * (y1 - y0))
            if mat == TIMBER or r0 == r - 1.9:                 # the roof seen from below and from the yard
                out = tuple(-t for t in out)
            m.face(mat, [(u[0], y0, u[1]), (v[0], y0, v[1]), (w[0], y1, w[1]), (x[0], y1, x[1])], out)
        if m.full and k % 4 == 2:
            s = at(k, r - 1.75)
            m.box(TIMBER, s, (1, 0), .07, .07, grade(*s) - .4, top + .98)


def arcade(m, grade):
    foot = min(grade(*F.at(s, o)) for s in (NORTH[0], E, H) for o in (-1, .8)) - 1.0
    band(m)
    columns(m, foot)
    pier(m, NORTH, foot, True)
    pier(m, SOUTH, foot, False)
    steps(m, grade)
    round_wall(m, grade)
    if m.full:
        for d in (-1, 1):
            grille(m, F, E + d * AWAY, SIDE - .03, Y(.52), Y(SPRING), BACK / 2)
        gate(m, F, E, GATE - .03, Y(.1), Y(SPRING), BACK / 2)
