"""The stairs with the lions: the foot of the long way up from the crossing by the Novoplanivskyi Bridge to the square.

Where they are: photographs called 'Stairs with lions of the Vasyliev square' were taken at the crossing north of the foot of
way 673594808 (`steps`), and seen from the uphill side the canyon lies beyond the right wall: so they climb south-east there.
From a photograph: eighteen worn steps of long slabs between walls of small dressed blocks, which come down in
five saw teeth, each with a coping; at the bottom a landing of crazy paving, on both sides of it a pedestal with a lying lion,
painted a dull bronze, who looks down the way (lion_stairs_figure.py); two more steps in front of the landing down to more
crazy paving, a low wall of field stone to the left.
Footway 673594803 leaves the foot of the way at a sharp angle to the right: paving and right wall end a metre from its middle.
guess: all sizes (width 5.8 m by the lions), the head of the stairs and the outer faces of the walls.
INTEGRATION: a pad of the map's site.json levels the ground at the foot, which the 30 m terrain lets fall across the way.
"""
from lion_stairs_figure import lion
from sight_kit import Sight, outline
from swan_lake_figures import Pose
from swan_lake_parts import BANK, Axis, noise, slab

WAY = 673594808
STEP, SLABS = 'stone_plinth__8b857b', ('floor_stone_plinth__9d978c', 'floor_stone_plinth__958f84', 'floor_stone_plinth__a39d91')
BLOCKS, COPING, FLAGS = 'stone_plinth__8f8a80', 'stone_plinth__9f998d', 'floor_stone_rubble__9b968c'
HALF, WALL = 2.9, .46
LANDING, FLIGHT, RISERS, RISE, TREAD, TOP = 6.9, 11.1, 18, .155, .42, 2.4
FOOT, PATH = 37.84, 673594803                            # height of the paving at the foot; the footway beside it


def line():
    """The straight part of the way above its first bend."""
    ring = outline(WAY)
    ring = ring if ring[0][1] < ring[-1][1] else ring[::-1]
    return Axis(ring[1], ring[2])


def lowest(grade, axis, s0, s1, u0, u1):
    return min(grade(*axis.at(s0 + (s1 - s0) * k / 4, u)) for k in range(5) for u in (u0, u1)) - .9


def tread(m, axis, s0, s1, y, foot, seed):
    """One step out of three long slabs over a darker body."""
    axis.box(m, STEP, s0 + .03, s1 + .03, -HALF, HALF, foot, y - .1)
    cuts = [-HALF, -HALF + 1.6 + .8 * noise(seed, 1), HALF - 1.4 - .8 * noise(seed, 2), HALF] if m.full else [-HALF, HALF]
    for k, (a, b) in enumerate(zip(cuts, cuts[1:])):
        axis.box(m, SLABS[int(noise(k, seed, 5) * 3)], s0 - .02, s1 + .03, a + .008, b - .008, y - .1,
                 y - .012 * noise(seed, k, 3))


def side(m, grade, axis, sign, base):
    """The stepped wall on one side, the pedestal and its lion."""
    lane = lambda a, b: sorted((sign * a, sign * b))
    end, teeth = FLIGHT + RISERS * TREAD, 5
    for k in range(teeth):
        s0, s1 = (FLIGHT + (end + .5 - FLIGHT) * q / teeth for q in (k, k + 1))
        y = base + RISE * RISERS * (k + 1) / teeth + .42
        foot = lowest(grade, axis, s0, s1, *lane(HALF, HALF + WALL))
        axis.box(m, BLOCKS, s0, s1, *lane(HALF + .01, HALF + WALL), foot, y)
        axis.box(m, COPING, s0 - .06, s1 - .061, *lane(HALF - .04, HALF + WALL + .05), y, y + .1)
        m.solid(axis.at(s0, sign * (HALF + WALL / 2)), axis.at(s1, sign * (HALF + WALL / 2)), WALL / 2, foot, y + .1)
    s0, s1, wide, y = FLIGHT - 3.0, FLIGHT, 1.25, base + (.95 if sign > 0 else .72)
    foot = lowest(grade, axis, s0, s1, *lane(HALF, HALF + wide))
    axis.box(m, BLOCKS, s0, s1, *lane(HALF + .01, HALF + wide), foot, y - .14)
    axis.box(m, COPING, s0 - .05, s1 + .05, *lane(HALF - .04, HALF + wide + .05), y - .14, y)
    m.solid(axis.at(s0, sign * (HALF + wide / 2)), axis.at(s1, sign * (HALF + wide / 2)), wide / 2, foot, y + 1.2)
    lion(m, Pose(axis.at(s0 + 1.45, sign * (HALF + wide / 2 + .02)), y, (-axis.d[0], -axis.d[1]), .98), sign)
    start = 4.3 if sign < 0 else 6.75
    foot, low = lowest(grade, axis, start, s0, *lane(HALF, HALF + WALL)), base + .3
    mat = BLOCKS if sign > 0 else BANK
    axis.box(m, mat, start, s0 - .001, *lane(HALF + .02, HALF + WALL + (.25 if sign < 0 else 0)), foot, low)
    axis.box(m, COPING, start - .05, s0 - .051, *lane(HALF - .03, HALF + WALL + (.3 if sign < 0 else .05)), low, low + .1)
    m.solid(axis.at(start, sign * (HALF + WALL / 2)), axis.at(s0, sign * (HALF + WALL / 2)), WALL / 2, foot, low + .1)


def paving(m, axis):
    """Crazy paving in front of the steps, cut a metre from the middle of the footway."""
    ring = outline(PATH)
    path = Axis(ring[-1], ring[-2])
    edge = [path.at(s, -1.1) for s in (0, 7)]
    inner = Axis(*edge)
    along = lambda u: next(s / 20 for s in range(-60, 200) if side_of(inner, axis.at(s / 20, u)) < 0)
    front = LANDING - 1.05
    ends = [(front, HALF - .02), (max(.9, along(-HALF)), -HALF + .02)]
    cut = [(min(front, max(.9, along(u))), u) for u in (HALF - .02, 1.4, 0)]
    slab(m, FLAGS, [axis.at(*q) for q in (ends[0], *(c for c in cut if c[0] < front - .05), ends[1], (front, -HALF + .02))],
         FOOT, STEP, FOOT - 1.2)


def side_of(axis, p):
    """Metres of a point to the right of a line."""
    return (p[0] - axis.a[0]) * axis.r[0] + (p[1] - axis.a[1]) * axis.r[1]


def build(m, grade):
    axis = line()
    base = FOOT + .45
    paving(m, axis)
    foot = lowest(grade, axis, 3, FLIGHT, -HALF, HALF)
    corners = lambda s0, s1: [axis.at(*q) for q in ((s0, -HALF), (s1, -HALF), (s1, HALF), (s0, HALF))]
    for k in range(2):                                    # two steps in front of the landing
        tread(m, axis, LANDING - .55 * (k + 1), LANDING - .55 * k, base - .15 * (k + 1), foot, 40 + k)
    slab(m, FLAGS, corners(LANDING + .3, FLIGHT + .1), base, STEP, foot)
    axis.box(m, SLABS[0], LANDING - .04, LANDING + .3, -HALF + .015, HALF - .015, foot, base + .004)
    count = RISERS if m.full else 6
    for k in range(count):
        s0, s1 = (FLIGHT + RISERS * TREAD * q / count for q in (k, k + 1))
        tread(m, axis, s0, s1, base + RISERS * RISE * (k + 1) / count, lowest(grade, axis, s0, s1, -HALF, HALF), k)
    end, top = FLIGHT + RISERS * TREAD, base + RISERS * RISE
    slab(m, FLAGS, corners(end, end + TOP), top + .004, STEP, lowest(grade, axis, end, end + TOP, -HALF, HALF))
    out = grade(*axis.at(end + TOP + .8)) + .05
    m.deck(HALF - .05, (*axis.at(LANDING - 1.4), FOOT), (*axis.at(LANDING), base), (*axis.at(FLIGHT), base),
           (*axis.at(end), top),
           (*axis.at(end + TOP), top), (*axis.at(end + TOP + .8), min(out, top)))
    for sign in (-1, 1):
        side(m, grade, axis, sign, base)


SIGHTS = {'lion-stairs': Sight('Сходи з левами', WAY, build, reach=30)}
