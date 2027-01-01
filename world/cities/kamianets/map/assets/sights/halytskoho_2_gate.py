"""The stone gateway beside Danyla Halytskoho street 2 (photograph a-dan-2/01): grey plaster, two piers with a band, a
flat round arch with a keystone, a stepped top with a low hump under tin. The opening is 2.55 m wide and about 3.6
m high.
guess: its thickness of .55 m and the plain back.
"""
import math

from halytskoho_2_parts import FOOT, patch
from sight_kit import shade

GREY, TIN = 'plaster_worn__85877f', 'roof_tin__b9c4c8'
WIDE = 4.0                                                  # from the house to the neighbour
LEFT, RIGHT, SPRING, RISE = .7, 3.25, .56, 1.1
NEAR, DEEP = -.06, .55
STEPS = (.63, 3.38, 2.63, 2.98)                             # from, to, the shoulders, the top beside the hump
HUMP = [(1.42, 2.98), (1.5, 3.06), (1.58, 3.2), (1.68, 3.33), (1.8, 3.41), (1.96, 3.44), (2.12, 3.44), (2.28, 3.4),
        (2.4, 3.31), (2.48, 3.19), (2.56, 3.06), (2.64, 2.98)]


def arch(steps, grow=0.0):
    c, half = (LEFT + RIGHT) / 2, (RIGHT - LEFT) / 2
    return [(c - (half + grow) * math.cos(math.pi * k / steps), SPRING + (RISE + grow) * math.sin(math.pi * k / steps))
            for k in range(steps + 1)]


def gate(m, f):
    a, b, low, high = STEPS
    hump = HUMP if m.full else HUMP[::3] + HUMP[-1:]
    end = f.length
    body = [(end, FOOT), (end, low), (b, low), (b, high), *hump[::-1], (a, high), (a, low), (0, low), (0, FOOT),
            (LEFT, FOOT), *arch(20 if m.full else 8), (RIGHT, FOOT)]
    f.shape(m, GREY, body, NEAR, DEEP)
    caps = [(a - .04, high), *hump, (b + .04, high)]
    for (s0, y0), (s1, y1) in zip(caps, caps[1:]):          # the tin over the steps and the hump
        ring = [(s0, y0 + .005), (s1, y1 + .005), (s1, y1 + .045), (s0, y0 + .045)]
        f.shape(m, TIN, ring, NEAR + .05, DEEP + .1)
    for s0, s1 in ((0, a - .05), (b + .05, end)):
        f.block(m, shade(TIN, .5), s0 + .01, s1, low + .003, low + .03, NEAR - DEEP - .03, NEAR + .03)
    for s0, s1 in ((.01, LEFT + .06), (RIGHT - .06, end - .01)):
        f.block(m, shade(GREY, 1.06), s0, s1, SPRING - .22, SPRING, NEAR - DEEP - .06, NEAR + .07)
        if m.full:
            f.block(m, shade(GREY, 1.06), s0, s1 if s0 > 1 else s1 - .03, SPRING - .27, SPRING - .21, NEAR - DEEP - .03,
                    NEAR + .035)
    c = (LEFT + RIGHT) / 2 + .04
    key = lambda half, foot, low, high: [(c - foot, low), (c + foot, low), (c + half, high), (c, high + .05),
                                         (c - half, high)]
    f.shape(m, shade(GREY, 1.06), key(.32, .23, SPRING + RISE + .04, 2.12), NEAR + .035, .05)
    if m.full:
        f.shape(m, shade(GREY, .92), key(.2, .13, SPRING + RISE + .07, 2.05), NEAR + .06, .05)
        stains(m, f)
    for s0, s1 in ((0, LEFT), (RIGHT, end)):
        f.solid(m, s0, s1, FOOT, high, NEAR - DEEP / 2, DEEP / 2)


def stains(m, f):
    """Wide pale runs of water and mended places, a shade away from the grey of the wall."""
    for by, points in ((.95, [(.68, 2.96), (.66, 2.3), (.9, 1.72), (1.2, 2.2), (1.36, 2.94)]),
                       (.95, [(2.62, 2.94), (2.7, 2.1), (3.0, 1.6), (3.3, 1.9), (3.34, 2.94)]),
                       (1.06, [(3.42, 2.2), (3.4, 1.7), (3.72, 1.62), (3.92, 1.9), (3.88, 2.3)]),
                       (.94, [(.08, -.3), (.1, -1.1), (.5, -1.2), (.56, -.6), (.34, -.25)]),
                       (1.06, [(3.4, .1), (3.38, -.5), (3.7, -.62), (3.9, -.2), (3.8, .16)])):
        patch(m, f, shade(GREY, by), points, NEAR, rough=.09)
