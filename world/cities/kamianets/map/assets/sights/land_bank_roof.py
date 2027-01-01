"""What stands on the roofs of the former State bank: parapets, posts, half-round dormers, chimneys.

Photographs a-kor-1/05 and 06: parapet and four posts over the street front, a dormer of sheet metal between them, one on each
wing; 07 (and 05 behind the branches): a second parapet in the middle of the west edge of the high roof, a dormer on the west
slope, a row of plastered chimneys, a long low one with the box of an air conditioner, the tall one of brick.
Places along the west side are measured in 07; guess: how far from the wall each chimney stands.
"""
import math

from boys_gymnasium_kit import quad
from commercial_bank_parts import Side, slab
from land_bank_parts import EDGE, PIPE, WHITE, YELLOW
from sight_kit import UP

GREY, GREY_CAP, SHEET, FRONT = 'plaster_worn__a7a294', 'roof_tin__7d7a72', 'roof_tin__82888a', 'metal_painted__6d7173'
CHIMNEYS = ((5.1, 5.9, -19.2, -17.8, 11.9), (6.85, 7.15, -17.4, -17.05, 11.75), (6.2, 7.9, -16.8, -14.7, 11.8),
            (8.2, 8.8, -14.1, -13.45, 12.3), (7.2, 8.0, -13.1, -12.05, 12.7), (5.15, 5.85, -8.9, -7.75, 11.6),
            (5.1, 5.9, -7.45, -5.95, 12.1), (30.65, 31.35, -9.6, -8.4, 12.1), (4.2, 4.8, -25.4, -24.65, 10.95))
DORMERS = ((14.95, -1.0, (0, 1), 12.09, .72, .25), (32.6, -2.0, (0, 1), 9.91, .74, .17), (4.4, -2.0, (0, 1), 9.91, .74, .17),
           (2.5, -11.8, (-1, 0), 9.99, .8, .17))         # middle of the front, where it looks, roof there, radius, pitch


def block(m, x0, x1, z0, z1, y0, y1, mat=WHITE, cap=EDGE, over=.07):
    """A post or a chimney with a sheet of metal on it."""
    c = (x0 + x1) / 2, (z0 + z1) / 2
    m.box(mat, c, (1, 0), (x1 - x0) / 2, (z1 - z0) / 2, y0, y1)
    m.box(cap, c, (1, 0), (x1 - x0) / 2 + over, (z1 - z0) / 2 + over, y1 - .02, y1 + .06, bottom=m.full)


def parapets(m, middle, west):
    """The parapet with yellow fields and its four posts to the street, the plain one to the west."""
    x0, x1 = middle - 2.45, middle + 2.45
    block(m, x0, x1, -.5, 0, 11.2, 13.0)
    f = Side((x0, 0), (x1, 0))
    for a, b in ((.18, .62), (.88, 1.82), (2.07, 2.83), (3.08, 4.02), (4.28, 4.72)) if m.full else ((.3, 4.6),):
        quad(m, f, YELLOW, a, b, 12.35, 12.82, .02)
    slab(m, f, WHITE, -.05, 4.95, 11.9, 12.02, .08)
    for x in (middle - 9.15, middle - 5.65, middle + 5.65, middle + 9.15):
        block(m, x - .45, x + .45, -.9, 0, 11.2, 13.0)
        slab(m, Side((x - .45, 0), (x + .45, 0)), WHITE, -.05, .95, 12.62, 12.72, .06)
        quad(m, Side((x - .45, 0), (x + .45, 0)), YELLOW, .16, .74, 11.95, 12.52, .02)
    block(m, west + .15, west + .65, -8.0, -3.1, 11.2, 13.0)
    slab(m, Side((west + .15, -8.0), (west + .15, -3.1)), WHITE, -.05, 4.95, 11.9, 12.02, .08)


def chimneys(m):
    for x0, x1, z0, z1, top in CHIMNEYS:
        block(m, x0, x1, z0, z1, 9.6, top, GREY, GREY_CAP)
    block(m, 7.3, 8.5, -23.4, -22.0, 9.6, 14.45, 'brick_old__b06a48', 'brick_old__8c5338', .05)
    if m.full:
        m.beam(PIPE, (8.66, 9.8, -22.3), (8.66, 15.0, -22.3), .1)
        m.box('metal_painted__d3d2cc', (6.0, -15.1), (0, 1), .4, .16, 11.0, 11.55, bottom=True)
        ring = [(5.83, 11.28 + .2 * math.cos(k * math.pi / 5), -15.1 + .2 * math.sin(k * math.pi / 5)) for k in range(10)]
        m.face('metal_painted__3b3d3f', ring, (-1, 0, 0))


def dormers(m):
    """Half barrels of sheet metal that run level into the slope."""
    steps, lip = (10, .08) if m.full else (4, 0)
    for x, z, out, y, r, pitch in DORMERS:
        side = -out[1], out[0]
        turns = [math.pi * k / steps for k in range(steps + 1)]
        base = y - .06

        def p(a, r, o):
            u = r * math.cos(a)
            return x + side[0] * u + out[0] * o, base + r * math.sin(a), z + side[1] * u + out[1] * o
        for a, b in zip(turns, turns[1:]):
            mid = (a + b) / 2
            way = side[0] * math.cos(mid), math.sin(mid), side[1] * math.cos(mid)
            back = [-(r * math.sin(q) + .02) / pitch - .1 for q in (a, b)]
            m.face(SHEET, [p(a, r, lip), p(b, r, lip), p(b, r, back[1]), p(a, r, back[0])], way)
            if m.full:                                    # the edge of the sheet before the front
                m.face(SHEET, [p(a, r - .05, .08), p(a, r, .08), p(b, r, .08), p(b, r - .05, .08)], (out[0], 0, out[1]))
                m.face(SHEET, [p(a, r - .05, .08), p(b, r - .05, .08), p(b, r - .05, 0), p(a, r - .05, 0)], [-q for q in way])
        m.face(FRONT, [p(a, r - (.05 if m.full else 0), 0) for a in turns], (out[0], 0, out[1]))
