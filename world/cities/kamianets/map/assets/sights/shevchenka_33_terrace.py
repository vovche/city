"""The terrace before the northern front of number 33: a wall of broken stone under a whitened slab, stairs along it to the west.

From a-shev-33/00: the wall, its slab, the slanting cheek of the stairs. guess: the eastern end at the corner of the house and the
western one, which turns round the corner and runs out in the lawn. The mapped footway passes 5.6 m before the front.
"""
from shevchenka_33_parts import Wall, face
from sight_kit import UP, flight

RUBBLE, CAP = 'limestone_slab__8a8172', 'plaster_worn__d9d3c6'
FLOOR, STONE = 'floor_stone_plinth__8b8a86', 'stone_plinth__97948d'
T = -.9                                                     # the terrace, under the plinth top
IN, OUT, RUN = 2.9, 3.2, 4.3                                # the wall, the outer edge of the stairs
WEST, SOUTH = 2.7, -4.2                                     # beyond the corner of the house: to the west, to the south
GAP = (.75, 2.0)                                            # the way from the terrace to the stairs


def terrace(m, f, grade):
    end = f.length + WEST
    low = min(grade(*f.at(s, o)) for s in (-.3, end / 2, end + .3) for o in (0, OUT, RUN + .3)) - 1 - f.y
    ground = lambda s, o: grade(*f.at(s, o)) - f.y
    for ring in ([(-.02, .03), (end, .03), (end, IN), (-.02, IN)],
                 [(f.length + .03, SOUTH), (end, SOUTH), (end, .03), (f.length + .03, .03)],
                 [(GAP[0], IN), (GAP[1], IN), (GAP[1], RUN), (GAP[0], RUN)]):
        m.face(FLOOR, [f.p(s, T, o) for s, o in ring], UP)
    parapet(m, f, GAP[1], end + .3, IN, OUT, low)
    parapet(m, f, -.3, GAP[0], IN, OUT, low)
    parapet(m, f, -.3, -.02, .06, IN, low)
    parapet(m, f, end, end + .3, SOUTH, IN, low)
    f.block(m, RUBBLE, f.length + .05, end, low, T - .02, SOUTH - .02, SOUTH + .3, sunk=False)
    m.deck((IN - .1) / 2, (*f.at(0, IN / 2), f.y + T), (*f.at(end, IN / 2), f.y + T))
    m.deck(WEST / 2, (*f.at(f.length + WEST / 2, IN), f.y + T), (*f.at(f.length + WEST / 2, SOUTH), f.y + T))
    stairs(m, f, grade, ground, low)


def parapet(m, f, s0, s1, o0, o1, low):
    f.block(m, RUBBLE, s0, s1, low, T + .22, o0, o1, sunk=False)
    f.block(m, CAP, s0 - .04, s1 + .04, T + .22, T + .3, o0 - .04, o1 + .05, sunk=False)
    middle = (o0 + o1) / 2 if s1 - s0 > o1 - o0 or o1 - o0 < .5 else (s0 + s1) / 2
    ends = ((s0, middle), (s1, middle)) if o1 - o0 < .5 else ((middle, o0), (middle, o1))
    m.solid(f.at(*ends[0]), f.at(*ends[1]), .17, f.y + low, f.y + T + .3)


def stairs(m, f, grade, ground, low):
    """A landing outside of the wall and a flight down beside it, behind a slanting cheek."""
    middle = (OUT + RUN) / 2
    drop = T - ground(GAP[1] + 3, middle)
    count = max(3, round(drop / .16))
    foot = GAP[1] + .3 * count
    flight(m, STONE, f.at(GAP[1], middle), f.at(foot, middle), (RUN - OUT) / 2 - .01, f.y + T, f.y + T - drop + .02, .16, grade)
    m.deck((GAP[1] - GAP[0]) / 2, (*f.at(sum(GAP) / 2, IN - .5), f.y + T), (*f.at(sum(GAP) / 2, RUN), f.y + T))
    a, b = GAP[0] - .25, foot + .5
    end = T - drop + .45
    outline = [(a, low), (b, low), (b, end), (foot + .1, end), (GAP[1] + .1, T + .22), (a, T + .22)]
    f.shape(m, RUBBLE, outline, RUN + .25, .25)
    for (s0, y0), (s1, y1) in zip(outline[2:], outline[3:]):
        m.beam(CAP, f.p(s0, y0 + .04, RUN + .125), f.p(s1, y1 + .04, RUN + .125), .34, .08)
    f.block(m, RUBBLE, a, GAP[0], low, T + .22, OUT, RUN, sunk=False)
    f.block(m, CAP, a - .04, GAP[0] + .04, T + .22, T + .3, OUT + .05, RUN - .04, sunk=False)
    m.solid(f.at(a, RUN + .125), f.at(b, RUN + .125), .125, f.y + low, f.y + T + .3)
    m.solid(f.at(a + .125, OUT), f.at(a + .125, RUN), .125, f.y + low, f.y + T + .3)
