"""Manor of the commandant, Virmenska street 2a (OpenStreetMap way 274565353), 17 x 16 m.

Photograph a-virm-2a/01 (August 2020) looks from the end of Piatnytska street over the gate at the front to the
yard and the north-eastern end; its camera, fitted to the mapped corners, stood at -64, 487. Photograph 03 (May
2021) shows the southern half of the side to the river from the west. From both: a yellow ground storey, eaves
4.7 m over the yard; the upper storey stands back 3.4 m from the front and 0.6 m from the side, so that a skirt of
grey sheets with two dormers climbs the front up to the upper cornice and shrinks to a narrow strip round the
corner; the upper roof is hipped, seams on the front, diamond sheets on the end, a dormer on each; a chimney 3.3 m
wide across the ridge with five vents and a cap; three openings of the front, two windows of the upper storey and
their eared white surrounds; the gate, the yard wall, the low wall by the lane with a stone block (01).
guess: the north-western side, the ground storey behind the trees, the doors, the depth of the upper roof behind
the ridge, the yard wall south of the photograph, all of the outbuilding (way 274565464) but its eastern end.
Windows of the river side: axes 3.7 m from the upper corner and about 4 m apart, measured along the direction from
which 03 shows only that side; the ground storey has its axes under them. The high town walls round the yard are
in ../ramparts; only their broken end by the gate is here. Left out: a sign on the wall, wires. Outline ©
OpenStreetMap contributors, ODbL.
"""
import math

from commandant_manor_parts import (BEIGE, DOOR, GLASS, SILL, SLATE, SLATE_RIB, STONE, TIN, TIN_RIB, WAY, YELLOW, Plan,
                                    chimney, cornice, dormer, dress, opening, ribs)
from commandant_manor_yard import SHED, yard
from sight_kit import Sight

FLOOR, EAVE, SKIRT, TOP, RIDGE = 47.4, 51.9, 4.25, 56.85, 61.9
OVER = .56
# The skirt climbs steeper and steeper: (share of its run, share of its rise). At MEET it touches the upper walls.
MEET = .345
CURVE = ((0, 0), (.17, .09), (MEET, .2), (.55, .42), (.78, .72), (1, 1))
FRONT_SET, RUN_SW, RUN_NE = 3.36, 3.37, 2.45
RIDGE_O, RIDGE_S = 9.8, (8.0, 13.2)
# Openings of the ground storey, (metres from the left end, width): front, north-east, back, river side.
FRONT = ((3.75, 1.35), (6.6, 1.35), (11.35, 1.3), (14.2, 1.35))
END = ((3.0, 1.2), (7.1, 1.3), (11.25, 1.2))              # from the front corner, on both ends
BACK = ((4.4, 1.2), (8.4, 1.2), (12.4, 1.2))
UPPER_END, UPPER_BACK = (3.75, 7.9), (3.8, 7.8, 11.8)


def upper_box(plan):
    """The upper storey: southern, front, northern and back wall in metres of the plan."""
    set_sw, set_ne = RUN_SW * MEET - OVER, RUN_NE * MEET - OVER
    return set_sw, FRONT_SET, plan.long - set_ne, plan.deep - set_sw


def lower_storey(m, plan, grade):
    """Yellow walls on a stone foot, windows down to the floor on the front."""
    box = (0, 0, plan.long, plan.deep)
    rows = (FRONT, END, BACK, [(plan.deep - s, w) for s, w in END])
    doors = {(0, 2), (1, 1)}
    for k, (f, axes) in enumerate(zip(plan.sides(box), rows)):
        h = f.length / 2
        foot = min(grade(*f.at(-h + f.length * q / 6, .3)) for q in range(7)) - 1.0
        holes = []
        for j, (s, w) in enumerate(axes):
            door = (k, j) in doors
            low = FLOOR if door or k == 0 else FLOOR + .5
            holes.append(opening(s, low, w, 49.6 - low, f, DOOR if door else GLASS))
            dress(m, f, holes[-1], head=True, bars=(1, 0) if door else (1, 2))
        f.wall(m, YELLOW, -h, h, FLOOR - .22, EAVE - .7, holes=holes)
        f.wall(m, STONE, -h - .06, h + .06, foot, FLOOR - .3, o=.06)
        m.face(SILL, [f.p(-h - .06, FLOOR - .3, .06), f.p(h + .06, FLOOR - .3, .06), f.p(h, FLOOR - .2, 0),
                      f.p(-h, FLOOR - .2, 0)], (f.n[0], 1, f.n[1]))
        for j, (s, w) in enumerate(axes):
            if (k, j) in doors:
                steps(m, f, s - h, w, grade)
        m.solid(f.at(-h, -.3), f.at(h, -.3), .32, foot, TOP)
    cornice(m, plan, box, EAVE, TIN)


def steps(m, f, s, w, grade):
    """Stone steps before a door."""
    low = min(grade(*f.at(s + q, 1.2)) for q in (-w, 0, w))
    count = max(1, math.ceil((FLOOR - .04 - low) / .17))
    for k in range(count if m.full else 1):
        top = FLOOR - .04 - .17 * k
        wide = w / 2 + .45 + .02 * k
        f.block(m, SILL, s - wide, s + wide, low - .6, top, .07 + .001 * k, .75 + .3 * k)
    m.deck(w / 2 + .4, (*f.at(s, .1), FLOOR - .04), (*f.at(s, .7), FLOOR - .04), (*f.at(s, .75 + .3 * count), low))


def skirt(m, plan):
    """The lower roof: the front climbs to the upper cornice, both ends are hipped, a strip runs round the back."""
    y0, over = EAVE + .06, OVER
    se = lambda t: -over + (FRONT_SET + over) * t
    sw, ne = (lambda t: -over + RUN_SW * t), (lambda t: plan.long + over - RUN_NE * t)
    nw = lambda t: plan.deep + over - RUN_SW * t
    for (t0, h0), (t1, h1) in zip(CURVE, CURVE[1:]):
        a, b = y0 + SKIRT * h0, y0 + SKIRT * h1
        back = nw if t1 <= MEET else lambda t: FRONT_SET
        strips = [((sw, se), (ne, se), (0, -1)), ((ne, se), (ne, back), (1, 0)), ((sw, se), (sw, back), (-1, 0))]
        if t1 <= MEET:
            strips.append(((sw, nw), (ne, nw), (0, 1)))
        for k, (p, q, look) in enumerate(strips):
            ring = [plan.p(p[0](t0), p[1](t0), a), plan.p(q[0](t0), q[1](t0), a),
                    plan.p(q[0](t1), q[1](t1), b), plan.p(p[0](t1), p[1](t1), b)]
            m.face(TIN if k == 0 else SLATE, ring, plan.way(look[0], .8, look[1]))
            along = plan.way(1, 0, 0) if look[1] else plan.way(0, 0, 1)
            ribs(m, TIN_RIB if k == 0 else SLATE_RIB, ring, along, (0,), .56)


def upper_storey(m, plan):
    """Beige walls with windows in eared surrounds; the front is hidden by the skirt."""
    box = upper_box(plan)
    foot = EAVE + .06 + SKIRT * CURVE[2][1]
    for k, f in enumerate(plan.sides(box)):
        h = f.length / 2
        axes = () if k == 0 else UPPER_END if k in (1, 3) else UPPER_BACK
        axes = [f.length - s for s in axes] if k == 3 else axes
        holes = [opening(s, foot + .16, 1.2, 1.95, f) for s in axes]
        for hole in holes:
            dress(m, f, hole, ears=True)
        f.wall(m, BEIGE, -h, h, foot - .15, TOP - .7, holes=holes)
    cornice(m, plan, box, TOP, TIN)


def upper_roof(m, plan):
    """Four slopes to a ridge along the front; standing seams on the front, diamond sheets on the others."""
    s0, o0, s1, o1 = upper_box(plan)
    e, y = OVER, TOP + .06
    c = [plan.p(s0 - e, o0 - e, y), plan.p(s1 + e, o0 - e, y), plan.p(s1 + e, o1 + e, y), plan.p(s0 - e, o1 + e, y)]
    a, b = (plan.p(s, RIDGE_O, RIDGE) for s in RIDGE_S)
    for ring, look, along in (([c[0], c[1], b, a], (0, -1), (1, 0)), ([c[1], c[2], b], (1, 0), (0, 1)),
                              ([c[2], c[3], a, b], (0, 1), (-1, 0)), ([c[3], c[0], a], (-1, 0), (0, -1))):
        front = look == (0, -1)
        m.face(TIN if front else SLATE, ring, plan.way(look[0], 1, look[1]))
        ribs(m, TIN_RIB if front else SLATE_RIB, ring, plan.way(along[0], 0, along[1]),
             (0,) if front else (-1.7, 1.7), .56 if front else .82)
    if m.full:
        for p, q in ((a, b), (c[0], a), (c[3], a), (c[1], b), (c[2], b)):
            m.beam(TIN_RIB, p, q, .09)
    chimney(m, plan, (10.7, 8.65, 11.6, 11.95), 60.1)


def dormers(m, plan):
    """Two on the skirt and one on each slope of the upper roof."""
    for s in (5.7, 10.2):
        dormer(m, lambda a, b, s=s: plan(s + a, 1.25 + b), plan.way(0, 0, -1), 53.4, 1.05, 1.05, .8, (1.2, 1.6))
    dormer(m, lambda a, b: plan(9.3 + a, 5.3 + b), plan.way(0, 0, -1), 58.65, 1.15, 1.05, .8, (1.6, 2.5))
    dormer(m, lambda a, b: plan(15.6 - b, 10.5 + a), plan.way(1, 0, 0), 58.6, 1.15, 1.0, .8, (.9, 1.5))
    dormer(m, lambda a, b: plan(3.2 + b, 9.3 + a), plan.way(-1, 0, 0), 58.9, 1.15, 1.0, .8, (1.8, 2.8))
    dormer(m, lambda a, b: plan(8.5 + a, 13.6 - b), plan.way(0, 0, 1), 58.75, 1.15, 1.0, .8, (1.4, 2.2))


def build(m, grade):
    plan = Plan()
    lower_storey(m, plan, grade)
    skirt(m, plan)
    upper_storey(m, plan)
    upper_roof(m, plan)
    dormers(m, plan)
    yard(m, plan, grade)


SIGHTS = {'commandant-manor': Sight('Садиба коменданта на Вірменській вулиці, 2а', WAY, build,
                                    replaces=(WAY, SHED), reach=48)}
