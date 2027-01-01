"""Windows of the former commercial bank: tall arched ones in coloured fields, narrow ones in moulded surrounds."""
import math

from boys_gymnasium_kit import archivolt, quad
from commercial_bank_parts import DARK, FRAME, GLASS, ORANGE, WHITE, slab
from sight_kit import Hole

SILL, HEAD = 4.58, 7.54                              # the tall windows upstairs


class Arch(Hole):
    """A round-headed opening; from afar its head has three sides."""

    def top(self, grow=0.0, steps=6):
        return super().top(grow, max(steps, 3))


class Basket(Hole):
    """An opening under a flat arch with round shoulders."""

    def top(self, grow=0.0, steps=12):
        half, rise, spring = self.w / 2 + grow, self.arch + grow, self.y + self.h - self.arch
        steps = max(steps, 6)
        turn = [math.pi * k / steps for k in range(steps + 1)]
        return [(self.s + half * math.copysign(abs(math.cos(a)) ** .68, math.cos(a)), spring + rise * abs(math.sin(a)) ** .68)
                for a in turn]

    def border(self, m, f, grow, wide, o):
        """A flat moulding round it, `grow` metres from its edge."""
        loops = [[(self.s + k + self.w / 2, self.y), *self.top(k), (self.s - k - self.w / 2, self.y)] for k in (grow, wide)]
        for a, b, c, d in zip(loops[0], loops[1], loops[1][1:], loops[0][1:]):
            m.face(WHITE, [f.p(*q, o) for q in (a, b, c, d)], f.out)
            for (u, v), k in (((b, c), 1), ((a, d), -1)) if m.full else ():
                out = ((u[0] + v[0]) / 2 - self.s, (u[1] + v[1]) / 2 - self.y - self.h / 2)
                m.face(WHITE, [f.p(*u, o), f.p(*v, o), f.p(*v, 0), f.p(*u, 0)],
                       (f.d[0] * out[0] * k, out[1] * k, f.d[1] * out[0] * k))


def bars(m, f, s, y, w, h, uprights, levels, wide=.07, o=-.06, mat=FRAME):
    """The frame of a window: its border, uprights (place from the middle, foot, top) and levels over the sill."""
    if not m.full:
        return
    for k in (-1, 1):
        quad(m, f, mat, s + k * (w - wide) / 2 - wide / 2, s + k * (w - wide) / 2 + wide / 2, y, y + h, o)
    for u, y0, y1 in uprights:
        quad(m, f, mat, s + u - wide * .4, s + u + wide * .4, y + y0, y + y1, o + .01)
    for level in (.0, *levels):
        quad(m, f, mat, s - w / 2, s + w / 2, y + level, y + level + wide, o + .02)


def tall_window(m, f, s, y=SILL, w=.95, h=HEAD - SILL, trim=WHITE, mat=FRAME):
    """An arched window: two leaves with small panes at both ends, a wide pane, a fan in the head."""
    arch = w / 2
    if m.full:
        bars(m, f, s, y, w, h - arch, [(0, 0, h * .64)], [h * .14, h * .51, h * .64], mat=mat)
        quad(m, f, mat, s - w * .49, s + w * .49, y + h * .8, y + h * .8 + .05, -.04)
        quad(m, f, mat, s - .025, s + .025, y + h * .8, y + h - .03, -.05)
        rim = [[(s + r * math.cos(math.pi * k / 6), y + h - arch + r * math.sin(math.pi * k / 6)) for k in range(7)]
               for r in (arch, arch - .07)]
        for a, b, c, d in zip(rim[0], rim[0][1:], rim[1][1:], rim[1]):
            m.face(mat, [f.p(*q, -.06) for q in (a, b, c, d)], f.out)
    return Arch(s, y, w, h, arch, back=GLASS, deep=.1, trim=trim, sill=trim is not None)


def capped_window(m, f, s, y=.84, w=.72, h=1.7):
    """A square-headed window under a white arch with a keystone: the wing, downstairs."""
    top, x = y + h, w / 2 + .17
    bars(m, f, s, y, w, h, [(0, 0, h * .72)], [h * .72])
    for k in (-1, 1):
        a, b = sorted((s + k * w / 2, s + k * x))
        slab(m, f, WHITE, a, b, y - .1, top, .07)
    turn = [math.pi * k / 8 for k in range(9)]
    outer = [(s + x * math.cos(a), top + .34 * math.sin(a)) for a in turn]
    f.shape(m, WHITE, outer, .07, .07 if m.full else 0)
    for (a, b), (c, d) in zip(zip(outer, turn), zip(outer[1:], turn[1:])) if m.full else ():
        lower = [(s + (x - .13) * math.cos(q), top + .2 * math.sin(q)) for q in (b, d)]
        m.face(WHITE, [f.p(*q, .1) for q in (a, c, lower[1], lower[0])], f.out)
    slab(m, f, WHITE, s - .1, s + .1, top + .12, 3.24, .13)
    slab(m, f, WHITE, s - x - .06, s + x + .06, y - .16, y - .06, .12)
    return Hole(s, y, w, h, back=GLASS, deep=.1)


def surround(m, f, s, y, w, h, side=.32, o=.08, key=.34):
    """Moulded white jambs and a head with round shoulders and a keystone round a square opening."""
    top = y + h
    for k in (-1, 1):
        a, b = sorted((s + k * w / 2, s + k * (w / 2 + side)))
        slab(m, f, WHITE, a, b, y - .08, top, o)
        slab(m, f, WHITE, a + side * .3, b - side * .3, y - .08, top, o + .04, o) if m.full else None
    r, x = side * .95, w / 2 + side
    left = [(s - x + r * (1 - math.cos(a)), top + side - r + r * math.sin(a)) for a in (0, .52, 1.05, math.pi / 2)]
    right = [(2 * s - q, v) for q, v in reversed(left)]
    f.shape(m, WHITE, [(s - x, top), *left, *right, (s + x, top)], o, o if m.full else 0)
    slab(m, f, WHITE, s - .13, s + .13, top + .04, top + side + key, o + .06)
    if m.full:
        slab(m, f, WHITE, s - w / 2, s + w / 2, top + side * .4, top + side * .65, o + .035, o)
    return s - x, s + x


def bay_window(m, f, s, field=ORANGE, w=.95, trim=True):
    """An arched window upstairs in its coloured field under a white archivolt, with the panel below; `trim`: a white
    moulding between the glass and the field."""
    half = w / 2
    spring, r = HEAD - half, .76
    steps = 10 if m.full else 4
    head = [(s + r * math.cos(math.pi * k / steps), spring + r * math.sin(math.pi * k / steps)) for k in range(steps + 1)]
    inner = [(s + half * math.cos(math.pi * k / steps), spring + half * math.sin(math.pi * k / steps)) for k in range(steps + 1)]
    for k in range(steps):
        m.face(field, [f.p(*q, .02) for q in (inner[k], head[k], head[k + 1], inner[k + 1])], f.out)
    for k in (-1, 1):
        a, b = sorted((s + k * half, s + k * r))
        quad(m, f, field, a, b, SILL, spring, .02)
        for y in (4.62, 5.35) if m.full else ():
            slab(m, f, WHITE, a, b, y, y + .3, .05)
        slab(m, f, WHITE, s + k * .9 - .11, s + k * .9 + .11, SILL, spring, .07)
        slab(m, f, WHITE, s + k * .9 - .108, s + k * .9 + .108, spring, spring + .14, .13)
        if trim:
            a, b = sorted((s + k * half, s + k * (half + .085)))
            slab(m, f, WHITE, a, b, SILL, spring, .07)
    if trim:
        archivolt(m, f, WHITE, s, spring, half, half + .085, .07)
    archivolt(m, f, WHITE, s, spring + .1, r, r + .13, .09)
    slab(m, f, WHITE, s - .1, s + .1, HEAD + .06, 8.24, .14)
    quad(m, f, field, s - .74, s + .74, 3.93, 4.4, .02)
    if m.full:
        quad(m, f, WHITE, s - .63, s + .63, 4.0, 4.33, .035)
        quad(m, f, field, s - .57, s + .57, 4.05, 4.28, .05)
        rose = [(s + .1 * math.cos(k * math.pi / 4), 4.165 + .1 * math.sin(k * math.pi / 4)) for k in range(8)]
        f.shape(m, WHITE, rose, .08, .03)
    slab(m, f, WHITE, s - .62, s + .62, SILL - .1, SILL, .15)
    return tall_window(m, f, s, w=w, trim=None, mat=FRAME if trim else DARK)
