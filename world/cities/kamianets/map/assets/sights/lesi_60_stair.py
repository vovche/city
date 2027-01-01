"""The projecting staircase on the south side of the mansion on Lesi Ukrainky street 60."""
import math

from lesi_60_kit import EAVES, IRON, PEACH, PINK, WHITE, WINE, Hole, Side, Z, at, hood, window
from sight_kit import UP

SHINGLE = ('roof_slate__8f9ea8', 'roof_slate__9caab3', 'roof_slate__8594a0')
SHADOW = 'metal_painted__74808a'


def stair_block(m, east, west):
    """Three walls: a high window between the storeys, a small one under the eaves, a door under a shingled hood."""
    a, b, c, d = at(west, 8.5), at(west, -1.55), at(east, -1.55), at(east, 0)
    side, front, turn = Side(a, b), Side(b, c), Side(c, d)
    s = west - 13.2
    holes = [Hole(s, -.55, 1.0, 2.2, back='metal_painted__8a2f2c', deep=.3), window(m, front, s, 2.85, 1.0, 2.65)]
    small = window(m, front, s + .45, 7.95, .8, .65, head=False, panes=1)
    plain = [window(m, side, 9.0, .89, 1.0, 2.7, rich=False)]
    high = [window(m, side, s, 5.96, 1.1, 2.6, rich=False) for s in (3.0, 7.0)]
    for f, low, up in ((side, plain, high), (front, holes, [small]), (turn, [], [])):
        door = low is holes
        n = f.length
        for s0, s1 in ((0, s - .5), (s + .5, n)) if door else ((0, n),):
            f.wall(m, WHITE, s0, s1, -2.6, -.12, .04)
            m.face(WHITE, [f.p(s0, -.12, 0), f.p(s1, -.12, 0), f.p(s1, -.12, .04), f.p(s0, -.12, .04)], UP)
        f.wall(m, PINK, 0, n, -.6, 5.7, holes=low)
        f.wall(m, PEACH if f is side else PINK, 0, n, 5.7, EAVES + .1, holes=up)
        m.solid(f.at(0, -.3), f.at(n, -.3), .3, Z - 2.5, Z + EAVES)
    front.block(m, 'stone_plinth__8d897d', s - .8, s + .8, -1.8, -.56, -.2, .8)
    if m.full:
        hood(m, front, s, 1.66, 1.0)
        for y0, y1 in ((-.4, .35), (.45, 1.0)):
            front.block(m, WINE, s - .34, s + .34, y0, y1, -.3, -.27)
        for k in range(4):
            front.block(m, WINE, s - .3 + k * .18, s - .24 + k * .18, 1.08, 1.5, -.3, -.27)
    shell(m, front, s)
    return [(side, 0, side.length), (front, 0, front.length)], turn


def shell(m, f, s):
    """The bulging hood over the small door: scales from a crown on the wall to a straight edge, pointed cheeks beside it."""
    rows, sides = (9, 13) if m.full else (2, 4)

    def turn(u):
        return math.pi * u - .3 * math.sin(math.tau * u)   # closer rows at the cheeks

    def pt(v, u, sunk=0.0):
        """`v` runs from the wall to the front edge, `u` from cheek to cheek."""
        a, t = turn(u), min(v, 1) * math.pi / 2
        c, q = -math.cos(a), max(math.sin(a), 0)
        tip, wide = 1.28 + sunk, 1.08 - sunk
        crown, edge = tip + (1.42 - 2 * sunk) * q ** .75, tip + (.74 - 2 * sunk) * min(1, q * 1.5) ** .9
        return f.p(s + wide * c * (1 - .06 * math.sin(t)), edge + (crown - edge) * math.cos(t),
                   (.96 - sunk) * q ** .35 * math.sin(t) + .01)

    def lean(v, u):
        """Away from a point behind the front edge: the shell is swollen on all sides of it."""
        p, c = pt(v, u), f.p(s, 1.7, .2)
        n = math.dist(p, c)
        return tuple((a - b) / n for a, b in zip(p, c))
    sunk = .012 if m.full else 0                             # each row starts under the edge of the one above
    for k in range(rows):
        shift = .5 if m.full and k % 2 else 0
        for j in range(sides + (1 if shift else 0)):
            u0, u1 = max(j - shift, 0) / sides, min(j + 1 - shift, sides) / sides
            v0, v1, out = k / rows, (k + 1) / rows, lean((k + .5) / rows, (u0 + u1) / 2)
            low = [tuple(p + q * (.02 if m.full else 0) for p, q in zip(pt(v1, u), lean(v1, u))) for u in (u0, u1)]
            m.face(SHINGLE[(j * 2 + k) % 3], [pt(v0, u0, sunk), pt(v0, u1, sunk), low[1], low[0]], out)
            if m.full:
                m.face(SHADOW, [low[0], low[1], pt(v1, u1, .045), pt(v1, u0, .045)],
                       tuple(p - q for p, q in zip(pt(v1, (u0 + u1) / 2), pt(v0, (u0 + u1) / 2))))
    steps = 4 if m.full else 1
    for j in range(sides):
        u0, u1 = j / sides, (j + 1) / sides
        for k in range(steps):
            v0, v1 = k / steps, (k + 1) / steps
            quad, out = [pt(v0, u0, .06), pt(v0, u1, .06), pt(v1, u1, .06), pt(v1, u0, .06)], lean((v0 + v1) / 2, (u0 + u1) / 2)
            m.face(WHITE, quad, tuple(-q for q in out))
            if m.full:                                      # dark behind the seams of the scales
                m.face(SHADOW, quad, out)
        m.face(SHADOW, [pt(1, u0), pt(1, u1), pt(1, u1, .06), pt(1, u0, .06)], (f.out[0], -1, f.out[2]))
    if m.full:
        for k in (-1, 1):                                   # thin stays from the wall to the edge
            m.beam(IRON, f.p(s + k * .5, 2.28, 0), f.p(s + k * .72, 1.97, .82), .03)
