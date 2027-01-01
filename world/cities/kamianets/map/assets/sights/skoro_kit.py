"""Shared walls of the houses in Pavla Skoropadskoho Street (once Suvorova): openings with white frames, belts, quoins.

A Face is one wall seen from outside; heights `h` are metres over its `base`. Colours come from the caller.
"""
import math

from sight_kit import DOWN, UP, Frame, Hole

GLASS, WHITE, KERB = 'glass__3a444d', 'plaster_worn__e8e6df', 'stone_plinth__b4b0a6'


class Win:
    """An opening: middle `s`, sill `h`, width, height, rise of the arch; panes across and up."""

    def __init__(self, s, h, w, high, arch=0.0, panes=2, bars=1, back=GLASS):
        self.s, self.h, self.w, self.high, self.arch = s, h, w, high, arch
        self.panes, self.bars, self.back = panes, bars, back

    def curve(self, grow=0.0, steps=8):
        """Left foot, head, right foot of a line `grow` metres outside of the opening."""
        r, spring = self.w / 2 + grow, self.h + self.high - self.arch
        if not self.arch:
            return [(self.s - r, self.h), (self.s - r, spring + grow), (self.s + r, spring + grow), (self.s + r, self.h)]
        ring = [(self.s - r * math.cos(math.pi * k / steps), spring + (self.arch + grow) * math.sin(math.pi * k / steps))
                for k in range(steps + 1)]
        return [(self.s - r, self.h), *ring, (self.s + r, self.h)]

    def top_at(self, s):
        """Height of the head over a place s."""
        if not self.arch:
            return self.h + self.high
        k = min(1.0, abs(s - self.s) / (self.w / 2))
        return self.h + self.high - self.arch + self.arch * math.sqrt(1 - k * k)


class Face(Frame):
    def __init__(self, a, b, base):
        super().__init__(a, b)
        self.base = base

    def p(self, s, h, o=0.0):
        return super().p(s, self.base + h, o)

    def sheet(self, m, mat, s0, s1, h0, h1, wins=(), o=0.0, deep=.2, edge=None):
        mid = (s0 + s1) / 2
        holes = [Hole(w.s - mid, self.base + w.h, w.w, w.high, w.arch, back=w.back, deep=deep) for w in wins] if m.full else ()
        m.panel(mat, self.at(s0, o), self.at(s1, o), self.base + h0, self.base + h1, holes, edge=edge)

    def quad(self, m, mat, s0, s1, h0, h1, o):
        m.face(mat, [self.p(s0, h0, o), self.p(s1, h0, o), self.p(s1, h1, o), self.p(s0, h1, o)], self.out)

    def slab(self, m, mat, s0, s1, h0, h1, o, back=0.0):
        """A moulding: a box without its back, from `back` to `o` metres before the wall."""
        self.quad(m, mat, s0, s1, h0, h1, o)
        if not m.full and o - back < .1:
            return
        for h, way in ((h1, UP), (h0, DOWN)):
            m.face(mat, [self.p(s0, h, back), self.p(s1, h, back), self.p(s1, h, o), self.p(s0, h, o)], way)
        for s, k in ((s0, -1), (s1, 1)):
            m.face(mat, [self.p(s, h0, back), self.p(s, h1, back), self.p(s, h1, o), self.p(s, h0, o)],
                   (self.d[0] * k, 0, self.d[1] * k))

    def ribbon(self, m, mat, inner, outer, o, back=0.0):
        """A band between two lines [(s, h), ...] with its long edges."""
        for k in range(len(inner) - 1):
            a, b, c, d = inner[k], inner[k + 1], outer[k + 1], outer[k]
            m.face(mat, [self.p(*v, o) for v in (a, b, c, d)], self.out)
            for (p, q), r in (((d, c), a), ((a, b), d)) if m.full else ():
                side = (q[1] - p[1], p[0] - q[0])
                turn = 1 if side[0] * (p[0] - r[0]) + side[1] * (p[1] - r[1]) > 0 else -1
                m.face(mat, [self.p(*p, back), self.p(*q, back), self.p(*q, o), self.p(*p, o)],
                       (self.d[0] * side[0] * turn, side[1] * turn, self.d[1] * side[0] * turn))

    def glaze(self, m, w, frame=WHITE, deep=.2, o=0.0):
        """White bars before the glass; from afar one dark pane."""
        if not m.full:
            m.face(GLASS if w.back == GLASS else w.back, [self.p(s, h, o + .04) for s, h in w.curve(0, 4)], self.out)
            return
        at, r = o - deep + .05, w.w / 2
        line, inside = w.curve(), w.curve(-.07)
        inside = [(s, max(h, w.h)) for s, h in inside]
        for k in range(len(line) - 1):
            m.face(frame, [self.p(*v, at + .01) for v in (line[k], line[k + 1], inside[k + 1], inside[k])], self.out)
        self.quad(m, frame, w.s - r + .05, w.s + r - .05, w.h, w.h + .07, at + .01)
        for k in range(1, w.panes):
            s = w.s - r + w.w * k / w.panes
            self.quad(m, frame, s - .035, s + .035, w.h + .05, w.top_at(s) - .02, at)
        body = w.high - w.arch
        for k in range(w.bars):
            h = w.h + (body if w.arch else body * (.68 if w.bars == 1 else (k + 1) / (w.bars + 1)))
            self.quad(m, frame, w.s - r + .05, w.s + r - .05, h - .035, h + .035, at + .005)

    def sill(self, m, mat, w, grow=.1, out=.1):
        if m.full:
            self.slab(m, mat, w.s - w.w / 2 - grow, w.s + w.w / 2 + grow, w.h - .1, w.h, out)


def lid(m, mat, ring, y, way=UP):
    m.lid(mat, ring, y, way)
