"""The ends of the town walls at the Upper Ruska Gate, over and before what ../ramparts/town_walls.py has built.

South of the gate the wall stands on the axis of the ramparts' south-town-walls, which is 3.4 m high there; on the
photograph of 2012 it is as high as the eave of the gate, its upper masonry hangs over the worn foot, and a row of
walled-up ports runs under the crest: this upper part alone is added, for 30 m, then it falls in steps (`guess`).
North of the gate the photographs show the wall meeting the gate house 2.3 m from its corner, with a row of deep
niches and a crest that stays level: a free wall 1.4 m thick runs from there to the bend of the ramparts'
hlover-walls, and the missing upper part goes on over them for 14 m before it falls in steps (`guess`).
"""
import math

from castle_kit import STONE_PALE, UP, Hole, lerp
from rampart_kit import chance
from ruska_gate_parts import stones
from sight_kit import Frame, sprout

WALL, WORN = 'stone_rubble__989080', 'stone_rubble__8d8574'
GREEN = ('plain__5f7a3e', 'plain__7b8148')
START, FAR = (-263.8, 513.3), (-209.6, 591.3)            # the first side of the south line, from the gate
CREST, PIECE = 29.05, 2.8
RAMPART = 3.4                                            # height of that wall over its ground
# North of the gate: the face of the wall on the lane, then the axis of hlover-walls behind the bend.
GATE, BEND, THICK = (-273.36, 512.12), (-280.78, 504.95), 1.4
AXIS, AWAY, NORTH_CREST, UNDER = (-281.32, 505.7), (-311.5, 471.0), 27.5, 25.4


def south_wall(m, grade):
    whole = math.dist(START, FAR)
    at = lambda t: lerp(START, FAR, t / whole)
    count = 11
    for k in range(count):
        a, b = at(PIECE * k - 0.2), at(PIECE * (k + 1) - 0.2)
        top = CREST - (0.22 * chance(k, 2, 7) if k else 0) - (0, 0.9, 1.7, 2.7)[max(0, k - count + 4)]
        low = min(grade(*p) for p in (a, b, lerp(a, b, 0.5))) + RAMPART - 0.85
        port = [Hole(0, 25.55, 1.3, 2.0, 0.3, back=WORN, deep=0.7)] if k % 2 and k < 8 else []
        lane = upper_part(m, a, b, low, top, 0.93, port, k)
        if m.full:
            hanging(m, lane, low, k)


def upper_part(m, a, b, low, top, out, holes, seed):
    """Masonry set on a wall of the ramparts, from the gate outwards; returns the line of its face on the lane."""
    f = Frame(a, b)
    half = f.length / 2
    lane = Frame(f.at(-half, out), f.at(half, out))
    lane.wall(m, WALL, -half, half, low, top, 0, holes)
    for h in holes:
        stones(m, lane, h, 0.34, STONE_PALE, 9)
    Frame(f.at(half, -0.86), f.at(-half, -0.86)).wall(m, WALL, -half, half, low, top)
    for s, turn in ((-half, -1), (half, 1)):
        m.face(WALL, [f.p(s, y, o) for y, o in ((low, out), (low, -0.86), (top, -0.86), (top, out))],
               (f.d[0] * turn, 0, f.d[1] * turn))
    ring = [f.at(s, o) for s, o in ((-half, out), (half, out), (half, -0.86), (-half, -0.86))]
    m.lid(WALL, ring, top)
    m.lid(WORN, ring, low, (0, -1, 0))
    m.solid(a, b, 0.88, low, top)
    if m.full:
        crest_stones(m, f, top, seed)
    return lane


def crest_stones(m, f, top, seed):
    """Loose upper courses and the plants that live on them."""
    for j in range(6):
        s = -f.length / 2 + 0.35 + 0.42 * j
        half, high = 0.16 + 0.22 * chance(seed, j, 1), 0.05 + 0.15 * chance(seed, j, 5)
        o = (0.55, -0.5)[j % 2] - 0.15 * chance(seed, j, 3)
        f.block(m, WALL, s - half, s + half, top - 0.05, top + high, o - 0.3, o + 0.32)
        if chance(seed, j, 8) > 0.5:
            sprout(m, GREEN[j % 2], f.at(s + half + 0.1, 0.55), top - 0.02, 0.32, 0.4, 5, seed + j)


def hanging(m, lane, low, seed):
    """The ragged lower edge of the upper masonry, where the wall under it has worn away."""
    for j in range(7):
        s = -lane.length / 2 + 0.2 + 0.4 * j
        lane.block(m, WALL, s - 0.2, s + 0.198, low - 0.02 - 0.75 * chance(seed, j, 9) ** 2, low + 0.02, -0.3, 0.004 * (j % 3))


def north_wall(m, grade):
    f = Frame(GATE, BEND)
    half, sunk = f.length / 2, 0.3                       # its end is hidden in the gate house
    low = min(grade(*f.at(s, o)) for s in (-half, 0, half) for o in (0, -THICK)) - 1.2
    holes = [Hole(s, grade(*f.at(s)) + 0.55, 1.05, 1.8, 0.3, back=WORN, deep=0.5) for s in (-4.15, -1.85, 0.45, 2.75)]
    face, back = Frame(f.at(-half - sunk), f.b), Frame(f.at(half, -THICK), f.at(-half - sunk, -THICK))
    for h in holes:
        h.s -= sunk / 2                                  # the face is longer by its hidden end
    face.wall(m, WALL, -face.length / 2, face.length / 2, low, NORTH_CREST, 0, holes)
    back.wall(m, WALL, -back.length / 2, back.length / 2, low, NORTH_CREST)
    for a, b in ((face.b, back.a), (back.b, face.a)):
        m.panel(WALL, a, b, low, NORTH_CREST)
    m.lid(WALL, [face.a, face.b, back.a, back.b], NORTH_CREST)
    for h in holes:
        stones(m, face, h, 0.36, STONE_PALE, 9)
    m.solid(f.at(-half, -THICK / 2), f.at(half, -THICK / 2), THICK / 2, low, NORTH_CREST)
    # A short piece of wall shuts the gap between the corner of the gate house and the end of the ramparts.
    a, b = (-274.9, 513.4), (-276.9, 513.4)
    m.box(WALL, lerp(a, b, 0.5), (-1.0, 0.0), 1.0, 0.35, low, 25.6)
    m.solid(a, b, 0.35, low, 25.6)
    if m.full:
        wall_crest(m, f)
    whole = math.dist(AXIS, AWAY)
    at = lambda t: lerp(AXIS, AWAY, t / whole)
    for k, drop in enumerate((0.05, 0.12, 0.04, 0.15, 0.08, 0.6, 1.1)):
        upper_part(m, at(PIECE * k), at(PIECE * (k + 1)), UNDER, NORTH_CREST - drop, 0.96, [], k + 20)


def wall_crest(m, f):
    """Uneven stones lie on the wall from its face to its back, plants between them."""
    count = 15
    pitch = (f.length - 0.5) / count
    for j in range(count):
        s = -f.length / 2 + 0.4 + pitch * (j + 0.5)
        half, y = pitch * (0.36 + 0.13 * chance(j, 4, 2)), NORTH_CREST
        cut = 0.55 + 0.3 * chance(j, 7, 3)
        f.block(m, WALL, s - half, s + half, y - 0.05, y + 0.05 + 0.17 * chance(j, 1, 6), -cut, 0.03 - 0.12 * chance(j, 3, 8))
        f.block(m, WALL, s - half * 0.9, s + half * 0.8, y - 0.05, y + 0.04 + 0.12 * chance(j, 2, 9), 0.05 - THICK, -cut - 0.05)
        if j % 2:
            sprout(m, GREEN[j // 2 % 2], f.at(s + pitch / 2, -0.3), y - 0.02, 0.32, 0.42, 5, j)
