"""Walls, windows, pilasters, vases and mouldings of the corner house on Drahomanova street 1.

A wall is a shevchenka_17_kit.Wall: `s` metres from its left end, heights over the window sills, `o` metres outwards.
"""
import math

from shevchenka_17_kit import Wall, arc, bars, panel, rail, ribbon, run
from sight_kit import DOWN, UP, Hole

PEACH, SALMON, YARD = 'plaster_worn__dcbd9d', 'plaster_worn__d8ab94', 'plaster_worn__cbb39a'
WHITE, REVEAL, PVC = 'plaster_worn__e6e4de', 'plaster_worn__d3d3d2', 'plain__e6e7e6'
FOOT, GREY, STONE = 'brick_red__6a322b', 'plaster_worn__5b5a5c', 'stone_plinth__8f8b82'
OLIVE, GLASS, DIM = 'wood_planks__7b6a36', 'glass__343d42', 'glass__262c30'
SHEET, TIN, IRON = 'roof_tin__4b4643', 'roof_tin__7d8183', 'metal_painted__1f1f21'
CORNICE = [(0, 6.35), (.04, 6.36), (.05, 6.41), (.11, 6.43), (.17, 6.5), (.19, 6.51), (.19, 6.53), (.27, 6.55),
           (.27, 6.61), (.31, 6.63), (.31, 6.67)]
LEDGE = [(0, 4.05), (.05, 4.07), (.07, 4.14), (.15, 4.2), (.19, 4.27), (.23, 4.28), (.23, 4.34)]
STRING = [(0, 3.55), (.05, 3.57), (.06, 3.63), (.1, 3.65), (.1, 3.7), (0, 3.72)]
COURSE = .41


class Round(Hole):
    """An opening with a smooth half-round head."""

    def top(self, grow=0.0, steps=6):
        return super().top(grow, {6: 14, 2: 5}.get(steps, steps))


def face(m, w, mat, a, b, holes, top=6.45):
    """A street wall from its foot to the cornice with white cheeks in its openings."""
    for h in holes:
        h.s -= (a + b) / 2
    m.panel(mat, w.at(a), w.at(b), w.y + w.foot, w.y + top, holes, edge=REVEAL)


def sweep(m, mat, pts, profile, y):
    """A moulding [(metres out, height), ...] along an open line of (x, z) points, mitred, its ends closed."""
    way = [(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:])]
    n = [(-v / math.hypot(u, v), u / math.hypot(u, v)) for u, v in way]
    lean = []
    for a, b in zip([n[0], *n], [*n, n[-1]]):
        k = 1 + a[0] * b[0] + a[1] * b[1]
        lean.append(((a[0] + b[0]) / k, (a[1] + b[1]) / k))
    at = lambda i, o, h: (pts[i][0] + lean[i][0] * o, y + h, pts[i][1] + lean[i][1] * o)
    for (o0, h0), (o1, h1) in zip(profile, profile[1:]):
        for i, out in enumerate(n):
            m.face(mat, [at(i, o0, h0), at(i + 1, o0, h0), at(i + 1, o1, h1), at(i, o1, h1)],
                   (out[0] * (h1 - h0), o0 - o1, out[1] * (h1 - h0)))
        for i, sign, d in ((0, -1, way[0]), (len(pts) - 1, 1, way[-1])):
            m.face(mat, [at(i, 0, h0), at(i, o0, h0), at(i, o1, h1), at(i, 0, h1)], (d[0] * sign, 0, d[1] * sign))


def light(profile, m):
    """The same moulding with its main corners only for the light model."""
    return profile if m.full else [profile[0], profile[len(profile) // 2], profile[-2], profile[-1]]


def window(m, w, s, wall, frame, wide=1.9, shares=(.31, .67), level=.83):
    """A shop window in a niche with white cheeks, a parapet or a sloping sill under it: three lights, three more over a transom."""
    y, high, deep = .1, 3.05, .3
    if m.full:
        a, b = s - wide / 2 + .004, s + wide / 2 - .004
        if frame == PVC:
            w.block(m, wall, a, b, y, .32, -deep, -deep + .1)
            w.block(m, wall, a, b, y - .05, y + .008, -deep, .004)
            w.block(m, REVEAL, a - .002, b + .002, .32, .35, -deep, -deep + .16)
        else:                                               # one sill of grey stone that slopes to the street
            run(m, w, STONE, a, b, [(deep + .05, .02), (deep + .05, .11), (.1, .33), (0, .33)], -deep)
        head = y + .25 + (high - .25) * level
        for k in shares:                                    # the uprights go on over the transom
            u = s - wide / 2 + wide * k
            rail(m, w, frame, u - .035, u + .035, head + .04, y + high - .07, -deep + .01, -deep + .096)
    bars(m, w, frame, s, .35 if m.full else y, wide, high - (.25 if m.full else 0), shares, (level,), -deep + .09)
    return w.hole(s, y, wide, high, back=GLASS, deep=deep)


def lunette(m, w, s, frame, r=.88):
    """The half-round light over a window with a stepped white archivolt."""
    base = 4.36
    n = 14 if m.full else 5
    for r0, r1, o in ((r, r + .2, .07), (r + .1, r + .2, .1)) if m.full else ((r, r + .2, .07),):
        ribbon(m, w, WHITE, arc(s, base, r0, r0, steps=n), arc(s, base, r1, r1, steps=n), o, o)
    if m.full:
        o = -.2
        ribbon(m, w, frame, arc(s, base, r - .07, r - .07, steps=n), arc(s, base, r, r, steps=n), o, .06)
        rail(m, w, frame, s - r + .05, s + r - .05, base, base + .07, o - .06, o + .004)
        for k in (-.34, .34):
            top = base + math.sqrt((r - .05) ** 2 - .37 ** 2)
            rail(m, w, frame, s + k - .03, s + k + .03, base + .07, top, o - .06, o + .008)
    hole = w.hole(s, base, 2 * r, r, back=GLASS, deep=.26)
    return Round(hole.s, hole.y, hole.w, hole.h, arch=r, back=GLASS, deep=.26)


def pilaster(m, w, s, rustic, wide=.6):
    """From the sill to the ledge; those of the southern front are cut into blocks below the string."""
    a, b = s - wide / 2, s + wide / 2
    if not m.full:
        w.block(m, WHITE, a, b, 0, 4.1, 0, .08)
        return
    w.block(m, WHITE, a, b, 0, 4.08, -.05, .055 if rustic else .08)
    for k in range(8 if rustic else 0):
        w.block(m, WHITE, a - .012, b + .012, .012 + COURSE * k, COURSE * (k + 1) - .022, -.05, .09)
    if rustic:
        w.block(m, WHITE, a - .012, b + .012, 3.3, 4.075, -.05, .09)
        w.block(m, IRON, s - .045, s + .045, 3.24, 3.5, .1, .21)     # a lamp


def vase(m, w, s, foot=4.36):
    """A flat plaster urn over a pilaster: shoulders with two pointed handles, a garland across."""
    rows = [(.16, 0), (.16, .07), (.09, .1), (.1, .17), (.2, .4), (.3, .66), (.37, .86), (.37, .95), (.3, 1.02), (.18, 1.05),
            (.13, 1.08), (.12, 1.18), (.16, 1.2), (.16, 1.25), (.01, 1.27)]
    if not m.full:
        w.shape(m, WHITE, [(s - .1, foot), (s + .1, foot), (s + .5, foot + 1.0), (s, foot + 1.25), (s - .5, foot + 1.0)], .16)
        return
    bulge(m, w, s, foot, rows)
    for side in (-1, 1):
        handle = (.28, .7), (.42, .76), (.47, .88), (.56, 1.08), (.44, 1.03), (.28, 1.0)
        w.shape(m, WHITE, [(s + side * x, foot + h) for x, h in handle], .1, .1)
    for k in range(12):                                             # the garland
        a, b = (math.pi * (q + .3) / 12.6 for q in (k, k + 1))
        point = lambda t: w.p(s + .36 * math.cos(t), foot + .97 - .08 * math.sin(3 * t) ** 2, .01 + .235 * math.sin(t))
        m.beam(WHITE, point(a), point(b), .05)
    for h, r in ((.8, .345), (.7, .31)):                            # its tassel
        w.block(m, WHITE, s - .035, s + .035, foot + h - .05, foot + h + .05, .12, .62 * r + .03)


def urn(m, w, s, foot=4.36):
    """The urns of Shevchenka street: a slim amphora on a square foot, rounded handles bent back to its shoulder (00, 03)."""
    rows = [(.12, .1), (.085, .15), (.08, .2), (.11, .24), (.155, .4), (.215, .6), (.255, .78), (.285, .92), (.27, .96),
            (.17, 1.01), (.145, 1.06), (.135, 1.15), (.09, 1.21), (.01, 1.23)]
    if not m.full:
        w.shape(m, WHITE, [(s - .1, foot), (s + .1, foot), (s + .3, foot + .95), (s, foot + 1.23), (s - .3, foot + .95)], .16)
        return
    w.block(m, WHITE, s - .2, s + .2, foot, foot + .07, -.05, .16)
    w.block(m, WHITE, s - .14, s + .14, foot + .06, foot + .11, -.05, .12)
    bulge(m, w, s, foot, rows)
    for side in (-1, 1):
        handle = (.25, .7), (.33, .77), (.385, .87), (.415, .97), (.4, 1.01), (.36, 1.0), (.27, .93)
        for (x0, h0), (x1, h1) in zip(handle, handle[1:]):
            m.beam(WHITE, w.p(s + side * x0, foot + h0, .06), w.p(s + side * x1, foot + h1, .06), .045, .09)
    for k in range(8):                                              # the garland
        a, b = (math.pi * (q + .2) / 8.4 for q in (k, k + 1))
        point = lambda t: w.p(s + .29 * math.cos(t), foot + .95 - .05 * math.sin(3 * t) ** 2, .01 + .18 * math.sin(t))
        m.beam(WHITE, point(a), point(b), .04)
    w.block(m, WHITE, s - .035, s + .035, foot + .74, foot + .88, .1, .185)


def bulge(m, w, s, foot, rows, sides=6):
    """The half of a turned body that stands out of the wall, flattened; rows of (radius, height)."""
    d, n = w.f.d, w.f.out
    at = lambda r, h, k: w.p(s + r * math.cos(math.pi * k / sides), foot + h, r * .62 * math.sin(math.pi * k / sides))
    for (r0, h0), (r1, h1) in zip(rows, rows[1:]):
        for k in range(sides):
            a = math.pi * (k + .5) / sides
            u, v = math.cos(a), math.sin(a)
            out = (d[0] * u + n[0] * v, (r0 - r1) / max(h1 - h0, .01) * .6, d[1] * u + n[2] * v)
            m.face(WHITE, [at(r0, h0, k), at(r0, h0, k + 1), at(r1, h1, k + 1), at(r1, h1, k)], out)


def ledges(m, w, places, a, b):
    """The ledge and the string of a group of bays from `a` to `b`, broken forward over every pilaster."""
    run(m, w, WHITE, a, b, light(LEDGE, m))
    run(m, w, SHEET, a - .02, b + .02, [(.2, 4.345), (.25, 4.345), (.25, 4.36), (0, 4.375)])
    if m.full:
        run(m, w, WHITE, a, b, STRING)
        for s in places:
            for mat, profile in ((WHITE, LEDGE), (SHEET, [(.2, 4.348), (.25, 4.348), (.25, 4.365), (0, 4.38)]), (WHITE, STRING)):
                bump = [(0, profile[0][1] - .005), *((o + .07, y) for o, y in profile), (0, profile[-1][1] + .005)]
                run(m, w, mat, max(s - .37, a - .05), min(s + .37, b + .05), bump)


def blocks(m, w, mat, start, side, wide=(.64, .38), top=5.95):
    """The corner stones of plaster that run up beside an edge of the cut corner; `side`: to the right 1, to the left -1."""
    if not m.full:
        return
    for k in range(int((top - .15) / COURSE) + 1):
        y0, y1 = max(.03, .15 + COURSE * (k - 1) + .012), min(top, .15 + COURSE * k - .012)
        a, b = sorted((start, start + side * wide[k % 2]))
        w.block(m, mat, a, b, y0, y1, -.05, .025)


def leaf_door(m, w, s, y, wide, high, doors, o=-.24):
    """White plastic doors: two leaves with small panes over a panel, lights above them. Returns the hole."""
    if m.full:
        left, right, t = s - wide / 2, s + wide / 2, .07
        for a, b, c, d in ((left, left + t, y, y + high), (right - t, right, y, y + high), 
                           (left + t, right - t, y + high - t, y + high), (left + t, right - t, y + doors, y + doors + .1),
                           (s - .035, s + .035, y + doors + .1, y + high - t)):
            rail(m, w, PVC, a, b, c, d, o - .06, o)
        for k in (-1, 1):
            a, b = sorted((s + k * .008, s + k * (wide / 2 - t)))
            w.block(m, PVC, a, b, y + .02, y + .72, o - .06, o + .03)
            w.block(m, PVC, a + .1, b - .1, y + .14, y + .6, o, o + .045)
            for u, v, c, d in ((a, a + .1, .72, doors), (b - .1, b, .72, doors), (a + .1, b - .1, doors - .1, doors)):
                rail(m, w, PVC, u, v, y + c, y + d, o - .06, o + .03)
            for q in (1, 2):
                h = y + .72 + (doors - .82) * q / 3
                rail(m, w, PVC, a + .1, b - .1, h - .012, h + .012, o - .06, o)
            rail(m, w, PVC, (a + b) / 2 - .012, (a + b) / 2 + .012, y + .72, y + doors - .1, o - .06, o + .004)
            w.block(m, PVC, s + k * .09 - .015, s + k * .09 + .015, y + .85, y + 1.2, o + .06, o + .09)
    else:
        w.block(m, PVC, s - wide / 2, s + wide / 2, y, y + .72, 0, .06)
        w.block(m, PVC, s - .06, s + .06, y + .72, y + high, 0, .06)
        w.block(m, PVC, s - wide / 2, s + wide / 2, y + doors, y + doors + .1, 0, .065)
    return w.hole(s, y, wide, high, back=GLASS, deep=-o + .05)


def transom(m, w, s, y0, y1, wide, o=-.24):
    """Dark glazing over a door up to its canopy, in a thin dark frame."""
    for t in (-.5, 0, .5) if m.full else ():
        u = s + t * (wide - .05)
        rail(m, w, IRON, u - .025, u + .025, y0, y1 - .05, o - .05, o - .01)
    if m.full:
        rail(m, w, IRON, s - wide / 2, s + wide / 2, y1 - .05, y1, o - .05, o - .005)


def slab(m, mat, ring, thick, edges=()):
    """A sloping sheet over (x, y, z) points: both faces, and the listed edges with the way they look."""
    low = [(x, y - thick, z) for x, y, z in ring]
    m.face(mat, ring, UP)
    m.face(mat, low, DOWN)
    for i, out in edges:
        j = (i + 1) % len(ring)
        m.face(mat, [low[i], low[j], ring[j], ring[i]], out)
