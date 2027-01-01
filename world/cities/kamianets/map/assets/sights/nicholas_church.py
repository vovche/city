"""The church of St Nicholas between Virmenska and Dovha streets: a small white church under a red hipped roof.

Photographs (folder/NN), both of this very building, taken eight years apart:
- nicholas-greek/08, 2018, from the south-east: white walls on a dark rubble foot, the rounded altar as high as the
  nave, brown gutters and pipes, a buttress under a sheet of zinc, two windows with white grilles, the side door,
  the arched gateway beside it, a paved yard and a black railing;
- armenian-church/05, 2010, from the west, when the walls were yellow and the roof green: pilasters at the corners,
  the wooden porch with carved boards, gateways on both sides. nicholas-greek/15 shows the side of that porch.
Postcard nicholas-greek/05 is the Armenian church, 16 the inside of the church of the Armenians: not built here.
Both cameras were fitted to the outline of the map, so the sizes hold within some 0.2 m; in both the yard is level.
guess: the north side (windows as on the south), depth of the porch, white paint of the west front, the east edge of
the terrace, number and place of the plants. Outline © OpenStreetMap contributors, ODbL.
"""
import math

from nicholas_church_garden import garden
from nicholas_church_parts import (APSE, EDGE, GLASS, HALF, L, PLINTH, SOFFIT, WALL, Plan, buttress, downpipe, grille,
                                   side_door)
from nicholas_church_porch import porch
from nicholas_church_yard import gateway, yard
from sight_kit import DOWN, Frame, Hole, Sight, ball
from sky import crucifix

WAY = 274565428
# The same church once more as a point; a building where photograph 08 was taken from: an open paved yard in 2018.
GONE = (8025009485, 800122892)
PLAN = Plan((34.505, 532.14), (11.7, 1.68))        # middle of the west front, the way to the altar
ROOF, GUTTER = 'roof_tin__7d484a', 'metal_painted__57302f'
GILT = 'metal_painted__a88b41'
RIDGE, TOP = (2.39, 8.15), 8.56                    # its ends from the west front; its height
EAVE = 5.7
# Openings of the south wall: metres from the west front, sill, width, height, arch, back, depth. North: the first two.
SIDE = ((7.22, .81, .92, 1.37, 0, GLASS, .3), (6.83, 3.28, 1.24, 1.72, .62, GLASS, .45),
        (2.66, .3, 1.1, 1.9, .55, 'wood_planks__6d4526', .42))


def pane(m, f, h):
    """An opening of the light model: the round-headed part of it that shows between the white reveals."""
    half = h.w * (.36 if h.arch else .5)
    spring = h.y + h.h - h.arch
    top = [(h.s + half * math.cos(math.pi * k / 6), spring + h.arch * math.sin(math.pi * k / 6)) for k in range(7)]
    f.shape(m, h.back, [(h.s - half, h.y), (h.s + half, h.y), *(top if h.arch else top[::6])], .04)


def body(m, p, y):
    """Plaster down to a foot over the yard, below it the bare rubble."""
    ring = [(0, -HALF), (0, HALF), (L, HALF), *APSE, (L, -HALF)]
    openings = lambda k: [Hole(k * (s - L / 2), y + sill, *rest) for s, sill, *rest in SIDE[:3 if k > 0 else 2]]
    for k, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1])):
        f = Frame(p.at(*a), p.at(*b))
        axis = p.at(L + .15) if 2 < k < len(ring) - 2 else None
        altar = [Hole(0, y + 3.25, .84, 1.65, .42, GLASS, .4)] if axis and abs(a[1] + b[1]) < .01 else []
        holes = {1: openings(1), len(ring) - 1: openings(-1)}.get(k, altar)
        m.panel(WALL, f.a, f.b, y + .25, y + SOFFIT, holes if m.full else (), axis=axis)
        for h in () if m.full else holes:
            pane(m, f, h)
        m.panel(PLINTH, f.a, f.b, y - 2.4, y + .25, axis=axis)
        m.solid(f.at(-f.length / 2, -.3), f.at(f.length / 2, -.3), .3, y - 2.4, y + SOFFIT)


def roof(m, p, y):
    """A hipped roof whose edge bends round the altar in five straight pieces; white boards under it."""
    edge = [(-.45, -4.06), (-.45, 4.06), *EDGE]
    west, east = ((*p.at(s), y + TOP) for s in RIDGE)
    top = lambda q: (q[0], q[2], q[1])
    m.lid(WALL, [p.at(*q) for q in edge], y + SOFFIT, DOWN)
    for k, (a, b) in enumerate(zip(edge, edge[1:] + edge[:1])):
        f = Frame(p.at(*a), p.at(*b))
        half = f.length / 2
        low = [f.p(-half, y + EAVE + .08), f.p(half, y + EAVE + .08)]
        high = {0: [top(west)], 1: [top(east), top(west)], len(edge) - 1: [top(west), top(east)]}.get(k, [top(east)])
        m.face(ROOF, low + high, (f.n[0], 1, f.n[1]))
        f.wall(m, GUTTER, -half, half, y + SOFFIT, y + EAVE + .08)
        if m.full:
            m.beam(GUTTER, f.p(-half - .03, y + EAVE + .02, .07), f.p(half + .03, y + EAVE + .02, .07), .13)
    ridge = y + TOP + .02
    m.beam(ROOF, (west[0], ridge, west[1]), (east[0], ridge, east[1]), .12, .06)


def main_cross(m, p, y):
    """The gilded cross on a ball over the west end of the ridge, trefoils at its ends."""
    c = p.at(RIDGE[0] + .02)
    ball(m, GILT, (c[0], y + TOP + .12, c[1]), .12, 8 if m.full else 5)
    crucifix(m, GILT, c, y + TOP + .1, p.n, 1.22, [(.83, .37)], .08)
    if not m.full:
        return
    at = lambda s, h: (c[0] + p.n[0] * s, y + TOP + .1 + h, c[1] + p.n[1] * s)
    for s, h in ((0, 1.22), (-.37, .83), (.37, .83)):
        ball(m, GILT, at(s, h), .065, 6)
        for ds, dh in ((.07, 0), (-.07, 0)) if s == 0 else ((0, .07), (0, -.07)):
            ball(m, GILT, at(s + ds, h + dh), .045, 6)
    m.beam(GILT, at(-.16, .4), at(.16, .3), .05)
    for u in (-1, 1):
        m.beam(GILT, at(u * .17, .83), at(0, 1.0), .03)
        m.beam(GILT, at(u * .17, .83), at(0, .66), .03)


def front(m, p, y):
    """The cornice of the west front and the pilasters at its corners."""
    f = Frame(p.at(0, -HALF), p.at(0, HALF))
    f.block(m, WALL, -HALF - .03, HALF + .03, y + 5.36, y + SOFFIT - .02, -.05, .2)
    f.block(m, WALL, -HALF - .06, HALF + .06, y + 5.5, y + SOFFIT - .03, -.05, .27)
    for s in (-3.24, 3.24):
        f.block(m, WALL, s - .25, s + .25, y + .34, y + 5.38, -.05, .13)
        f.block(m, WALL, s - .29, s + .29, y + 4.92, y + 5.0, -.05, .18)


def church(m, grade):
    y = round(grade(*PLAN.at(0)) + .12, 2)
    body(m, PLAN, y)
    roof(m, PLAN, y)
    main_cross(m, PLAN, y)
    front(m, PLAN, y)
    buttress(m, PLAN, y)
    side_door(m, PLAN, y)
    for k in (-1, 1):
        grille(m, PLAN.wall(7.22, k), .92, y + .81, y + 2.18, .03, 'wood_raw__7d4a25')
        grille(m, PLAN.wall(6.83, k), 1.2, y + 3.28, y + 4.5, -.24, 'metal_painted__e4e4e0')
        downpipe(m, PLAN.wall(.3, k), y, GUTTER)
        downpipe(m, PLAN.wall(8.98, k), y, GUTTER)
        a, b = APSE[3:5] if k > 0 else APSE[7:9]
        downpipe(m, Frame(PLAN.at(*a), PLAN.at(*b)), y, GUTTER, .54 if k > 0 else .38, -.02)
        gateway(m, PLAN, k, y, grade)
    porch(m, PLAN, grade)
    yard(m, PLAN, grade)
    garden(m, PLAN, grade)


SIGHTS = {'nicholas-church': Sight('Миколаївська церква', WAY, church, replaces=(WAY, *GONE), reach=40)}
