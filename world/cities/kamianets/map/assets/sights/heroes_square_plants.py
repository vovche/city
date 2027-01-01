"""Plants of Heroes' Square: slim thujas and the bed of red tulips."""
import math
import random

from heroes_square_parts import wedge
from sight_kit import UP, lathe

THUJA = ('plain__33502a', 'plain__3c5a2f')
TULIPS, LEAF, SOIL = ('plain__c4161c', 'plain__d3222a'), ('plain__5f9a3c', 'plain__6ba645'), 'plain__4a7a30'


def thuja(m, c, y, height, k=0):
    """A slim evergreen column; `k` varies its turn and colour."""
    r = height * .1
    rows = [(r * .7, -.05), (r, .2), (r, .7), (r * .6, .93), (.02, 1)]
    if m.full:
        rows = [(r * .65, -.05), (r * .95, .07), (r * .9, .18), (r * 1.03, .32), (r * .95, .48), (r, .62), (r * .92, .76),
                (r * .74, .88), (r * .42, .96), (.02, 1)]
    lathe(m, THUJA[k % 2], c, y, [(q, h * height) for q, h in rows], 9, k * 1.3)


def tulips(m, grade, c, half, wide):
    """A bed of red tulips: heads over a thicket of leaves."""
    corners = [(c[0] + u * half, c[1] + v * wide) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    y = grade
    for a, b in zip(corners, corners[1:] + corners[:1]):
        wedge(m, 'stone_plinth__a7a294', a, b, (y(*a) - .5, y(*b) - .5), (y(*a) + .12, y(*b) + .12), .08)
    for k in range(6):
        x0, x1 = (c[0] - half + 2 * half * q / 6 for q in (k, k + 1))
        m.face(SOIL, [(x, y(x, z) + h, z) for x, z, h in (
            (x0, c[1] - wide, .1), (x1, c[1] - wide, .1), (x1, c[1] + wide, .1), (x0, c[1] + wide, .1))], UP)
    step, chance = .28 if m.full else 1.3, random.Random(4)
    across, down = int(2 * half / step), int(2 * wide / step)
    for i in range(across):
        for j in range(down):
            a, q = chance.random(), chance.random()
            x, z = (o - r + .07 + (n + e) * (2 * r - .14) / many for o, r, n, e, many in (
                (c[0], half - .1, i, a, across), (c[1], wide - .1, j, q, down)))
            if not m.full:
                m.box(TULIPS[0], (x, z), (1, 0), .3, .3, y(x, z) + .1, y(x, z) + .4)
                continue
            foot, top, turn = y(x, z) + .08, y(x, z) + .34 + .13 * chance.random(), chance.random() * 6
            for k, t in enumerate((turn, turn + 2.1, turn + 4.2)):
                near = (x + .075 * math.cos(t), z + .075 * math.sin(t))
                spike(m, LEAF[(i + j + k) % 2], near, foot, foot + .2 + .06 * k + .06 * q, .046, t)
            spike(m, LEAF[0], (x, z), foot, top + .02, .012, turn)
            cup(m, TULIPS[chance.randrange(2)], (x, z), top, .04 + .008 * a, turn)


def spike(m, mat, c, y0, y1, r, turn):
    p = [(c[0] + r * math.cos(turn + k * 2.094), y0, c[1] + r * math.sin(turn + k * 2.094)) for k in range(3)]
    for k in range(3):
        a, b = p[k], p[(k + 1) % 3]
        m.face(mat, [a, b, (c[0], y1, c[1])], (a[0] + b[0] - 2 * c[0], .02, a[2] + b[2] - 2 * c[1]))


def cup(m, mat, c, y, r, turn):
    """The flower of a tulip: round below, a little narrower and blunt above."""
    rings = [[(c[0] + s * math.cos(turn + k * 1.2566), y + h, c[1] + s * math.sin(turn + k * 1.2566)) for k in range(5)]
             for s, h in ((r, .03), (r * .72, .085))]
    for k in range(5):
        a, b, d, e = rings[0][k], rings[0][k - 1], rings[1][k - 1], rings[1][k]
        out = (a[0] + b[0] - 2 * c[0], a[2] + b[2] - 2 * c[1])
        m.face(mat, [a, b, (c[0], y, c[1])], (out[0], -.05, out[1]))
        m.face(mat, [a, b, d, e], (out[0], .01, out[1]))
    m.face(mat, rings[1], UP)
