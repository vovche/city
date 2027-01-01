"""The twelve towers of the Old Castle, each after its own photographs, and the two small ones."""
import math

import plan as P
from castle_kit import (BRICK, DOWN, SHINGLE, SHINGLE_DARK, STONE, STONE_DARK, STONE_PALE, TRIM, UP, WHITE,
                        WOOD, Hole, lerp)
from castle_parts import STRAIGHT, Opening, band, brick_crown, cone, polar, ring, vane
from castle_walls import door


def lanckoron(m):
    """No. 2, the tallest: round shaft, brick crown on corbels, swept cone, banner of 1505."""
    c, n = P.LANCKORON, 24 if m.full else 12
    ring(m, STONE_PALE, c, [(4.95, P.DEEP), (4.75, 41.5), (4.45, 54.4)], n, [
        Opening(-35, 44.2, 0.55, 0.75), Opening(-100, 44.6, 0.55, 0.75), Opening(-52, 49.6, 0.8, 1.1, trim=TRIM),
        Opening(-10, 47.2, 0.5, 0.7), Opening(-68, 52.2, 0.85, 1.2, trim=TRIM, sill=True), Opening(-125, 51.0, 0.6, 0.8),
        Opening(20, 52.0, 0.8, 1.1, trim=TRIM), Opening(95, 50.6, 0.95, 1.5, trim=TRIM, sill=True),
        Opening(150, 52.0, 0.7, 1.0, trim=TRIM)])
    for y, r in ((46.6, 4.65), (51.4, 4.52)):
        band(m, STONE_PALE, c, r, y, n)
    brick_crown(m, c, 4.45, 5.2, 54.4, 58.7, n)
    cone(m, SHINGLE, c, 5.95, 58.7, 15.4, n, soffit=5.2)
    vane(m, c, 74.2, 0.35)
    m.round_solid(c, 4.7, P.DEEP, 74)
    # Stone porch towards the courtyard, between the two barracks: two storeys under a gable.
    d, w = (-0.543, 0.84), (0.84, 0.543)
    at = lambda u, v: (c[0] + d[0] * u + w[0] * v, c[1] + d[1] * u + w[1] * v)
    floor = P.yard(c[0])
    front = [door(0.2, floor, 1.25, 2.2, 0.55), Hole(-1.3, floor + 3.7, 0.7, 1.0, trim=TRIM),
             Hole(1.3, floor + 3.7, 0.7, 1.0, trim=TRIM)]
    near, far = (at(3.4, -2.7), at(3.4, 2.7)), (at(10.6, -2.7), at(10.6, 2.7))
    m.panel(STONE_PALE, far[0], far[1], P.DEEP, 47.4, front)
    m.panel(STONE_PALE, far[1], near[1], P.DEEP, 47.4)
    m.panel(STONE_PALE, near[0], far[0], P.DEEP, 47.4)
    gable(m, STONE_PALE, SHINGLE, far[0], far[1], near[0], near[1], 47.4, 2.6)
    m.solid(at(3.4, 0), at(10.6, 0), 2.7, P.DEEP, 49)


def gable(m, wall, roof, a, b, c, d, y, rise, over=0.45):
    """Saddle roof: a-b is the front eave line of the gable, c-d the back one."""
    top, back = lerp(a, b, 0.5), lerp(c, d, 0.5)
    m.face(wall, [(a[0], y, a[1]), (b[0], y, b[1]), (top[0], y + rise, top[1])], (a[0] - c[0], 0, a[1] - c[1]))
    m.face(wall, [(c[0], y, c[1]), (d[0], y, d[1]), (back[0], y + rise, back[1])], (c[0] - a[0], 0, c[1] - a[1]))
    ahead = [(a[k] - c[k]) / math.dist(a, c) * over for k in (0, 1)]
    for p, q in ((a, c), (b, d)):
        side = [(p[k] - top[k]) / math.dist(p, top) for k in (0, 1)]
        drop = rise / math.dist(p, top) * over
        low = [(p[0] + side[0] * over + ahead[0], y - drop + 0.12, p[1] + side[1] * over + ahead[1]),
               (q[0] + side[0] * over, y - drop + 0.12, q[1] + side[1] * over)]
        high = [(back[0], y + rise + 0.12, back[1]), (top[0] + ahead[0], y + rise + 0.12, top[1] + ahead[1])]
        m.face(roof, [low[0], low[1], high[0], high[1]], (side[0], 1, side[1]))
        if m.full:
            m.face(WOOD, [(x, h - 0.12, z) for x, h, z in (low[0], low[1], high[0], high[1])], (0, -1, 0))
            m.face(WOOD, [low[0], high[1], *((x, h - 0.12, z) for x, h, z in (high[1], low[0]))], (ahead[0], 0, ahead[1]))


def rozhanka(m):
    """No. 4: like No. 2 at first sight, but stouter, with a wider crown and a lower cone."""
    c, n = P.ROZHANKA, 26 if m.full else 12
    key = dict(trim=WHITE)
    ring(m, STONE_PALE, c, [(5.6, P.DEEP), (5.3, 40.0), (4.95, 54.6)], n, [
        Opening(-60, 45.0, 0.5, 0.8), Opening(-95, 48.2, 0.6, 0.9, **key), Opening(-30, 50.6, 0.75, 1.1, trim=TRIM),
        Opening(-75, 52.0, 0.7, 1.0, trim=TRIM), Opening(-140, 51.6, 0.45, 0.9, 0.2, **key),
        Opening(165, 51.6, 0.45, 0.9, 0.2, **key), Opening(185, P.BATTERY, 1.0, 2.0, 0.5, back=WOOD, deep=0.4),
        Opening(80, 50.8, 0.8, 1.2, trim=TRIM), Opening(20, 47.0, 0.6, 0.8)])
    band(m, STONE_PALE, c, 5.05, 50.0, n)
    brick_crown(m, c, 4.95, 5.7, 54.6, 58.9, n)
    cone(m, SHINGLE, c, 6.5, 58.9, 14.6, n, soffit=5.7)
    vane(m, c, 73.6, 0.35)
    m.round_solid(c, 5.1, P.DEEP, 73)


def tenchyn(m):
    """No. 10: the slender one of the south wall, brick crown and a foot on the rock."""
    c, n = P.TENCHYN, 20 if m.full else 10
    ring(m, STONE, c, [(5.6, P.DEEP), (4.4, 36.4), (3.75, 38.2), (3.5, 53.0)], n, [
        Opening(100, 47.6, 0.5, 0.7), Opening(65, 50.4, 0.6, 0.9, trim=TRIM), Opening(130, 44.0, 0.45, 0.6),
        Opening(-80, P.yard(c[0]), 1.0, 2.0, 0.55, back=WOOD, deep=0.3, trim=TRIM, pointed=True),
        Opening(-70, 50.6, 0.7, 1.0, trim=TRIM), Opening(-120, 50.4, 0.55, 0.8)])
    for y in (43.0, 49.2):
        band(m, STONE, c, 3.62, y, n)
    brick_crown(m, c, 3.5, 4.05, 53.0, 57.1, n)
    cone(m, SHINGLE, c, 4.75, 57.1, 10.2, n, soffit=4.05)
    vane(m, c, 67.4, 0.35, 2.3)
    m.round_solid(c, 3.7, P.DEEP, 67)


def laska(m):
    """No. 9: broad and plastered white, the plaster off in patches, under a low cap of shingle."""
    c, n = P.LASKA, 28 if m.full else 14
    south = [Opening(60, 52.4, 0.65, 0.65), Opening(110, 53.4, 0.65, 0.65), Opening(150, 52.0, 0.65, 0.65),
             Opening(95, 46.5, 0.6, 0.8), Opening(135, 43.0, 0.55, 0.7)]
    ring(m, STONE, c, [(7.5, P.DEEP), (6.95, 36.5)], n)
    ring(m, WHITE, c, [(6.95, 36.5), (6.55, 55.4)], n, south + [
        Opening(-40, P.yard(c[0]), 1.3, 2.5, 0.65, back=WOOD, deep=0.45, trim=TRIM),
        Opening(-52, 46.4, 0.9, 1.3, trim=TRIM, sill=True), Opening(-15, 47.4, 0.8, 1.1, trim=TRIM, sill=True),
        Opening(-90, 51.8, 0.7, 0.8), Opening(0, 52.4, 0.7, 0.8), Opening(-40, 52.6, 0.7, 0.8)])
    ring(m, WHITE, c, [(6.55, 55.4), (6.55, 57.0)], n, [Opening(20 * k, 55.8, 0.5, 0.5) for k in range(18)])
    if m.full:
        patches(m, c, 6.62, [(75, 49.2, 9, 1.6, STONE), (118, 50.6, 7, 1.1, BRICK), (100, 41.2, 12, 1.4, STONE),
                             (48, 44.4, 7, 1.3, STONE), (84, 54.6, 13, 1.7, BRICK), (150, 55.2, 9, 1.0, STONE), (20, 55.4, 8, 1.1, BRICK), (142, 46.6, 6, 0.9, BRICK), (-65, 49.6, 7, 0.9, BRICK)])
        band(m, WHITE, c, 6.78, 46.0, n, 0.18)
    cone(m, SHINGLE_DARK, c, 7.75, 57.0, 4.6, n, ((1, 0), (0.55, 0.42), (0.02, 1.0)), soffit=6.55)
    m.round_solid(c, 6.6, P.DEEP, 60)


def patches(m, c, r, spots):
    """Bare masonry where the plaster fell off: ragged shapes laid on the wall."""
    for az, y, wide, high, mat in spots:
        rim = []
        for k in range(11):
            a = 2 * math.pi * k / 11
            grow = 0.78 + 0.22 * math.sin(k * 2.4 + az)
            rim.append((math.radians(az + wide * grow * math.cos(a)), y + high * grow * math.sin(a)))
        point = lambda a, h: (*polar(c, r + 0.3 * (57 - h) / 20, a), h)
        middle = point(math.radians(az), y)
        for (a0, h0), (a1, h1) in zip(rim, rim[1:] + rim[:1]):
            pts = [(p[0], p[2], p[1]) for p in (middle, point(a0, h0), point(a1, h1))]
            m.face(mat, pts, (math.cos(math.radians(az)), 0, math.sin(math.radians(az))))


def kovpak(m):
    """No. 11, "the Cap": no crown, a string course and a many-sided cap."""
    c, n = P.KOVPAK, 20 if m.full else 10
    openings = [Opening(-90, P.yard(c[0]), 1.0, 2.0, 0.5, back=WOOD, deep=0.35, trim=TRIM),
                Opening(-90, 47.8, 0.9, 1.9, 0.45), Opening(-90, 52.0, 0.75, 0.9, 0.35)]
    openings += [Opening(az, 52.2, 0.6, 0.8, 0.3) for az in (-50, -10, 30, 70, 110, 150, 190, 230)]
    openings += [Opening(90, 48.0, 0.45, 0.7), Opening(50, 45.4, 0.45, 0.6), Opening(130, 44.6, 0.45, 0.6)]
    ring(m, STONE_PALE, c, [(5.4, P.DEEP), (4.15, 38.5), (3.8, 54.4)], n, openings)
    band(m, STONE_PALE, c, 3.86, 51.3, n)
    if m.full:                                             # coat of arms on the south side
        a = math.radians(90)
        x, z = polar(c, 4.0, a)
        m.box(TRIM, (x, z), (1, 0), 0.45, 0.1, 49.2, 50.4)
    cone(m, SHINGLE_DARK, c, 4.65, 54.4, 3.9, 10, STRAIGHT, soffit=3.8)
    m.round_solid(c, 4.0, P.DEEP, 57)


def papal(m):
    """No. 12, Papal or Karmaliuk's: a square keep that turns eight-sided and then round."""
    c, n = P.PAPAL, 26 if m.full else 14
    tilt = math.radians(4)
    corner = lambda r, k: polar(c, r * math.sqrt(2), tilt + math.pi / 4 - math.pi / 2 * k)
    foot, body = [corner(6.6, k) for k in range(4)], [corner(5.0, k) for k in range(4)]
    floor = P.yard(c[0], c[1])
    for k in range(4):
        j, holes = (k + 1) % 4, []
        if k == 0:                                         # east, over the gate yard
            holes = [Hole(-1.6, 47.6, 0.5, 0.9, 0.25, trim=TRIM), Hole(0.9, 49.6, 0.9, 1.2, trim=TRIM, sill=True)]
        elif k == 1:                                       # north, the courtyard
            holes = [Hole(1.4, floor, 1.3, 2.3, 0.6, back='open', deep=1.6),
                     Hole(0.0, 46.0, 1.0, 1.5, trim=BRICK), Hole(-1.7, 44.0, 0.45, 0.5)]
        elif k == 3:
            holes = [Hole(-1.5, 45.4, 0.45, 0.9, 0.2), Hole(1.7, 48.6, 0.5, 0.8), Hole(0.2, 41.4, 0.45, 0.7)]
        m.panel(STONE_DARK, foot[k], foot[j], P.DEEP, 36.5, a1=body[k], b1=body[j])
        m.panel(STONE_DARK, body[k], body[j], 36.5, 51.6, holes, edge=STONE_DARK)
        # Broken shoulders: the corners lean back to the round storeys.
        tip = [polar(c, 4.75, tilt + math.pi / 4 - math.pi / 2 * q + s * 0.45) for q, s in ((k, -1), (j, 1))]
        ragged = 52.4 + (0.9 if k % 2 else 0.0)
        m.face(STONE_DARK, [(body[k][0], 51.6, body[k][1]), (body[j][0], 51.6, body[j][1]),
                            (tip[1][0], ragged, tip[1][1]), (tip[0][0], ragged, tip[0][1])],
               (math.cos(tilt - math.pi / 2 * k), 0.4, math.sin(tilt - math.pi / 2 * k)))
        near = polar(c, 4.75, tilt + math.pi / 4 - math.pi / 2 * k + 0.45)
        m.face(STONE_DARK, [(body[k][0], 51.6, body[k][1]), (tip[0][0], ragged, tip[0][1]), (near[0], 53.6, near[1])], UP)
        m.face(STONE_DARK, [(body[k][0], 51.6, body[k][1]), (near[0], 53.6, near[1]),
                            (near[0], 52.4 + (0.9 if (k - 1) % 2 else 0.0), near[1])], UP)
    ring(m, STONE, c, [(4.8, 51.2), (4.7, 59.0)], n, [
        Opening(-90, 53.4, 0.9, 1.3, trim=TRIM), Opening(-20, 55.8, 0.7, 1.0, 0.3), Opening(60, 55.4, 0.6, 0.9, 0.25),
        Opening(20, 52.8, 0.5, 0.7), Opening(150, 55.6, 0.7, 1.0, 0.3), Opening(110, 53.0, 0.5, 0.8), Opening(-140, 56.0, 0.7, 1.0, 0.3)])
    if m.full:
        band(m, STONE_DARK, c, 4.72, 58.6, n, 0.3, 0.16)
        for k in range(24):                                # Gothic cornice: small brackets
            x, z = polar(c, 4.82, 2 * math.pi * k / 24)
            m.beam(STONE_DARK, (x, 58.1, z), (x, 58.6, z), 0.22)
        east = polar(c, 5.06, tilt)                        # arms of Julius II
        m.box(TRIM, east, (-math.sin(tilt), math.cos(tilt)), 0.55, 0.07, 46.0, 47.4)
    cone(m, SHINGLE_DARK, c, 5.45, 59.0, 4.9, 12, STRAIGHT, soffit=4.7)
    papal_room(m, c, tilt, floor)


def papal_room(m, c, tilt, floor):
    """Ground floor: the cell where Karmaliuk was held, now a pottery workshop."""
    inner = [polar(c, 3.4 * math.sqrt(2), tilt + math.pi / 4 - math.pi / 2 * k) for k in range(4)]
    outer = [polar(c, 5.0 * math.sqrt(2), tilt + math.pi / 4 - math.pi / 2 * k) for k in range(4)]
    if m.full:
        for k in range(4):
            a, b = inner[(k + 1) % 4], inner[k]
            m.panel(STONE_DARK, a, b, floor - 0.2, floor + 3.6, [Hole(-1.4, floor, 1.3, 2.3, 0.6, 'open', 0.02)] if k == 1 else ())
        m.lid(STONE_DARK, inner, floor + 3.6, DOWN)
        x, z = c[0] + 1.6, c[1] + 1.4
        m.box(WOOD, (x, z), (1, 0), 1.1, 0.45, floor + 0.7, floor + 0.8, bottom=True)
        for s in (-0.9, 0.9):
            m.beam(WOOD, (x + s, floor, z), (x + s, floor + 0.7, z), 0.12)
        for k, r in enumerate((0.16, 0.12, 0.2, 0.14)):
            p = (x - 0.8 + 0.5 * k, z)
            ring(m, BRICK, p, [(r * 0.7, floor + 0.8), (r, floor + 0.95), (r * 0.6, floor + 1.15)], 10)
    for k in range(4):
        a, b = lerp(outer[k], inner[k], 0.5), lerp(outer[(k + 1) % 4], inner[(k + 1) % 4], 0.5)
        if k != 1:
            m.solid(a, b, 0.8, P.DEEP, 59)
            continue
        length = math.dist(a, b)
        door_at = length / 2 + 1.4
        m.solid(a, lerp(a, b, (door_at - 0.65) / length), 0.8, P.DEEP, 59)
        m.solid(lerp(a, b, (door_at + 0.65) / length), b, 0.8, P.DEEP, 59)
        m.solid(lerp(a, b, (door_at - 0.65) / length), lerp(a, b, (door_at + 0.65) / length), 0.8, floor + 2.3, 59)


def commandant(m):
    """No. 3: a stone sentry turret that grows out of the north wall."""
    c, n = P.COMMANDANT, 16 if m.full else 8
    ring(m, STONE, c, [(0.6, 45.6), (1.7, 47.4), (2.35, 48.6), (2.35, 54.0)], n,
         [Opening(az, 52.2, 0.55, 0.9, 0.2, trim=TRIM) for az in (-110, -45, 20, 100)] + [Opening(170, 52.2, 0.55, 0.9)])
    band(m, STONE, c, 2.35, 48.6, n)
    cone(m, SHINGLE, c, 2.95, 54.0, 2.9, 8, STRAIGHT, soffit=2.35)
    m.round_solid(c, 2.4, 47, 55)


def turret(m):
    """The small one with a brick head by the east barracks."""
    c, n = P.TURRET, 16 if m.full else 8
    ring(m, STONE_PALE, c, [(1.75, P.DEEP), (1.7, 52.7)], n, [Opening(-60, 50.0, 0.4, 0.7), Opening(60, 49.0, 0.4, 0.7)])
    brick_crown(m, c, 1.7, 2.05, 52.2, 55.0, 12 if m.full else 8)
    cone(m, SHINGLE, c, 2.6, 55.0, 1.7, 8, STRAIGHT, soffit=2.05)
    m.round_solid(c, 1.8, P.DEEP, 55)
