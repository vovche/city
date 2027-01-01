"""The long pink house on Troitska Square, counted on tri_051, t_007, t_010, t_012 and s_110.

It has five parts: a first bay on the cut corner, a sunk part of three round windows, a
projecting part with a balcony and the carriage arch, and a plain part of three windows. A guess:
the yard, the wall to Petropavlivska Street, the rear end of the passage and what the canopies cover.
"""
import math

from shapely.geometry import Polygon

from old_roofs import Roof, outward, wings
from pink_parts import (RED, RUST, Arch, Triple, balcony, band, corner, cornice, downpipe, eared, framed, grille, hood,
                        mould, pilaster, plinth, shifted, sill, teeth, triple, wall)
from rows_troitska import HOUSES, PINK, axes, clear_wall, frames
from town_kit import DOWN, GLASS, IRON, PALE, UP, WHITE

TAN, FOOT = 'plaster_worn__d8a888', 'plaster_worn__bd7f73'
DARK = 'wood_planks__392621'
BELT = [(-.6, -.52, .08), (-.15, .02, .1), (.01, .14, .2)]
LEDGE = [(-.12, .02, .12), (.01, .12, .19)]
ARCH = (-1.15, 2.95)                 # the carriage arch along the front
ROUND = 12                           # pieces of its vault


def low_window(s, y, w=1.0):
    return Arch(s, y + .95, w, 2.12, .17, GLASS, .24)


def dress(m, f, holes, panels=False):
    for h in holes:
        eared(m, f, h)
        sill(m, f, h, not panels)
        if panels:
            framed(m, f, h.s - h.w / 2 - .22, h.s + h.w / 2 + .22, h.y - .77, h.y - .3)


def round_row(m, f, mat, l, r, places, floor, eave, back):
    """Round windows of the main storey and flat-arched ones below; `back` fills the blind ones."""
    lower = [low_window(s, floor) for s in places]
    upper = [Arch(s, floor + 4.98, 1.0, 2.22, .5, GLASS, .26) for s in places]
    for i, mats in back.items():
        upper[i].back, upper[i].deep = mats, .15
        if len(back) == len(places):
            lower[i].back, lower[i].deep = mats, .15
    wall(m, f, mat, l, r, floor, floor + 4.4, lower)
    wall(m, f, mat, l, r, floor + 4.4, eave, upper)
    dress(m, f, lower, len(back) < len(places))
    for h in upper:
        hood(m, f, h)
        sill(m, f, h)


def first_bay(m, f, floor, eave):
    """The cut corner: a balcony door between two lights."""
    lower = [low_window(s, floor, .95) for s in (-.82, 1.02)]
    door = Triple(.1, floor + 4.78, 2.36, 2.62, .5, deep=.28)
    wall(m, f, PINK, -f.length / 2, f.length / 2, floor, floor + 4.4, lower)
    wall(m, f, PINK, -f.length / 2, f.length / 2, floor + 4.4, eave, [door])
    dress(m, f, lower, True)
    triple(m, f, door, RED, PINK)
    mould(m, f, -1.6, 1.95, eave - 1.0, [(0, .11, .08)])
    balcony(m, f, .1, floor + 4.75, 1.68, 1.1, 3, RUST)
    for s, half in ((-1.94, .34), (2.13, .17)):
        pilaster(m, f, s, half, floor, eave)


def projecting(m, f, floor, eave, foot):
    """The balcony bay and the bay of the carriage arch between three pilasters."""
    l, r = -7.2, 3.84
    g, half = shifted(f, .18), (ARCH[1] - ARCH[0]) / 2
    lower = [low_window(s, floor, .98) for s in (-5.0, -2.98)]
    arch = Arch((ARCH[0] + ARCH[1]) / 2, foot, half * 2, floor + 2.92 - foot, 1.12)
    door, window = Triple(-4.22, floor + 4.78, 2.7, 2.7, .56, deep=.28), Triple(.9, floor + 5.3, 2.84, 2.18, .56, deep=.28)
    wall(m, g, PINK, l, ARCH[0], floor, floor + 4.4, lower)
    wall(m, g, PINK, ARCH[1], r, foot, floor + 4.4)
    g.shape(m, PINK, arch.top(steps=ROUND) + [(ARCH[0], floor + 4.4), (ARCH[1], floor + 4.4)], 0)
    wall(m, g, PINK, l, r, floor + 4.4, eave - .22, [door, window])      # ends behind the cornice, under the roof
    dress(m, g, lower, True)
    triple(m, g, door, RED, 'plaster_worn__c97f7a')        # painted a deeper red here (t_010)
    triple(m, g, window)
    sill(m, g, window)
    if m.full:
        g.shape(m, WHITE, arch.top(.1, ROUND) + arch.top(steps=ROUND)[::-1], .035, .06)
    for a, b in ((-6.4, -2.1), (-1.3, 2.98)):
        mould(m, g, a, b, eave - 1.0, [(0, .11, .08)])
    balcony(m, g, -4.25, floor + 4.75, 2.0, 1.1, 4, RUST)
    for s, wide in ((-6.8, .4), (-1.7, .4), (3.4, .42)):
        pilaster(m, g, s, wide, floor, eave)
    return g


def plain_part(m, f, floor, eave):
    """Three windows a storey, the middle one opens on a balcony."""
    places, l, r = (5.75, 8.8, 11.85), 3.84, f.length / 2
    lower = [low_window(s, floor, 1.15) for s in places]
    upper = [Arch(s, floor + (4.78 if s == 8.8 else 5.28), 1.15, 2.6 if s == 8.8 else 2.1, .15, GLASS, .24) for s in places]
    wall(m, f, PINK, l, r, floor, floor + 4.4, lower)
    wall(m, f, PINK, l, r, floor + 4.4, eave, upper)
    dress(m, f, lower)
    for h in upper:
        eared(m, f, h)
        if h.s != 8.8:
            sill(m, f, h)
    balcony(m, f, 8.8, floor + 4.75, 2.05, 1.1, 4)
    pilaster(m, f, r - .42, .4, floor, eave)


def shop_porch(m, f, floor, grade):
    """Two vaulted canopies on thin posts over the cellar shop; the low stone kerbs stay clear of its doors."""
    for l, r in ((-6.3, -3.55), (-3.4, -1.95)):
        line = [(.2, .42), (.75, .4), (1.25, .28), (1.6, .06)]
        for (o0, y0), (o1, y1) in zip(line, line[1:]):
            for up, lift in ((UP, .06), (DOWN, -.05)):
                m.face('roof_seam__4c4743', [f.p(l, floor + y0 + lift, o0), f.p(r, floor + y0 + lift, o0),
                                             f.p(r, floor + y1 + lift, o1), f.p(l, floor + y1 + lift, o1)], up)
        for s in (l, r):
            for (o0, y0), (o1, y1) in zip(line, line[1:]):
                m.beam(IRON, f.p(s, floor + y0, o0), f.p(s, floor + y1, o1), .05)
            m.beam(IRON, f.p(s, grade(*f.at(s, 1.56)) - .2, 1.56), f.p(s, floor + .08, 1.56), .06)
        m.beam(IRON, f.p(l, floor + .06, 1.58), f.p(r, floor + .06, 1.58), .06)
    for l, r in ((-6.75, -5.9), (-3.62, -3.3)):
        low = min(grade(*f.at(s, o)) for s in (l, r) for o in (.5, 1.9))
        f.block(m, 'stone_rubble__9a9282', l, r, low - .3, low + .5, .25, 1.85)
        m.solid(f.at((l + r) / 2, .3), f.at((l + r) / 2, 1.8), (r - l) / 2, low - .3, low + .5)


def cellars(m, tip, f, g, foot, floor, grade, turns):
    """Barred windows on the left, the shop under the balcony, two windows and a door on the right."""
    def opening(w, s, wide, tall, back=GLASS, top=.24):
        ground = grade(*w.at(s, .1)) + .06
        return Arch(s, max(ground, floor - top - tall), wide, floor - top - max(ground, floor - top - tall), back=back, deep=.24)
    parts = ((tip, -2.3, 2.3, [opening(tip, s, .95, 1.2, top=.2) for s in (-.82, 1.02)]),
             (f, -15.24, -7.2, [opening(f, s, 1.0, 1.25, top=.2) for s in (-13.05, -10.7, -8.35)]),
             (g, -7.2, ARCH[0], [opening(g, -4.9, 2.1, 2.2, top=.2), opening(g, -2.65, 1.0, 2.4, DARK, .2)]),
             (f, 3.84, 15.24, [opening(f, 5.75, 1.25, 1.6, top=.55), opening(f, 8.8, 1.25, 1.6, top=.55),
                               opening(f, 12.0, 1.1, 2.35, DARK, .95)]))
    for w, l, r, holes in parts:
        base = shifted(w, .05)
        l, r = l - .05 * turns[0] if w is tip else l, r + .05 * turns[1] if w is tip else r
        plinth(m, base, FOOT, l, r, foot, floor, holes, grade)
        for h in holes if w is tip or l < -10 else ():
            grille(m, base, h)
    g.block(m, FOOT, ARCH[1] + .01, 3.84, foot, floor, -.18, .06)
    g.block(m, FOOT, -7.24, -7.0, foot, floor, -.18, .03)
    f.block(m, FOOT, -15.24 - .05 * turns[1], -15.0, foot, floor, -.05, .04)
    door = parts[3][3][2]
    m.face('roof_seam__4c4743', [f.p(11.2, floor - .55, .06), f.p(12.8, floor - .55, .06), f.p(12.8, floor - .8, 1.05),
                                 f.p(11.2, floor - .8, 1.05)], UP)
    f.block(m, 'roof_seam__4c4743', 11.2, 12.8, floor - .86, floor - .82, .04, 1.05)
    m.beam(IRON, f.p(11.25, floor - 1.4, .08), f.p(11.25, floor - .86, .95), .04)
    m.beam(IRON, f.p(12.75, floor - 1.4, .08), f.p(12.75, floor - .86, .95), .04)
    f.block(m, PALE, 11.3, 12.7, foot, door.y - .02, .0, .5)


def passage(m, front, rear, foot, floor, eave):
    """A vaulted lane from the arch to the yard, its iron gate stands open along the walls."""
    loops = []
    for f, a, b in ((front, *ARCH), (rear, -10.1, -6.8)):
        m.solid(f.a, f.at(a), .25, foot, eave)
        m.solid(f.at(b), f.b, .25, foot, eave)
        curve = Arch((a + b) / 2, foot, b - a, floor + 2.92 - foot, 1.12).top(steps=ROUND)
        loops.append([f.p(u, y) for u, y in [(b, foot)] + curve + [(a, foot)]])
    near, far = loops[0], loops[1][::-1]
    d = front.d
    for i in range(len(near) - 1):
        side = -1 if i == 0 else 1 if i == len(near) - 2 else 0
        m.face(PINK, [near[i], near[i + 1], far[i + 1], far[i]], (d[0] * side, -1 + abs(side), d[1] * side))
    for k, side in ((0, -1), (-1, 1)):
        a, b = near[k], far[k]
        m.solid((a[0], a[2]), (b[0], b[2]), .12, foot, floor + 1.8)
        at = lambda t, y: (a[0] + (b[0] - a[0]) * t + d[0] * side * .14, y, a[2] + (b[2] - a[2]) * t + d[1] * side * .14)
        for y in (foot + 1.5, floor + .7):
            m.beam(IRON, at(.06, y), at(.18, y), .05)
        for j in range(13) if m.full else (0, 12):
            t = .06 + .01 * j
            m.beam(IRON, at(t, foot + 1.0), at(t, floor + .85 + .25 * math.sin(j / 12 * math.pi)), .03 if 0 < j < 12 else .07)


def yard_wall(m, f, foot, floor, eave):
    """The rear wall round the end of the passage (a guess)."""
    a, b, h = -10.1, -6.8, f.length / 2
    places = [-4.4, -1.4, 1.6, 4.6, 7.6]
    curve = Arch((a + b) / 2, foot, b - a, floor + 2.92 - foot, 1.12).top(steps=ROUND)
    windows = lambda y, tall: [Arch(s, y, 1.1, tall, .15, GLASS, .22, WHITE, sill=True) for s in places]
    wall(m, f, PINK, -h, a, foot, floor + 4.4)
    wall(m, f, PINK, b, h, foot, floor + 4.4, windows(floor + 1.2, 1.9))
    f.shape(m, PINK, curve + [(a, floor + 4.4), (b, floor + 4.4)], 0)
    band(m, f, Arch((a + b) / 2, foot, b - a, floor + 2.92 - foot, 1.12), .02, .24, foot + .8, .06)
    wall(m, f, PINK, -h, h, floor + 4.4, eave - .15, windows(floor + 5.28, 2.1))      # the roof is low here


def side_wall(m, f, foot, floor, eave):
    """The wall to Petropavlivska Street: five windows in the manner of the front (a guess)."""
    h, places = f.length / 2, axes(f, 5)
    lower = [low_window(s, floor, 1.15) for s in places]
    upper = [Arch(s, floor + 5.28, 1.15, 2.1, .15, GLASS, .24) for s in places]
    wall(m, f, FOOT, -h, h, foot, floor)
    wall(m, f, PINK, -h, h, floor, floor + 4.4, lower)
    wall(m, f, PINK, -h, h, floor + 4.4, eave, upper)
    dress(m, f, lower + upper)
    pilaster(m, f, .42 - h, .4, floor, eave)


def long_house(m, ring, foot, floor, eave, top, grade):
    """The long house with the carriage arch."""
    tip, f, side, party, rear, end = frames(ring)
    for w in (tip, f, side, rear, end):
        clear_wall(m, w, floor, eave, w in (f, rear))
    first_bay(m, tip, floor, eave)
    round_row(m, f, PINK, -15.24, -7.2, (-13.05, -10.7, -8.35), floor, eave, {1: PINK})
    pilaster(m, f, -14.87, .36, floor, eave)
    g = projecting(m, f, floor, eave, foot)
    plain_part(m, f, floor, eave)
    h = end.length / 2
    round_row(m, end, TAN, -h, h, axes(end, 4), floor, eave, dict.fromkeys(range(4), 'plaster_worn__c08a68'))
    wall(m, end, FOOT, -h, h, foot, floor)
    side_wall(m, side, foot, floor, eave)
    yard_wall(m, rear, foot, floor, eave)
    cellars(m, tip, f, g, foot, floor, grade, (corner(end, tip), corner(tip, f)))
    shop_porch(m, g, floor, grade)
    passage(m, g, rear, foot, floor, eave)
    courses(m, (tip, f, side, party, rear, end), g, floor, eave)
    for s in (-14.38, -7.36, 4.0):
        downpipe(m, f, s, grade(*f.at(s, .3)), eave)
    f.block(m, 'metal_painted__c9c9c4', -12.05, -11.55, floor + .72, floor + 1.32, .04, .42)   # an air conditioner
    f.block(m, 'metal_painted__7c7f80', -11.98, -11.7, floor + .8, floor + 1.24, .3, .45)
    lower_top(m, party, eave)
    roof_things(m, ring, f, eave)


def courses(m, walls, g, floor, eave):
    """Cornice, belts, ledge and the hanging frieze of the sunk parts; they break forward with the wall."""
    tip, f, side, party, rear, end = walls
    half = lambda w: (w, -w.length / 2, w.length / 2)
    runs = [(*half(tip), (corner(end, tip), corner(tip, f))), (*half(end), (corner(rear, end), corner(end, tip))),
            (*half(side), (corner(f, side), corner(side, party))), (f, -15.24, -7.21, (corner(tip, f), 0)),
            (g, -7.2, 3.84, (0, 0)), (f, 3.85, 15.24, (0, corner(f, side)))]
    for w, l, r, turn in runs:
        cornice(m, w, l, r, eave, turn)
        mould(m, w, l, r, floor + 4.5, BELT, turn)
        for a, b in ((l, ARCH[0]), (ARCH[1], r)) if w is g else ((l, r),):
            mould(m, w, a, b, floor, LEDGE, turn)
    for l, r in ((-14.45, -7.3), (3.95, 14.35)):
        teeth(m, f, l, r, eave - 1.0)
    for w in (end, side):
        mould(m, *half(w), eave - 1.0, [(0, .11, .08)])
    mould(m, *half(rear), eave, [(-.45, -.17, .2)])


def lower_top(m, f, eave):
    """The party wall ends under the roof, which is cut a little shorter than the outline there."""
    on = lambda p: abs((p[0] - f.c[0]) * f.n[0] + (p[2] - f.c[1]) * f.n[1]) < .1 and math.dist(p[::2], f.c) < f.length / 2 + .1
    for mat, tris in m.groups.items():
        for i, tri in enumerate(tris):
            if mat != HOUSES[82674973]['roof'] and all(on(p) and p[1] < eave + .001 for p, _, _ in tri):
                tris[i] = tuple(((x, min(y, eave - .15), z), n, uv) for (x, y, z), n, uv in tri)


def roof_step(m, f, eave, s=3.5, grow=.16):
    """Left of the arch pillar the roof is steeper and ends in a pale verge over the lower roof (tri_051)."""
    mat, along = HOUSES[82674973]['roof'], lambda p: (p[0] - f.c[0]) * f.d[0] + (p[2] - f.c[1]) * f.d[1] - s
    lift = lambda p: (p[0], p[1] + grow * max(0, p[1] - eave + .18), p[2])
    for tri in m.groups.pop(mat):
        pts, normal = [v[0] for v in tri], tri[0][1]
        parts, cut = {1: [], -1: []}, []
        for p, q in zip(pts, pts[1:] + pts[:1]):
            u, v = along(p), along(q)
            parts[1 if u > 0 else -1].append(p)
            if u * v < 0:
                cut.append(tuple(a + (b - a) * u / (u - v) for a, b in zip(p, q)))
                for part in parts.values():
                    part.append(cut[-1])
        for part in (parts[1], [lift(p) for p in parts[-1]]):
            if len(part) > 2:
                m.face(mat, part, normal)
        if len(cut) == 2 and normal[1] > .5:
            m.face(PALE, [*cut, *map(lift, cut[::-1])], (f.d[0], 0, f.d[1]))
            m.beam(PALE, *map(lift, cut), .12, .07)


def roof_things(m, ring, f, eave):
    """Boards under the eaves, the step between the two roofs and four plastered chimneys."""
    roof, grow, slope = HOUSES[82674973], .16, math.tan(math.radians(HOUSES[82674973]['pitch']))
    edge = Roof(wings(Polygon(ring))[0], [(0, 0), (1, slope)], roof['overhang'] - .01).outline()
    m.lid(PALE, outward(edge), eave - .25, DOWN)
    roof_step(m, f, eave, grow=grow)
    for s, deep, wide in ((-10.6, 6.0, .55), (-4.6, 6.6, .6), (2.4, 6.6, .45), (8.0, 4.4, .85)):
        high = eave + slope * deep * (1 + grow * (s < 3.5)) + .95
        f.block(m, 'plaster_worn__b9b3a6', s - wide, s + wide, high - 2, high, -deep - .32, -deep + .32)
        f.block(m, PALE, s - wide - .09, s + wide + .09, high - .01, high + .13, -deep - .42, -deep + .42)
