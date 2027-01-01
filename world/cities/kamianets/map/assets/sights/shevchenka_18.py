"""Apartment house of the 1950s at Shevchenka street 18, the corner of the crossing (OpenStreetMap ways 354298427,
which carries the number, and 124495876, the southern wing: one house with one cornice, drawn whole here).

Photographs a-shev-18: 00 (August 2016, from the crossing), 01 (May 2017, across the street), 02 (July 2024, from the
north). Cameras fitted to about 60 points of the three agree with the mapped outline within 5 pixels: the front in 01
and 00 begins at the mapped south-eastern corner, runs over the seam of the two ways and ends at the yard gate of 02.
From the photographs: three storeys over a foot that sinks from 2.4 m at the crossing to nothing at the yard; axes of
the street front, its balconies (white and ribbed closed ones, iron ones on consoles), worn pink paint, brown foot with
shutters and two vents to 8.5 m, dark grey behind; cornice, chimneys, dormer, pipes; at the northern end (2024) a cream
ground floor from 43 m under a deep dark canopy, steps and a long ramp with steel rails, a fence with brick posts, a
blue gate with one leaf open. Places along the northern twelve metres are true to about a metre. guess: storeys of 3.4 m
(the cameras allow 3.1 to 3.7), the front behind the trees between 30 and 42 m, both yard sides, the
one-storey western annex, the shape of the roof between the eaves and the chimneys. Left out: signs, plaques, wires.
Outline © OpenStreetMap contributors, ODbL.
"""
from shevchenka_18_back import annex, roof, yard
from shevchenka_18_parts import BROWN, LEDGE, WHITE, brackets, closed_balcony, iron_balcony, moulding, pipe, window
from shevchenka_18_shops import shops
from shevchenka_18_walls import (AXES, BASE, BLIND, CORNICE, DEEP, EAVE, FLOORS, GREY, HIGH, LONG, MID, PINK, PLASTIC,
                                 RED, SHOP, SILLS, SOUTH_WAY, STONE, STRING, TAN, TOP, WAY, WEST, YARD, Plan, foot,
                                 style)
from shevchenka_18_worn import fields, patch
from shevchenka_18_yard import LINE, canopy, cream_end, gate, ramp
from sight_kit import Sight, keep_clear, shade

# Sashes seen in photograph 01, by storey and axis.
SASHES = ({3.0: WHITE, 6.55: WHITE, 9.8: BROWN, 13.3: BROWN, 16.95: BROWN, 19.8: BROWN, 23.75: WHITE},
          {13.3: BROWN, 19.8: BROWN}, {13.3: BROWN, 19.8: BROWN, 3.0: BROWN})


def east(m, w, grade):
    """The street front; its last twelve metres stand over the cream ground floor and its canopy."""
    lower = [window(m, w, s, .6 if s > 4 else .67, SILLS[0], SILLS[0] + HIGH, SASHES[0].get(s) or style(0, s),
                    bar=.66 * (s > 9)) for s in AXES if s < LINE]
    w.face(m, PINK, 0, LINE, FLOORS[0], FLOORS[1], lower)
    glazed = {(k, s) for k in (1, 2) for s in (3.0, 9.8, 16.95, 19.8, 27.85, 34.3, 37.6, 44.4)}
    rows = [(FLOORS[0] + .32, FLOORS[1], lower)]
    for k in (1, 2):
        holes = [window(m, w, s, .52 if (k, s) in glazed else .6, SILLS[k] - .6 * ((k, s) in glazed), SILLS[k] + HIGH,
                        SASHES[k].get(s, WHITE), bar=.68, sill=None if (k, s) in glazed else LEDGE) for s in AXES]
        w.face(m, PINK, 0, w.length, FLOORS[k], FLOORS[k + 1], holes)
        rows.append((FLOORS[k], FLOORS[k + 1] - .05 * (k == 2), holes))
    fields(m, w, (('RTG', RED, .02), ('T', TAN, .04), ('G', 'plaster_worn__9a958c', .06)), LINE - .1, rows[:1])
    fields(m, w, (('RTG', RED, .02), ('T', TAN, .04), ('G', 'plaster_worn__9a958c', .06)), 53.0, rows[1:])
    patch(m, w, 'plaster_worn__b08d7c', 53.1, 55.3, 96.4, 102.9, 3.1, .02, .22)
    moulding(m, w, STONE, CORNICE, 0, w.length)
    moulding(m, w, STONE, STRING, 0, LINE, (1, 0))
    blinds = [(2.48, 3.56, 91.16, 92.3, BLIND, .1), (5.95, 7.0, 91.18, 92.29, BLIND, .1),
              (.5, 1.1, 91.93, 92.3, 'plain__1c1b1a', .12), (1.3, 1.97, 91.93, 92.3, 'plain__1c1b1a', .12)]
    foot(m, w, 0, 8.5, SHOP, blinds)
    foot(m, w, 8.5, LINE)
    w.block(m, 'plaster_worn__4d4a48', 8.47, 8.53, BASE, FLOORS[0], -.02, .04)
    if m.full:
        w.block(m, GREY, -.03, .3, BASE, 92.45, -.02, .03)
        for a, b, lo, hi, *_ in blinds[:2]:
            for q, r, y, z in ((a - .2, a, lo - .2, hi + .15), (b, b + .2, lo - .2, hi + .15), (a, b, lo - .2, lo),
                               (a, b, hi, hi + .15)):
                w.block(m, GREY, q, r, y, z, 0, .035)
            for k in range(9):
                w.block(m, shade(BLIND, .85), a + .03, b - .03, lo + .06 + k * .12, lo + .075 + k * .12, -.1, -.07)
    front_balconies(m, w)
    pipe(m, w, 5.08, EAVE, grade(*w.at(5.08, .3)))
    pipe(m, w, 50.0, EAVE, 96.35)


def front_balconies(m, w):
    """Balconies on consoles; those north of 30 m stand behind trees in every photograph (guess, the same kinds)."""
    f2, f3 = 96.5, 99.92
    old = 'wood_planks__8d8378'
    for s0, s1, floor in ((2.0, 4.0, f2), (2.0, 4.0, f3), (8.55, 11.0, f2), (8.6, 10.85, f3), (16.0, 18.35, f2),
                          (16.05, 18.1, f3), (18.5, 21.2, f2), (18.5, 21.1, f3), (26.4, 29.1, f2), (26.4, 29.1, f3),
                          (33.1, 35.4, f2), (33.1, 35.4, f3), (36.5, 38.8, f2), (36.5, 38.8, f3), (43.2, 45.6, f3)):
        brackets(m, w, s0, s1, floor - .16, PINK)
    for s0, s1, floor, frame in ((2.0, 4.0, f2, 0), (2.0, 4.0, f3, 0), (18.5, 21.2, f2, 2.0), (18.5, 21.1, f3, 1.9),
                                 (36.5, 38.8, f2, 0),
                                 (36.5, 38.8, f3, 1.9)):
        iron_balcony(m, w, s0, s1, floor, frame=frame, paint='metal_painted__4a4340',
                     mesh='metal_painted__9d9c98' if (s0, floor) == (2.0, f2) else None)
    closed_balcony(m, w, 8.55, 11.0, f2, 99.72, PLASTIC, WHITE, roof=False)
    closed_balcony(m, w, 8.6, 10.85, f3, 102.6, 'metal_painted__8b8c70', old)
    closed_balcony(m, w, 16.0, 18.35, f2, 99.72, PLASTIC, WHITE, roof=False)
    closed_balcony(m, w, 16.05, 18.1, f3, 102.62, 'metal_painted__9fb8bd', old)
    closed_balcony(m, w, 26.4, 29.1, f2, 99.72, 'metal_painted__8d9296', WHITE, roof=False)
    closed_balcony(m, w, 26.4, 29.1, f3, 102.62, PLASTIC, WHITE)
    closed_balcony(m, w, 33.1, 35.4, f2, 99.72, 'metal_painted__9a9c94', old, roof=False)
    closed_balcony(m, w, 33.1, 35.4, f3, 102.62, PLASTIC, WHITE)
    closed_balcony(m, w, 43.2, 45.6, f2, 99.35, 'metal_painted__85888b', old, ribs=0)
    closed_balcony(m, w, 43.2, 45.6, f3, 102.62, 'metal_painted__9a9c94', old)


def north(m, w, grade):
    """The end to the yard gate: closed balconies at both corners, two axes between them, a pipe."""
    axes, cream = (1.98, 6.95, 10.0, 14.9), 8.76
    for k, sill in enumerate(SILLS):
        rows = [window(m, w, s, .6, sill, sill + HIGH, WHITE, bar=.7) for s in axes if k or s > cream]
        w.face(m, PINK, 0 if k else cream, w.length, FLOORS[k] if k else BASE, FLOORS[k + 1], rows)
    moulding(m, w, STONE, CORNICE, 0, w.length)
    moulding(m, w, STONE, STRING, cream, w.length, (0, 1))
    for s0, s1, floor, top, clad, frame, ribs in (
            (.88, 3.05, 96.55, 99.35, 'metal_painted__9aa0a8', 'wood_planks__b5afa6', .1),
            (.88, 2.98, 99.98, 102.92, 'metal_painted__dadbe2', WHITE, 0),
            (13.8, 16.0, 96.55, 99.4, PLASTIC, WHITE, .16),
            (13.8, 16.0, 99.98, 102.85, 'metal_painted__9aa0a8', 'wood_planks__b5afa6', .1)):
        closed_balcony(m, w, s0, s1, floor, top, clad, frame, ribs=ribs)
    for k, row in enumerate(((RED, 3.2, 6.2, 96.6, 102.7), (RED, 7.8, 9.2, 96.6, 98.4), (RED, .06, .86, 96.6, 102.95),
                             (RED, 10.9, 13.4, 93.0, 95.2), (RED, 7.8, 9.2, 100.3, 102.6))):
        patch(m, w, *row, k * .9)
    pipe(m, w, 8.6, EAVE, 96.4)
    pipe(m, w, .66, 95.85, grade(*w.at(.66, .3)), .15, 'metal_painted__dcdedd')
    pipe(m, w, 9.0, 95.7, grade(*w.at(9.0, .3)), .15, 'metal_painted__dcdedd')


def build(m, grade):
    plan = Plan()
    front, end = plan.wall((0, 0), (0, LONG)), plan.wall((0, LONG), (YARD, LONG))
    east(m, front, grade)
    north(m, end, grade)
    shops(m, plan.wall((WEST, 0), (0, 0)), grade)
    yard(m, plan, grade)
    annex(m, plan, grade)
    roof(m, plan)
    cream_end(m, front, end, grade)
    canopy(m, front)
    ramp(m, front, grade)
    gate(m, plan, grade)
    ring = ((0, 0), (0, LONG), (YARD, LONG), (YARD, 40.67), (DEEP, 40.67), (DEEP, 13.01), (MID, 13.01), (MID, 14.45),
            (WEST, 14.45), (WEST, 0))
    for a, b in zip(ring, ring[1:] + ring[:1]):
        plan.wall(a, b).solid(m, BASE, TOP)
    for box in ((-5.5, -.3, -4, 57), (-5.5, 40, -4.5, -.3), (-3, 9, 56.2, 70)):
        keep_clear(m, grade, [plan(u, v) for u, v in ((box[0], box[2]), (box[1], box[2]), (box[1], box[3]),
                                                      (box[0], box[3]))])


SIGHTS = {'shevchenka-18': Sight('Житловий будинок на вулиці Шевченка, 18', WAY, build, replaces=(WAY, SOUTH_WAY),
                                 reach=60)}
