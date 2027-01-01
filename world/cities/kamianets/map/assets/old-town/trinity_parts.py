"""Small parts of Trinity church: gilded crosses, arches of stones on edge, niches with windows."""
import math

from town_kit import GLASS, GOLD, PALE, WHITE, Hole, ball, circle, cross

CAP = 'stone_plinth__928a7b'
RUST, DARK = 'brick_old__793f2a', 'wood_planks__301e19'
EDGES = ('stone_plinth__9b9484', 'stone_plinth__928a7b', 'stone_plinth__a89f8a')
VOUSSOIR, FRAME = 'stone_plinth__9b9484', 'metal_painted__5c3d33'


class Arch(Hole):
    """An opening whose curved top is smooth at arm's length."""

    def top(self, grow=0.0, steps=14):
        return super().top(grow, steps)


def disc(m, f, mat, s, y, r, o):
    f.shape(m, mat, circle((s, y), r, 20 if m.full else 8), o)


def gilt(m, c, y, height, d=(-.164, .986)):
    """A gilded cross on a ball, its arms along `d` and ending in buds."""
    ball(m, GOLD, (c[0], y + .1, c[1]), .14, 8 if m.full else 4)
    cross(m, c, y + .1, height, GOLD, d)
    if m.full:
        for s, t in ((-.3, .68), (.3, .68), (0, 1), (-.13, .3), (.13, .3)):
            ball(m, GOLD, (c[0] + d[0] * s * height, y + .1 + t * height, c[1] + d[1] * s * height), .075, 6)
        m.beam(GOLD, (c[0] - d[0] * .13 * height, y + .1 + .3 * height, c[1] - d[1] * .13 * height),
               (c[0] + d[0] * .13 * height, y + .1 + .3 * height, c[1] + d[1] * .13 * height), .05)


def voussoirs(m, f, hole, wide=.26, o=0.0):
    """Stones on edge over an arch, hardly proud of the wall and of uneven length."""
    if not m.full:
        f.shape(m, VOUSSOIR, hole.top(wide, 6) + hole.top(steps=6)[::-1], o + .03)
        return
    n = 28 if hole.w > .7 else 14
    low, high = hole.top(steps=n), hole.top(wide, n)
    for k in range(n):
        t = .8 + .2 * math.sin(2.4 * k + hole.s) ** 2
        p, q = ((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for a, b in zip(low[k:k + 2], high[k:k + 2]))
        f.shape(m, EDGES[k * 5 % 3], [low[k], p, q, low[k + 1]], o + .03, .06)


def light(m, f, s, y, w, h):
    """White arched niche; in it a lower arched window and a small round seal."""
    if not m.full:
        return Hole(s, y, w * .78, h * .8, w * .39, GLASS)
    r, top, niche = w * .37, y + h - w * .56, Arch(s, y, w, h, w / 2, WHITE, .22)
    pane = Arch(s, y + .06, 2 * r, top - y - .06, r * .8)
    f.shape(m, FRAME, [(s - r, y + .06), (s + r, y + .06)] + pane.top(), -.18)
    pane = Arch(s, y + .12, 2 * r - .12, top - y - .18, r * .8)
    f.shape(m, GLASS, [(s - r + .06, y + .12), (s + r - .06, y + .12)] + pane.top(), -.155)
    f.block(m, DARK, s - r - .1, s + r + .1, y - .06, y + .05, -.2, .06)
    for k in (-.5, 0, .5) if w > 1 else (0,):
        f.block(m, FRAME, s + k * r - .02, s + k * r + .02, y + .08, top - .06 - abs(k) * r * .4, -.16, -.12)
    for t in (.2, .4, .6, .76) if w > 1 else (.55,):
        v = y + t * (top - y)
        f.block(m, FRAME, s - r + .03, s + r - .03, v, v + .035, -.165, -.125)
    disc(m, f, CAP, s, top + .24 * w, w * .115, -.18)
    disc(m, f, PALE, s, top + .24 * w, w * .085, -.155)
    f.block(m, RUST, s - w * .012, s + w * .012, top + .19 * w, top + .29 * w, -.16, -.13)
    voussoirs(m, f, niche, .12 + .1 * w)
    return niche
