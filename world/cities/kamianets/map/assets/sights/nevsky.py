"""The cathedral of Alexander Nevsky with its chapel and fence.

From photographs (2013, 2016, 2020): a white Neo-Byzantine cross-in-square church on a plinth of dark rough
granite. A gilded dome on a drum of 16 windows; round it four equal half-round apses, each under a silver
dome with 9 windows; low corner blocks with paired windows; at the west a bell tower of 8 openings under a
silver dome with a gilded top, between two domed side chapels; at the east a low round apse of 7 large
windows with a small dome over it. Portals west, south and north on black columns. Heights are measured on
three photographs at once: the cross stands 39 m over the plinth.

guess: the chapel in the yard but for two of its bays (one distant photograph), posts of the fence, the landing and
the lower flight west of the six real steps (the paved yard is level in reality, the terrain of the map falls 3.5 m from
the apse to the bell tower).
"""
import math

from nevsky_arms import conch, hip
from nevsky_doors import portal, stairs, terrace
from nevsky_parts import (BAY, BELL, C, EAST, FRONT, GLASS, GOLD, GRANITE, HALF, LOW, NORTH, SEAM, SOUTH, WEST, WHITE, Y,
                          archivolt, bar, bars, bay, big_cross, bury, collar, crowned, dome, drum, gold, hood, moulding,
                          offset, polar, prism, shift, side, sink, turned)
from nevsky_west import tower, west
from nevsky_yard import chapel, fence
from sight_kit import DOWN, UP, Frame, Hole, Sight, circle, ring

CHAPEL = (553.5, -200.0)
TOP, CUT = 5.45, 1.35                  # the square under the main drum: half width, cut corners


def corner_walls(m, k, grade):
    """The outer walls of two corner blocks: pairs of windows, only one beside the altar."""
    f = shift(side(k), HALF)
    inner = 5.95 if k == EAST else BAY
    for sign in (-1, 1):
        s0, s1 = sorted((sign * BAY, sign * HALF))
        mid = sign * (inner + HALF) / 2
        spots = (mid,) if k == EAST else (mid - .87, mid + .87)
        holes = [Hole(s - (s0 + s1) / 2, Y + .65, 1.1, 3.2, .55, back=GLASS, deep=.35) for s in spots]
        f.wall(m, WHITE, s0, s1, Y - .1, Y + 7.1, 0, holes)
        f.wall(m, GRANITE, s0 - .15 * (sign < 0), s1 + .15 * (sign > 0), LOW, Y, .15)
        end = .3 if sign > 0 else 0
        f.block(m, WHITE, s0, s1 + end, Y + 6.65, Y + 7.1, -.1, .3)
        f.block(m, SEAM, s0, s1 + end * 1.5, Y + 7.1, Y + 7.24, -.1, .45)
        m.solid(f.at(s0, -.4), f.at(s1, -.4), .5, LOW, Y + 7)
        if not m.full:
            continue
        edge = lambda w: s1 + (w if sign > 0 else 0)
        f.block(m, WHITE, s0, edge(.12), Y - .02, Y + .3, -.05, .12)
        f.block(m, WHITE, s0, edge(.1), Y + 5.2, Y + 5.34, -.05, .1)
        f.block(m, WHITE, s0, edge(.06), Y + 6.1, Y + 6.2, -.05, .06)
        for s in spots:
            archivolt(m, f, WHITE, s, Y + 3.72, .74, .8, .13, .1)
            bars(m, f, s, Y + .7, Y + 3.85, 1.1, -.12, 6, True)
        for a, b in ((s0, spots[0] - .87), (spots[-1] + .87, edge(.1))):
            f.block(m, WHITE, a, b, Y + 3.6, Y + 3.74, -.05, .1)
        pipe(m, f, sign * (inner + .16), grade)


def pipe(m, f, s, grade):
    """A drainpipe that bends round the plinth and ends in an outlet just above the ground."""
    foot = grade(*f.at(s, .5)) + .15
    line = [f.p(s, y, o) for y, o in ((Y + 7.1, .3), (Y + 6.6, .13), (Y + .5, .13), (Y - .05, .26),
                                       (foot + .2, .26), (foot, .5))]
    bar(m, SEAM, line, .13)


def corner_roof(m, k):
    """Two slopes that climb from the corner to the pier of the dome."""
    f, w = side(k), HALF + .45
    peak = f.p(BAY, Y + 11.2, BAY)
    out = f.p(w, Y + 7.2, w)
    m.face(SEAM, [f.p(BAY - .1, Y + 7.2, w), out, peak], (f.n[0], 2, f.n[1]))
    m.face(SEAM, [out, f.p(w, Y + 7.2, BAY - .1), peak], (f.d[0], 2, f.d[1]))


def crossing(m):
    """The middle: four slanting piers, arches over the half domes, an octagon, the drum and the gilded dome."""
    prism(m, WHITE, turned(5.3, 1.62), Y + 5, Y + 23.7)
    wide, w = turned(TOP, CUT), 3.7
    for k in range(4):
        f = shift(side(k), TOP)
        rise = [(-w * math.cos(math.pi * i / 12), Y + 20.5 + 2.45 * math.sin(math.pi * i / 12)) for i in range(13)]
        for a, b in zip(rise, rise[1:]):
            m.face(WHITE, [f.p(*a), f.p(*b), f.p(b[0], Y + 23.7), f.p(a[0], Y + 23.7)], f.out)
            m.face(WHITE, [f.p(*a), f.p(*b), f.p(*b, -.6), f.p(*a, -.6)], DOWN)
        for s in (-1, 1):
            f.wall(m, WHITE, *sorted((s * w, s * (TOP - CUT))), Y + 20.5, Y + 23.7)
        under = [side(k).at(*p) for p in ((w, TOP), (TOP - CUT, TOP), (TOP, TOP - CUT), (TOP, w), (w, w))]
        if m.full:
            m.lid(WHITE, under, Y + 20.5, DOWN)
        archivolt(m, f, WHITE, 0, Y + 20.5, w - .3, 2.45, .3, .14, 14)
        a, b = side(k).at(TOP - CUT, TOP), side(k).at(TOP, TOP - CUT)
        g = Frame(a, b)
        h = g.length / 2
        g.wall(m, WHITE, -h, h, Y + 20.5, Y + 23.7)
        for i, (y, o) in enumerate(((20.2, .08), (20.5, .2), (20.75, .3)) if m.full else ((20.5, .2),)):
            g.block(m, WHITE, -h + .1, h - .1, Y + y, Y + y + .3, -.7, o)
        pier_cap(m, side(k))
        for s in (-.55, .55) if m.full else ():
            g.block(m, WHITE, s - .13, s + .13, Y + 21.4, Y + 22.7, -.05, .1)
        foot_block(m, side(k))
    turn = math.pi / 8
    eight = [polar(C, 6.4, turn - k * math.pi / 4) for k in range(8)]
    m.lid(WHITE, eight, Y + 23.68, DOWN)
    m.lid(SEAM, wide, Y + 23.72)
    prism(m, WHITE, eight, Y + 23.68, Y + 24.5)
    moulding(m, WHITE, eight, Y + 24.2, Y + 24.5, .18)
    collar(m, SEAM, offset(eight, -.4), offset(eight, .19), Y + 24.49, Y + 25.35, 1)
    step = math.pi / 8
    drum(m, C, 5.95, 16, -step / 2, step, Y + 24.8, Y + 28.2, Y + 29.35, (1.0, Y + 25.5, Y + 28.6), (GOLD[1],
            5.65, Y + 29.8),
         n=6)
    dome(m, C, 5.7, Y + 29.75, 4.8, 48, 12, gold, -step / 2)
    for k in range(32) if m.full else ():                    # pairs of half columns between the windows
        a = step * (k // 2 + .5) + (.052 if k % 2 else -.052)
        p = polar(C, 5.93, a)
        rows = [circle(p, r, 5, a) for r in (.2, .15, .13, .21)]
        for j, (y0, y1) in enumerate(((24.6, 25.6), (25.6, 27.85), (27.85, 28.15))):
            for i in (3, 4, 0, 1):                           # the back stands in the wall
                b, t = rows[j], rows[j + 1]
                m.panel(WHITE, b[i], b[(i + 1) % 5], Y + y0, Y + y1, (), t[i], t[(i + 1) % 5], axis=p)
    big_cross(m, C, Y + 34.5, 4.8)


def pier_cap(m, f):
    """A low wide metal cap that breaks the edge of the octagon over each pier and turns round both its corners."""
    back = TOP - CUT - 1.5
    ring = [f.at(*p) for p in ((back, TOP), (TOP - CUT, TOP), (TOP, TOP - CUT), (TOP, back), (back, back))]
    if m.full:
        moulding(m, WHITE, ring, Y + 22.85, Y + 23.0, .1)
        moulding(m, SEAM, ring, Y + 23.2, Y + 23.28, .36)
    moulding(m, WHITE, ring, Y + 23.0, Y + 23.2, .22)
    x, _, z = f.p(4.0, 0, 4.0)
    hip(m, offset(ring, .36), Y + 23.28, (x, Y + 23.95, z))


def foot_block(m, f):
    """The white block with a hipped cap that stands on the peak of a corner roof, at the foot of the pier."""
    n = Frame(f.at(3.68, 5.3), f.at(5.3, 3.68))
    n.block(m, WHITE, -.72, .72, Y + 10.15, Y + 11.4, -.2, .85)
    if m.full:
        n.block(m, WHITE, -.8, .8, Y + 11.2, Y + 11.4, -.2, .93)
        n.block(m, SEAM, -.92, .92, Y + 11.4, Y + 11.47, -.2, 1.05)
    x, z = n.at(0, .1)
    hip(m, [n.at(-.92, 1.05), n.at(.92, 1.05), n.at(.92, -.2), n.at(-.92, -.2)], Y + 11.47, (x, Y + 11.95, z))


def apse(m):
    """The altar: seven tall windows under a scalloped roof, a small drum and dome above."""
    f = side(EAST)
    c, step = f.at(0, 13.25), math.radians(25)
    start = -4.5 * step
    for k in range(9):
        a = start + k * step
        g = Frame(polar(c, 6.5, a + step), polar(c, 6.5, a))
        if k in (0, 8):
            bay(m, g, Y - .1, Y + 3.8, Y + 4.75, None)
            for r, mat, o in ((.62, WHITE, .06), (.47, GLASS, .09)):
                g.shape(m, mat, [(r * math.cos(math.pi * i / 8),
                                  Y + 3.3 + r * 1.1 * math.sin(math.pi * i / 8)) for i in range(16)], o)
        else:
            bay(m, g, Y - .1, Y + 3.8, Y + 4.75, (1.4, Y + .75, Y + 4.05))
            bars(m, g, 0, Y + .8, Y + 4.0, 1.4, -.1, 6, True)
        hood(m, g, SEAM, Y + 3.8, Y + 4.75, c, 3.65, Y + 6.65, a + step, a)
        p = Frame(polar(c, 6.68, a + step), polar(c, 6.68, a))
        p.wall(m, GRANITE, -p.length / 2, p.length / 2, LOW, Y)
        m.face(WHITE, [p.p(-p.length / 2, Y), p.p(p.length / 2, Y), g.p(g.length / 2, Y + .14), g.p(-g.length / 2, Y + .14)], UP)
        m.solid(g.at(-g.length / 2, -.4), g.at(g.length / 2, -.4), .5, LOW, Y + 5)
    ring(m, WHITE, c, [(3.85, Y + 6.4), (3.85, Y + 6.75), (3.6, Y + 6.85)], 24 if m.full else 9)
    drum(m, c, 3.6, 9, start, step, Y + 6.6, Y + 7.9, Y + 8.5, (.62, Y + 6.95, Y + 8.0), (SEAM, 3.15, Y + 8.8), n=6)
    dome(m, c, 3.2, Y + 8.77, 2.45, 36, 8, crowned(4), start - step, 5 / 6)


def doors(m, grade):
    """Three portals; each threshold at least a step above the ground outside."""
    for k, inner, outer, half in ((WEST, 22.62, 23.75, 3.6), (SOUTH, FRONT, 13.1, 3.15), (NORTH, FRONT, 13.1, 3.15)):
        f = side(k)
        floor = max(Y - 1.15, grade(*f.at(0, outer + (1 if k == WEST else 2))) + .16)
        icons = ((0, 6.55, .5), (-1.75, 5.55, .36), (1.75, 5.55, .36)) if k == WEST else ((0, 6.0, .48),)
        portal(m, f, Y, inner, outer, half, floor, LOW, icons)
        if k == WEST:
            terrace(m, grade, f, floor, LOW, inner, outer + .6, half + .9)
        else:
            stairs(m, grade, f, floor, inner, outer + 2.2, half + .9)
        m.solid(f.at(-half, inner - .4), f.at(half, inner - .4), .45, LOW, Y + 7)
        for s in (-1, 1):
            m.solid(f.at(s * (half + 1.35) / 2, inner), f.at(s * (half + 1.35) / 2, outer), (half - 1.35) / 2, LOW, Y + 7)


def hidden(m):
    """Leaves out what stands inside the walls: backs of mouldings, ends of domes and drums."""
    square = lambda r: turned(r, .01)
    bury(m, turned(5.3, 1.62), Y + 5, Y + 23.6)
    bury(m, square(HALF), LOW, Y + 6.6)
    bury(m, turned(3.9, 1.05, BELL), Y + 3, Y + 10.5)
    for k in range(4):
        f, w, far = side(k), BAY - .15, FRONT - .15
        bury(m, [f.at(-w, far), f.at(w, far), f.at(w, 3), f.at(-w, 3)], LOW, Y + 8.4)


def build(m, grade):
    crossing(m)
    for k in range(4):
        corner_walls(m, k, grade)
        corner_roof(m, k)
        conch(m, k)
    apse(m)
    tower(m)
    west(m)
    doors(m, grade)
    hidden(m)
    chapel(m, grade, CHAPEL)
    fence(m, grade)
    sink(m, grade)


SIGHTS = {'nevsky-cathedral': Sight('Собор Олександра Невського', 162119121, build,
                                      replaces=(162119121, 615780507), reach=52)}
