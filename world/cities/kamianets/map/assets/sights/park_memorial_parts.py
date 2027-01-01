"""Stones of the memorial in the park: tombstones on whitewashed blocks, the pedestal, low grave slabs.

Measures from photographs a-shev-26/00, 02, 03, 04, scaled by a tombstone of 1.55 m. The faces are left plain: no names,
no portraits; the star and the ring stay as bare outlines.
"""
import math

from sight_kit import UP, shade

GREY, PALE, DARK = 'plaster_worn__9b978f', 'plaster_worn__a8a49b', 'plaster_worn__55524d'
LIME, JOINT, LINE = 'plaster_worn__e6e4de', 'plaster_worn__bdbab2', 'plain__6f5f45'


def blocks(m, f, s, o, wide, deep, y, rows, high):
    """Courses of whitewashed blocks: front face at `o`, `wide` along it, `deep` behind it."""
    s0, s1, back = s - wide / 2, s + wide / 2, o - deep
    if not m.full:
        f.block(m, LIME, s0, s1, y - .05, y + rows * high, back, o)
        return
    f.block(m, JOINT, s0 + .012, s1 - .012, y - .05, y + rows * high - .006, back + .012, o - .012)
    for k in range(rows):
        low, top = y + k * high + (.006 if k else -.05), y + (k + 1) * high - (.006 if k < rows - 1 else 0)
        count = max(1, round(wide / .47))
        shift = .5 if k % 2 else 0
        cuts = [0] + [q + shift for q in range(1, count) if q + shift < count - .2] + [count]
        cuts = [0, .5] + cuts[1:] if shift and count > 1 else cuts
        for a, b in zip(cuts, cuts[1:]):
            a, b = s0 + wide * a / count, s0 + wide * b / count
            a, b = a + (.006 if a > s0 + .01 else 0), b - (.006 if b < s1 - .01 else 0)
            f.block(m, LIME, a, b, low, top, o - .04, o)
            f.block(m, LIME, a, b, low, top, back, back + .04)
        middle = o - deep * (.4 if k % 2 else .6)
        for a, b in ((back + .046, middle - .006), (middle + .006, o - .046)):
            f.block(m, LIME, s0, s0 + .04, low, top, a, b)
            f.block(m, LIME, s1 - .04, s1, low, top, a, b)


def outline(m, f, s, y, o, points, wide=.011):
    """A thin raised line round a closed figure of (s, y) offsets."""
    if not m.full:
        return
    inner = [(p * (1 - wide / math.hypot(p, q)), q * (1 - wide / math.hypot(p, q))) for p, q in points]
    for k, (a, b, c, d) in enumerate(zip(points, points[1:] + points[:1], inner[1:] + inner[:1], inner)):
        m.face(LINE, [f.p(s + p, y + q, o + .012) for p, q in (a, b, c, d)], f.out)
        for (p, q), sign in (((a, b), 1), ((d, c), -1)):
            up = (p[0] + q[0]) * sign, (p[1] + q[1]) * sign
            m.face(LINE, [f.p(s + a[0], y + a[1], o + h) for a, h in ((p, .012), (q, .012), (q, -.01), (p, -.01))],
                   (f.d[0] * up[0], up[1], f.d[1] * up[0]))


def star(m, f, s, y, o, r):
    turns = [(math.pi / 2 + math.pi * k / 5, r if k % 2 == 0 else r * .42) for k in range(10)]
    outline(m, f, s, y, o, [(q * math.cos(a), q * math.sin(a)) for a, q in turns], .013)


def loop(m, f, s, y, o, rs, ry, sides=20):
    turns = [2 * math.pi * k / sides for k in range(sides)]
    outline(m, f, s, y, o, [(rs * math.cos(a), ry * math.sin(a)) for a in turns])


def tombstone(m, f, s, o, y):
    """A broad grey stone with a low gable and two square shoulders on three courses of blocks; 1.55 m high."""
    blocks(m, f, s, o, 1.4, .76, y, 3, .15)
    f.block(m, LIME, s - .665, s + .665, y + .44, y + .555, o - .725, o - .035)
    base, front = y + .55, o - .085
    side = [(.6, 0), (.6, .69), (.515, .69), (.515, .89), (.07, .995)]
    f.shape(m, GREY, [(s + a, base + b) for a, b in side + [(-a, b) for a, b in side[::-1]]], front, .59)
    for k in (-1, 1):
        a, b = sorted((s + k * .3, s + k * .7))
        f.block(m, PALE, a, b, base + .585, base + .71, front - .65, front + .06)
        if m.full:
            a, b = sorted((s + k * .33, s + k * .665))
            f.block(m, GREY, a, b, base + .555, base + .59, front - .62, front + .03)
    if m.full:
        f.block(m, shade(GREY, .7), s - .3, s + .3, base + .583, base + .589, front - .05, front + .004)
    star(m, f, s, base + .82, front, .062)
    loop(m, f, s, base + .58, front, .07, .07)
    m.solid(f.at(s - .7, o - .38), f.at(s + .7, o - .38), .38, y - .4, y + 1.55)


def pillar(m, f, s, o, y):
    """The narrow stone in the middle, with a cornice and a cap; 1.68 m high."""
    blocks(m, f, s, o, .92, .64, y, 3, .155)
    f.block(m, LIME, s - .41, s + .41, y + .45, y + .6, o - .57, o - .05)
    if m.full:
        f.block(m, LIME, s - .385, s + .385, y + .59, y + .65, o - .545, o - .075)
    top, front = y + 1.45, o - .1
    f.block(m, GREY, s - .34, s + .34, y + .64, top, front - .42, front)
    f.block(m, PALE, s - .41, s + .41, top + .02, top + .14, front - .48, front + .06)
    if m.full:
        f.block(m, GREY, s - .375, s + .375, top - .02, top + .03, front - .45, front + .03)
    f.block(m, GREY, s - .315, s + .315, top + .13, top + .28, front - .4, front - .03)
    loop(m, f, s + .02, top - .13, front, .062, .085, 24)
    m.solid(f.at(s - .46, o - .31), f.at(s + .46, o - .31), .31, y - .4, y + 1.7)


def pedestal(m, f, s, o, y):
    """The whitewashed pedestal of the figure, with an empty panel in a dark frame; gives the height of its top."""
    blocks(m, f, s, o, 1.26, 1.2, y, 3, .17)
    f.block(m, LIME, s - .6, s + .6, y + .5, y + .62, o - 1.17, o - .03)
    f.block(m, LIME, s - .55, s + .55, y + .6, y + 1.78, o - 1.12, o - .08)
    for grow, low, high in ((.03, 1.74, 1.8), (.07, 1.79, 1.84), (.1, 1.83, 1.9)) if m.full else ((.1, 1.77, 1.9),):
        f.block(m, LIME, s - .55 - grow, s + .55 + grow, y + low, y + high, o - 1.12 - grow, o - .08 + grow)
    face = o - .08
    if m.full:
        for k in range(1, 7):                             # the seams of the blocks show through the paint
            for a in (-1, 1):
                q = face if a > 0 else face - 1.04
                f.block(m, JOINT, s - .562, s + .562, y + .6 + .165 * k, y + .606 + .165 * k, q - .012, q + .012)
        for a, b, c, d in ((-.36, .36, 1.58, 1.62), (-.36, .36, .88, .92), (-.36, -.32, .92, 1.58),
                           (.32, .36, .92, 1.58)):
            f.block(m, 'plaster_worn__34322f', s + a, s + b, y + c, y + d, face - .01, face + .045)
    f.block(m, PALE, s - .33, s + .33, y + .91, y + 1.59, face - .01, face + .025)
    m.solid(f.at(s - .63, o - .6), f.at(s + .63, o - .6), .6, y - .4, y + 1.9)
    return y + 1.9


def grave_slab(m, f, s, o, y, wide=.86, deep=.95):
    """A low dark stone with a hipped top."""
    at = lambda k, h: [f.p(s + a * (wide / 2 - k), y + h, o - deep / 2 + b * (deep / 2 - k))
                       for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    foot, eaves, top = at(0, -.05), at(.02, .4), at(.12, .5)
    for low, high in ((foot, eaves), (eaves, top)):
        for k, (out, sign) in enumerate(((f.n, 1), (f.d, 1), (f.n, -1), (f.d, -1))):
            a, b = k, (k + 1) % 4
            m.face(DARK, [low[a], low[b], high[b], high[a]], (out[0] * sign, .2, out[1] * sign))
    m.face(shade(DARK, 1.2), top, UP)
    m.solid(f.at(s - wide / 2, o - deep / 2), f.at(s + wide / 2, o - deep / 2), deep / 2, y - .4, y + .5)
