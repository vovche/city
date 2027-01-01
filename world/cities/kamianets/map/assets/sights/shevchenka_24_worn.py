"""The washed-out plaster on the northern side of the school at Shevchenka street 24.

From photograph a-shev-24/00 (2014): from the corner to the third window the paint of the ground storey is gone, two
pale tones with ragged rests of ochre; paler strips between the next windows and a large patch over and beyond the
niches. Colours sampled there and scaled by the ochre of the same wall. The places are measured, their edges are drawn
by a fixed series of small shifts.
"""
import math

from shevchenka_24_kit import HEAD, SIDE

PALE, GREY = 'plaster_worn__cbbeae', 'plaster_worn__b9aea2'
WIDE = .3                                                   # the longest straight piece of an edge
# Outlines in metres from the corner and over the foot of the white base, between the frames of the windows.
BARE = (((1.25, 4.49), (5.6, 4.49), (5.3, 4.72), (5.7, 4.95), (1.25, 4.95)),
        ((1.25, 3.7), (6.0, 3.7), (7.0, 3.78), (6.4, 4.3), (1.25, 4.3)),
        ((3.03, 1.32), (3.57, 1.32), (3.57, 3.74), (3.03, 3.74)),
        ((5.4, 1.32), (5.94, 1.32), (5.94, 3.74), (5.4, 3.74)),
        ((7.76, 1.9), (8.3, 1.6), (8.3, 3.6), (8.05, 4.0), (7.76, 3.7)),
        ((10.13, 1.35), (10.66, 1.35), (10.66, 2.3), (10.13, 1.8)),
        ((10.9, 3.75), (12.75, 3.72), (13.05, 4.05), (12.6, 4.28), (11.1, 4.28)),
        ((11.2, 4.5), (12.55, 4.5), (12.4, 4.8), (11.6, 4.92)),
        ((12.5, 1.35), (12.95, 1.35), (12.8, 1.9), (12.5, 2.2)))
STAINS = (((3.2, 3.8), (4.3, 3.78), (4.5, 4.05), (3.9, 4.2), (3.3, 4.1)),
          ((1.5, 3.85), (2.3, 3.8), (2.2, 4.1), (1.6, 4.15)),
          ((3.1, 4.55), (4.1, 4.56), (4.0, 4.85), (3.2, 4.82)), ((3.1, 2.4), (3.5, 2.3), (3.5, 3.3), (3.1, 3.4)),
          ((5.47, 1.5), (5.87, 1.45), (5.87, 2.7), (5.47, 2.5)),
          ((11.4, 3.85), (12.2, 3.85), (12.3, 4.15), (11.6, 4.2)))
RESTS = (((1.75, 4.55), (2.6, 4.6), (2.75, 4.8), (2.0, 4.88)), ((4.5, 4.58), (5.0, 4.56), (4.95, 4.8), (4.6, 4.85)),
         ((3.1, 1.4), (3.5, 1.4), (3.48, 2.0), (3.12, 1.85)), ((5.0, 3.86), (5.6, 3.8), (5.5, 4.1), (5.1, 4.15)),
         ((5.47, 2.95), (5.86, 3.0), (5.8, 3.5), (5.5, 3.45)))


def ragged(outline, seed, rough=.06):
    """The outline with every edge broken into short pieces whose ends stray to both sides."""
    out = []
    for k, (p, q) in enumerate(zip(outline, outline[1:] + outline[:1])):
        long = math.dist(p, q)
        count = max(1, round(long / WIDE))
        n = (p[1] - q[1]) / long, (q[0] - p[0]) / long
        for j in range(count):
            t = (j + (.22 * math.sin(seed * 5 + j * 2.7) if j else 0)) / count
            off = rough * math.sin(seed * 3.1 + k * 1.9 + j * 2.4) * (1 if j else .3)
            out.append((p[0] + (q[0] - p[0]) * t + n[0] * off, p[1] + (q[1] - p[1]) * t + n[1] * off))
    return out


def worn(m, w):
    """`w`: the northern wall, counted from the corner. The rests lie clear of the grey stains."""
    if not m.full:
        for s0, s1, y0, y1 in ((1.27, 5.5, 4.5, 4.93), (1.27, 6.4, HEAD + .3, 4.3), (3.03, 3.57, 1.32, HEAD + .3),
                               (5.4, 5.94, 1.32, HEAD + .3), (10.9, 12.9, HEAD + .3, 4.3)):
            w.quad(m, PALE, s0, s1, y0, y1, .03)
        return
    for mat, o, places in ((PALE, .032, BARE), (GREY, .053, STAINS), (SIDE.wall, .053, RESTS)):
        for k, outline in enumerate(places):
            w.shape(m, mat, ragged(list(outline), k + 1, .06 if o < .04 else .05), o)
