"""The front yard of the church of St Nicholas: lamps with glass globes, a bed of roses behind a white kerb and small
round bushes on the north side of the path (armenian-church/05, nicholas-greek/15 and 08). guess: the exact places.
"""
from sight_kit import UP, Frame, ball, bush, lathe, leaves, sprout
from sky import drawn, knit, thread

IRON, GLOBE = 'metal_painted__1f2022', 'plain__dfe3e0'
KERB, EARTH = 'plaster_worn__e4e2dc', 'plain__4b3d2f'
ROSES = 'plain__b3263a', 'plain__d9d5cb', 'plain__c9607e'
BED = ((-15.4, -4.7), (-15.4, -2.05), (-9.2, -2.05), (-8.7, -2.6), (-8.7, -4.7))


def lamp(m, c, y):
    """A black post of 2.4 m under a glass globe."""
    had = drawn(m)
    lathe(m, IRON, c, y, [(.09, -.2), (.09, .12), (.04, .18), (.035, 2.02), (.08, 2.06), (.08, 2.12)], 8)
    ball(m, GLOBE, (c[0], y + 2.25, c[1]), .145, 12 if m.full else 6)
    thread(m, IRON, [(c[0] + s, y + 2.25, c[1]) for s in (-.12, .12)])       # inside the globe: a post as wide as it
    knit(m, had, IRON)
    m.round_solid(c, .08, y - .2, y + 2.3)


def bed(m, p, grade):
    """Dug earth 8 cm over the lawn between white kerbs, rose bushes in three rows."""
    ring = [p.at(*q) for q in BED]
    m.lid(EARTH, ring, lambda x, z: grade(x, z) + .08, UP)
    for a, b in zip(ring, ring[1:] + ring[:1]):
        f = Frame(a, b)
        count = max(1, round(f.length / 1.6)) if m.full else 1
        for k in range(count):
            s0, s1 = (-f.length / 2 + f.length * q / count for q in (k, k + 1))
            y = max(grade(*f.at(s)) for s in (s0, s1))
            f.block(m, KERB, s0 - .05, s1 + (.05 if k == count - 1 else 0), y - .3, y + .17 + .002 * (k % 2), -.06, .06)
    for k in range(18):
        s, o = -14.9 + 1.12 * (k % 6) + .3 * (k // 6 % 2), -2.5 - .85 * (k // 6) - .12 * (k % 2)
        c, tall = p.at(s, o), .42 + .1 * (k * 3 % 4)
        y = grade(*c) + .06
        leaves(m, c, y, .34, tall, 'plain__4a6936')
        for q in range(5) if m.full else ():
            d = (.24 * ((q * .618) % 1 - .5) * 2, .24 * ((q * .382 + .2) % 1 - .5) * 2)
            sprout(m, ROSES[(k + q // 3) % 3], (c[0] + d[0], c[1] + d[1]), y + tall * .82, .08, .1, 4, q)


def garden(m, p, grade):
    for s in (-16.3, -8.1):
        c = p.at(s, -1.6)
        lamp(m, c, grade(*c))
    bed(m, p, grade)
    for s in (-7.2, -6.3, -5.4):
        c = p.at(s, -1.95)
        leaves(m, c, grade(*c), .36, .62, 'plain__3f6130')
    bush(m, p.at(-7.4, -5.4), 2.2)
    bush(m, p.at(7.6, -8.4), 1.5)
