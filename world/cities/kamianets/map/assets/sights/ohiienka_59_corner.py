"""The two cut corners of Ohiienka street 59: a face with the door and the high stair window, niches with balconies on
both sides of it, the attics over the corners and over the arched balcony bays."""
import math

from lesi_38_parts import Wall
from lesi_52_parts import plane
from ohiienka_59_balconies import balcony
from ohiienka_59_bays import leaf
from ohiienka_59_parts import (BACK, BELT, DOOR, FLOORS, FOOT, JOINT, PLASTER, RED, RUST, SET, STONE, TOP, belt, door,
                               foot, grooved, pilaster, pipe, plinth_at, quad, shade, slat, soffit, tall)
from shevchenka_35_parts import course
from sight_kit import Hole

WINDOW = 4.0, 11.2, 1.6                                     # the stair window of a corner: foot, head, width
NICHE_TOP = .35                                             # how far before the cut face the slanting pipe starts
ATTIC = 13.76                                               # top of the attics over the risalits


def corner(m, points, y, paint, grade):
    """points: end of the left front, its niche, the two edges of the cut face, the niche, start of the right front."""
    a, b, c, d, e, g = points
    for k, (p, q) in enumerate(((a, b), (b, c), (d, e), (e, g))):
        niche(m, Wall(p, q, y), paint, k == 2 and paint.wall == PLASTER, grade)
    face(m, Wall(c, d, y), paint, grade)


def niche(m, f, paint, opened, grade):
    """`opened`: a brown door leads to the open balcony at the top (photographs 00 and 02)."""
    holes = ()
    if opened:
        holes = leaf(m, f, 1.45, FLOORS[2] + .03, 2.2, .9, 0, 1),
    plane(m, f, paint.wall, 0, f.length, BELT, TOP, 0, [h for h in holes if h])
    plane(m, f, paint.groove if m.full else paint.base, 0, f.length, FOOT, BELT, 0)
    grooved(m, f, 0, f.length, 0, paint, (), plinth_at(f, 0, f.length, grade))
    belt(m, f, 0, f.length, 0, paint.wall)


def niche_balconies(m, f, a, b, names, back):
    """The three balconies of a niche, `back` metres deep, flush with the front or a little before it."""
    for floor, name in zip(FLOORS, names):
        balcony(m, f, a, b, floor, -back, .22, name)


def face(m, f, paint, grade):
    """The cut face: door, belts, five leaves of the stair window one over the other, flat pilasters."""
    s, y0, y1, wide = f.length / 2, *WINDOW
    low = grade(*f.at(s, .3)) - f.y + .1
    hole = tall(m, f, s, y0, y1, wide, 0, RUST, 3, 5, 2 if paint.wall != PLASTER else 1)
    plane(m, f, paint.wall, 0, f.length, BELT, TOP, 0, [hole] if hole else ())
    entry = door(m, f, s, low, 1.6, 2.38, 0, DOOR)
    plinth = plinth_at(f, 0, f.length, grade)
    plane(m, f, paint.groove if m.full else paint.base, 0, f.length, FOOT, BELT, 0, [entry] if entry else (),
          shade(paint.base, .9))
    grooved(m, f, 0, f.length, 0, paint, [(s - .81, s + .81, FOOT, 2.38)], plinth)
    belt(m, f, 0, f.length, 0, paint.wall)
    mat = 'plaster_worn__bfbdb5' if paint.wall == PLASTER else shade(paint.wall, 1.05)
    for k in (-1, 1):
        for u, w in ((1.42, .5), (f.length / 2 - .17, .34)):
            pilaster(m, f, s + k * u, w, BELT + .66, TOP - .02, 0, mat)
        if m.full:
            foot(m, f, s + k * 1.42, .5, 0, paint, plinth)
    if m.full:                                              # wires and a lintel under the belt
        slat(m, f, STONE if paint.wall == PLASTER else JOINT, s - 1.1, s + 1.1, 2.7, 2.79, 0, .05)


def corner_pipes(m, points, y, grade, plaster):
    """Two pipes at the edges of the bare face, zinc and red-brown (01); one on the square, let in aslant (00, 02)."""
    f = Wall(points[2], points[3], y)
    if plaster:
        start = (.75, TOP + .1, NICHE_TOP), (.75, TOP - .3, NICHE_TOP), (0, 10.9, .22)
        pipe(m, f, f.length - .12, grade, .1, start=start)
        return
    pipe(m, f, .12, grade, .1)
    pipe(m, f, f.length - .12, grade, .1, RUST)


def attic(m, path, y, mat):
    """A low wall on the cornice along a path, with a coping on both sides."""
    course(m, mat, path, y, [(-.02, TOP + .4), (-.02, ATTIC - .12), (-.4, ATTIC - .12), (-.4, TOP + .4)])
    course(m, shade(mat, .88), path, y, [(-.02, ATTIC - .13), (.05, ATTIC - .1), (.05, ATTIC), (-.46, ATTIC),
                                         (-.46, ATTIC - .12), (-.02, ATTIC - .13)])


def head(m, f, mat, high):
    """The higher attic of a cut corner: a blind arch in a square block."""
    block(m, f, 0, f.length, TOP + .4, high, mat, 1.35, .85)


def block(m, f, a, b, low, high, mat, radius, deep):
    """An attic block with a sunk round-headed field, a coping round its top."""
    s = (a + b) / 2
    rise = min(radius, high - low - .75)
    hole = Hole(s, f.y + low + .28, 2 * radius, high - low - .55, arch=rise, back=shade(mat, .88), deep=.16)
    if m.full:
        plane(m, f, mat, a, b, low, high, .06, [hole])
    else:
        quad(m, f, mat, a, b, low, high, .06)
        turn, spring = [math.pi * k / 6 for k in range(7)], high - .27 - rise
        top = [(s + radius * math.cos(t), spring + rise * math.sin(t)) for t in turn]
        f.shape(m, shade(mat, .8), [(s - radius, low + .28), (s + radius, low + .28), *top], .1)
    f.block(m, mat, a, b, low, high, -deep, .04 if not m.full else -.12)
    if m.full:
        for u, k in ((a, -1), (b, 1)):
            m.face(mat, [f.p(u, low, -.13), f.p(u, low, .06), f.p(u, high, .06), f.p(u, high, -.13)],
                   (f.f.d[0] * k, 0, f.f.d[1] * k))
    f.block(m, shade(mat, .9), a - .06, b + .06, high - .01, high + .12, -deep - .06, .14)


def arch_attic(m, f, s, mat, wall):
    """The niche of an arched balcony bay runs on through the cornice into a block over it, as deep as the loggia, and
    ends in a round arch (photograph 00: broken plaster; 01: whitewashed). `wall`: colour of its back."""
    a, b, low, high, spring, side = s - BLOCK, s + BLOCK, TOP - .02, 14.35, 12.85, shade(mat, .92)
    turn = [math.pi * k / (12 if m.full else 6) for k in range(13 if m.full else 7)]
    ring = [(s + ARCH * math.cos(t), spring + 1.1 * math.sin(t)) for t in turn]
    d, near, back, rear = f.f.d, .1, BACK, BACK - .12
    inner = lambda pts, out: m.face(side, [f.p(*pts[0], near), f.p(*pts[1], near), f.p(*pts[1], back),
                                           f.p(*pts[0], back)], out)
    for u, v, k in ((a, s - ARCH, 1), (s + ARCH, b, -1)):
        quad(m, f, mat, u, v, low, high, near)
        soffit(m, f, u, v, SET, near, low, side)
        c, e = (v, u) if k > 0 else (u, v)                  # the edge of the niche, the end of the block
        inner([(c, low), (c, spring)], (d[0] * k, 0, d[1] * k))
        m.face(mat, [f.p(e, low, rear), f.p(e, low, near), f.p(e, high, near), f.p(e, high, rear)],
               (-d[0] * k, 0, -d[1] * k))
    for p, q in zip(ring, ring[1:]):
        m.face(mat, [f.p(*p, near), f.p(*q, near), f.p(q[0], high, near), f.p(p[0], high, near)], f.f.out)
        inner([p, q], (d[0] * (s - p[0] - q[0] + s), 2 * (spring - p[1] - .1), d[1] * (s - p[0] - q[0] + s)))
    quad(m, f, wall, s - ARCH, s + ARCH, low, spring, back)
    m.face(wall, [f.p(*p, back) for p in ring], f.f.out)
    m.face(mat, [f.p(a, low, rear), f.p(b, low, rear), f.p(b, high, rear), f.p(a, high, rear)],
           tuple(-k for k in f.f.out))
    f.block(m, shade(mat, .9), a - .06, b + .06, high - .01, high + .1, rear - .06, near + .08)


BLOCK, ARCH = 1.75, 1.2                                     # half widths of that block and of its niche
ATTICS = {True: 'plaster_worn__98958c', False: RED}
