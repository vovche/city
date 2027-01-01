"""Round the powder stores: the pit in the roof, the retaining wall over the yard, the steps down, a fallen lump of wall."""
import math

from powder_stores_parts import EARTH, PALE, STONE, WORN, brick, chance, crest, rock
from sight_kit import UP, Frame

TURF, LUMP = 'plain__6a6044', 'stone_rubble__c2b192'
SAG = .07                                                 # how much the turf hangs down at the brink of the pit
EDGE = -514.6                                             # z of the face of the retaining wall
STAIRS = 87.5                                             # x of the steps between the two doors
SLAB = 'floor_limestone_slab__9b9689'
YARD = 11.9


def pit(m, f, mouth, roof):
    """A collapsed hole between the stores: old masonry under a ragged brink of turf, half full of earth.

    `mouth`: points (s, t) of the grid of the grass round the opening. Returns the brink."""
    s, t = ((min(p[i] for p in mouth) + max(p[i] for p in mouth)) / 2 for i in (0, 1))
    reach = min(abs(mouth[0][0] - s), abs(mouth[0][1] - t))
    pull = lambda p, by: (s + (p[0] - s) * by, t + (p[1] - t) * by)
    corner = lambda p: min(abs(p[0] - s), abs(p[1] - t)) > reach - .01
    brink = [pull(p, (.66 if corner(p) else .76) + .14 * chance(k, 81)) for k, p in enumerate(mouth)]
    place = lambda p, down=0.0: (f.at(p[0], -p[1])[0], roof(*p) - down, f.at(p[0], -p[1])[1])
    edge, run = [], 0
    for k, (v, w, a, b) in enumerate(zip(mouth, mouth[1:] + mouth[:1], brink, brink[1:] + brink[:1])):
        mid = pull(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), .95 + .12 * chance(k, 82) if m.full else 1)
        for tri in ((v, w, mid), (v, mid, a), (w, b, mid)):
            m.face('green_lawn', [place(q, 0 if q in (v, w) else SAG) for q in tri], UP)
        for p, q in ((a, mid), (mid, b)):
            long, (x0, y0, z0), (x1, y1, z1) = math.dist(p, q), place(p, SAG), place(q, SAG)
            back = (f.d[0] * (s - p[0]) - f.n[0] * (t - p[1]), 0, f.d[1] * (s - p[0]) - f.n[1] * (t - p[1]))
            for mat, h0, h1, l0, l1 in ((TURF, y0, y1, y0 - .2, y1 - .24), (WORN, y0 - .2, y1 - .24, 14.5, 14.5)):
                m.face(mat, [(x0, h0, z0), (x1, h1, z1), (x1, l1, z1), (x0, l0, z0)], back,
                       [(run, -h0), (run + long, -h1), (run + long, -l1), (run, -l0)])
            run += long
        edge += [a, mid]
    m.lid(EARTH, [f.at(p[0], -p[1]) for p in edge], 14.7)
    stones = ((.02, .42, .3), (.12, .3, .24), (.48, .62, .2), (.57, .34, .26), (.63, .27, .2))
    for k, (by, long, wide) in enumerate(stones if m.full else ()):
        p = pull(edge[int(by * len(edge) + len(mouth) * .55) % len(edge)], 1.07)
        rock(m, STONE if k % 2 else PALE, f.at(p[0], -p[1]), long, wide, roof(*p) - .35, roof(*p) + .07 + .08 * chance(k, 83), k)
    return edge


def retaining_wall(m, grade):
    """Rubble wall between the yard and the slope with the footpath; it leaves the steps free."""
    for a, b in ((63.5, STAIRS - 1.15), (STAIRS + 1.15, 117.5)):
        f = Frame((a, EDGE), (b, EDGE))                   # faces the yard in the north
        f = f if f.n[1] < 0 else Frame((b, EDGE), (a, EDGE))
        half = f.length / 2
        x = lambda s: f.at(s)[0]
        top = lambda s: min(14.15, 14.15 - (x(s) - 107) * .14) + .12 * chance(round(s, 2), 9)
        f.wall(m, STONE, -half, half, YARD - 1, 12.6)
        m.panel(STONE, f.at(half, -.5), f.at(-half, -.5), YARD - 1, 12.6)
        for s, sign in ((-half, 1), (half, -1)):
            m.panel(STONE, *(f.at(s, o) for o in (-.5, 0)[::sign]), YARD - 1, 12.6)
        crest(m, STONE, f, -half, half, 12.6, top)
        m.solid(f.at(-half, -.25), f.at(half, -.25), .25, YARD - 1, 14.3)


def steps(m, grade):
    """Loose slabs down the slope from the footpath, uneven like those higher up the hill, between two low walls."""
    z0, z1, count = -509.6, EDGE - .5, 22
    y0 = grade(STAIRS, z0) + .04
    for k in range(count if m.full else 6):
        n = count if m.full else 6
        z = z0 + (z1 - z0) * (k + .5) / n
        y = grade(STAIRS, z + abs(z1 - z0) / n * .6) + .05
        turn = .1 * chance(k, 4) - .05
        half = .72 + .16 * chance(k, 5) if m.full else .8
        m.box(SLAB, (STAIRS + .12 * chance(k, 6) - .06, z), (math.cos(turn), math.sin(turn)), half,
              abs(z1 - z0) / n * .75, y - .45, y, bottom=False)
    for side in (-1, 1):
        x = STAIRS + side * 1.35
        for k in range(7):
            a, b = (z0 - .3 + (EDGE + .5 - z0 + .3) * j / 7 for j in (k, k + 1))
            y = max(grade(x, a), grade(x, b)) + .3
            m.box(STONE, (x, (a + b) / 2), (0, 1), abs(b - a) / 2 - .004, .2, YARD - 1, y)
            m.solid((x, a), (x, b), .2, YARD - 1, y)
    m.deck(.85, (STAIRS, z0, y0), (STAIRS, z1, YARD + .1))


def fallen_lump(m, f, p):
    """Photograph 04: a tilted block of plastered masonry with broken bricks on it, right of the way out of the hall."""
    low, high = f.p(p - .7, YARD + .1, 1.85), f.p(p - .08, YARD + .34, 1.6)
    m.beam(LUMP, low, high, .46, .42)
    for k in range(5):
        u = .12 + .19 * k
        x, y, z = (low[i] + (high[i] - low[i]) * u for i in range(3))
        side = .3 * chance(k, 31) - .15
        brick(m, (x + f.n[0] * side, z + f.n[1] * side), y + .235, 2.5 * chance(k, 32), .03 + .03 * chance(k, 33))
    for k, (s, o) in enumerate(((-1.0, 1.3), (-.35, 1.2), (-.1, 1.35), (.12, 1.75), (-.55, 1.05), (.3, .75))):
        brick(m, f.at(p + s, o), YARD + .03, 3 * chance(k, 34), .015)
