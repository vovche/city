"""The west front of the low battery under the Armenian bastion, where Zamkova Street turns to the Castle Bridge.

The battery itself belongs to the ramparts. Here is what y_011 (2023), y_004, y_001 and y_006 show on it and before it: a face
of pale field stone, a broken parapet that climbs in steps, a timber rail in its gap, a plot with a white figure behind chains
on a low wall, a few steps down to a timber annex, and a post under a little shingle roof on the lawn.
The mapped outline of a house on that plot has no house on any photo, so none is drawn. Letters and flags are left out.
A guess: the height of the walls under the plot and the annex (the ground of the game falls faster), the annex below its
window, the turn of the parapet along the street.
"""
import random

from bastion_kit import OAK, fresh, low_ground, ragged
from piatnytska_kit import railing
from town_kit import GLASS, Frame, statue

N, S, UP_STREET = (-461.0, 329.0), (-460.7, 345.7), (-456.7, 329.9)     # corners of the battery in ramparts/bastions_town.py
FACE, SLABS, EDGE = 'stone_rubble__b7ad97', 'stone_plinth__a59d8c', 'stone_rubble__b3aa96'
LAWN, PLANK, FASCIA, SHEET = 'plaster_worn__5c7038', 'wood_planks__6b3d2a', 'wood_planks__4d2a1f', 'roof_seam__54382d'
CREST, CORDON, FOOT, PLOT, FLOOR = 35.8, 34.5, 29.4, 30.2, 28.4
TOPS = [(-8.45, 35.95), (-7.0, 36.1), (-5.9, 36.3), (-5.1, 36.5), (-4.4, 36.75), (-3.8, 37.0), (-3.2, 37.5), (-1.7, 37.25),
        (.3, 37.15), (1.7, 37.25), (2.9, 36.2), (5.9, 37.2), (7.1, 37.4), (8.4, 0)]


def face(m, f):
    """A skin of pale stone before the leaning wall, with stones that stand out of the courses."""
    h, low = f.length / 2, 21.0
    lean = lambda y: .12 + max(0, CORDON - y) / (CORDON - FOOT) * .9
    m.panel(FACE, f.at(-h - .1, lean(FOOT)), f.at(h, lean(FOOT)), FOOT, CORDON, a1=f.at(-h - .1, .12), b1=f.at(h, .12))
    f.wall(m, FACE, -.6, h, low, FOOT, lean(FOOT))
    f.wall(m, FACE, -h - .05, h, CORDON + .28, CREST, .05)            # between the round moulding and the parapet
    for s, d in ((-h - .1, -1), (h, 1)):
        m.face(FACE, [f.p(s, FOOT, -.3), f.p(s, FOOT, lean(FOOT)), f.p(s, CORDON, .12), f.p(s, CORDON, -.3)],
               (f.d[0] * d, 0, f.d[1] * d))
    if not m.full:
        return
    r = random.Random(11)
    for k in range(150):
        s, y = -h + .3 + r.random() * (f.length - 1), FOOT + .8 + r.random() * (CORDON - FOOT - 1.2)
        tone = ('stone_rubble__c6bda8', 'stone_rubble__a79d87', 'stone_rubble__bcae92')[k % 3]
        f.block(m, tone, s, s + .3 + .06 * (k % 5), y, y + .14 + .03 * (k % 4), lean(y) - .15, lean(y) + .03)


def parapet(m, f):
    ragged(m, f, TOPS, CREST - .1, FACE, -.75, .02)
    street = Frame(UP_STREET, N)
    k = street.length / 2
    ragged(m, street, [(-k, 36.0), (-.9, 36.15), (.5, 36.0), (k - .75, 0)], CREST - .1, FACE, -.7, .02)
    for y in (36.45, 36.8, 37.15):
        m.beam(OAK, f.p(2.8, y, -.3), f.p(6.0, y, -.3), .09)
    for s in (2.95, 3.7, 4.45, 5.2, 5.85):
        f.block(m, OAK, s - .05, s + .05, 36.1, 37.25, -.36, -.25)


def plot(m, f, grade):
    """The terrace: slabs along the street and the wall, grass behind chains, the figure on a rough block."""
    west, end = 9.2, -.5
    ring = [f.at(-8.0, west), f.at(end, west), f.at(end, .3), f.at(-8.0, .3)]
    for a, b in zip(ring[:2] + ring[3:], ring[1:3] + ring[:1]):
        side, mid = Frame(a, b), f.at(-4, 4.5)
        if (side.c[0] - mid[0]) * side.n[0] + (side.c[1] - mid[1]) * side.n[1] < 0:
            side = Frame(b, a)
        h, low = side.length / 2, low_ground(side, grade, 0) - .8
        side.wall(m, EDGE, -h, h, low, PLOT)
        side.block(m, SLABS, -h - .06, h + .06, PLOT - .02, PLOT + .1, -.4, .08)
    m.lid(SLABS, ring, PLOT)
    grass = [f.at(s, o) for s, o in ((-6.3, 8.3), (-1.3, 8.3), (-1.3, 3.0), (-6.3, 3.0))]
    m.lid(LAWN, grass, PLOT + .05)
    m.deck(3.75, (*f.at(-4.25, .6), PLOT), (*f.at(-4.25, west), PLOT))
    m.solid(f.at(-7.0, west), f.at(end, west), .12, PLOT - 1, PLOT + .95)
    m.solid(f.at(end, west), f.at(end, 2.8), .12, PLOT - 1, PLOT + .95)
    chain(m, [(*f.at(s, o), PLOT) for s, o in ((-7.0, west - .2), (-4.8, west - .2), (-2.6, west - .2), (end - .2, west - .2),
                                               (end - .2, 7.0), (end - .2, 4.9), (end - .2, 2.8))])
    c = f.at(-4.6, 2.0)
    f.block(m, EDGE, -5.25, -3.95, PLOT, PLOT + .55, 1.45, 2.55)
    statue(m, c, PLOT + .55, 2.5, 'plaster_worn__e4e0d6', f.n)
    m.solid(f.at(-5.2, 2), f.at(-4.0, 2), .55, PLOT, PLOT + 3)


def chain(m, points, iron='metal_painted__4a4d50'):
    """Short iron posts with a chain hanging between them."""
    for x, y, z in ((p[0], p[2], p[1]) for p in points):
        m.box(iron, (x, z), (1.0, 0.0), .05, .05, y - .3, y + .8)
    for a, b in zip(points, points[1:]) if m.full else ():
        line = [(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t + .72 - 1.3 * t * (1 - t), a[1] + (b[1] - a[1]) * t)
                for t in (0, .25, .5, .75, 1)]
        for p, q in zip(line, line[1:]):
            m.beam(iron, p, q, .05)


def annex(m, f, grade):
    """The steps along the wall and the timber room at their foot; its sheet roof leans on the wall."""
    n = 9
    for k in range(n):
        s, y = -.5 + .27 * k, PLOT - .2 * (k + 1)
        f.block(m, SLABS, s, s + .27, 21.0, y, .3, 2.6)
    m.deck(1.0, (*f.at(-.8, 1.6), PLOT), (*f.at(1.95, 1.6), FLOOR), (*f.at(2.3, 1.6), FLOOR))
    railing(m, [f.p(-.45, PLOT, 2.55), f.p(1.93, FLOOR, 2.55), f.p(2.6, FLOOR, 2.55)], 1.0, .16)
    m.solid(f.at(-.5, 2.76), f.at(2.7, 2.76), .2, FLOOR - 1, PLOT + 1)      # nobody falls off the steps
    a, b, deep, wall = 2.6, 8.0, 5.4, 'stone_rubble__a89e89'
    front = Frame(f.at(a, deep), f.at(b, deep))
    north, south = Frame(f.at(a, .3), f.at(a, deep)), Frame(f.at(b, deep), f.at(b, .3))
    f.block(m, SLABS, 1.93, a, 21.0, FLOOR, .3, 2.6)
    low = min(low_ground(side, grade, 0) for side in (front, north, south)) - .8
    top = {front: 30.95, north: 31.0, south: 31.0}
    for side in (front, north, south):
        h = side.length / 2
        side.wall(m, wall, -h, h, low, FLOOR)
        side.wall(m, PLANK, -h, h, FLOOR, top[side])
        side.block(m, FASCIA, -h, h, FLOOR - .1, FLOOR + .1, -.05, .06)
        m.solid(side.at(-h), side.at(h), .2, low, 31.4)
        for k in range(round(side.length / .3)) if m.full else ():
            s = -h + .15 + .3 * k
            side.block(m, FASCIA, s - .02, s + .02, FLOOR + .1, 30.9, -.02, .035)
    for side in (north, south):                                     # the planks go on up to the slanting roof
        ends = (side.b, side.a) if side is north else (side.a, side.b)
        p, q = ends
        m.face(PLANK, [(p[0], 31.0, p[1]), (q[0], 31.0, q[1]), (q[0], 31.7, q[1])], side.out)
    for l, r in ((-2.1, .1), (.5, 2.2)):
        front.block(m, 'plaster_worn__e8e6e0', l - .1, r + .1, 29.25, 30.6, -.02, .07)
        front.block(m, GLASS, l, r, 29.35, 30.5, 0, .09)
        front.block(m, 'plaster_worn__f0eee8', l + .05, r - .05, 29.35, 29.9, .05, .1)
    north.block(m, FASCIA, -1.9, -.9, FLOOR, FLOOR + 2.05, -.02, .08)
    ring = [f.p(a - .4, 30.95, deep + .5), f.p(b + .3, 30.95, deep + .5), f.p(b + .3, 31.75, .3), f.p(a - .4, 31.75, .3)]
    m.face(SHEET, ring, (0, 1, 0))
    m.face(FASCIA, [(x, y - .12, z) for x, y, z in ring], (0, -1, 0))
    for p, q in ((0, 1), (1, 2), (3, 0)):
        m.beam(FASCIA, tuple(ring[p]), tuple(ring[q]), .07, .24)


def green(m, grade, west=-483.0, east=-470.4, north=329.15, south=336.4):
    """The lawn round the post, laid over the paving of the map up to the chains."""
    wide, deep = (12, 7) if m.full else (6, 3)
    spot = lambda i, j: (west + (east - west) * i / wide, north + (south - north) * j / deep)
    lift = lambda p: (p[0], grade(*p) + .07, p[1])
    for i in range(wide):
        for j in range(deep):
            ring = [lift(spot(*c)) for c in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
            m.face(LAWN, ring[:3], (0, 1, 0))
            m.face(LAWN, [ring[0], ring[2], ring[3]], (0, 1, 0))


def signpost(m, x, z, y):
    """A tall round post, two short arms and a little shingle roof over them."""
    m.box('stone_plinth__a59d8c', (x, z), (1.0, 0.0), .17, .17, y - .4, y + .35)
    m.beam(PLANK, (x, y + .3, z), (x, y + 3.9, z), .24)
    m.beam(PLANK, (x, y + 2.75, z - .75), (x, y + 2.75, z + .75), .1)
    for u in (-1, 1):
        for h, up in ((0, 1), (-.05, -1)):
            ring = [(x - .5, y + 4.55 + h, z), (x + .5, y + 4.55 + h, z),
                    (x + .55, y + 3.75 + h, z + u * .6), (x - .55, y + 3.75 + h, z + u * .6)]
            m.face(FASCIA, ring, (0, .6 * up, u * up))
        m.face(PLANK, [(x + u * .46, y + 3.78, z - .5), (x + u * .46, y + 3.78, z + .5), (x + u * .46, y + 4.5, z)], (u, 0, 0))


def corner(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    f = Frame(S, N)
    f = f if f.n[0] < 0 else Frame(N, S)
    face(m, f)
    parapet(m, f)
    plot(m, f, grade)
    annex(m, f, grade)
    green(m, grade)
    signpost(m, -474.6, 330.6, grade(-474.6, 330.6))
    chain(m, [(x, 328.9, grade(x, 328.9)) for x in (-483.2, -481.0, -478.8, -476.6, -474.4, -472.2)])
