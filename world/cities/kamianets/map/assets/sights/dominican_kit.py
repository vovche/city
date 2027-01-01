"""What the parts of the Dominican monastery share: colours, heights, walls with windows, mouldings and carving.

Heights are metres above the pavement of Dominikanska Street (BASE).
"""
import math

from sight_kit import Hole

BASE = 59.75
PINK, RED = 'plaster_worn__cf9584', 'plaster_worn__b5705c'
PALE, GREY = 'plaster_worn__cbc1b2', 'stone_plinth__a59d8f'
RUBBLE, BRICK = 'stone_rubble__9a9080', 'brick_old__a5806e'
BLACK, LEAD = 'metal_painted__2b2d33', 'roof_tin__8f9499'
COPPER, GOLD, IRON = 'metal_painted__b8663c', 'metal_painted__d8a63a', 'metal_painted__26272b'
GLASS, LOUVRE, DOOR = 'glass__20282e', 'wood_planks__3a2b28', 'wood_planks__2a2624'
SASH = 'wood_planks__6d4a34'
SHALLOW = {'bars': .14, 'cage': .14, 'lunette': .16}      # depth of openings whose glass stands near the face
STONE, SHADE = 'plaster_worn__d3cbbd', 'plaster_worn__928c82'           # carving and the ground behind it


def y(h):
    return BASE + h


def window(m, f, s, y0, w, h, kind, deep):
    """What stands in an opening: sashes, slats of a belfry or iron bars before the glass."""
    if kind == 'louvre':
        for k in range(round(h / .28)):
            f.block(m, LOUVRE, s - w / 2, s + w / 2, y0 + .05 + k * .28, y0 + .12 + k * .28, -deep + .03, -deep + .16)
        return
    if kind == 'lunette':                                 # three panes across under the arch (photo 01)
        for e in (-1, 1):
            f.block(m, SASH, s + e * w / 6 - .015, s + e * w / 6 + .015, y0, y0 + h - .05, -deep + .02, -deep + .05)
        f.block(m, SASH, s - w * .44, s + w * .44, y0 + h * .62, y0 + h * .62 + .03, -deep + .02, -deep + .05)
        return
    f.block(m, SASH, s - .04, s + .04, y0, y0 + h - .03, -deep + .02, -deep + .06)
    if kind == 'panes':                                   # four across and five down (photo 15)
        for e in (-1, 1):
            f.block(m, SASH, s + e * w * .25 - .012, s + e * w * .25 + .012, y0, y0 + h, -deep + .02, -deep + .05)
            f.block(m, SASH, s + e * w * .5 - .04, s + e * w * .5 + .04, y0, y0 + h, -deep + .02, -deep + .08)
        for k in (.2, .4, .6, .8):
            thick = .035 if k == .6 else .012
            f.block(m, SASH, s - w / 2, s + w / 2, y0 + h * k - thick, y0 + h * k + thick, -deep + .02, -deep + .06)
        return
    for k in (.33, .66):
        f.block(m, SASH, s - w / 2, s + w / 2, y0 + h * k - .03, y0 + h * k + .03, -deep + .02, -deep + .05)
    if kind in ('bars', 'cage'):
        o = .12 if kind == 'cage' else -.02               # a cage stands out from the wall on short irons
        for k in (.2, .4, .6, .8):
            x = s - w / 2 + w * k
            f.block(m, IRON, x - .012, x + .012, y0, y0 + h - .1, o - .024, o)
        for k in range(1, 5):
            f.block(m, IRON, s - w / 2, s + w / 2, y0 + h * k / 5.4, y0 + h * k / 5.4 + .024, o + .001, o + .025)
        for e in (-1, 1) if kind == 'cage' else ():
            for k in (1, 4):
                x = s + e * (w / 2 - .02)
                f.block(m, IRON, x - .015, x + .015, y0 + h * k / 5.4, y0 + h * k / 5.4 + .024, -.1, o)


def wall(m, mat, f, y0, y1, windows=(), s0=None, s1=None, trim=PALE, deep=.35):
    """A wall with windows [(s, y, w, h, arch, kind), ...]."""
    back = {'louvre': LOUVRE, 'door': DOOR}
    s0, s1 = -f.length / 2 if s0 is None else s0, f.length / 2 if s1 is None else s1
    mid = (s0 + s1) / 2
    holes = [Hole(s - mid, wy, w, h, arch, back=back.get(kind, GLASS), deep=min(deep, SHALLOW.get(kind, deep)),
                  trim=trim, sill=kind not in ('door', 'louvre'))
             for s, wy, w, h, arch, kind in windows]
    f.wall(m, mat, s0, s1, y0, y1, 0, holes)
    if m.full:
        for hole in holes if trim else ():
            seal(m, f, mid, hole, trim)
        for s, wy, w, h, _, kind in windows:
            if kind != 'door':
                window(m, f, s, wy, w, h, kind, min(deep, SHALLOW.get(kind, deep)))


def seal(m, f, mid, hole, mat, o=.06):
    """The inner edges of a frame round an opening and the ends of its sill, which the kit leaves open."""
    s, half = hole.s + mid, hole.w / 2
    loop = [(s + half, hole.y)] + [(x + mid, h) for x, h in hole.top()] + [(s - half, hole.y)]
    centre = (s, hole.y + hole.h / 2)
    for (s0, h0), (s1, h1) in zip(loop, loop[1:]):
        side = ((h1 - h0), (s0 - s1))
        turn = -1 if side[0] * ((s0 + s1) / 2 - centre[0]) + side[1] * ((h0 + h1) / 2 - centre[1]) > 0 else 1
        m.face(mat, [f.p(s0, h0), f.p(s1, h1), f.p(s1, h1, o), f.p(s0, h0, o)],
               (f.d[0] * side[0] * turn, side[1] * turn, f.d[1] * side[0] * turn))
    if hole.sill:
        edge, low = half + .26, hole.y - .16
        for e in (-1, 1):
            x = s + e * edge
            m.face(mat, [f.p(x, low), f.p(x, low, .12), f.p(x, hole.y, .12), f.p(x, hole.y)], (e * f.d[0], 0, e * f.d[1]))
        m.face(mat, [f.p(s - edge, low), f.p(s + edge, low), f.p(s + edge, low, .12), f.p(s - edge, low, .12)], (0, -1, 0))


def cornice(m, f, eave, mat=PALE, s0=None, s1=None):
    """Three steps under the eave; the right end goes round the corner. The steps end below the falling roof."""
    a, b = -f.length / 2 if s0 is None else s0, f.length / 2 if s1 is None else s1
    for low, high, o in ((.9, .72, .1), (.72, .52, .22), (.52, .33, .38)) if m.full else ((.75, .28, .3),):
        f.block(m, mat, a, b + (o if s1 is None else 0), eave - low, eave - high, -.05, o)


def row(length, step, margin=1.6):
    """Places of windows about `step` metres apart along a wall."""
    count = max(1, round((length - 2 * margin) / step) + 1)
    return [0] if count == 1 else [-length / 2 + margin + (length - 2 * margin) * k / (count - 1) for k in range(count)]


def arc(s, y0, half, rise, steps=10):
    """Points of an arch from its right springing to the left one."""
    return [(s + half * math.cos(math.pi * k / steps), y0 + rise * math.sin(math.pi * k / steps)) for k in range(steps + 1)]


def arch_band(m, f, mat, s, y0, half, rise, thick, o, deep):
    """A moulding bent over an opening."""
    steps = 10 if m.full else 4
    inner, outer = arc(s, y0, half, rise, steps), arc(s, y0, half + thick, rise + thick, steps)
    f.shape(m, mat, outer + inner[::-1], o, deep)


def disc(s, y0, r, steps=14):
    return [(s + r * math.cos(2 * math.pi * k / steps), y0 + r * math.sin(2 * math.pi * k / steps)) for k in range(steps)]


def ring_band(m, f, mat, s, h, r0, r1, o, deep, steps=14):
    """A round moulding between two radii, out of two halves."""
    for turn in (0, math.pi):
        at = lambda r, k: (s + r * math.cos(turn + 2 * math.pi * k / steps), h + r * math.sin(turn + 2 * math.pi * k / steps))
        half = range(steps // 2 + 1)
        f.shape(m, mat, [at(r1, k) for k in half] + [at(r0, k) for k in reversed(half)], o, deep)


def leaf(m, f, mat, s, h, turn, length, o, wide=.32, high=.3):
    """A carved leaf from (s, h) along the angle `turn`, with a raised rib."""
    c, n = math.cos(turn), math.sin(turn)
    at = lambda a, b, lift: f.p(s + a * c - b * n, h + a * n + b * c, o + lift)
    foot, tip = at(0, 0, 0), at(length, 0, .02)
    rib = at(length * .6, 0, length * high)
    for e in (-1, 1):
        side = at(length * .55, e * length * wide, 0)
        for a, b in ((foot, side), (side, tip)):
            m.face(mat, [a, b, rib], f.out)


def cartouche(m, f, s, h, k, o):
    """A plain shield in broken leaves under a crown, `k` metres from its middle to its side; no real arms."""
    if not m.full:
        f.shape(m, STONE, [(s + a * k, h + b * k) for a, b in disc(0, 0, 1.0, 6)], o + .06)
        return
    f.shape(m, SHADE, [(s + a * k, h + b * k * 1.1) for a, b in disc(0, 0, .95, 12)], o + .03, .03)
    for turns, r, size, mat in ((13, .62, .75, STONE), (9, .45, .6, PALE)):
        for i in range(turns):
            t = 2 * math.pi * (i + .5 * (turns < 12)) / turns
            leaf(m, f, mat, s + math.cos(t) * r * k, h + math.sin(t) * r * k * 1.1, t + (.5 if i % 2 else -.45), size * k, o)
    shield = ((0, -.75), (.42, -.4), (.5, .35), (.2, .5), (0, .42), (-.2, .5), (-.5, .35), (-.42, -.4))
    f.shape(m, STONE, [(s + a * k, h + b * k) for a, b in shield], o + .24 * k, .24 * k)
    f.shape(m, PALE, [(s + a * k * .72, h + b * k * .72) for a, b in shield], o + .3 * k, .07 * k)
    f.shape(m, PALE, [(s + a * k, h + b * k) for a, b in ((-.34, .72), (.34, .72), (.46, 1.12), (.2, .95), (0, 1.22), (-.2, .95),
                                                        (-.46, 1.12))], o + .3 * k, .3 * k)
