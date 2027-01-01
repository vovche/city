"""What stands on the pavement of the corner: lamps with two globes, an old lamp post, a notice stand, a board on legs, steps with a landing.

In the metres of the house (see lesi_30.py): x north along Lesi Ukrainky street, z out to it.
"""
import math

from block_letters import write
from boys_gymnasium_kit import quad
from commercial_bank_parts import Side, slab, turned
from heroes_square_parts import globe
from sight_kit import flight
from sky import drawn, knit, thread

IRON, PALE, STONE = 'metal_painted__2f3133', 'metal_painted__9fa3a4', 'stone_plinth__8b8884'
TREES, PAVING = ((700.8, -316), (700.8, -339), (700.8, -350)), 'floor_paving__8f8c88'
WHITE, RED, BLUE = 'metal_painted__f0eeea', 'metal_painted__c33a45', 'metal_painted__2f62b5'


def two_globes(m, c, y, turn):
    """A slim black post with two white globes on bent arms."""
    had = drawn(m)
    turned(m, IRON, c, [(.16, y - .3), (.15, y + .25), (.07, y + .5), (.05, y + 4.0), (.03, y + 4.35)], 10)
    d = (math.cos(turn), math.sin(turn))
    for k in (-1, 1):
        at = lambda r: (c[0] + d[0] * r * k, c[1] + d[1] * r * k)
        line = [(*at(0), y + 3.75), (*at(.3), y + 4.2), (*at(.62), y + 4.05)]
        for (a, b, h), (p, q, v) in zip(line, line[1:]):
            m.beam(IRON, (a, h, b), (p, v, q), .05)
        x, z = at(.62)
        globe(m, WHITE, (x, y + 3.85, z), .2, 12 if m.full else 5, 8 if m.full else 3)
        thread(m, WHITE, [(c[0], y + 2.9, c[1]), *((a, h, b) for a, b, h in line)])
    knit(m, had, IRON, WHITE)
    m.round_solid(c, .27, y - .3, y + 4)


def old_lamp(m, c, y):
    """The tall painted post of the street in a cast-iron foot, its lamp over the road."""
    m.box(IRON, c, (1, 0), .38, .38, y - .4, y + .2)
    m.box(IRON, c, (1, 0), .3, .3, y + .2, y + 1.35)
    m.box(IRON, c, (1, 0), .36, .36, y + 1.35, y + 1.5)
    turned(m, PALE, c, [(.17, y + 1.5), (.1, y + 2.1), (.07, y + 7.6)], 10)
    m.beam(PALE, (c[0], y + 7.5, c[1]), (c[0], y + 8.6, c[1] + 1.7), .07)
    m.beam(PALE, (c[0], y + 8.6, c[1] + 1.65), (c[0], y + 8.75, c[1] + 2.35), .17)
    m.round_solid(c, .4, y - .4, y + 7)


def stand(m, c, y, turn):
    """A notice stand under a little roof."""
    d = (math.cos(turn), math.sin(turn))
    f = Side((c[0] - d[0] * .75, c[1] - d[1] * .75), (c[0] + d[0] * .75, c[1] + d[1] * .75))
    for s in (.03, 1.47):
        f.block(m, PALE, s - .03, s + .03, y - .3, y + 2.1, -.03, .03)
    f.block(m, 'metal_painted__d8dcd6', .06, 1.44, y + .95, y + 1.95, -.03, .03)
    for k, (s, h, w, v, mat) in enumerate(((.12, 1.5, .5, .38, '7fb06a'), (.68, 1.5, .3, .38, 'e0c25a'), (1.03, 1.45, .35, .43, '7fa9c4'),
                                           (.12, 1.02, .3, .4, 'e0c25a'), (.48, 1.0, .55, .42, '6f8fb8'), (1.08, 1.02, .3, .36, '7fb06a'))):
        quad(m, f, 'metal_painted__' + mat, s, s + w, y + h, y + h + v, .035)
    f.block(m, IRON, -.08, 1.58, y + 2.08, y + 2.14, -.25, .3)
    m.solid(f.at(0), f.at(1.5), .3, y - .3, y + 2.1)


def pointer(m, c, y, turn):
    """The board by the kerb with a red arrow to the house."""
    d = (math.cos(turn), math.sin(turn))
    f = Side((c[0] - d[0] * .65, c[1] - d[1] * .65), (c[0] + d[0] * .65, c[1] + d[1] * .65))
    f.block(m, 'metal_painted__7d7f80', .25, 1.05, y - .3, y + .5, -.1, .1)
    f.block(m, IRON, 0, 1.3, y + .5, y + 2.3, -.12, .12)
    quad(m, f, 'metal_painted__d9d3c3', .06, 1.24, y + .56, y + 2.24, .13)
    write(m, f, 'metal_painted__7a3b2c', 'АПТЕКА', .16, y + 1.72, .13, .24, .17, .14)
    for k in range(4):
        quad(m, f, 'metal_painted__7d7f80', .2, 1.08 - .12 * (k % 2), y + 1.52 - .14 * k, y + 1.56 - .14 * k, .14)
    f.shape(m, RED, [(.14, y + .8), (.4, y + .66), (.4, y + .74), (1.14, y + .74), (1.14, y + .86), (.4, y + .86), (.4, y + .94)], .14)
    m.solid(f.at(0), f.at(1.3), .3, y - .3, y + 2.3)


def one_way(m, c, y, turn):
    """A post with the sign "one-way street"."""
    d = (math.cos(turn), math.sin(turn))
    f = Side((c[0] - d[0] * .35, c[1] - d[1] * .35), (c[0] + d[0] * .35, c[1] + d[1] * .35))
    m.beam(PALE, (*c[:1], y - .3, c[1]), (*c[:1], y + 3.0, c[1]), .08)
    f.block(m, BLUE, 0, .7, y + 2.2, y + 2.9, .05, .08)
    f.shape(m, WHITE, [(.3, y + 2.28), (.4, y + 2.28), (.4, y + 2.55), (.52, y + 2.55), (.35, y + 2.82), (.18, y + 2.55), (.3, y + 2.55)], .085)
    m.round_solid(c, .27, y - .3, y + 2.9)


def landing(m, ground):
    """The steps by the corner and the level piece of pavement before the shop windows, black at its edge to the crossing."""
    s0, s1, out, top = 1.9, 9.5, 6.2, .5
    m.lid('floor_paving__a3a09b', [(s0, 0), (s0, out), (s1, out), (s1, 0)], top)
    for a, b in (((s0, out), (s1, out)), ((s0, 0), (s0, out))):
        f = Side(a, b)
        quad(m, f, 'stone_plinth__2f2f31', 0, f.length, -1.6, top, 0)
        slab(m, f, STONE, 0, f.length, top - .04, top + .02, .03)
    low = ground(s0 - 1.5, 3.2)
    flight(m, STONE, (s0 - 1.5, 3.2), (s0, 3.2), 1.7, min(low, top - .3), top)
    m.deck(out / 2, (s0, out / 2, top), (s1, out / 2, top), (s1 + 2.2, out / 2, ground(s1 + 2.2, 3)))


def pavement(m, ground, spot):
    """Paving from the house to the kerbs of both streets, just under the pavements of the map; a square of earth stays round a tree
    (map/edits/lesi-soborna-corner.json)."""
    columns, rows = (689.2, 692.0, 694.6, 697.2, 699.6, 702.2), [-352.0 + 2.4 * k for k in range(20)] + [-304.4, -301.7, -299.0]
    hump = spot(697.4, -307.5)                             # the ground bulges here between the corners of its grid
    cells = [(a, b, c, d) for a, b in zip(columns, columns[1:]) for c, d in zip(rows, rows[1:])]
    cells += [(646.0 + 3.6 * k, 649.6 + 3.6 * k, c, d) for k in range(12) for c, d in ((-304.6, -301.7), (-301.7, -299.0))]
    for a, b, c, d in cells:
        if not any(a < x < b and c < z < d for x, z in TREES):
            m.lid(PAVING, [spot(a, c), spot(b, c), spot(b, d), spot(a, d)], lambda x, z: ground(x, z) + .045 + .09 * max(0, 1 - math.dist((x, z), hump) / 5))


def street(m, ground, spot):
    """`spot` turns a place on the map into the metres of the house. The lamps and the board stand up to 5 m nearer to the house
    than on the photograph: the streets of the map run closer to it."""
    for (x, z), turn in (((694.6, -300.4), .38), ((683.0, -300.2), .3), ((671.0, -300.4), .3)):
        c = spot(x, z)
        two_globes(m, c, ground(*c), turn)
    c = spot(701.5, -329.0)
    old_lamp(m, c, ground(*c))
    c = spot(698.4, -301.4)
    stand(m, c, ground(*c), .53)
    c = spot(701.2, -310.6)
    pointer(m, c, ground(*c), math.pi / 2 - .15)
    c = spot(718.9, -304.0)
    one_way(m, c, ground(*c), math.pi / 2)
