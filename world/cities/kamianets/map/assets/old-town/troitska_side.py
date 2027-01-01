"""The north side of Troitska Street: the lane wall, the pier wall, the ruin with two niches, the tiled wall.

From t_012, s_110, t_081, tri_042, tri_045, tri_047; the walls themselves are laid by troitska_walls.
"""
import math
import random

from town_kit import DOWN, RUBBLE, Frame, Hole
from troitska_walls import SLAB, SLAB_PALE, TILE, crest, ivy, ragged, rubble, tiles, toothing

FADED = 'roof_metal_tile__9a6c54', 'roof_metal_tile__a2755c'
NICHE, GATE = 'plaster_worn__8d8f8c', 'wood_planks__77685a'


class Niche(Hole):
    """A plain arch cut into the rubble, rounder than the common opening."""

    def top(self, grow=0.0, steps=12):
        return super().top(grow, steps)


def ruin(m, grade, f):
    """A gable 5.5 m wide with a worn peak 3.9 m high over the pier between two niches; the edge is thin and flush.

    The left niche reaches the ground, the right one begins a metre above it (s_110, t_012)."""
    y, h, deep = grade(*f.c), f.length / 2, .36
    low, shoulder = y - 1.6, y + 2.8
    left = Niche(-.95, grade(*f.at(-.95)) + .04, 1.2, 2.5, .6, back=NICHE, deep=.45)
    right = Niche(1.72, y + .98, 1.4, 1.79, .7, back=NICHE, deep=.45)
    f.wall(m, RUBBLE, -h, h, low, shoulder, deep, [left, right])
    m.panel(RUBBLE, f.at(h, -deep), f.at(-h, -deep), low, shoulder)
    for sign in (-1, 1):
        m.panel(RUBBLE, f.at(sign * h, sign * deep), f.at(sign * h, -sign * deep), low, shoulder)
    rnd, peak = random.Random(5), [(.28, 3.87), (.14, 3.97), (.0, 3.94), (-.12, 3.86)]
    slope = lambda a, b, n: [(a[0] + (b[0] - a[0]) * (k + shift) / n, a[1] + (b[1] - a[1]) * k / n + rnd.uniform(-.035, .035))
                             for k in range(1, n) for shift in (-.12, .12)]
    top = [(h, 2.83), *slope((h, 2.83), peak[0], 7), *peak, *slope(peak[-1], (-h, 2.83), 8), (-h, 2.83)]
    if not m.full:
        top = [top[0], peak[1], top[-1]]
    f.shape(m, RUBBLE, [(-h, shoulder), (h, shoulder)] + [(s, y + v) for s, v in top], deep, 2 * deep)
    ivy(m, f, deep - .43, [(-.95, left.y + .72, 1.05, 1.5), (1.98, right.y + .75, .8, 1.4)], 3, 420)
    ivy(m, f, deep, [(2.45, right.y + .75, .5, 1.5), (2.2, y + 2.75, 1.0, .4)], 4, 260)
    m.solid(f.a, f.b, deep, low, shoulder + .9)


def recess(m, grade, run, s):
    """The tall wall set back a metre between the ruin and the tiled wall: its top falls from the shoulder of the
    gable and passes behind the tiles to the house (s_110, t_081). Behind the tiles its height is a guess."""
    first, turn, house = run.at(s - .22, -.2), run.at(s - .22, -.95), run.at(run.length / 2 + 2.95, -.95)
    path = [first, turn, run.at(s + 1.9, -.95), house]
    raised = lambda x, z: grade(x, z) + max(0, .62 - .27 * math.dist(turn, (x, z)))
    rubble(m, raised, path, .2, 2.12, 51)
    ragged(m, raised, path[1:], .2, 2.08, 52)


def piers(m, grade, f):
    """A breast wall with tile-capped piers, ending in a broad one beside the ruin (t_012, tri_047)."""
    h, last = f.length / 2, 1.25
    rubble(m, grade, [f.a, f.at(h - last + .1)], .2, 1.05, 21)
    crest(m, grade, [f.a, f.at(h - last)], .2, 1.05, 22)
    n = 4
    step = (f.length - last) / n
    places = [(-h + .34 + k * step, .33, 2.05) for k in range(n)] + [(h - last / 2, last / 2 - .03, 2.2)]
    for k, (s, w, high) in enumerate(places):
        y = grade(*f.at(s))
        f.block(m, RUBBLE, s - w, s + w, y - 1.35, y + high, -.31, .31)
        if m.full:
            f.block(m, SLAB, s - w - .05, s + w + .05, y + high - .03, y + high + .06, -.37, .37)
        rise = .42 if w > .4 else .22
        base = [f.p(s + a * (w + .09), y + high + .05, b * .42) for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
        ridge = [f.p(s + a * max(w - .3, .04), y + high + .05 + rise, 0) for a in (-1, 1)]
        for pts, out in (([base[0], base[1], ridge[1], ridge[0]], f.n),
                         ([base[2], base[3], ridge[0], ridge[1]], (-f.n[0], -f.n[1])),
                         ([base[1], base[2], ridge[1]], f.d), ([base[3], base[0], ridge[0]], (-f.d[0], -f.d[1]))):
            m.face(TILE, pts, (out[0], 1, out[1]))
        m.face(TILE, base, DOWN)
        m.solid(f.at(s - w), f.at(s + w), .31, y - 1.35, y + high + .3)
        if k < 3:
            ivy(m, f, .24, [(s + 1.1, y + .95, 1.6, .4)], 30 + k, 90)


def lane_wall(m, grade):
    """The tall wall under tiles; the plank gate in it is seen on tri_042 only. Its bend to the yard and
    the low piece that joins it to the pier wall are a guess."""
    far, corner, end = (-28.3, -144.7), (-23.1, -142.3), (-11.3, -158.5)
    f = Frame(corner, end)
    s0, s1 = 2.6, 5.7
    for path, seed in (([far, corner, f.at(s0)], 11), ([f.at(s1), end], 12)):
        rubble(m, grade, path, .24, 1.85, seed)
        tiles(m, grade, path, .25, 1.92, .17, FADED)
    toothing(m, grade, far, corner, .24, 1.85, 13)
    toothing(m, grade, end, corner, .24, 1.85, 14)
    joint = [end, (-9.2, -157.2)]
    rubble(m, grade, joint, .2, 1.05, 15)
    crest(m, grade, joint, .2, 1.05, 16)
    y = grade(*f.at((s0 + s1) / 2))
    f.block(m, GATE, s0 - .05, s1 + .05, y - .4, y + 1.78, -.05, .03)
    for k in range(14 if m.full else 0):
        s = s0 + .02 + k * (s1 - s0) / 14
        f.block(m, GATE, s + .02, s + .2, y - .38, y + 1.8 + .02 * (k % 3), .03, .06)
    for v in (.35, 1.4) if m.full else ():
        f.block(m, 'wood_planks__5d4f43', s0, s1, y + v, y + v + .12, .06, .1)
    m.solid(f.at(s0), f.at(s1), .1, y - .4, y + 1.8)


def coped_corner(m, grade, run, s, corner, house):
    """The short wall under a deep tile coping between the ruin and the pink house, with its white post (t_081)."""
    path = [run.at(s), corner, house]
    rubble(m, grade, path, .27, 1.62, 41)
    tiles(m, grade, path, .3, 1.72, .42)
    toothing(m, grade, path[0], corner, .27, 1.6, 42)
    f = Frame(corner, house)
    e = f.length / 2
    y = grade(*f.at(e - .3))
    f.block(m, 'plaster_worn__d9cfc4', e - .5, e - .12, y - 1.2, y + 2.3, .1, .52)
    f.block(m, SLAB_PALE, e - .56, e - .06, y + 2.28, y + 2.4, .04, .58)
    if m.full:
        f.block(m, 'plaster_worn__c9a79c', e - .41, e - .21, y + .35, y + 1.95, .5, .545)


def street_side(m, grade):
    """From the lane to the pink house along way 291733339."""
    start, corner = (-9.2, -157.2), (4.2, -170.3)
    run = Frame(start, corner)
    h = run.length / 2
    lane_wall(m, grade)
    a, b = -h + 8.6, -h + 14.1
    piers(m, grade, Frame(start, run.at(a - .45)))
    ruin(m, grade, Frame(run.at(a), run.at(b)))
    gap = [run.at(a - .5, -.12), run.at(a + .05, -.12)]
    rubble(m, grade, gap, .17, 1.2, 51)
    crest(m, grade, gap, .17, 1.2, 52)
    recess(m, grade, run, b)
    coped_corner(m, grade, run, b + 1.4, corner, (6.26, -172.516))
