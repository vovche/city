"""Parts of the Polish Gate: thick walls with openings through them, crests, and a many-sided roof on rafters.

A ring is a list of (x, z) that runs so that Frame(a, b) of each side looks outwards.
"""
import copy
import math

from sight_kit import DOWN, UP, Frame, Hole, ball
from castle_kit import lerp
from sky import pole, sky

STONE, PALE, SHADE = 'stone_rubble__a39b8a', 'stone_rubble__b9b19f', 'stone_rubble__878071'
SHINGLE, TIMBER, IRON = 'wood_shingle__7b766e', 'wood_raw__7a4f2e', 'metal_painted__1b1b1d'
WEDGES = ('stone_rubble__aca493', 'stone_rubble__b4ac9b', 'stone_rubble__9b9382')
INNER_WEDGES = ('stone_rubble__8f8877', 'stone_rubble__968f7e', 'stone_rubble__7f786a')
SOFFIT, DARK = 'wood_raw__5b4838', 'plain__15130f'
# Share of the eave left at a share of the height, measured on photographs 10 and 12.
SWEPT = ((1.0, 0.0), (.86, .06), (.72, .15), (.56, .29), (.42, .46), (.28, .65), (.14, .84), (.012, 1.0))


class Gate(Hole):
    """An opening under an arch struck from two centres: round when `arch` is half the width, blunt when higher."""

    def top(self, grow=0.0, steps=14):
        half, rise = self.w / 2 + grow, self.arch + grow
        radius = (half * half + rise * rise) / (2 * half)
        end = math.asin(min(1, rise / radius))
        right = [(half - radius + radius * math.cos(end * k / (steps // 2)), radius * math.sin(end * k / (steps // 2)))
                 for k in range(steps // 2 + 1)]
        spring = self.y + self.h - self.arch
        return [(self.s + x, spring + y) for x, y in right + [(-x, y) for x, y in right[-2::-1]]]


def sides(ring):
    return list(zip(ring, ring[1:] + ring[:1]))


def grown(ring, out):
    """The ring with every side moved outwards by `out` metres, one number or one per side."""
    n = len(ring)
    out = out if isinstance(out, (list, tuple)) else [out] * n
    lines = [(Frame(a, b).at(0, o), Frame(a, b).d) for (a, b), o in zip(sides(ring), out)]
    pts = []
    for (p, d), (q, e) in zip(lines[-1:] + lines[:-1], lines):
        turn = d[0] * e[1] - d[1] * e[0]
        t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / turn
        pts.append((p[0] + d[0] * t, p[1] + d[1] * t))
    return pts


def softened(a, p, b, reach, steps):
    """The corner p between a and b as a curve that stays inside it."""
    q, r = lerp(p, a, reach / math.dist(p, a)), lerp(p, b, reach / math.dist(p, b))
    return [lerp(lerp(q, p, t), lerp(p, r, t), t) for t in (k / steps for k in range(steps + 1))]


def from_inside(outer, inner, h, **changes):
    """The opening h of an outer face as it lies in the inner one, which looks the other way."""
    f, g = Frame(*outer), Frame(*inner)
    turned = copy.copy(h)
    turned.s = -(h.s + (f.c[0] - g.c[0]) * f.d[0] + (f.c[1] - g.c[1]) * f.d[1])
    turned.__dict__.update(changes)
    return turned


def thick_wall(m, outer, inner, foot, top, holes=(), niches=(), dim=0):
    """One side of a tower: an outer face, an inner one, and the reveals of the holes between them.
    `niches`: more openings of the inner face, s counted as for the outer one.
    `dim`: windows narrower than this are darkened by a pane that only shows from outside."""
    f, width = Frame(*outer), math.dist(*inner)
    for h in holes:
        if abs(from_inside(outer, inner, h).s) + h.w / 2 > width / 2 - .05:
            h.back, h.deep = 'dark', min(.8, h.w * .7)      # too near a corner to come out inside
        elif h.back == 'open':
            h.deep -= .02                                  # the reveal of the inner face goes on from here
    m.panel(STONE, *outer, foot, top, holes)
    if not m.full:
        return
    through = [from_inside(outer, inner, h, deep=.02) for h in holes if h.back == 'open']
    for h in holes:                                        # the shaft is dark from outside, the sky bright from inside
        if h.back == 'open' and h.w < dim:
            f.shape(m, DARK, [(h.s - h.w / 2, h.y), (h.s + h.w / 2, h.y)] + h.top(), -min(.8, h.w * .5))
    m.panel(SHADE, inner[1], inner[0], foot, top, through + [from_inside(outer, inner, h) for h in niches])


def loops(f, m, spots):
    """Putlog holes of the scaffolding, left open in the masonry: (s, y)."""
    for s, y in spots if m.full else ():
        f.wall(m, DARK, s - .08, s + .08, y, y + .17, .02)


def barrier(m, a, b, half, y0, y1, gate=None):
    """Walkers stop at the wall and pass only through `gate`: a Hole."""
    if not gate:
        m.solid(a, b, half, y0, y1)
        return
    f = Frame(a, b)
    left, right = gate.s - gate.w / 2, gate.s + gate.w / 2
    m.solid(a, f.at(left), half, y0, y1)
    m.solid(f.at(right), b, half, y0, y1)
    m.solid(f.at(left), f.at(right), half, gate.y + gate.h - .3, y1)


def voussoirs(m, f, hole, long=.62, cut=2, shades=WEDGES):
    """The arch of a gate: narrow stones on edge, side by side, of uneven length and each a little out of the wall."""
    if not m.full:
        return
    curve = hole.top()
    points = [lerp(p, q, k / cut) for p, q in zip(curve, curve[1:]) for k in range(cut)] + [curve[-1]]
    centre = (hole.s, hole.y + hole.h - hole.arch - .3)
    away = lambda p, r: lerp(p, centre, -r / math.dist(p, centre))
    for k, (p, q) in enumerate(zip(points, points[1:])):
        reach = long * (1 + .45 * ((k * 5) % 7) / 7)
        p, q = lerp(p, q, .04), lerp(p, q, .96)
        stone = [away(p, .02), away(p, reach), away(q, reach), away(q, .02)]
        f.shape(m, shades[k * 2 % 3], stone, .03 + .012 * (k * 3 % 4), .14)


def crest(m, faces, lips, tops, low):
    """Uneven upper courses of an open wall over the height `low`, under a coping of flat stones.
    faces and lips: the outer and the inner line of the wall and of the coping; tops: heights at their points."""
    for k in range(len(tops) - 1):
        y0, y1 = tops[k:k + 2]
        out = Frame(*faces[0][k:k + 2]).n
        edges = []
        for (a, b), (p, q), sign, mat in ((faces[0][k:k + 2], lips[0][k:k + 2], 1, STONE),
                                          (faces[1][k:k + 2], lips[1][k:k + 2], -1, SHADE)):
            n = (out[0] * sign, 0, out[1] * sign)
            m.face(mat, [(a[0], low, a[1]), (b[0], low, b[1]), (b[0], y1, b[1]), (a[0], y0, a[1])], n)
            m.face(PALE, [(p[0], y0, p[1]), (q[0], y1, q[1]), (q[0], y1 + .14, q[1]), (p[0], y0 + .14, p[1])], n)
            m.face(PALE, [(a[0], y0, a[1]), (b[0], y1, b[1]), (q[0], y1, q[1]), (p[0], y0, p[1])], DOWN)
            edges.append(((p[0], y0 + .14, p[1]), (q[0], y1 + .14, q[1])))
        m.face(PALE, [*edges[0], *edges[1][::-1]], UP)


def tent(m, wall, inner, y, height, over=.75):
    """Shingled roof over a ring, swept out at the foot, the courses of it shown by thin steps."""
    c = tuple(sum(p[k] for p in wall) / len(wall) for k in (0, 1))
    eave = grown(wall, over)
    at = lambda p, share, h: (c[0] + (p[0] - c[0]) * share, h, c[1] + (p[1] - c[1]) * share)
    rows = SWEPT if m.full else (SWEPT[0], SWEPT[2], SWEPT[4], SWEPT[-1])
    for a, b in sides(eave):
        f, down = Frame(a, b), 0.0
        m.panel(SHINGLE, a, b, y, y + .12)
        for (s0, t0), (s1, t1) in zip(rows, rows[1:]):
            y0, y1 = y + .12 + height * t0, y + .12 + height * t1
            pts = [at(a, s0, y0), at(b, s0, y0), at(b, s1, y1), at(a, s1, y1)]
            slope = math.dist(lerp(pts[0], pts[1], .5), lerp(pts[2], pts[3], .5))
            half = f.length / 2
            uvs = [(-half * s0, -down), (half * s0, -down), (half * s1, -down - slope), (-half * s1, -down - slope)]
            m.face(SHINGLE, pts, (f.n[0], .7, f.n[1]), uvs)
            down += slope
    for (a, b), (p, q) in zip(sides(eave), sides(inner)):
        m.face(SOFFIT, [(a[0], y, a[1]), (b[0], y, b[1]), (q[0], y, q[1]), (p[0], y, p[1])], DOWN)
        if m.full:                                         # boards from the wall head up to the shingles
            share, high = SWEPT[2][0], y + height * SWEPT[2][1] - .04
            n = Frame(a, b).n
            m.face(SOFFIT, [(p[0], y, p[1]), (q[0], y, q[1]), at(b, share, high), at(a, share, high)],
                   (-n[0], -.1, -n[1]))
    if m.full:
        rafters(m, eave, at, y, height)
    pennant(m, c, y + height)


def rafters(m, eave, at, y, height):
    """What is seen from the floor of the tower: rafters, battens and a frame of ties (photograph 09)."""
    under = [(s, y + height * t - .04) for s, t in SWEPT[2:-1]]
    for side, (a, b) in enumerate(sides(eave)):
        low = .05 + .025 * (side % 2)                      # battens cross at the hips, one side under the other
        for (s0, y0), (s1, y1) in zip(under, under[1:]):
            m.face('wood_shingle__564e47', [at(a, s0, y0), at(b, s0, y0), at(b, s1, y1), at(a, s1, y1)],
                   (at(a, 0, 0)[0] - (a[0] + b[0]) / 2, -.7, at(a, 0, 0)[2] - (a[1] + b[1]) / 2))
            for k in range(4):
                t = k / 4
                p, q = (s0 + (s1 - s0) * t - .012, y0 + (y1 - y0) * t - low), (s0 + (s1 - s0) * t, y0 + (y1 - y0) * t)
                m.beam(TIMBER, at(a, p[0], p[1]), at(b, p[0], p[1]), .06)
            for k in range(3):
                p = lerp(a, b, k / 3)
                m.beam(TIMBER, at(p, s0 - .03, y0 - .12), at(p, s1 - .03, y1 - .12), .13)
    top = [at(p, *under[-1]) for p in eave]
    m.lid(TIMBER, [(x, z) for x, _, z in top], under[-1][1], DOWN)
    ring = [lerp(a, b, .5) for a, b in sides(eave)]
    for k, (a, b) in enumerate(sides(ring)):               # no two of them lie at one height where they cross
        m.beam(TIMBER, at(a, .74, y + .3 + .03 * (k % 2)), at(b, .74, y + .3 + .03 * (k % 2)), .2)
    for k in range(3):
        m.beam(TIMBER, at(ring[k], .74, y + .52 + .03 * k), at(ring[k + 4], .74, y + .52 + .03 * k), .2)


def pennant(m, c, y, height=2.1, turn=.4):
    """Lead cap, a ball and a small forged flag."""
    ball(m, 'metal_painted__8d9092', (c[0], y + .15, c[1]), .17, 8 if m.full else 5)
    if not m.full:
        m.beam(IRON, (c[0], y, c[1]), (c[0], y + height, c[1]), sky(m, .06))
    else:
        d = (math.cos(turn), math.sin(turn))
        pole(m, IRON, c, y, d, height, .06, (.03, 1.5, 1.9))
        tail = ((.03, 1.5), (.62, 1.56), (.5, 1.7), (.62, 1.86), (.03, 1.9))
        flag = [(c[0] + d[0] * s, y + h, c[1] + d[1] * s) for s, h in tail]
        for sign in (-1, 1):
            m.face(IRON, flag, (-d[1] * sign, 0, d[0] * sign))
