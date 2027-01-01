"""Parts of the church of St Nicholas: its plan, grilles, downpipes, the buttress and the side door.

Heights are metres over the yard before the west front; the yard itself lies 0.1 m lower there, 0.25 m at the altar.
Plan: `at(s, o)` is `s` metres from the west front towards the altar and `o` metres south of the axis.
"""
import math

from nevsky_parts import bar
from sight_kit import Frame, lathe, leaves

WALL, PLINTH = 'plaster_worn__e9e9e6', 'stone_rubble__5f594f'
GLASS, WHITE, ZINC = 'glass__252b30', 'metal_painted__e8e8e4', 'roof_tin__9ba3a7'
HALF, L = 3.64, 9.45                       # half the width; the nave ends and the altar begins
SOFFIT = 5.66
_SHAPE = [(L + 2.3 * (1 - (o / 3) ** 2.4) ** (1 / 2.4), o) for o in (3.0, 2.78, 2.3, 1.42, .56)]
APSE = _SHAPE + [(s, -o) for s, o in reversed(_SHAPE)]
# The eaves, read off photograph 08 corner by corner: they stand out most in the south-east.
EDGE = [(L, 4.06), (11.9, 2.45), (12.3, 1.15), (12.2, -.6), (11.4, -2.3), (10.7, -3.5), (L, -4.06)]


class Plan:
    """The axis of the church: the middle of its front and the direction to the altar."""

    def __init__(self, start, d):
        size = math.hypot(*d)
        self.c, self.d = start, (d[0] / size, d[1] / size)
        self.n = (-self.d[1], self.d[0])

    def at(self, s, o=0.0):
        return self.c[0] + self.d[0] * s + self.n[0] * o, self.c[1] + self.d[1] * s + self.n[1] * o

    def wall(self, s, k):
        """A frame of 2 m round s on the south (1) or north (-1) wall."""
        return Frame(self.at(s - k, k * HALF), self.at(s + k, k * HALF))


def curl(s, y, r, turn, k):
    """A flat spiral of a forged grille."""
    return [(s + k * r * (1 - t / 11) * math.cos(turn + t * .8), y + r * (1 - t / 11) * math.sin(turn + t * .8))
            for t in range(9)]


def grille(m, f, w, y0, y1, o, frame):
    """A window behind white rods that swell below, scrolls between them; a sill."""
    if not m.full:
        return
    h, back = y1 - y0, o - .14
    for s in (-w / 2 + .04, 0, w / 2 - .04):
        f.block(m, frame, s - .035, s + .035, y0, y1, back - .05, back)
    for y in (y0 + .04, y0 + h * .72, y1 - .04):
        f.block(m, frame, -w / 2, w / 2, y - .035, y + .035, back - .05, back + .012)
    f.block(m, 'metal_painted__4a2c26' if o > 0 else WALL, -w / 2 - .06, w / 2 + .06, y0 - .05, y0 + .01, min(o, 0) - .2, .1)
    for k in range(7):
        s = -w / 2 + .05 + (w - .1) * k / 6
        belly = [(0, 0), (.06, .09), (.16, .13), (.26, .07), (.36, 0)]
        rod = [f.p(s, y0 + .03 + h * t, o + v) for t, v in belly]
        bar(m, WHITE, rod + ([f.p(s, y1 - .03, o)] if k % 3 == 0 else []), .018)
    for t in (.03, .36, .97):
        bar(m, WHITE, [f.p(-w / 2, y0 + h * t, o), f.p(w / 2, y0 + h * t, o)], .022)
    for k in (-1, 1):
        for s, t, r, turn in ((.25, .86, .1, 1.2), (.1, .72, .085, -2), (.27, .56, .09, 2), (.1, .47, .07, 1)):
            bar(m, WHITE, [f.p(a, b, o) for a, b in curl(k * s * w, y0 + h * t, r, turn, k)], .016)


def downpipe(m, f, y, mat, reach=.42, foot=.1):
    """A pipe from the gutter to a hand over the yard, bent at both ends."""
    if not m.full:
        f.block(m, mat, -.06, .06, y + foot, y + 5.1, .05, .17)
        m.beam(mat, f.p(0, y + 5.04, .1), f.p(0, y + 5.64, reach), .12)
        return
    lathe(m, mat, f.at(0, reach), y, [(.06, 5.42), (.1, 5.5), (.1, 5.68)], 8)
    m.beam(mat, f.p(0, y + 5.46, reach), f.p(0, y + 5.02, .12), .11)
    lathe(m, mat, f.at(0, .12), y, [(.06, foot), (.06, 5.06)], 8)
    m.beam(mat, f.p(0, y + foot + .04, .12), f.p(0, y + foot - .14, .36), .11)
    for h in (1.5, 3.2, 4.7):
        lathe(m, mat, f.at(0, .12), y, [(.075, h), (.075, h + .05)], 8)


def buttress(m, p, y):
    """The support of the south wall under a sheet of zinc."""
    s0, s1, o1 = 5.07, 6.15, 4.57
    f = Frame(p.at(s1, HALF + 1), p.at(s1, HALF))
    side = lambda o: HALF + .5 - o
    f.shape(m, WALL, [(side(o1), y + .25), (side(3.6), y + .25), (side(3.6), y + 4.42), (side(o1), y + 3.6)], 0, s1 - s0)
    w = p.wall((s0 + s1) / 2, 1)
    w.block(m, PLINTH, -.54, .54, y - 1.5, y + .25, -.05, o1 - HALF)
    m.beam(ZINC, w.p(-.04, y + 4.58, -.03), w.p(-.04, y + 3.6, 1.12), 1.46, .03)
    m.solid(w.at(-.54, .47), w.at(.54, .47), .47, y - 1.5, y + 4.4)


def side_door(m, p, y):
    """A slab, a fanlight and flowers in the reveal of the small door and before it."""
    f = p.wall(2.66, 1)
    f.block(m, 'stone_plinth__b9aca2', -.3, 2.0, y - .6, y - .035, -.02, .92)
    if not m.full:
        return
    fan = [(.42 * math.cos(math.pi * k / 8), y + 1.67 + .42 * math.sin(math.pi * k / 8)) for k in range(9)]
    f.shape(m, GLASS, fan, -.37)
    f.block(m, 'wood_raw__6d4526', -.03, .03, y + 1.62, y + 2.12, -.4, -.34)
    f.block(m, 'wood_raw__6d4526', -.52, .52, y + 1.58, y + 1.66, -.4, -.33)
    f.block(m, PLINTH, -.55, .55, y - .1, y + .32, -.41, -.01)
    for s, o, h, mat in ((-.32, .1, 1.3, 'plain__b8669c'), (-.36, .13, .46, 'plain__d5d9c9'), (.12, .2, .26, 'plain__7d4a38')):
        c = f.at(s, o)
        lathe(m, 'plain__cfc9bf' if h > 1 else 'plain__8a5a44', c, y, [(.09, h - .16), (.15, h + .05), (.02, h + .06)]
              if h > 1 else [(.1, -.1), (.13, h), (.02, h + .02)], 8)
        for k in range(7):
            a, r = 2.4 * k, .06 * k ** .6
            leaves(m, (c[0] + r * math.cos(a), c[1] + r * math.sin(a)), y + h - .02 * k, .1, .2 - .012 * k,
                   'plain__4f6b3a' if k % 3 == 2 else mat)
    for k in (-1, 1):
        m.beam('metal_painted__26282a', f.p(-.32, y + 1.8, .1), f.p(-.32 + .13 * k, y + 1.36, .1), .012)
    m.beam('metal_painted__26282a', f.p(-.32, y + 1.8, -.38), f.p(-.32, y + 1.8, .11), .02)
