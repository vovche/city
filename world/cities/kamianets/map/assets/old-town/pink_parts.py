"""Mouldings, windows, balconies and ironwork of the two pink houses on Troitska Square (pink_long.py, pink_narrow.py).

`s` runs along a wall frame of town_kit, `y` is a height of the map, `o` metres out of the wall.
"""
import copy
import math

from old_walls import sashes
from town_kit import GLASS, IRON, PALE, WHITE, Frame, Hole, triangulate

WALNUT, RED = 'wood_planks__60372b', 'wood_planks__7a3029'
PIPE, RUST = 'metal_painted__7c7f80', 'metal_painted__553029'


class Arch(Hole):
    """An opening whose top stays round in the far model."""

    def top(self, grow=0.0, steps=6):
        return super().top(grow, max(steps, 4))


class Triple(Hole):
    """Three lights under one lintel, the middle one with a round top."""

    def __init__(self, s, y, w, h, middle, **more):
        super().__init__(s, y, w, h, middle, GLASS, **more)

    def top(self, grow=0.0, steps=6):
        steps = max(steps, 4)
        half, r, head = self.w / 2 + grow, self.arch + grow, self.y + self.h - self.arch
        arc = [(r * math.cos(math.pi * i / steps), max(grow, r * math.sin(math.pi * i / steps))) for i in range(steps + 1)]
        return [(self.s + half, head + grow)] + [(self.s + x, head + y) for x, y in arc] + [(self.s - half, head + grow)]


def shifted(f, o):
    """The same wall line `o` metres further out, with the same `s`."""
    return Frame(f.at(-f.length / 2, o), f.at(f.length / 2, o))


def wall(m, f, mat, l, r, y0, y1, holes=(), wood=WALNUT):
    """A piece of a wall between `l` and `r` with sashes in its glazed openings."""
    part, local = Frame(f.at(l), f.at(r)), []
    for h in holes:
        local.append(copy.copy(h))
        local[-1].s -= (l + r) / 2
    m.panel(mat, part.a, part.b, y0, y1, local)
    for h in local if m.full else ():
        if h.back == GLASS and not isinstance(h, Triple):
            sashes(m, part.at, h, wood)


def mould(m, f, l, r, y, rows, turn=(0.0, 0.0), mat=WHITE):
    """Stacked courses (from, to, out) above y; `turn` carries them round a corner."""
    for low, high, out in rows if m.full else rows[-1:]:
        f.block(m, mat, l - turn[0] * out, r + turn[1] * out, y + low, y + high, -.05, out)


def corner(f, g):
    """How far a moulding runs on where the wall `f` turns into `g`, per metre of its depth."""
    return math.tan(math.acos(max(-1.0, min(1.0, f.n[0] * g.n[0] + f.n[1] * g.n[1]))) / 2) * .97


def band(m, f, h, g0, g1, low, out):
    """A strip round the head of an opening, from `g0` to `g1` metres off its edge, down to `low`."""
    n = (10 if g0 else 6) if m.full else 4
    half = h.w / 2
    outer = [(h.s + half + g1, low)] + h.top(g1, n) + [(h.s - half - g1, low)]
    inner = [(h.s - half - g0, low)] + h.top(g0, n)[::-1] + [(h.s + half + g0, low)]
    f.shape(m, WHITE, outer + inner, out, out if m.full else 0)


def eared(m, f, h, wide=.24):
    """A flat surround with shoulders at the head."""
    band(m, f, h, 0, wide, h.y, .07)
    if m.full:
        head = h.y + h.h - h.arch
        for u in (-1, 1):
            c = h.s + u * (h.w / 2 + wide + .035)
            f.block(m, WHITE, c - .055, c + .055, head - .42, head + wide * .8, -.03, .065)


def sill(m, f, h, ears=True, grow=.34):
    """A moulded sill on a flat board with two hanging ears."""
    a, b = h.s - h.w / 2 - grow, h.s + h.w / 2 + grow
    f.block(m, WHITE, a, b, h.y - .13, h.y - .03, -.04, .2)
    if m.full:
        f.block(m, WHITE, a + .06, b - .06, h.y - .24, h.y - .12, -.04, .12)
        for c in (a + .15, b - .15) if ears else ():
            f.block(m, WHITE, c - .08, c + .08, h.y - .4, h.y - .23, -.04, .1)


def framed(m, f, s0, s1, y0, y1, t=.09, out=.06):
    """A raised border round a sunk panel."""
    if m.full:
        a0, a1 = s0 + t, s1 - t
        for a, b, low, high in ((s0, a0, y0, y1), (a1, s1, y0, y1), (a0, a1, y0, y0 + t), (a0, a1, y1 - t, y1)):
            f.block(m, WHITE, a, b, low, high, -.03, out)


def hood(m, f, h):
    """A round window: flat jambs, an archivolt of three rolls on short imposts."""
    spring = h.y + h.h - h.arch
    band(m, f, h, 0, .2, h.y, .06)
    if m.full:
        band(m, f, h, .18, .34, spring - .04, .12)
        band(m, f, h, .32, .48, spring - .1, .18)
        for u in (-1, 1):
            c = h.s + u * (h.w / 2 + .42)
            f.block(m, WHITE, c - .14, c + .14, spring - .22, spring - .08, -.04, .2)


def triple(m, f, h, door=None, under=None):
    """Mouldings and joinery of a three-light window; `door`: colour of a balcony door in the middle, whose side
    lights end on a piece of wall painted `under`."""
    head, half, r = h.y + h.h - h.arch, h.w / 2, h.arch
    band(m, f, h, 0, .18, h.y, .06)
    band(m, f, h, .17, .32, head - .02, .13)
    ledge = h.y + .6 if door else h.y
    if not m.full:
        if door:
            far_door(m, f, h, door, under, ledge)
        return
    band(m, f, h, .3, .42, head + .2, .2)
    wood, low, o = door or WALNUT, h.y, -h.deep + .02
    bar = lambda s0, s1, y0, y1, out=.09: f.block(m, wood, h.s + s0, h.s + s1, y0, y1, o, o + out)
    for a, b in ((-half, .08 - half), (half - .08, half), (-r - .05, .05 - r), (r - .05, r + .05), (-.045, .045)):
        bar(a, b, ledge if abs(a + b) > 2 * r + .1 else low, head)
    for y in (ledge, head - .09, head - .62):
        bar(-half, half, y, y + .08, .1)
    bar(-.03, .03, head, h.y + h.h - .02)
    if door:
        bar(-r, r, low + .02, low + .72, .06)
        bar(-r, r, low, low + .08, .1)
        for u in (-1, 1):
            a, b = sorted((u * (half + .02), u * (r + .05)))
            f.block(m, under, h.s + a, h.s + b, low - .02, ledge, -h.deep, -.03)
            f.block(m, wood, h.s + a, h.s + b, ledge - .01, ledge + .05, -h.deep, .03)
    else:
        for u in (-1, 1):
            c = u * (half + r) / 2
            bar(c - .03, c + .03, low, head)


def far_door(m, f, h, wood, under, ledge):
    """The same balcony door from afar: red frame and panel, wall below the side lights."""
    half, r, head = h.w / 2, h.arch, h.y + h.h - h.arch
    for a, b, y0, y1, mat in ((-r, r, h.y, h.y + .74, wood), (-r - .07, .05 - r, h.y + .74, head, wood),
                              (r - .05, r + .07, h.y + .74, head, wood), (-half, half, head - .1, head, wood),
                              (-half, -r, h.y, ledge, under), (r, half, h.y, ledge, under)):
        f.shape(m, mat, [(h.s + a, y0), (h.s + b, y0), (h.s + b, y1), (h.s + a, y1)], .08 if y1 < head else .1)


def pilaster(m, f, s, half, floor, eave):
    """A strip of long flat stones with a fluted capital under the cornice."""
    f.block(m, WHITE, s - half, s + half, floor + .1, eave - .4, -.05, .1)
    if not m.full:
        return
    for low, high, n in ((.2, 3.72, 6), (4.76, eave - floor - 1.1, 7)):
        step = (high - low) / n
        for k in range(n):
            y = floor + low + step * k
            f.block(m, WHITE, s - half + .03, s + half - .03, y + .025, y + step - .025, 0, .15)
    for k in range(5):
        c = s + (k - 2) * half * .38
        f.block(m, WHITE, c - half * .11, c + half * .11, eave - .88, eave - .5, 0, .16)


def teeth(m, f, l, r, y, step=.41):
    """The hanging frieze: narrow corbels with a drop at the end."""
    n = round((r - l) / step)
    f.block(m, WHITE, l, r, y + .36, y + .5, -.04, .09)
    for k in range(n) if m.full else ():
        c = l + (r - l) * (k + .5) / n
        f.block(m, WHITE, c - .095, c + .095, y + .1, y + .37, -.04, .1)
        f.block(m, WHITE, c - .06, c + .06, y, y + .11, -.04, .08)


def console(m, f, s, y, reach, half=.13):
    """A scrolled bracket under a balcony slab."""
    line = [(0, 0), (1, 0), (1.02, -.14), (.94, -.27), (.78, -.31), (.55, -.34), (.36, -.48), (.24, -.7), (.1, -.78), (0, -.78)]
    line = [(o * reach, y + h) for o, h in line]
    for u in (-1, 1) if m.full else ():
        out = (f.d[0] * u, 0, f.d[1] * u)
        for tri in triangulate(line):
            m.face(PALE, [f.p(s + u * half, h, o) for o, h in tri], out)
        for c, h, size in ((.84, -.15, .12), (.17, -.58, .13)):
            eye = [(c * reach + size * math.cos(k * math.pi / 4), y + h + size * math.sin(k * math.pi / 4)) for k in range(8)]
            for a, b in zip(eye, eye[1:] + eye[:1]):
                side = f.p(s, (a[1] + b[1]) / 2 - y - h, (a[0] + b[0]) / 2 - c * reach)
                m.face(WHITE, [f.p(s + u * w, q[1], q[0]) for q, w in ((a, half), (b, half), (b, half + .025), (a, half + .025))],
                       (side[0] - f.at(s)[0], side[1], side[2] - f.at(s)[1]))
            m.face(WHITE, [f.p(s + u * (half + .025), h1, o) for o, h1 in eye], out)
    for (o0, y0), (o1, y1) in zip(line[1:], line[2:]):
        m.face(PALE, [f.p(s - half, y0, o0), f.p(s + half, y0, o0), f.p(s + half, y1, o1), f.p(s - half, y1, o1)],
               (f.n[0] * .4, -1 if o1 < o0 else .1, f.n[1] * .4))


def balcony(m, f, s, y, half, deep, brackets, iron=IRON):
    """A stone slab on scrolls with a plain railing of upright bars."""
    f.block(m, PALE, s - half, s + half, y - .1, y, -.05, deep)
    f.block(m, PALE, s - half + .06, s + half - .06, y - .2, y - .09, -.05, deep - .07)
    for k in range(brackets):
        console(m, f, s + (2 * k / (brackets - 1) - 1) * (half - .24), y - .19, deep - .16)
    line = [(s - half + .05, 0), (s - half + .05, deep - .06), (s + half - .05, deep - .06), (s + half - .05, 0)]
    for a, b in zip(line, line[1:]):
        at = lambda t, h: f.p(a[0] + t * (b[0] - a[0]), y + h, a[1] + t * (b[1] - a[1]))
        m.beam(iron, at(0, 1.02), at(1, 1.02), .055)
        m.beam(iron, at(0, .1), at(1, .1), .035)
        count = round(math.dist(a, b) / .14) if m.full else 1
        for k in range(count):
            if k or a[1]:
                m.beam(iron, at(k / count, -.02), at(k / count, 1.02), .026 if k else .055)


def cornice(m, f, l, r, eave, turn=(0.0, 0.0)):
    """The crowning courses; the generator's roof ends just above them."""
    mould(m, f, l, r, eave, [(-.52, -.39, .1), (-.4, -.29, .2), (-.3, -.17, .32)], turn)


def downpipe(m, f, s, ground, eave, out=0.0):
    """A pipe down the wall with a knee to the gutter and its funnel."""
    o = out + .16
    m.beam(PIPE, f.p(s, ground + .15, o), f.p(s, eave - 1.15, o), .11)
    m.beam(PIPE, f.p(s, eave - 1.17, o), f.p(s, eave - .5, .64), .1)
    f.block(m, PIPE, s - .13, s + .13, eave - .52, eave - .2, .54, .8)


def grille(m, f, h):
    """A basket of bent bars before a cellar window."""
    if not m.full:
        return
    n = max(4, round(h.w / .16))
    line = [(h.y + h.h + .05, .03), (h.y + h.h * .62, .1), (h.y + h.h * .22, .25), (h.y - .02, .22), (h.y - .04, .03)]
    for k in range(n + 1):
        s = h.s + (k / n - .5) * (h.w + .1)
        for (y0, o0), (y1, o1) in zip(line, line[1:]):
            m.beam(IRON, f.p(s, y0, o0), f.p(s, y1, o1), .025)
    for y, o in line[1:4]:
        m.beam(IRON, f.p(h.s - h.w / 2 - .07, y, o), f.p(h.s + h.w / 2 + .07, y, o), .035)


def plinth(m, f, mat, l, r, foot, top, holes, grade):
    """The stone foot: long courses with open joints, cut by doors and cellar windows."""
    wall(m, f, mat, l, r, foot, top, holes)
    if not m.full:
        return
    low = min(grade(*f.at(s)) for s in (l, (l + r) / 2, r))
    for k in range(int((top - low) / .4) + 1):
        y1 = top - .01 - .4 * k
        s = l
        for h in sorted(holes, key=lambda h: h.s) + [None]:
            if h and (h.y > y1 or h.y + h.h < y1 - .36):
                continue
            e = h.s - h.w / 2 - .06 if h else r
            if e - s > .1:
                f.block(m, mat, s, e, y1 - .355, y1, -.02, .045)
            s = h.s + h.w / 2 + .06 if h else r
