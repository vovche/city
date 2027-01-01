"""Zlahody 20 in Pidzamche with its garage and the grey house next door, after a screenshot of
Google Street View of June 2015 that serves the eye only and is not in the repository.

Seen there: yellow walls under old asbestos sheets with a dish, the wine-red sheet fence and gates in a dark frame, pink climbing
roses, a heap of gravel, stumps, the flat-roofed garage with pale leaves, the grey house with a door in its gable, a green fence.
guess: which outline of the map is number 20 (nothing there carries a number; place and direction of the photograph point to this
one), all walls that the photograph does not show, all measures.
"""
import math

import old_houses
from old_roofs import edges, outward
from sight_kit import UP, Frame, Hole, Sight, bush, lathe, leaves, outline, shade, sprout

HOUSE, GARAGE, NEXT, SHED = 795714467, 795714330, 795716029, 795716168
WINE, GREEN, DARK, IRON = 'metal_painted__7a1f2c', 'metal_painted__2f7a4a', 'metal_painted__3a3f44', 'metal_painted__2b2e31'
YELLOW, GREY, PALE = 'plaster_worn__e2b878', 'plaster_worn__b9bcb8', 'plaster_worn__d9d6cc'
SHEETS, OLD_SHEETS, CONCRETE = 'roof_slate__9a948a', 'roof_slate__a7a59d', 'stone_plinth__a9a59b'
LEAF = ('plain__4f7336', 'plain__5f8440', 'plain__436530')
ROSE = ('plain__d8447c', 'plain__c93a6e', 'plain__e2719b')
COTTAGE = {'floors': [2.7], 'wall': YELLOW, 'trim': None, 'roof': SHEETS, 'step': 2.9, 'window': [1.25, 1.3], 'cornice': 0, 'pitch': 30,
           'kind': 'gable', 'overhang': .5, 'socle': .4, 'socleMat': CONCRETE, 'chimneys': 1, 'chimney': 'plaster_worn__c9c4b8'}
# The outlines of the map cut into plain rectangles, so that every roof has one ridge as on the photograph.
MAIN = ((-2148.6, -268.8), (-2138.9, -261.9), (-2134.3, -268.4), (-2144.0, -275.3))
WING = ((-2147.5, -274.6), (-2142.0, -270.7), (-2138.1, -276.1), (-2143.6, -280.0))
GREY_HOUSE = ((-2134.1, -258.6), (-2126.4, -253.1), (-2120.0, -261.8), (-2127.7, -267.3))
# The middle of the street; the front line lies OFF metres to its north.
STREET, OFF = ((-2178.9, -268.5), (-2160.4, -258.1), (-2148.0, -250.1), (-2116.6, -226.9)), 6.4


def front(k):
    """The fence line along one piece of the street, seen from the street."""
    a, b = STREET[k], STREET[k + 1]
    n = math.dist(a, b)
    d = ((b[0] - a[0]) / n, (b[1] - a[1]) / n)
    return Frame(*((p[0] + d[1] * OFF, p[1] - d[0] * OFF) for p in (a, b)))


def build(m, grade):
    cottage(m, grade, MAIN, COTTAGE)
    cottage(m, grade, WING, {**COTTAGE, 'floors': [2.9], 'pitch': 40, 'chimneys': 0})
    cottage(m, grade, GREY_HOUSE, {**COTTAGE, 'floors': [3.0], 'wall': GREY, 'roof': OLD_SHEETS, 'pitch': 40, 'across': True})
    cottage(m, grade, outline(SHED), {**COTTAGE, 'floors': [2.6], 'wall': PALE, 'pitch': 18, 'chimneys': 0, 'window': [.7, .6], 'socle': .1})
    garage(m, grade)
    dish(m, grade)
    yard(m, grade)


def cottage(m, grade, ring, spec):
    ring = outward(ring)
    foot, floor, eave, top = old_houses.house(m, ring, spec, grade, lambda a, b: 0, lambda a, b: False, Hole)
    for a, b, length, _, _ in edges(ring):
        if length > .6:
            m.solid(a, b, .26, foot, eave)
    if spec['wall'] == GREY and m.full:
        gable(m, ring, eave)
    return eave, top


def gable(m, ring, eave):
    """The door to the loft with its small landing, and two slit windows beside it: seen from the street."""
    a, b, length, _, _ = min(edges(ring), key=lambda e: e[4][0])
    f = Frame(a, b)
    f.block(m, 'wood_planks__7a4a35', -.42, .42, eave + .25, eave + 1.95, .02, .07)
    f.block(m, CONCRETE, -1.3, 1.0, eave + .08, eave + .2, 0, .9)
    for s in (-1.3, 1.0):
        m.beam(IRON, f.p(s, eave + .2, .85), f.p(s, eave + 1.05, .85), .04)
    m.beam(IRON, f.p(-1.3, eave + 1.05, .85), f.p(1.0, eave + 1.05, .85), .04)
    for u in (-1, 1):
        f.shape(m, 'plain__3a5f73', [(u * .75, eave + .7), (u * 1.2, eave + .7), (u * .75, eave + 1.5)], .03)
    f.block(m, 'plain__3f6f8c', -length / 2 + .1, length / 2 - .1, eave - .28, eave - .14, .01, .05)


def garage(m, grade):
    """Yellow plaster under a flat roof that leans to the back, two pale leaves towards the street."""
    ring = outward(outline(GARAGE))
    low, high = min(grade(*p) for p in ring), max(grade(*p) for p in ring)
    y, top = low - .4, high + 2.55
    street = STREET[2]
    for a, b, length, _, n in edges(ring):
        m.panel(YELLOW, a, b, y, top)
        m.solid(a, b, .26, y, top)
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        if n[0] * (street[0] - mid[0]) + n[1] * (street[1] - mid[1]) > 0 and n[1] > .5:
            f, floor = Frame(a, b), grade(*mid)
            half = min(1.35, length / 2 - .25)
            for s in (-half, .015):
                f.block(m, 'metal_painted__cfc0c2', s, s + half - .015, floor + .05, floor + 2.15, .01, .06)
            if m.full:
                f.block(m, IRON, -.12, -.04, floor + 1.0, floor + 1.12, .06, .1)
            slope(m, grade, f, half)
    c = [sum(p[k] for p in ring) / len(ring) for k in (0, 1)]
    wide = [(c[0] + (p[0] - c[0]) * 1.16, c[1] + (p[1] - c[1]) * 1.16) for p in ring]
    for a, b in zip(wide, wide[1:] + wide[:1]):
        m.panel('wood_planks__6b5136', a, b, top, top + .14)
    m.lid('roof_slate__7d7e78', wide, top + .14)
    m.lid('wood_planks__6b5136', wide, top, (0, -1, 0))


def slope(m, grade, f, half):
    """The concrete apron before the garage."""
    p = lambda s, o: f.p(s, grade(*f.at(s, o)) + .05, o)
    m.face('floor_stone_plinth__a9a59b', [p(-half, .05), p(half, .05), p(half, 2.4)], UP)
    m.face('floor_stone_plinth__a9a59b', [p(-half, .05), p(half, 2.4), p(-half, 2.4)], UP)


def dish(m, grade):
    """The white dish over the ridge."""
    if not m.full:
        return
    ring = outward(outline(HOUSE))
    c = (-2143.2, -270.9)
    y = max(grade(*p) for p in ring) + 5.0
    m.beam(IRON, (c[0], y - 1.6, c[1]), (c[0], y + .35, c[1]), .06)
    out = (.35, .3, .89)
    side = (.93, 0, -.366)
    up = (out[1] * side[2] - out[2] * side[1], out[2] * side[0] - out[0] * side[2], out[0] * side[1] - out[1] * side[0])
    rim = [tuple((c[0], y + .5, c[1])[k] + (side[k] * math.cos(t) + up[k] * math.sin(t)) * .5 for k in range(3))
           for t in (math.pi * 2 * q / 12 for q in range(12))]
    m.face('metal_painted__e4e5e2', rim, out)
    m.face('metal_painted__e4e5e2', rim, tuple(-k for k in out))


def sheet(m, grade, f, s0, s1, mat, high, clear=.05, plinth=0.0):
    """Ribbed sheet that follows the ground, on a low concrete footing where the photograph has one."""
    count = max(1, round((s1 - s0) / 2.4))
    for k in range(count):
        a, b = (s0 + (s1 - s0) * q / count for q in (k, k + 1))
        y0, y1 = grade(*f.at(a)) + plinth, grade(*f.at(b)) + plinth
        if plinth:
            f.block(m, CONCRETE, a, b, min(y0, y1) - plinth - .4, max(y0, y1), -.12, .1)
        for way in (1, -1):
            o = .02 * way
            m.face(mat, [f.p(a, y0 + clear, o), f.p(b, y1 + clear, o), f.p(b, y1 + high, o), f.p(a, y0 + high, o)],
                   (f.out[0] * way, 0, f.out[2] * way))
        m.solid(f.at(a), f.at(b), .26, min(y0, y1) - .4, max(y0, y1) + high)
        if not m.full:
            continue
        m.beam(DARK, f.p(a, y0 - .3, -.05), f.p(a, y0 + high, -.05), .06)
        ribs = round((b - a) / .2)
        for j in range(ribs):
            s = a + (b - a) * (j + .5) / ribs
            y = y0 + (y1 - y0) * (j + .5) / ribs
            m.face(shade(mat, .82), [f.p(s - .035, y + clear, .024), f.p(s + .035, y + clear, .024), f.p(s + .035, y + high, .024),
                                     f.p(s - .035, y + high, .024)], f.out)


def gates(m, grade, f, s0, s1, wicket):
    """Two car leaves and a wicket in a dark frame, a strip of forged work under them."""
    marks = (s0, s1 - wicket, s1)
    y = max(grade(*f.at(s)) for s in marks) + .06
    for a, b in zip(marks, marks[1:]):
        for way in (1, -1):
            f.shape(m, WINE, [(a, y + .28), (b, y + .28), (b, y + 1.75), (a, y + 1.75)], .02 * way) if way > 0 else m.face(
                WINE, [f.p(a, y + .28, -.02), f.p(b, y + .28, -.02), f.p(b, y + 1.75, -.02), f.p(a, y + 1.75, -.02)],
                (-f.out[0], 0, -f.out[2]))
        for h in (.05, .28, 1.77):
            m.beam(DARK, f.p(a, y + h), f.p(b, y + h), .07)
        for k in range(round((b - a) / .2)) if m.full else ():
            s = a + .1 + .2 * k
            if s < b - .05:
                f.block(m, shade(WINE, .82), s - .03, s + .03, y + .3, y + 1.74, .02, .03)
                m.beam(IRON, f.p(s, y + .05), f.p(s + .1, y + .28), .018)
                m.beam(IRON, f.p(s + .1, y + .05), f.p(s, y + .28), .018)
    for s in marks:
        m.beam(DARK, f.p(s, y - .5), f.p(s, y + 1.85), .1)
    m.solid(f.at(s0), f.at(s1), .26, y - .4, y + 1.75)


def roses(m, f, grade, s, o, wide, high, k):
    """A climbing rose: loose mounds of leaves on one another, full of pink flowers."""
    for q, (ds, do, w, h) in enumerate(((0, 0, 1, .72), (-.55, .15, .7, .95), (.5, -.1, .75, 1), (.1, .35, .65, .5)) if m.full else ((0, 0, 1, 1),)):
        c = f.at(s + ds * wide, o + do * wide)
        y, r, top = grade(*c), wide * w, high * h
        leaves(m, c, y, r, top, LEAF[(k + q) % 3])
        if not m.full:
            return
        for j in range(round(26 * r * top)):
            up, a = .3 + .72 * ((j * .7549) % 1), 2.39996 * j + k + q
            out = r * math.sqrt(max(.05, 1 - (up * 1.2 - .3) ** 2)) * 1.02
            sprout(m, ROSE[j % 3], (c[0] + math.cos(a) * out, c[1] + math.sin(a) * out), y + top * up, .11, .1, 4, a)


def heap(m, f, grade, s, o, long, deep, high):
    """The heap of fine gravel before the gates: low, wide, run out along the street."""
    n, c = 30 if m.full else 8, f.at(s, o)
    rows = [(1, .01), (.86, .1), (.7, .28), (.52, .54), (.34, .8), (.17, .96)]
    def ring(r, h):
        out = []
        for t in (2 * math.pi * q / n for q in range(n)):
            wave = 1 + .12 * math.sin(3 * t + r * 5) + .06 * math.sin(7 * t)
            p = f.at(s + math.cos(t) * long * r * wave, o + math.sin(t) * deep * r * wave)
            out.append((p[0], grade(*p) + high * h, p[1]))
        return out
    for k, ((r0, h0), (r1, h1)) in enumerate(zip(rows, rows[1:])):
        a, b = ring(r0, h0), ring(r1, h1)
        for q in range(n):
            pts = [a[q], a[(q + 1) % n], b[(q + 1) % n], b[q]]
            m.face(('plain__a9a69f', 'plain__a5a29b', 'plain__adaaa3')[(q * 5 + k) % 3], pts, (pts[0][0] - c[0], 2.0, pts[0][2] - c[1]))
    m.face('plain__a9a69f', ring(*rows[-1]), UP)
    for k in range(260 if m.full else 0):                    # loose stones on it and round its foot
        t, r = 2.39996 * k, .55 + .8 * (k * .7549 % 1)
        p, w = f.at(s + math.cos(t) * long * r, o + math.sin(t) * deep * r), .018 + .012 * (k % 3)
        m.box(('plain__a9a69f', 'plain__8f8c86')[k % 2], p, f.d, w, w, grade(*p) - .02, grade(*p) + w + high * max(0, .9 - r) * .9)
    m.round_solid(c, deep * .6, grade(*c) - .3, grade(*c) + high * .55)


def stumps(m, f, grade, s, o):
    for k in range(9):
        c = f.at(s + (k % 4) * .62 - .8 + .1 * (k % 2), o + (k // 4) * .55)
        y, r, h = grade(*c), .2 + .05 * (k % 3), .34 + .1 * (k * 5 % 3)
        lathe(m, 'wood_raw__6f6353', c, y - .05, [(r, 0), (r * .95, h)], 9)
        m.lid('wood_raw__d8bf8c', [(c[0] + math.cos(t) * r * .95, c[1] + math.sin(t) * r * .95)
                                   for t in (2 * math.pi * q / 9 for q in range(9))], y - .05 + h + .005)
    m.round_solid(f.at(s, o + .3), .8, grade(*f.at(s, o)) - .3, grade(*f.at(s, o)) + .4)


def yard(m, grade):
    """The line of the street from left to right: thicket, red sheet, gates, roses, stumps, red sheet, garage, green fence."""
    f = front(1)                                             # 14.8 m long
    e = f.length / 2
    sheet(m, grade, f, -e + 1.2, -e + 2.8, WINE, 1.75)
    gates(m, grade, f, -e + 2.8, -e + 7.2, 1.35)
    sheet(m, grade, f, -e + 7.2, e + .1, WINE, 1.55, 0, .3)
    for k, (s, o, w, h) in enumerate(((-e + 8.6, -.9, 1.0, 2.7), (-e + 10.2, -.7, 1.0, 2.5), (-e + 11.0, .5, .95, 2.2))):
        roses(m, f, grade, s, o, w, h, k)
    c = f.at(-e + 11.0, 1.6)                                 # a tyre as a flower bed
    lathe(m, 'plain__2c2c2b', c, grade(*c) - .02, [(.5, 0), (.56, .12), (.5, .3), (.3, .3)], 12)
    heap(m, f, grade, -e + 3.4, 1.75, 3.6, 1.6, .75)
    stumps(m, f, grade, e - 1.4, 1.3)
    for s, o, h in ((-e - .6, -.4, 3.4), (-e - 2.6, .1, 2.8), (-e - 4.6, -.6, 3.6), (-e - 1.6, 1.1, 1.7), (-e + .5, -1.3, 3.2), (-e - 1.4, -1.9, 4.0),
                    (-e - 3.6, -2.0, 3.8), (-e - 5.8, -1.6, 4.0), (-e - .3, .7, 2.0), (-e - 3.4, 1.0, 2.2), (-e - 6.4, .4, 2.6)):
        bush(m, f.at(s, o), h)                               # the thicket on the left
    g = front(2)                                             # 39 m long, the garage stands at its beginning
    e = g.length / 2
    bush(m, g.at(-e + .2, -1.0), 3.6)                        # the tall shrub with rusty panicles
    sheet(m, grade, g, -e + .1, -e + 2.0, WINE, 1.6)
    sheet(m, grade, g, -e + 5.3, -e + 21, GREEN, 1.5)
    c = g.at(-e + 6.4, 1.0)                                  # the wooden post of the line behind the garage
    lathe(m, 'wood_raw__6a5c4c', c, grade(*c) - .4, [(.14, 0), (.1, 8.6)], 7)
    m.beam('wood_raw__6a5c4c', g.p(-e + 5.7, grade(*c) + 7.7, 1.0), g.p(-e + 7.1, grade(*c) + 7.7, 1.0), .09)
    m.round_solid(c, .26, grade(*c) - .4, grade(*c) + 4)
    sheet(m, grade, g, -e + 21, -e + 22.4, WINE, 1.75)


SIGHTS = {'zlahody-20': Sight('Злагоди, 20', HOUSE, build, (HOUSE, GARAGE, NEXT, SHED), 40.0)}
