"""The church of St George at Polski Filvarky with its belfry over the gate and the house in the yard.

From photographs of 2009-2026 taken from five sides; cameras, plan and heights were solved from five of them at
once (errors of a few pixels) and agree with the map within a metre. A white cross-shaped church on a blank
basement five metres high: gabled arms to the west, north and south with three arched windows each under blue
hoods and a round medallion (a round window in the west), low corner blocks, a half-round apse with two
windows and a blind one between them. Over the crossing an octagon of eight tall windows, round it four small
octagons with open arches in the four main sides. All five carry eight pointed gables, a blue tent, a white
lantern and a gilded onion; four round dormers sit on the great tent. The great cross ends 38 m above the ground.
White walls, bright blue roofs, hoods, string course and drainpipes. Since 2012 the onions are gilded and the
lanterns white; before they were blue.

guess: the west door with its porch and steps (trees hide the basement there on every photograph).
"""
import math

from george_cathedral_parts import (BLUE, C, DOOR, GLASS, IRON, NICHE, PANE, ROOF, SHADE, TURN, WHITE, at, band, disc,
                                    facing, half_column, hood, hoop, octagon, panes, slab, tent)
from george_cathedral_yard import belfry, house
from nevsky_parts import bar, polar
from sight_kit import Frame, Hole, Sight, flight

LOW, STRING, TOP = 43.6, 51.0, 58.55          # foot of the walls, blue string course, top of the walls
RIDGE, PITCH = 62.1, .68
ARM, SOUTH, WEST = 5.0, 10.3, 12.7            # the arms: half width, reach to the south and north, to the west
SIDE_U, SIDE_V = 9.1, 9.34                    # the corner blocks
APSE, ROUND = 8.9, 5.15                       # centre and radius of the apse
TOWER = (6.5, 6.6)
SILL, HEAD, WIDE = 52.0, 56.05, 1.05


def aedicule(m, f, s, blind=False, columns=(-1, 1)):
    """One window: hood on two half columns, a blue sill."""
    spring = HEAD - WIDE / 2 + .08
    hood(m, f, s, spring, .72, 1.05, .26, .28)
    for k in columns:
        half_column(m, f, s + k * 1.0, SILL - .1, spring - .24, .2)
    if not blind:
        panes(m, f, s, SILL, HEAD, WIDE, -.3)
        if m.full:
            f.block(m, BLUE, s - WIDE / 2 - .05, s + WIDE / 2 + .05, SILL - .09, SILL + .025, -.05, .08)


def cornice(m, f, s0, s1, foot=TOP - .25):
    """Stepped courses under the eaves with a row of small blocks."""
    f.block(m, WHITE, s0, s1, foot - .3, foot - .14, -.1, .34)
    if m.full:
        f.block(m, WHITE, s0, s1, foot - .5, foot - .3, -.1, .2)
        f.block(m, WHITE, s0, s1, foot - .95, foot - .83, -.1, .1)
        n = max(1, round((s1 - s0) / .62))
        for k in range(n):
            s = s0 + (s1 - s0) * (k + .5) / n
            f.block(m, WHITE, s - .19, s + .19, foot - .66, foot - .5, -.05, .13)


def basement(m, f, s0, s1, e0, e1, holes=(), outer=0, axis=None):
    """The blank basement, 12 cm thicker, with two rows of brick teeth under the blue string course.

    e0, e1: how far the courses go round the corner at either end; outer: the end (-1 or 1) where only the
    wall closes the corner; axis: the centre of a round wall."""
    o = .12
    a, b = s0 - max(e0, outer < 0) * o, s1 + max(e1, outer > 0) * o
    mid = (a + b) / 2
    m.panel(WHITE, f.at(a, o), f.at(b, o), LOW, STRING - .12,
            [Hole(h.s - mid, h.y, h.w, h.h, h.arch, h.back, h.deep) for h in holes], axis=axis)
    f.block(m, WHITE, s0 - e0 * .24, s1 + e1 * .24, STRING - .24, STRING - .06, -.1, .24)
    f.block(m, BLUE, s0 - e0 * .29, s1 + e1 * .29, STRING - .06, STRING + .03, -.1, .29)
    if m.full:
        n = max(1, round((s1 - s0) / .7))
        for k in range(n):
            s = s0 + (s1 - s0) * (k + .5) / n
            f.block(m, WHITE, s - .2, s + .2, STRING - .52, STRING - .4, o - .05, o + .07)
            if all(abs(s - h.s) > h.w / 2 + .15 for h in holes):
                f.block(m, WHITE, s - .12, s + .12, STRING - 1.25, STRING - .95, o - .05, o + .06)


def side(m, f, s0, s1, windows=(), e0=0, e1=0, level=True, door=(), outer=0):
    """A straight piece of the outer walls from the ground to the eaves."""
    mid = (s0 + s1) / 2
    f.wall(m, WHITE, s0, s1, STRING, TOP, 0,
           [Hole(s - mid, SILL, WIDE, HEAD - SILL, WIDE / 2, GLASS, .36) for s in windows])
    basement(m, f, s0, s1, e0, e1, door, outer)
    for i, s in enumerate(windows):
        aedicule(m, f, s, columns=(-1, 1) if i == 0 else (1,))
    if level:
        cornice(m, f, s0 - e0 * .34, s1 + e1 * .34)
    for a, b in ((s0, door[0].s - door[0].w / 2), (door[0].s + door[0].w / 2, s1)) if door else ((s0, s1),):
        m.solid(f.at(a, -.38), f.at(b, -.38), .5, LOW, TOP)


def front(m, az, reach):
    """The gable of an arm: three windows, a medallion, stepped mouldings under the slopes."""
    f = facing(az, reach)
    door = (Hole(0, floor_of_door(), 2.2, 3.3, 1.1, DOOR, .5),) if az == 180 else ()
    side(m, f, -ARM, ARM, (-2.1, 0, 2.1), 1, 1, False, door)
    f.shape(m, WHITE, [(-ARM, TOP), (ARM, TOP), (0, TOP + ARM * PITCH)], 0)
    for drop, thick, o in ((.02, .34, .4), (.34, .24, .24), (.95, .12, .1)) if m.full else ((.02, .5, .35),):
        rake(m, f, drop, thick, o)
    for k in range(16) if m.full else ():                    # small blocks in pairs along the slopes
        s = (k - 7.5) * .62
        y, tilt = TOP + (ARM - abs(s)) * PITCH - .58, math.copysign(.17 * PITCH, -s)
        f.shape(m, WHITE, [(s - .17, y - .16 - tilt), (s + .17, y - .16 + tilt), (s + .17, y + tilt), (s - .17, y - tilt)],
                .12, .15)
    y = 58.2
    hoop(m, f, 0, y, .62, .92, 0, .14, WHITE)
    disc(m, f, 0, y, .62, .03, GLASS if az == 180 else NICHE)
    if az != 180 and m.full:
        hoop(m, f, 0, y, .4, .5, .03, .1, WHITE)
    elif m.full:
        f.block(m, PANE, -.6, .6, y - .03, y + .03, .02, .08)
        f.block(m, PANE, -.03, .03, y - .6, y + .6, .02, .08)


def rake(m, f, drop, thick, o):
    """A course under both slopes of a gable."""
    peak, w = TOP + ARM * PITCH - drop, ARM + min(o, .34)
    for k in (-1, 1):
        a, b = (0, peak), (k * w, peak - w * PITCH)
        low = [(s, y - thick) for s, y in (a, b)]
        m.face(WHITE, [f.p(*a, o), f.p(*b, o), f.p(*low[1], o), f.p(*low[0], o)], f.out)
        m.face(WHITE, [f.p(*low[0], o), f.p(*low[1], o), f.p(*low[1], -.05), f.p(*low[0], -.05)],
               (-f.d[0] * k * PITCH, -1, -f.d[1] * k * PITCH))
        m.face(WHITE, [f.p(*b, o), f.p(*low[1], o), f.p(*low[1], -.3), f.p(*b, -.3)], (f.d[0] * k, 0, f.d[1] * k))


def straight_walls(m):
    for az, reach in ((90, SOUTH), (180, WEST), (270, SOUTH)):
        front(m, az, reach)
    for az in (0, 180):                                      # the short returns of the south and north arms
        for k in (-1, 1):
            side(m, facing(az, ARM), *sorted((k * SIDE_V, k * SOUTH)), outer=k)
    for az, k in ((90, -1), (270, 1)):                       # the long sides of the west arm
        side(m, facing(az, ARM), *sorted((k * SIDE_U, k * WEST)), (k * (SIDE_U + WEST) / 2,), outer=k)
    for az, reach, far in ((90, SIDE_V, SIDE_U), (270, SIDE_V, SIDE_U), (0, SIDE_U, SIDE_V), (180, SIDE_U, SIDE_V)):
        round_corner = az in (90, 270)
        for k in (-1, 1):
            side(m, facing(az, reach), *sorted((k * ARM, k * far)), (k * (ARM + far) / 2,),
                 round_corner * (k < 0), round_corner * (k > 0), outer=k)


def apse(m):
    """Half a circle, shaded smoothly; the facets of the two windows and of the blind one between are wider."""
    c = at(APSE, 0)
    side_of = lambda a, b: Frame(polar(c, ROUND, TURN + math.radians(b)), polar(c, ROUND, TURN + math.radians(a)))
    n = 18 if m.full else 9
    for k in range(n):
        f = side_of(180 * k / n - 90, 180 * (k + 1) / n - 90)
        h, e = f.length / 2, math.tan(math.pi / n / 2)
        basement(m, f, -h, h, e, e, axis=c)
        cornice(m, f, -h - .34 * e, h + .34 * e)
    cuts = (-90, -74.5, -59.5, -36.5, -24, -11.5, 11.5, 24, 36.5, 59.5, 74.5, 90)
    for a, b in zip(cuts, cuts[1:]):
        f = side_of(a, b)
        h, mid = f.length / 2, (a + b) / 2
        blind, window = mid == 0, abs(mid) == 48
        hole = [Hole(0, SILL, WIDE, HEAD - SILL, WIDE / 2, GLASS if window else NICHE, .36 if window else .14)]
        m.panel(WHITE, f.a, f.b, STRING, TOP, hole if window or blind and m.full else (), axis=c)
        if window or blind:
            hood(m, f, 0, HEAD - WIDE / 2, .72, 1.0, .22, .14)
            for k in (-1, 1) if m.full else ():              # a flat frame instead of columns
                f.block(m, WHITE, k * .85 - .12, k * .85 + .12, SILL - .3, HEAD - WIDE / 2 - .24, -.05, .1)
            if m.full:
                f.block(m, WHITE, -.97, .97, SILL - .3, SILL - .12, -.05, .13)
        if window:
            panes(m, f, 0, SILL, HEAD, WIDE, -.3)
        m.solid(f.at(-h, -.38), f.at(h, -.38), .5, LOW, TOP)
    wide, eave = ROUND + .45, RIDGE - (ROUND + .45) * PITCH
    n = 18 if m.full else 6
    for k in range(n):
        a, b = (polar(c, wide, TURN + math.pi * (q / n - .5)) for q in (k, k + 1))
        slab(m, ROOF, [(c[0], RIDGE, c[1]), (a[0], eave, a[1]), (b[0], eave, b[1])])
        if m.full and k:
            bar(m, ROOF, [(c[0], RIDGE + .02, c[1]), (a[0], eave + .02, a[1])], .06)


def roofs(m):
    """Three gabled arms, the straight part before the apse, and low slopes over the corner blocks."""
    p = lambda u, v, y: (*at(u, v)[:1], y, at(u, v)[1])
    for az, reach, half in ((90, SOUTH + .45, ARM + .45), (180, WEST + .45, ARM + .45), (270, SOUTH + .45, ARM + .45),
                            (0, APSE, ROUND + .45)):
        f = facing(az, 0)
        eave = RIDGE - half * PITCH
        for k in (-1, 1):
            slab(m, ROOF, [f.p(0, RIDGE, 0), f.p(0, RIDGE, reach), f.p(k * half, eave, reach), f.p(k * half, eave, 0)])
            for q in range(1, 9) if m.full else ():          # standing seams
                o = 3.6 + (reach - 3.7) * q / 8
                bar(m, ROOF, [f.p(0, RIDGE + .02, o), f.p(k * half, eave + .02, o)], .05)
    eave, rise, inner, steep = TOP - .1, 1.0, 3.4, .72
    u1, v1 = SIDE_U + .45, SIDE_V + .45
    u0, v0 = u1 - rise / steep, v1 - rise / steep
    for a in (-1, 1):
        for b in (-1, 1):
            slab(m, ROOF, [p(a * u1, b * v1, eave), p(a * u1, b * inner, eave), p(a * u0, b * inner, eave + rise),
                           p(a * u0, b * v0, eave + rise)])
            slab(m, ROOF, [p(a * u1, b * v1, eave), p(a * inner, b * v1, eave), p(a * inner, b * v0, eave + rise),
                           p(a * u0, b * v0, eave + rise)])
            m.lid(ROOF, [at(a * u, b * v) for u, v in ((inner, inner), (u0, inner), (u0, v0), (inner, v0))], eave + rise)


def dormers(m):
    """Round windows in short pipes on the four main sides of the great tent."""
    y, r = 73.75, .62
    for az in (0, 90, 180, 270):
        f = facing(az, 2.62)
        hoop(m, f, 0, y, r - .17, r, -.02, .06, WHITE)
        disc(m, f, 0, y, r - .15, 0, SHADE)
        n = 16 if m.full else 6
        turn = [(math.cos(2 * math.pi * k / n) * (r + .07), math.sin(2 * math.pi * k / n) * (r + .07)) for k in range(n + 1)]
        for (a, b), (c, d) in zip(turn, turn[1:]):
            m.face(ROOF, [f.p(a, y + b, .05), f.p(c, y + d, .05), f.p(c, y + d, -1.3), f.p(a, y + b, -1.3)],
                   (f.d[0] * (a + c), b + d, f.d[1] * (a + c)))
        hoop(m, f, 0, y, r, r + .07, 0, .05, ROOF)
        if m.full:
            f.block(m, WHITE, -r + .15, r - .15, y - .035, y + .035, .01, .04)
            f.block(m, WHITE, -.035, .035, y - r + .15, y + r - .15, .01, .04)


def tops(m):
    """The great octagon over the crossing and the four small ones over the corner blocks."""
    band(m, WHITE, C, 4.2, 59.4, 61.75, .18)
    band(m, WHITE, C, 4.2, 61.8, 62.25, .34)
    octagon(m, C, 4.2, 62.2, 68.6, (1.5, 62.85, 66.65, GLASS), (.98, 1.3, .2), (.27, 62.3, 67.35))
    for y0, y1, o in ((67.4, 67.55, .14), (67.95, 68.2, .2), (68.25, 68.6, .4)) if m.full else ((68.2, 68.6, .35),):
        band(m, WHITE, C, 4.2, y0, y1, o)
    tent(m, C, 4.2, 4.2, 68.62, 1.95, 76.8, .84, 1.03, 1.85, 2.75)
    dormers(m)
    for a in (-1, 1):
        for b in (-1, 1):
            c = at(a * TOWER[0], b * TOWER[1])
            band(m, WHITE, c, 1.97, 58.6, 60.0, .13)
            octagon(m, c, 1.97, 59.9, 65.05, (.68, 60.12, 63.05, SHADE), (.52, .8, .2), (.22, 60.05, 62.55), (1, 3, 5, 7))
            for y0, y1, o in ((63.75, 63.9, .1), (64.4, 64.55, .1), (64.75, 65.05, .24)) if m.full else ((64.75, 65.05, .2),):
                band(m, WHITE, c, 1.97, y0, y1, o)
            tent(m, c, 1.97, 1.45, 65.07, 1.45, 70.45, .68, .92, 1.45, 1.85)


def pipes(m, grade):
    """Blue drainpipes in the inner corners."""
    spots = [(a * SIDE_U, b * ARM, a, b) for a in (-1, 1) for b in (-1, 1)]
    spots += [(a * ARM, b * SIDE_V, a, b) for a in (-1, 1) for b in (-1, 1)]
    for u, v, a, b in spots if m.full else ():
        gap = .32 if u == SIDE_U else .24
        line = [(.62, 58.3), (.42, 57.6), (.2, 56.9), (.2, STRING + .25), (.5, STRING - .1), (.42, STRING - .6)]
        foot = grade(*at(u + a * .3, v + b * .3)) + .15
        points = [at(u + a * o, v + b * max(o, gap)) for o, _ in line + [(.42, 0)]]
        bar(m, BLUE, [(x, y, z) for (x, z), y in zip(points, [y for _, y in line] + [foot])], .13)


def floor_of_door():
    return 46.75


def porch(m, grade):
    """guess: a gabled canopy on two posts before the west door, a landing and a few steps."""
    f, y = facing(180, WEST), floor_of_door() - .02          # a threshold of 2 cm
    f.block(m, 'floor_stone_plinth__b9b4a8', -1.9, 1.9, LOW + 1, y, .1, 2.2)
    m.deck(1.9, (*f.at(0, .1), y), (*f.at(0, 2.2), y))
    low = grade(*f.at(0, 3.4))
    if y - low > .1:
        flight(m, 'floor_stone_plinth__b9b4a8', f.at(0, 2.2 + (y - low) * 2), f.at(0, 2.2), 1.9, low, y, .16, grade)
    f.wall(m, IRON, -.02, .02, y + .02, y + 2.2, -.34)
    for k in (-1, 1):
        f.block(m, WHITE, k * 1.65 - .16, k * 1.65 + .16, y - .2, y + 3.0, 1.75, 2.07)
        f.block(m, WHITE, k * 1.65 - .13, k * 1.65 + .13, y + 2.86, y + 3.1, .05, 2.1)
        slab(m, ROOF, [f.p(0, y + 4.15, .1), f.p(0, y + 4.15, 2.35),
                       f.p(k * 2.1, y + 2.95, 2.35), f.p(k * 2.1, y + 2.95, .1)], .08)
        m.solid(f.at(k * 1.65, 1.75), f.at(k * 1.65, 2.07), .16, LOW, y + 3)
    f.shape(m, WHITE, [(-1.8, y + 3.0), (1.8, y + 3.0), (0, y + 4.0)], 2.0, .12)
    m.solid(f.at(-1.1, -.38), f.at(1.1, -.38), .1, LOW, y + 3.3)


def build(m, grade):
    straight_walls(m)
    apse(m)
    roofs(m)
    tops(m)
    pipes(m, grade)
    porch(m, grade)
    belfry(m, grade)
    house(m, grade)


SIGHTS = {'george-cathedral': Sight("Собор Святого Георгія", 274499184, build,
                                    replaces=(274499184, 800787218, 274499193), reach=55)}
