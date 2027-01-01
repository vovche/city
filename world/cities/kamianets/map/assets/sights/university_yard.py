"""The canopy at the door and the court before the university: paving with a red strip, lawns, trees, benches, lanterns.

From photographs 12, 15 and 16. guess: size of the lawns, places of the lanterns within a metre or two.
The low trees are clipped like umbrellas or balls: two before the wings by photograph 16, two at the corners by 12."""
import math

from sight_kit import DOWN, UP, Frame, bench, lantern, lathe
from university_roof import TURN, place

TIN, IRON = 'roof_tin__4a3230', 'metal_painted__1d1e20'
PAVING, STRIP, KERB, LAWN = 'floor_stone_plinth__8f8b86', 'floor_stone_plinth__9c5f50', 'stone_plinth__aaa69c', 'green_lawn'
LEAF, LAMP = 'wood_planks__3a2519', 'plain__f1ead0'
GREENS, BARK = ('plain__57753a', 'plain__68863f', 'plain__4a6832'), 'wood_raw__8d8574'
# u, v, radius and height of the crown, height of its lower edge over the ground
TREES = ((-17.3, 17.0, .85, 1.35, 1.15), (-17.3, 23.0, 2.0, 1.85, 1.35), (-17.4, -16.4, 2.0, 2.1, 1.5),
         (-13.4, 13.6, 1.35, 2.0, 1.1), (-13.4, -13.6, 1.35, 2.0, 1.1))


def porch(m, f, door):
    """A small gabled canopy on iron brackets, two leaves of the door, two wall lamps."""
    high, eave, half, out = 3.3, 2.55, 1.4, 1.25
    for k in (-1, 1):
        for lift, way in ((0, DOWN), (.06, UP)):
            edge, ridge = (k * half, eave + lift), (0, high + lift)
            m.face(TIN, [f.p(*edge, .06), f.p(*ridge, .06), f.p(*ridge, out), f.p(*edge, out)], way)
        m.face(TIN, [f.p(k * half, eave, out), f.p(0, high, out), f.p(0, high + .06, out), f.p(k * half, eave + .06, out)], f.out)
        if m.full:
            s = k * 1.12
            m.beam(IRON, f.p(s, eave + .08, .08), f.p(s, eave + .08, out - .1), .05)
            m.beam(IRON, f.p(s, 1.75, .1), f.p(s, eave + .08, out - .15), .04)
            m.beam(IRON, f.p(s, 1.7, .08), f.p(s, eave + .1, .08), .05)
            m.beam(IRON, f.p(0, high - .06, out - .08), f.p(k * half, eave - .02, out - .08), .05)
            m.beam(LAMP, f.p(k * 1.75, 2.02, .3), f.p(k * 1.75, 2.3, .3), .15)
            m.beam(IRON, f.p(k * 1.75, 2.32, .02), f.p(k * 1.75, 2.32, .38), .05)
            a = Frame(f.at(min(0, k * .7), -.2), f.at(max(0, k * .7), -.2))
            m.panel(LEAF, a.at(-.33), a.at(.33), f.p(0, door)[1], f.p(0, 1.7)[1])
            for h0, h1 in ((door + .2, .3), (.45, 1.5)):
                b = [a.p(s, f.p(0, h)[1], .02) for s, h in ((-.2, h0), (.2, h0), (.2, h1), (-.2, h1))]
                m.face('wood_planks__2a1a11', b, a.out)
    f.slab(m, KERB, -1.1, 1.1, door - .6, door, .75)


def sheet(m, mat, u0, u1, v0, v1, grade, lift):
    """A thin sheet over the ground on a grid of 2.5 m in the plan of the building."""
    size = 2.5 if m.full else 5.0
    nu, nv = max(1, math.ceil((u1 - u0) / size)), max(1, math.ceil((v1 - v0) / size))

    def at(i, j):
        x, z = place(u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv)
        return x, grade(x, z) + lift, z
    for i in range(nu):
        for j in range(nv):
            m.face(mat, [at(i, j), at(i + 1, j + 1), at(i + 1, j)], UP)
            m.face(mat, [at(i, j), at(i, j + 1), at(i + 1, j + 1)], UP)


def tree(m, grade, u, v, r, high, low):
    """A clipped tree: a solid heap under loose leaves, its rim hanging lower than the middle."""
    c = place(u, v)
    y = grade(*c)
    lathe(m, BARK, c, y - .3, [(.12, 0), (.08, low + .5)], 6)
    heap = [(r * .5, .02), (r * .9, .05), (r * .95, high * .35), (r * .7, high * .75), (.02, high * .95)]
    lathe(m, GREENS[0], c, y + low, heap, 9)
    m.round_solid(c, .15, y - .5, y + low + .5)
    for k in range(int(26 + r * 24) if m.full else 0):
        t, h = k * 2.39996, .02 + .96 * ((k * .618) % 1)
        out = r * (.98 if h < .35 else math.sqrt(max(.02, 1 - ((h - .3) / .72) ** 2)))
        size, d = .2 + .09 * math.sin(k * 5.1), (math.cos(t), math.sin(t))
        p = (c[0] + d[0] * out, y + low + high * h, c[1] + d[1] * out)
        a, b = (-d[1] * size, size * .5 * math.sin(k * 3.3), d[0] * size), (d[0] * size * .6, -size * (1.2 - h), d[1] * size * .6)
        pts = [tuple(p[i] + a[i] * e + b[i] * g for i in range(3)) for e, g in ((-1, 0), (0, -1), (1, 0), (0, 1))]
        m.face(GREENS[k % 3], pts, (d[0], .6, d[1]))


def kerb(m, grade, u0, v0, u1, v1):
    if m.full:
        a, b = place(u0, v0), place(u1, v1)
        n = max(1, math.ceil(math.dist(a, b) / 4))
        for k in range(n):
            p, q = ((a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n) for t in (k, k + 1))
            m.beam(KERB, (p[0], grade(*p) + .02, p[1]), (q[0], grade(*q) + .02, q[1]), .14, .24)


def court(m, grade):
    sheet(m, PAVING, -21.5, -.15, -12.2, 12.2, grade, .05)
    sheet(m, STRIP, -21.5, -1.4, -1.3, 1.3, grade, .07)
    along = (math.cos(TURN), math.sin(TURN))
    across = (-along[1], along[0])
    for k in (-1, 1):
        side = lambda a, b: (min(k * a, k * b), max(k * a, k * b))
        sheet(m, PAVING, -21.5, -19.2, *side(12.2, 28.6), grade, .05)
        sheet(m, LAWN, -14.9, -.15, *side(12.2, 15.25), grade, .06)
        sheet(m, LAWN, -19.2, -15.25, *side(15.2, 28.6), grade, .06)
        sheet(m, PAVING, -19.2, -14.9, *side(12.2, 15.2), grade, .05)
        kerb(m, grade, -14.9, k * 12.2, -.3, k * 12.2)
        kerb(m, grade, -19.2, k * 15.2, -19.2, k * 28.6)
        kerb(m, grade, -14.9, k * 12.2, -14.9, k * 15.2)
        for u, v, turn in ((-7.3, 12.9, 0), (-18.4, 19.9, 1)):
            c = place(u, k * v)
            if m.full:
                lantern(m, c, grade(*c), 3, TURN + turn, 4.4)
            m.round_solid(c, .15, grade(*c) - .5, grade(*c) + 3)
        for u in (-8.8, -5.8):
            c = place(u, k * 11.5)
            bench(m, c, grade(*c) + .05, tuple(k * v for v in along), seat='wood_planks__7c3a2c')
            a, b = place(u - .9, k * 11.5), place(u + .9, k * 11.5)
            m.solid(a, b, .3, grade(*c) - .3, grade(*c) + .9)
        c = place(-20.0, k * 17.6)
        bench(m, c, grade(*c) + .05, across, seat='wood_planks__7c3a2c')
        m.solid(place(-20.0, k * 17.6 - .9), place(-20.0, k * 17.6 + .9), .3, grade(*c) - .3, grade(*c) + .9)
    for row in TREES:
        tree(m, grade, *row)
