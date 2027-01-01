"""The vaulted hall of a powder store, its plaster fallen in ragged spots."""
import math

from powder_stores_parts import BACK, BARE, DOOR, EARTH, FACE, FLOOR, PLASTER, RISE, VAULT, WIDE, Arch, chance
from sight_kit import Frame, Hole


def patch(m, f, s, y, wide, high, seed, o):
    """A ragged spot of bare stone where the plaster has fallen, a hair before a wall of the hall."""
    ring = [(s + wide * r * math.cos(a), y + high * r * math.sin(a)) for a, r in
            ((math.pi * j / 5, .65 + .5 * chance(seed, j, 7)) for j in range(10))]
    f.shape(m, BARE, ring, o)


def patches(m, f, seed):
    for k in range(9):
        patch(m, f, (chance(seed, k) - .5) * (f.length - 1.6), FLOOR + .2 + 1.45 * chance(seed, k, 2),
              .3 + .5 * chance(seed, k, 3), .18 + .25 * chance(seed, k, 4), seed + k * 3.7, .012 + .002 * k)


def round_the_door(m, f, seed):
    """Photograph 04, the wall round the way out: courses of dark stone left of it, fewer right of it, a band over its arch."""
    spots = ((-1.55, 12.35, .56, .22), (-1.45, 12.78, .5, .2), (-1.6, 13.2, .6, .2), (-1.42, 13.62, .45, .19),
             (-1.65, 14.05, .5, .24), (-2.45, 12.6, .3, .3), (-2.4, 13.4, .28, .35), (1.4, 12.3, .42, .16),
             (1.3, 13.0, .3, .22), (1.95, 12.75, .35, .3), (1.25, 14.3, .22, .35), (2.2, 13.7, .4, .3), (-1.9, 15.0, .35, .2))
    for k, (s, y, wide, high) in enumerate(spots):
        patch(m, f, s, y, wide, high, seed + k * 2.3, .012 + .002 * k)
    for a0, a1, n in ((.33, 1.4, 7), (1.62, 2.75, 7)):
        arc = [a0 + (a1 - a0) * k / n for k in range(n + 1)]
        at = lambda a, r: ((.875 + r) * math.cos(a), 14.48 + (.6 + r) * math.sin(a))
        f.shape(m, BARE, [at(a, .16 + .1 * chance(seed, a, 1)) for a in arc]
                + [at(a, .5 + .22 * chance(seed, a, 2)) for a in arc[::-1]], .04)


def hall(m, f, p):
    """One store: a deep doorway with an arched head and a barrel vault with worn plaster."""
    q = lambda ds, t: f.at(p + ds, -t)
    inner = Frame(q(.95, .4), q(-.95, .4))                # back of the stone frame, a flat head under the arch
    m.panel(PLASTER, inner.a, inner.b, FLOOR - .1, 15.2, [Hole(0, FLOOR - .02, DOOR[0], DOOR[1] + .02, back='open', deep=.01)])
    west, east = Frame(q(-WIDE, FACE), q(-WIDE, BACK)), Frame(q(WIDE, BACK), q(WIDE, FACE))
    north, south = Frame(q(-WIDE, BACK), q(WIDE, BACK)), Frame(q(WIDE, FACE), q(-WIDE, FACE))
    m.panel(PLASTER, south.a, south.b, FLOOR - .1, 15.2,
            [Arch(0, FLOOR - .02, 1.75, 3.0, .6, back='open', deep=FACE - .4)])
    gable = [(1.01 * WIDE * math.cos(a), VAULT + 1.01 * RISE * math.sin(a)) for a in (math.pi * k / 14 for k in range(2, 13))]
    m.face(PLASTER, [south.p(s, max(15.2, y)) for s, y in gable], south.out, [(s, -max(15.2, y)) for s, y in gable])
    round_the_door(m, south, p)
    m.panel(PLASTER, north.a, north.b, FLOOR - .1, VAULT + RISE)
    for k, side in enumerate((west, east)):
        m.panel(PLASTER, side.a, side.b, FLOOR - .1, VAULT)
        patches(m, side, p + k)
        m.solid(side.at(-side.length / 2, -.3), side.at(side.length / 2, -.3), .3, 10.5, VAULT)
    patches(m, north, p + 3)
    m.solid(north.at(-WIDE, -.3), north.at(WIDE, -.3), .3, 10.5, VAULT)
    curve = [(WIDE * math.cos(math.pi * k / 14), VAULT + RISE * math.sin(math.pi * k / 14)) for k in range(15)]
    for (s0, y0), (s1, y1) in zip(curve, curve[1:]):
        x, up = (s0 + s1) / 2, (y0 + y1) / 2 - VAULT
        pts = [(q(s, t)[0], y, q(s, t)[1]) for s, y, t in ((s0, y0, FACE), (s1, y1, FACE), (s1, y1, BACK), (s0, y0, BACK))]
        m.face(PLASTER, pts, (-f.d[0] * x, -up, -f.d[1] * x))
    m.lid(EARTH, [q(-WIDE, FACE), q(WIDE, FACE), q(WIDE, BACK), q(-WIDE, BACK)], FLOOR)
    m.deck(.62, (*q(0, -.3), FLOOR), (*q(0, FACE), FLOOR))
    m.deck(WIDE, (*q(0, FACE), FLOOR), (*q(0, BACK), FLOOR))
