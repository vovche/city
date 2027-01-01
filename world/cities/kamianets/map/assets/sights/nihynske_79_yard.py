"""Round Nihynske shose 79: the steps of the old entrance, kerb strip, paving before the door, weeds, a post."""
from nihynske_79_parts import BASE, CONCRETE, WIRE
from sight_kit import bush, leaves, sprout

PAVING, GREEN = 'floor_stone_plinth__aaa8a3', 'plain__5d7a3c'
STEPS = ((4.55, 9.0, 3.0, -.7), (4.95, 8.6, 2.62, -.53), (5.33, 8.22, 2.25, -.34), (5.7, 7.85, 1.88, -.14))


def steps(m, f, grade):
    """Four slabs that lead to a door walled up long ago: from, to, how far out, height of the top; photograph 01."""
    low = min(grade(*f.at(s, 3)) for s in (4.5, 9)) - .5
    for s0, s1, out, top in STEPS:
        if m.full or top > -.4:
            f.block(m, CONCRETE, s0, s1, low, BASE + top - (.05 if m.full else 0), .08, out - (.03 if m.full else 0))
        if m.full:
            f.block(m, 'stone_plinth__8d8a82', s0 - .02, s1 + .02, BASE + top - .05, BASE + top, .08, out)
    top, ground = BASE + STEPS[-1][3], lambda s, o: grade(*f.at(s, o))
    m.deck(1.07, (*f.at(6.77, 3.2), ground(6.77, 3.2)), (*f.at(6.77, 1.95), top), (*f.at(6.77, .1), top))
    for s0, s1 in ((4.35, 5.7), (9.2, 7.85)):
        m.deck(.9, (*f.at(s0, 1.0), ground(s0, 1.0)), (*f.at(s1, 1.0), top))


def sheet(m, f, grade, s0, s1, o0, o1, cell=1.25, lift=.045, mat=PAVING):
    """A thin floor that follows the ground."""
    n, k = max(1, round((s1 - s0) / cell)), max(1, round((o1 - o0) / cell))
    at = lambda i, j: f.at(s0 + (s1 - s0) * i / n, o0 + (o1 - o0) * j / k)
    for i in range(n):
        for j in range(k):
            ring = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
            for tri in (ring[:3], [ring[0], ring[2], ring[3]]):
                m.face(mat, [(x, grade(x, z) + lift, z) for x, z in tri], (0, 1, 0))


def yard(m, west, south, grade):
    steps(m, south, grade)
    if not m.full:
        return
    sheet(m, west, grade, 9.4, 16.2, .9, 7.0)
    sheet(m, west, grade, 16.2, 25.0, 2.9, 7.0)
    for s0, s1 in ((.3, 10.4), (14.6, 24.9)):                     # the strip of concrete along the foot of the wall
        sheet(m, west, grade, s0, s1, .09, .85, 1.25, .06, 'floor_stone_plinth__8f8c84')
    sheet(m, south, grade, .1, 4.5, .09, .85, 1.25, .06, 'floor_stone_plinth__8f8c84')
    for k in range(46):                                           # grass between the strip and the paving, as in 01
        s, o = 16.6 + 8.0 * (k * .618 % 1), 1.0 + 1.6 * (k * .7549 % 1)
        c = west.at(s, o)
        sprout(m, GREEN, c, grade(*c) - .02, .22, .2 + .2 * (k * .27 % 1), 4, k)
    for s, o, r, h in ((.4, 1.7, .5, .8), (1.9, 1.5, .55, .65), (3.2, 1.6, .45, .5), (-1.2, .2, .5, .7),
                       (-3.2, -.6, .5, .6), (17.3, 1.5, .3, .35), (22.0, 1.6, .35, .4)):
        c = west.at(s, o)
        leaves(m, c, grade(*c) - .05, r, h)
    for s, o, h in ((-1.6, 2.6, 1.4), (-4.4, 1.2, 1.5)):
        bush(m, west.at(s, o), h)
    c = west.at(-.6, 2.8)                                         # the charred post of 02
    m.box(WIRE, c, west.d, .09, .08, grade(*c) - .5, BASE + 1.4)
    m.solid(west.at(-.86, 2.8), west.at(-.34, 2.8), .26, grade(*c) - .5, BASE + 1.4)
