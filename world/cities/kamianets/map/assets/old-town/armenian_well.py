"""The Armenian Well of 1638 on the Polish Market: eight sides, pilasters, oval windows, two tiers
of shingle."""
import math

from town_kit import DOWN, IRON, WHITE, Frame, Hole, annulus, ball, circle, ring

PLASTER, STONE, SHINGLE = 'plaster_worn__db9f7c', 'stone_rubble__8f897c', 'wood_shingle__4b443e'
C, R = (-133.0, 142.6), 7.4


def window(m, f, y, r=.58, wide=.25):
    """A small round window in a round white ring."""
    at = lambda k, q: (q * math.cos(k * math.pi / 8), y + q * math.sin(k * math.pi / 8))
    f.shape(m, 'glass__23282c', [at(k, r + .02) for k in range(16)], .03)
    for k in range(16):
        f.shape(m, WHITE, [at(k, r), at(k, r + wide), at(k + 1, r + wide), at(k + 1, r)], .14, .14)
    f.block(m, WHITE, -.03, .03, y - r, y + r, .03, .07)
    f.block(m, WHITE, -r, r, y - .03, y + .03, .03, .07)


def build(m, grade):
    turn = math.radians(22.5 + 14.5)
    corners = circle(C, R, 8, turn)
    levels = [grade(*p) for p in corners]
    y, low = max(levels), min(levels) - .8
    top = y + 6.3
    for k in range(8):
        a, b = corners[k], corners[(k + 1) % 8]
        f = Frame(a, b)
        h = f.length / 2
        f.wall(m, STONE, -h - .12, h + .12, low, y + .75, .18)
        holes = []
        if k % 2 == 0:
            window(m, f, y + 3.35)
        elif k == 5:
            holes = [Hole(0, y + .78, 1.3, 2.3, 0, back='metal_painted__2b2523', deep=.5, trim=WHITE)]
        f.wall(m, PLASTER, -h, h, y + .75, top, 0, holes)
        m.face(STONE, [(*f.at(-h - .12, .18)[:1], y + .75, f.at(-h - .12, .18)[1]), (*f.at(h + .12, .18)[:1], y + .75, f.at(h + .12, .18)[1]),
                       (b[0], y + .75, b[1]), (a[0], y + .75, a[1])], (0, 1, 0))
        for s in (-1, 1):                                  # half a pilaster at each corner
            f.block(m, WHITE, *sorted((s * h, s * (h - .5))), y + .75, top - .5, -.05, .16)
            f.block(m, WHITE, *sorted((s * (h + .06), s * (h - .58))), y + .75, y + 1.35, -.05, .24)
            f.block(m, WHITE, *sorted((s * (h + .06), s * (h - .58))), top - 1.5, top - 1.3, -.05, .24)
        f.block(m, WHITE, -h - .1, h + .1, top - .55, top - .2, -.05, .28)
        f.block(m, WHITE, -h - .2, h + .2, top - .2, top + .1, -.05, .5)
        m.solid(a, b, .3, low, top)
    annulus(m, 'wood_raw__4a3c30', C, R - .2, R + 1.3, top + .08, 8, DOWN, turn)
    ring(m, SHINGLE, C, [(R + 1.3, top + .08), (R + .2, top + .9), (R - 1.2, top + 1.9), (R - 2.0, top + 2.7)], 8, turn=turn, smooth=False)
    ring(m, SHINGLE, C, [(R - 2.0, top + 2.7), (R - 2.0, top + 3.2)], 8, turn=turn, smooth=False)
    annulus(m, 'wood_raw__4a3c30', C, R - 2.1, R - 1.3, top + 3.2, 8, DOWN, turn)
    ring(m, SHINGLE, C, [(R - 1.3, top + 3.2), (R - 2.6, top + 4.0), (R - 4.4, top + 5.1), (R - 5.8, top + 6.3), (.75, top + 7.6), (.22, top + 9.0)],
         8, turn=turn, smooth=False)
    ball(m, IRON, (C[0], top + 9.2, C[1]), .3)
    m.beam(IRON, (C[0], top + 9.3, C[1]), (C[0], top + 10.6, C[1]), .06)
