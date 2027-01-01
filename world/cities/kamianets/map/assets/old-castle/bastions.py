"""Towers that are rooms: the New East with its well, the New West, the Day tower, the Water tower."""
import math

import plan as P
from castle_kit import (DARK, IRON, PLANKS, SHINGLE, SHINGLE_OLD, SLAB, STONE, STONE_DARK, TRIM, UP, WHITE, WOOD, Hole,
                        area2, lerp, unit)
from castle_parts import STRAIGHT, Opening, cone, polar, ring
from castle_walls import Wall, closed_wall, offset, spaced


OAK, OAK_PLANKS = 'wood_raw__8d7a62', 'wood_planks__94816a'      # dry timber under a roof


def outline(points):
    """The same ring with its outside on the left."""
    return list(points) if area2(points) > 0 else list(reversed(points))


def new_east(m):
    """No. 1, New East or Black: five leaning sides, two tiers of gun ports, a low shingle pyramid."""
    pts = outline(P.NEW_EAST)
    floor, eave, holes, gaps = P.GATE, 44.7, {}, []
    port = lambda s, y, w=1.15, h=0.95: Hole(s, y, w, h, 0.38, deep=1.0, trim=TRIM, ring=0.28)
    slit = lambda s, y, w, h: Hole(s, y, w, h, deep=0.9)
    for k, a in enumerate(pts):
        b = pts[(k + 1) % len(pts)]
        length = math.dist(a, b)
        n = ((b[1] - a[1]) / length, -(b[0] - a[0]) / length)
        if n[0] < -0.8:
            if length > 5.5:                               # the door to the courtyard
                holes[k] = [Hole(0, floor, 1.9, 2.3, 0.95, 'open', 1.6, trim=TRIM, ring=0.3)]
                gaps.append((k, 0, 1.9, floor + 2.3))
                door_leaf(m, a, b, floor)
        elif n[0] > 0.7:                                   # above the climb to the gate
            holes[k] = [slit(1.7, 43.3, 0.7, 1.0), port(-0.3, 39.2), port(1.7, 35.35)]
            plaque(m, a, b, -0.4, 42.35, 0.8, 0.65, TRIM)
        elif n[0] > 0:                                     # above the street
            holes[k] = [slit(0.4, 42.4, 0.55, 1.9), port(-0.4, 39.3), port(0.2, 33.85)]
            plaque(m, a, b, -1.9, 35.8, 0.5, 0.85, 'metal_painted__3f4a45')
        elif n[1] > 0.8:                                   # in the corner with the gate wall
            holes[k] = [port(-3.1, 40.4)]
        else:                                              # no photograph shows the north side whole
            holes[k] = [Hole(s, 36.4, 0.95, 0.8, 0.35, deep=1.0) for s in spaced(length, 5.2, 2.0)]
            holes[k] += [slit(s, 42.6, 0.6, 1.4) for s in spaced(length, 6.4, 2.4)]
    inside = closed_wall(m, pts, 1.6, P.DEEP, eave, holes, STONE, gaps, top=False, inner_y0=floor - 0.2,
                         inner_mat='stone_rubble__3f3b34')
    skirt = offset(pts, 0.55, closed=True)
    for k in range(len(pts)):
        j = (k + 1) % len(pts)
        m.panel(STONE, skirt[j], skirt[k], P.DEEP, 33.7, a1=pts[j], b1=pts[k])
    apex, over = (-742.4, 349.6), offset(pts, 0.7, closed=True)
    for k in range(len(pts)):
        j = (k + 1) % len(pts)
        a, b = over[k], over[j]
        out = (b[1] - a[1], 7, -(b[0] - a[0]))
        width, slope = math.dist(a, b), math.dist(lerp(a, b, 0.5), apex)
        m.face(SHINGLE_OLD, [(a[0], eave, a[1]), (b[0], eave, b[1]), (apex[0], eave + 5.7, apex[1])], out,
               [(0, 0), (width, 0), (width / 2, -slope)])
        if m.full:
            m.face(WOOD, [(a[0], eave - 0.05, a[1]), (b[0], eave - 0.05, b[1]), (apex[0], eave + 5.55, apex[1])],
                   (0, -1, 0))
    if not m.full:
        return
    m.beam(IRON, (apex[0], eave + 5.5, apex[1]), (apex[0], eave + 6.9, apex[1]), 0.07)
    well(m, (-742.0, 350.2), floor)
    # Its south side stands on the slope: the ground there is lower than the floor.
    m.deck(3.0, (-741, 350.9, floor + 0.02), (-734.4, 347.4, floor + 0.02))
    m.deck(1.7, (-748.5, 352.9, floor + 0.02), (-739.5, 354.9, floor + 0.02))


def plaque(m, a, b, s, y, w, h, mat):
    """A tablet on the side a-b, `s` metres right of its middle for who looks at it."""
    length = math.dist(a, b)
    m.box(mat, lerp(b, a, 0.5 + s / length), unit((b[0] - a[0], b[1] - a[1])), w / 2, 0.07, y, y + h, bottom=True)


def door_leaf(m, a, b, floor):
    """The iron leaf of the court door stands half open into the dark room."""
    d = unit((a[0] - b[0], a[1] - b[1]))
    inward = (d[1], -d[0])
    hinge = lerp(b, a, 0.5 - 0.93 / math.dist(a, b))
    turn = unit((d[0] + 1.2 * inward[0], d[1] + 1.2 * inward[1]))
    at = lambda u: (hinge[0] + inward[0] * 0.35 + turn[0] * u, hinge[1] + inward[1] * 0.35 + turn[1] * u)
    m.box(IRON, at(0.46), turn, 0.46, 0.03, floor + 0.03, floor + 1.95)


def well(m, c, floor):
    """The well of 1544 and the wheel in which people walked to lift the water: 4.5 m across."""
    d, w = (0.88, 0.47), (-0.47, 0.88)
    at = lambda u, v, h: (c[0] + d[0] * u + w[0] * v, floor + h, c[1] + d[1] * u + w[1] * v)
    m.box(OAK_PLANKS, (at(-1.6, 0, 0)[0], at(-1.6, 0, 0)[2]), d, 1.2, 1.2, floor, floor + 0.95, top=DARK)
    m.solid((at(-2.8, 0, 0)[0], at(-2.8, 0, 0)[2]), (at(-0.4, 0, 0)[0], at(-0.4, 0, 0)[2]), 1.2, floor, floor + 0.95)
    hub = 2.45
    for u in (0.9, 1.9):
        for k in range(20):
            a, b = 2 * math.pi * k / 20, 2 * math.pi * (k + 1) / 20
            m.beam(OAK, at(u, 2.25 * math.cos(a), hub + 2.25 * math.sin(a)),
                   at(u, 2.25 * math.cos(b), hub + 2.25 * math.sin(b)), 0.08, 0.24)
        for k in range(4):
            a = math.pi * k / 4 + 0.3
            m.beam(OAK, at(u, -2.2 * math.cos(a), hub - 2.2 * math.sin(a)),
                   at(u, 2.2 * math.cos(a), hub + 2.2 * math.sin(a)), 0.1, 0.14)
    for k in range(40):
        a = 2 * math.pi * k / 40
        m.beam(OAK_PLANKS, at(0.9, 2.2 * math.cos(a), hub + 2.2 * math.sin(a)),
               at(1.9, 2.2 * math.cos(a), hub + 2.2 * math.sin(a)), 0.28, 0.05)
    m.beam(OAK, at(-3.0, 0, hub), at(2.5, 0, hub), 0.42)
    for u in (-3.0, 2.5):
        for v in (-1.3, 1.3):
            m.beam(OAK, at(u, v, 0), at(u, 0, hub + 0.1), 0.2)
    m.beam(IRON, at(-1.6, 0, 0.6), at(-1.6, 0, hub), 0.05)
    m.solid((at(0.9, -2.2, 0)[0], at(0.9, -2.2, 0)[2]), (at(0.9, 2.2, 0)[0], at(0.9, 2.2, 0)[2]), 0.9, floor, floor + 4)


WEST_CENTRE, WEST_R = (-906.5, 307.3), 10.6


def new_west(m):
    """No. 7, New West: a horseshoe of three metres of stone under a wide low cone, rebuilt lately."""
    n = 20 if m.full else 9
    path = [polar(WEST_CENTRE, WEST_R - 1.25, math.radians(54 + 277 * k / n)) for k in range(n + 1)]
    path = [(-897.6, 316.4)] + path[1:-1] + [(-896.4, 303.6)]
    guns = {round(n * t) for t in (0.2, 0.4, 0.6, 0.8)}

    def outer(k, length):
        out = [Hole(0, 46.0, 0.4, 0.75, deep=0.8)] if length > 1.2 else []
        if k in guns:
            out.append(Hole(0, 43.0, 1.5, 1.2, 0.6, 'open', 2.5))
        elif k % 3 == 0 and length > 1.4:
            out.append(Hole(0, 36.6, 0.9, 1.0, 0.45, deep=1.0))
        elif k % 3 == 1 and length > 1.4:
            out.append(Hole(0, 40.0, 0.5, 0.7, deep=0.8))
        return out

    def inner(k, length):
        return [Hole(0, 43.0, 1.5, 1.2, 0.6, 'open', 0.02)] if k in guns else []
    Wall(path, 2.5, P.DEEP, 47.2, STONE, foot=1.1, foot_y=36.0, coping=None, inner_y0=P.YARD - 0.2).build(
        m, outer, inner)
    cone(m, SHINGLE, WEST_CENTRE, 11.5, 47.2, 6.0, 28 if m.full else 12, STRAIGHT, soffit=8)
    m.beam(IRON, (WEST_CENTRE[0], 53, WEST_CENTRE[1]), (WEST_CENTRE[0], 55.6, WEST_CENTRE[1]), 0.12)
    if m.full:
        for k in range(12):                                # rafters over the hall
            a = 2 * math.pi * k / 12
            p = polar(WEST_CENTRE, 8.4, a)
            m.beam(WOOD, (p[0], 48.2, p[1]), (WEST_CENTRE[0], 52.6, WEST_CENTRE[1]), 0.22)
        m.beam(WOOD, (WEST_CENTRE[0], P.YARD, WEST_CENTRE[1]), (WEST_CENTRE[0], 52.6, WEST_CENTRE[1]), 0.4)


def day(m):
    """No. 8, Day tower: high roofless walls with a ragged crest; its ground floor is the way west."""
    pts = outline(P.DAY)
    thick, top, holes, gaps = 2.3, 54.4, {}, []
    floor = P.YARD
    for k, a in enumerate(pts):
        b = pts[(k + 1) % len(pts)]
        length = math.dist(a, b)
        n = ((b[1] - a[1]) / length, -(b[0] - a[0]) / length)
        if length > 14:                                    # south-east side, to the courtyard
            holes[k] = [Hole(2.6, floor, 2.2, 3.0, 1.1, 'open', thick, trim=TRIM),
                        Hole(-4.4, floor, 1.1, 2.1, 0.45, back=PLANKS, trim=TRIM),
                        Hole(-3.2, 47.4, 2.0, 2.6, 1.0, deep=1.6), Hole(4.0, 49.4, 0.9, 1.4, 0.3, 'open', thick)]
            gaps.append((k, 2.6, 2.2, floor + 3.0))
            court = (a, b, holes[k])
        elif n[0] < -0.8:                                  # to the New West tower
            holes[k] = [Hole(-0.6, floor, 2.0, 2.7, 0.9, 'open', thick)]
            gaps.append((k, -0.6, 2.0, floor + 2.7))
        elif n[1] < 0 and length > 8:                      # to the paved battery
            holes[k] = [Hole(1.0, P.BATTERY, 1.6, 2.2, 0.8, deep=1.4), Hole(-3.0, 51.4, 0.6, 0.8)]
        elif length > 6:
            holes[k] = [Hole(-1.0, 45.0, 0.6, 0.8), Hole(1.6, 49.0, 0.7, 1.1, 0.3, 'open', thick)]
    inside = closed_wall(m, pts, thick, P.DEEP, top, holes, STONE, gaps, top=False, inner_y0=floor - 0.2)
    if m.full:                                             # whitewash of the lower storey
        a, b, own = court
        length = math.dist(a, b)
        d = ((b[0] - a[0]) / length, (b[1] - a[1]) / length)
        n = (d[1] * 0.04, -d[0] * 0.04)
        shift = lambda p, by: (p[0] + n[0] + d[0] * by, p[1] + n[1] + d[1] * by)
        low = [Hole(h.s, h.y, h.w + 0.38, h.h + 0.2, h.arch + 0.05, 'open', 0.03) for h in own if h.y < 44]
        m.panel(WHITE, shift(b, 0), shift(a, 0), floor - 0.3, 45.9, low)
    # Ragged crest.
    middle, path, tops = [lerp(p, q, 0.5) for p, q in zip(pts, inside)], [], []
    for k, a in enumerate(middle):
        b = middle[(k + 1) % len(middle)]
        parts = max(2, round(math.dist(a, b) / (1.5 if m.full else 4)))
        for i in range(parts):
            path.append(lerp(a, b, i / parts))
            step = len(path)
            tops.append(55.6 + 0.3 * math.sin(step * 1.9) + 0.5 * math.sin(step * 0.45 + 1) + 0.18 * math.sin(step * 5.1))
    Wall(path + path[:1], thick * 0.94, top - 0.05, tops + tops[:1], STONE_DARK, coping=None).build(
        m, ends=(False, False), solid=False)
    for (p, h), (q, i) in zip(zip(path, tops), zip(path[1:] + path[:1], tops[1:] + tops[:1])):
        n = unit((q[1] - p[1], 0, p[0] - q[0]))
        o = thick * 0.47
        m.face(STONE_DARK, [(p[0] + n[0] * o, h, p[1] + n[2] * o), (q[0] + n[0] * o, i, q[1] + n[2] * o),
                            (q[0] - n[0] * o, i, q[1] - n[2] * o), (p[0] - n[0] * o, h, p[1] - n[2] * o)], UP)


def water(m):
    """No. 5, Water tower at the river: an open ten-sided ruin with its curtain up the slope."""
    c, n = P.WATER, 10
    turn = math.radians(18)
    openings = [Opening(az, 17.6, 0.8, 1.0, 0.0, deep=0.9) for az in (-90, -36, 36, 108)]
    openings += [Opening(az, 21.4, 0.95, 1.25, 0.3, deep=0.9) for az in (-90, -54, 0, 54, 126, 198)]
    ring(m, STONE_DARK, c, [(6.2, 5.0), (5.6, 13.0), (5.45, 24.4)], n, openings, turn, smooth=False)
    outer = [polar(c, 5.45, turn - 2 * math.pi * k / n) for k in range(n)]
    tops = [24.4 + 0.7 * math.sin(k * 2.2) + 0.5 for k in range(n)]
    centre = [polar(c, 4.75, turn - 2 * math.pi * k / n) for k in range(n)][::-1]
    Wall(centre + centre[:1], 1.4, 24.3, tops + tops[:1], STONE_DARK, coping=SLAB).build(m, ends=(False, False), solid=False)
    m.lid('stone_rubble__6e7a4c', outer, 23.9)
    m.round_solid(c, 5.6, 5, 25)
    Wall(P.WATER_WALL, 1.3, 6.0, [36.0, 25.5, 24.5], STONE_DARK).build(m, lambda k, length: [
        Hole(s, 20.4 if k else 23.0, 0.5, 0.7) for s in spaced(length, 3.2, 1.5)])
