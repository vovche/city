"""The end of the Ruska Gate by the river: the round tower, what is left of its broad foot, the door of the museum."""
import math

from castle_kit import DOWN, lerp
from castle_parts import STRAIGHT, Opening, annulus, cone, polar, ring
from ruska_gate_parts import COPING, GILT, PLANKS, SHINGLE, STONE, WOOD, flag, foot, putlogs
from town_kit import Frame

RIVER, RIVER_R, DRUM_R = (-353.1, 508.1), 5.0, 3.7
YARD = 7.7                                               # the levelled ground before it
CORBEL, CROWN = YARD + 11.9, YARD + 14.1
STEP = 'stone_plinth__b3ab99'
WING = math.radians(38)                                  # where the wall of the wing looks


def sill(f, s, grade):
    """Floor of the museum: four low steps over the yard."""
    return grade(*f.at(s)) + 0.72


def museum_door(m, f, s, grade):
    """The door by the tower in a recess that opens to the right, a carved board over it. Its steps are broad uneven
    slabs that spread to the right."""
    y = sill(f, s, grade)
    low = foot(grade, f.at(s - 1), f.at(s, 2.4))
    # Left end, right end and depth of every slab, from the lowest one up.
    slabs = ((-0.62, 2.75, 2.15), (-0.8, 2.05, 1.5), (-0.9, 1.5, 0.98), (-1.0, 1.12, 0.5))
    for k, (s0, s1, out) in enumerate(slabs if m.full else slabs[1::2]):
        top = y - 0.18 * (3 - k if m.full else 2 - 2 * k)
        skew = 0.12 * (-1) ** k
        slab = [f.at(s + x, o) for x, o in ((s0, -0.1), (s0 + 0.08, out), (s1 * 0.55, out + skew), (s1, out * 0.8),
                                            (s1 + 0.1, -0.1))]
        for p, q in zip(slab, slab[1:]):
            m.panel(STEP if k % 2 else STONE, p, q, low, top)
        m.lid(STEP if k % 2 else STONE, slab, top)
    m.deck(0.95, (*f.at(s, 2.3), y - 0.72), (*f.at(s, 0.5), y), (*f.at(s, 0.0), y))
    if m.full:
        f.block(m, PLANKS, s - 0.94, s + 0.4, y + 0.02, y + 2.15, -0.78, -0.66)
        jamb = [f.p(s + 0.93, y, -0.02), f.p(s + 0.4, y, -0.7), f.p(s + 0.4, y + 2.29, -0.7), f.p(s + 0.93, y + 2.29, -0.02)]
        m.face(STONE, jamb, tuple(p - 0.8 * q for p, q in zip(f.out, (f.d[0], 0, f.d[1]))))
        f.block(m, PLANKS, s - 0.95, s + 0.95, y + 2.45, y + 2.9, -0.05, 0.1)
        f.block(m, WOOD, s - 0.8, s + 0.8, y + 2.53, y + 2.82, 0, 0.14)


FLAT = 3.85                                              # the flat wall with the sun, 6 cm before that of the wing


def beside(out, along):
    """A point by the tower: metres out along the look of the wing and along its wall towards the gate."""
    c, s = math.cos(WING), math.sin(WING)
    return RIVER[0] + out * c + along * s, RIVER[1] + out * s - along * c


def river_tower(m, grade):
    """Tower by the river: a tall drum with a crown on corbels; round its foot an older, broader wall is left."""
    c, sides = RIVER, 24 if m.full else 14
    low = foot(grade, *(polar(c, RIVER_R, k) for k in range(6)))
    broken_foot(m, low, YARD + 5.0)
    m.round_solid(c, DRUM_R, low, CROWN)
    slots = [Opening(az, y, 0.24, 0.42, 0.1, trim=COPING, deep=0.4)
             for az, y in ((34, 15.8), (21, 18.3), (110, 15.4), (170, 17.6), (230, 15.2), (290, 17.8))]
    ring(m, STONE, c, [(DRUM_R, low), (DRUM_R - 0.03, 12.3)], sides)
    ring(m, STONE, c, [(DRUM_R - 0.03, 12.3), (DRUM_R - 0.1, CORBEL)], sides, slots if m.full else ())
    if m.full:
        annulus(m, STONE, c, DRUM_R - 0.15, DRUM_R + 0.1, CORBEL, sides, DOWN)
    # Three openings stand close together over the yard, then comes a wider gap.
    crown = [Opening(az, CORBEL + 0.75, 0.72, 0.85, 0.12, deep=0.25) for az in (46, 29, 1, 316, 85, 128, 172, 218, 262)]
    ring(m, STONE, c, [(DRUM_R + 0.1, CORBEL), (DRUM_R + 0.1, CROWN)], sides, crown)
    cone(m, SHINGLE, c, DRUM_R + 0.7, CROWN - 0.1, 2.9, sides, STRAIGHT, soffit=DRUM_R)
    flag(m, c, CROWN + 2.7)
    putlogs(m, c, ((DRUM_R - 0.03, 13.4), (DRUM_R - 0.05, 14.7), (DRUM_R - 0.06, 16.6), (DRUM_R - 0.09, 18.8)))
    sun(m, Frame(beside(FLAT + 0.18, -1.0), beside(FLAT + 0.18, 1.0)), YARD + 3.0, 1.5)


def broken_foot(m, low, top):
    """The broad foot of the tower, ragged on top, from the wing round by the river to the yard. There the wall of
    the wing runs on flat under the sun, flush with the drum, as on the photographs (the map draws a full circle)."""
    turns = [288 - 216 * k / (13 if m.full else 7) for k in range(14 if m.full else 8)]
    share = lambda az: min(1.0, (288 - az) / 18)
    outer = [polar(RIVER, DRUM_R - 0.05 + (RIVER_R - DRUM_R + 0.05) * share(az), math.radians(az)) for az in turns]
    near = [polar(RIVER, DRUM_R - 0.12, math.radians(az)) for az in turns]
    rows = [top - 0.22 * ((k * 5) % 4) for k in range(len(turns) - 1)] if m.full else [top - 0.3] * (len(turns) - 1)
    # Metres out and along the wing, and the top of the piece that ends there; the last one hides under the eave.
    for out, along, high in ((FLAT, -1.75, top + 0.1), (FLAT, -0.6, top + 0.6), (FLAT, 0.95, 14.3), (3.7, 4.0, 14.32)):
        outer.append(beside(out, along))
        near.append(beside(3.5 if along > 2 else math.sqrt((DRUM_R - 0.12) ** 2 - along ** 2), along))
        rows.append(high)
    for k, y in enumerate(rows):
        a, b = outer[k], outer[k + 1]
        m.panel(STONE, a, b, low, y, axis=RIVER if k < len(turns) - 1 else None)
        m.lid(STONE, [near[k], near[k + 1], b, a], y)
        m.solid(lerp(a, near[k], 0.5), lerp(b, near[k + 1], 0.5), 0.3, low, y)
        other = rows[k + 1] if k + 1 < len(rows) else y
        if other != y:
            way = (b[0] - a[0], 0, b[1] - a[1])
            low_y, high_y = sorted((y, other))
            quad = [(p[0], h, p[1]) for p, h in ((near[k + 1], low_y), (b, low_y), (b, high_y), (near[k + 1], high_y))]
            m.face(STONE, quad, way if y > other else tuple(-v for v in way))


def sun(m, f, y, r=1.6):
    """The wooden sun on the tower: a disc with a plain face and sixteen rays."""
    ray = []
    for k in range(32):
        a, q = math.pi * k / 16, r * (0.5 if k % 2 else 0.78 if k % 4 else 1.0)
        ray.append((q * math.sin(a), y + q * math.cos(a)))
    f.shape(m, GILT, ray, 0.0, 0.06)
    disc = lambda q, x=0, h=0: [(x + q * math.cos(math.pi * k / 8), y + h + q * math.sin(math.pi * k / 8)) for k in range(16)]
    f.shape(m, 'metal_painted__c4a052', disc(0.42 * r), 0.06, 0.06)
    if m.full:
        for x in (-0.2, 0.2):
            f.block(m, WOOD, x - 0.09, x + 0.09, y + 0.12, y + 0.18, 0.05, 0.09)
        f.block(m, GILT, -0.05, 0.05, y - 0.15, y + 0.2, 0.05, 0.12)
        f.block(m, WOOD, -0.14, 0.14, y - 0.32, y - 0.27, 0.05, 0.09)
        for h in (-0.3, 0.3):
            f.block(m, WOOD, -0.06, 0.06, y + h - 0.06, y + h + 0.06, -0.6, -0.05)
