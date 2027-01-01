"""Glazed walls, railings, roof lights, stacks and gutters of Zarvanska 5 and 8 (zarvanska_five.py, zarvanska_eight.py).

`s` runs along a wall frame of town_kit, `y` is a height of the map, `o` metres out of the wall.
"""
import math

from front_kit import course, sash
from old_roofs import Roof
from town_kit import GLASS, IRON, PALE, UP, WHITE, Hole

BROWN, UPVC, WORN = 'wood_planks__4f2f24', 'wood_planks__e6e2d8', 'wood_planks__a9a498'
TIN, RED_TIN = 'metal_painted__7c8a94', 'metal_painted__743528'
DRIP = 'metal_painted__57443a'                       # the rusty strips over string courses and sills of number 8
LOUVRE, SOOT = 'wood_planks__3d211c', 'wood_planks__2a1815'


def glazed(m, f, mat, span, y0, y1, windows, extra=(), edge=None):
    """A piece of wall with sashes: windows are (s, sill, width, height, arch, wood, extra bars); `edge`: the reveals."""
    middle = (span[0] + span[1]) / 2
    holes = [Hole(s - middle, y, w, h, arch, GLASS, .2) for s, y, w, h, arch, _, _ in windows]
    holes += [Hole(s - middle, y, w, h, arch, back, deep) for s, y, w, h, arch, back, deep in extra]
    m.panel(mat, f.at(span[0]), f.at(span[1]), y0, y1, holes, edge=edge)
    for s, y, w, h, arch, wood, rows in windows:
        sash(m, f, s, y, w, h - arch * .5, .19, wood, rows)


def casement(m, f, s, y, w, top, cross, wood, rows=(), posts=(0,), lights=(), board=0):
    """Joinery that differs from the common sash, for an opening with a back of glass: a transom at the height `cross`,
    `posts` under it and `lights` over it, bars at the heights `rows`, boards from the threshold up to `board`."""
    if not m.full:
        return
    a, b = s - w / 2, s + w / 2
    bars = [(a, a + .08, y, top), (b - .08, b, y, top), (a, b, y, y + .08), (a, b, top - .08, top),
            (a, b, cross - .04, cross + .05)]
    bars += [(s + u - .045, s + u + .045, y, cross) for u in posts]
    bars += [(s + u - .02, s + u + .02, cross, top) for u in lights] + [(a, b, k - .02, k + .02) for k in rows]
    for l, r, low, high in bars:
        f.block(m, wood, l, r, low, high, -.2, -.12)
    if board:
        f.block(m, wood, a + .02, b - .02, y + .02, board, -.2, -.15)


def three_light(m, f, s, y, w, h, wood):
    """The two extra posts over the transom that make three small lights there."""
    for u in (-w / 6, w / 6) if m.full else ():
        f.block(m, wood, s + u - .02, s + u + .02, y + h * .7, y + h - .06, -.19, -.14)


def jambs(m, f, s, y, w, h, wide, out, mat=WHITE):
    """Three flat boards round an opening, open at the foot."""
    a, b, top = s - w / 2, s + w / 2, y + h
    for l, r, low, high in ((a - wide, a, y, top), (b, b + wide, y, top), (a - wide, b + wide, top, top + wide)):
        f.block(m, mat, l, r, low, high, -.03, out)


def railing(m, f, line, y, height, step=.14, mat=IRON, lattice=False):
    """Upright bars along [(s, o), ...] between two rails; `lattice` adds rows of small diamonds."""
    for a, b in zip(line, line[1:]):
        long = math.dist(a, b)
        at = lambda t, h: f.p(a[0] + t * (b[0] - a[0]), y + h, a[1] + t * (b[1] - a[1]))
        m.beam(mat, at(0, height), at(1, height), .055)
        m.beam(mat, at(0, 0), at(0, height), .05)
        m.beam(mat, at(1, 0), at(1, height), .05)
        if not m.full:
            continue
        m.beam(mat, at(0, .1), at(1, .1), .035)
        n = max(2, round(long / step))
        for k in range(1, n):
            m.beam(mat, at(k / n, .1), at(k / n, height), .024)
        for low in (.18, .56) if lattice else ():
            for k in range(n):
                c, r = (k + .5) / n, .45 / n
                tips = [(c - r, low + .15), (c, low), (c + r, low + .15), (c, low + .3)]
                for p, q in zip(tips, tips[1:] + tips[:1]):
                    m.beam(mat, at(*p), at(*q), .02)


def around(s, half, depth):
    """The three free sides of a balcony as a line for `railing`."""
    return [(s - half, .03), (s - half, depth), (s + half, depth), (s + half, .03)]


def scroll(m, f, s, y, reach, drop, mat=IRON):
    """A wrought bracket under a slab: two legs, a bent brace and curls between them."""
    if not m.full:
        m.beam(mat, f.p(s, y - drop, .03), f.p(s, y - .03, reach), .06)
        return
    m.beam(mat, f.p(s, y - .03, 0), f.p(s, y - .03, reach), .05)
    m.beam(mat, f.p(s, y - drop, .03), f.p(s, y, .03), .05)
    bow = [(reach * math.sin(t * math.pi / 10) ** 1.6, y - drop * math.cos(t * math.pi / 10) ** 1.2) for t in range(6)]
    for p, q in zip(bow, bow[1:]):
        m.beam(mat, f.p(s, p[1], p[0] + .03), f.p(s, q[1], q[0] + .03), .045)
    for o, h, r in ((.3, .25, .15), (.62, .16, .1), (.16, .56, .1)):
        eye = [(o * reach + r * math.cos(k * math.pi / 3), y - h * drop + r * math.sin(k * math.pi / 3)) for k in range(6)]
        for p, q in zip(eye, eye[1:] + eye[:1]):
            m.beam(mat, f.p(s, p[1], p[0]), f.p(s, q[1], q[0]), .03)


def stack(m, f, s, depth, half, thick, y0, y1, mat=WHITE, cap=PALE):
    """A plastered chimney with a neck, a cap and two dark flues."""
    box = lambda what, u, v, low, high: f.block(m, what, s - half - u, s + half + u, low, high, -depth - thick - v,
                                                -depth + thick + v)
    box(mat, 0, 0, y0, y1 - .2)
    box(cap, .07, .07, y1 - .2, y1 - .08)
    box(mat, .02, .02, y1 - .08, y1)
    for u in (-half / 2, half / 2) if m.full else ():
        f.block(m, 'plain__15130f', s + u - half * .3, s + u + half * .3, y1 - .03, y1 + .025, -depth - thick * .5,
                -depth + thick * .5)


def roof_light(m, f, s, eave, inset, slope, half=.72, wall=.62, gable=.42, roof=SOOT, board=LOUVRE, light=False):
    """A little gabled house on a slope that starts at the wall line: louvred boards, or one window for a `light`."""
    y = lambda o: eave + .04 + slope * o
    low, top = y(inset), y(inset) + wall
    ridge, back, far = top + gable, inset + wall / slope, inset + (wall + gable) / slope
    front, side = f.out, f.d
    m.face(board, [f.p(s - half, low, -inset), f.p(s + half, low, -inset), f.p(s + half, top, -inset),
                    f.p(s, ridge, -inset), f.p(s - half, top, -inset)], front)
    for u in (-1, 1):
        e = s + u * half
        m.face(board, [f.p(e, low, -inset), f.p(e, top, -inset), f.p(e, top, -back)], (side[0] * u, 0, side[1] * u))
        g, drop = s + u * (half + .16), .16 / half * gable
        slab = [f.p(g, top - drop, .16 - inset), f.p(s, ridge, .16 - inset), f.p(s, ridge, -far), f.p(g, top - drop, -back)]
        m.face(roof, [(x, h + .06, z) for x, h, z in slab], (side[0] * u, 2, side[1] * u))
        m.face(roof, slab, (-side[0] * u, -2, -side[1] * u))
        for end in ((s, ridge + .03, .16 - inset), (g, top - drop + .03, -back)) if m.full else ():
            m.beam(roof, f.p(g, top - drop + .03, .16 - inset), f.p(*end), .07)
    if light:
        f.block(m, GLASS, s - .36, s + .36, low + .22, top + .06, -inset - .02, -inset + .025)
        jambs_at = ((-.43, -.35, low + .16, top + .06), (.35, .43, low + .16, top + .06), (-.43, .43, low + .14, low + .23),
                    (-.43, .43, top + .03, top + .12), (-.035, .035, low + .2, top + .05))
        for l, r, y0, y1 in jambs_at if m.full else ():
            f.block(m, BROWN, s + l, s + r, y0, y1, -inset - .02, -inset + .06)
        return
    m.face(RED_TIN, [f.p(s - half - .1, y(inset - .55) + .035, .55 - inset),
                     f.p(s + half + .1, y(inset - .55) + .035, .55 - inset),
                     f.p(s + half + .1, low + .035, -inset), f.p(s - half - .1, low + .035, -inset)], UP)
    if m.full:
        for u, w in ((-.46, .2), (0, .22), (.46, .2)):
            c, mat = s + u * half / .72, 'glass__20282e' if u == 0 else SOOT
            f.block(m, mat, c - w, c + w, low + .1, top - .06, -inset - .02, -inset + .02)
            for k in range(5) if u else ():
                f.block(m, LOUVRE, c - w + .03, c + w - .03, low + .15 + .085 * k, low + .19 + .085 * k, -inset, -inset + .045)


class Uneven(Roof):
    """A roof whose slopes differ, `steep` times the common one for every wall, over one level edge."""

    def __init__(self, ring, slope, over, steep):
        super().__init__(ring, [(0, 0), (1, slope)], over)
        self.steep = steep

    def inset(self, i, p):
        return (super().inset(i, p) + self.over) * self.steep[i] - self.over


def hipped(m, corners, eave, slope, mat, steep, over=.45, caps=TIN):
    """A hipped roof over a convex outline: slopes, metal on the hips and ridges, a gutter all round."""
    roof = Uneven(corners, slope, over, steep)
    slopes(m, [(roof.sides[i][4], face) for i, face in roof.faces()], eave, mat, caps)
    edge = roof.outline()
    low = eave + roof.rise(-over) + .04
    for a, b in zip(edge, edge[1:] + edge[:1]):
        gutter(m, a, b, low)
    return eave + roof.top()


def slopes(m, faces, eave, mat, caps=TIN):
    """Faces of a roof as (outward normal of the wall, points), with strips of metal where two of them meet."""
    seen = {}
    for out, face in faces:
        pts = [(x, eave + y + .04, z) for x, y, z in face]
        m.face(mat, pts, (out[0] * .4, 1, out[1] * .4))
        for p, q in zip(pts, pts[1:] + pts[:1]):
            seen.setdefault(tuple(sorted((tuple(round(v, 1) for v in p), tuple(round(v, 1) for v in q)))), []).append((p, q, out))
    for (p, q, out), *more in seen.values() if m.full else ():
        if more and math.dist(out, more[0][2]) > .1 and math.dist(p, q) > .3:
            m.beam(caps, (p[0], p[1] + .01, p[2]), (q[0], q[1] + .01, q[2]), .24, .07)


def corner_roof(m, wing, main, side, eave, slope, mat, over=.45, flat=1.0):
    """Two roofs that run into each other: of `wing` only what stands over the slope `side` of `main` is drawn;
    that slope is `flat` times the common one, which lowers the ridge of `main`.
    The first wall of `wing` is the one the next house stands against: no slope there."""
    line = [(0, 0), (1, slope)]
    first = Uneven(main, slope, over, [flat if k == side else 1 for k in range(len(main))])
    second = Roof(wing, line, over, (0,))
    faces = []
    for i, face in first.faces():
        if i == side:                                    # what lies under the wing is left out
            face = Roof.cut([(x, z) for x, _, z in face], lambda p: first.inset(side, p) - second.inset(3, p))
            face = [(x, first.rise(first.inset(side, (x, z))), z) for x, z in face]
        faces.append((first.sides[i][4], face))
    for i, face in second.faces():
        flat = Roof.cut([(x, z) for x, _, z in face], lambda p, i=i: second.inset(i, p) - first.inset(side, p))
        flat = Roof.cut(flat, lambda p: second.inset(0, p) - .02)
        if len(flat) > 2:
            faces.append((second.sides[i][4], [(x, second.rise(second.inset(i, (x, z))), z) for x, z in flat]))
    slopes(m, faces, eave, mat)
    return eave + first.rise(-over) + .04


def gutter(m, a, b, y, mat=TIN):
    """A metal trough under the edge of a roof between two (x, z)."""
    m.beam(mat, (a[0], y - .07, a[1]), (b[0], y - .07, b[1]), .16, .15)


def dish(m, c, y, look, r=.42, arm=None):
    """A satellite dish turned to `look`, on a short pole or on an arm from the point `arm` of a wall."""
    if not m.full:
        return
    p, side = (c[0], y + .8, c[1]), (-look[1], look[0])
    m.beam(IRON, arm or (c[0], y - .5, c[1]), p, .05)
    rim = [(p[0] + side[0] * r * math.cos(k * math.pi / 6) + look[0] * .16, p[1] + .05 + r * math.sin(k * math.pi / 6),
            p[2] + side[1] * r * math.cos(k * math.pi / 6) + look[1] * .16) for k in range(12)]
    for a, b in zip(rim, rim[1:] + rim[:1]):
        m.face('metal_painted__c9c9c4', [a, b, p], (look[0], 0, look[1]))
        m.face('metal_painted__8d9090', [a, b, p], (-look[0], 0, -look[1]))
    m.beam(IRON, (p[0], p[1] - .3, p[2]), (p[0] + look[0] * .55, p[1] + .05, p[2] + look[1] * .55), .03)


def ledge(m, mat, line, *steps):
    """Courses along open pieces of a chain of corners; the far model keeps the widest one."""
    course(m, mat, line, *(steps if m.full else [max(steps, key=lambda e: e[2])]))


def cooler(m, f, s, y):
    """The outer box of an air conditioner."""
    f.block(m, 'metal_painted__cfcfca', s - .42, s + .42, y, y + .58, .06, .36)
    if m.full:
        f.shape(m, 'metal_painted__57514a', [(s - .1 + .22 * math.cos(k * math.pi / 5), y + .29 + .22 * math.sin(k * math.pi / 5))
                                            for k in range(10)], .39)


def across(wall, p, d):
    """Where a line from `p` along `d` meets a wall, in metres from its middle."""
    u, v = wall.a[0] - p[0], wall.a[1] - p[1]
    den = d[0] * wall.d[1] - d[1] * wall.d[0]
    k = (u * wall.d[1] - v * wall.d[0]) / den
    x, z = p[0] + d[0] * k, p[1] + d[1] * k
    return (x - wall.c[0]) * wall.d[0] + (z - wall.c[1]) * wall.d[1]
