"""Mouldings on the park front of the summer cinema: c12-cinema/02, heights over the lintel of the portico."""
from summer_cinema_kit import BLOCKS, TAR, WHITE, chance

GREY = 'plaster_worn__c3c2bb'
FLOOR = -2.65
OUTER, INNER = 2.93, 2.6
HALF = 7.17


def portal(m, f):
    """A flat frame round the three openings, a fluted architrave, two cornices with a frieze between them."""
    for sign in (-1, 1):
        a, b = sorted((sign * INNER, sign * OUTER))
        f.block(m, WHITE, a, b, FLOOR - .35, 0, .002, .07)
        if m.full:
            a, b = sorted((sign * (OUTER - .1), sign * (OUTER + .02)))
            f.block(m, WHITE, a, b, FLOOR - .35, .01, .002, .12)
    if not m.full:
        f.block(m, GREY, -OUTER, OUTER, 0, .47, .002, .12)
        f.block(m, GREY, -OUTER - .06, OUTER + .06, .84, 1.08, .002, .17)
        return
    for k, (y0, y1, o) in enumerate(((0, .1, .07), (.1, .2, .095), (.2, .3, .12), (.3, .38, .15), (.38, .47, .2))):
        more = .02 * k if k < 3 else .05 * (k - 1)
        f.block(m, WHITE, -OUTER - more, OUTER + more, y0, y1 + .004, .002, o)
    f.block(m, WHITE, -OUTER - .06, OUTER + .06, .82, .875, .002, .1)
    f.block(m, WHITE, -OUTER - .1, OUTER + .1, .871, .95, .002, .19)
    s, k = -OUTER - .06, 0
    while s < OUTER - .1:                                  # the broken bed of the upper cornice
        q = min(OUTER + .06, s + .22 + .3 * chance(k, 81))
        f.block(m, BLOCKS[k % 3], s + .006, q - .006, .951, 1.03 + .11 * chance(k, 82), .002, .06 + .1 * chance(k, 83))
        s, k = q, k + 1


def wings(m, f):
    """The lower ends of the front: a cornice, a sunk panel in a double frame, a plinth with its moulding."""
    for sign in (-1, 1):
        span = lambda a, b: sorted((sign * a, sign * b))
        rows = ((1.45, 1.6, .08), (1.6, 1.72, .16), (1.72, 1.98, .24), (1.98, 2.1, .33)) if m.full else ((1.45, 2.1,
                                                                                                          .27),)
        for y0, y1, o in rows:
            f.block(m, WHITE, *span(4.5 - .01, HALF + o), y0 + .001, y1, .002 if o < .1 else -.02, o)
            a, b = span(HALF + .002, HALF + o - .004)
            f.block(m, WHITE, a, b, y0 + .003, y1 - .002, -1.2, -.021)
        a, b = span(4.52, HALF + .3)
        f.block(m, TAR, a, b, 2.47, 2.55, -.48, .2)
        if sign > 0:
            for k in range(8) if m.full else ():
                s = 4.75 + .3 * k
                f.block(m, BLOCKS[k % 3], s + .01, s + .29, 2.12 + .02 * chance(k), 2.32 + .1 * chance(k, 2), .002,
                        .05 + .05 * chance(k, 3))
        frame(m, f, *span(4.15, 6.08), -1.97, .74, -4.9 if sign < 0 else 99, -1.3)
        plinth(m, f, sign)


def frame(m, f, a, b, y0, y1, cut, above):
    """Two thin fillets; the western panel has lost its lower edge at the breach."""
    for grow, wide, o in ((0, .07, .05), (-.11, .04, .03)) if m.full else ((0, .12, .05),):
        s0, s1, low, top = a - grow, b + grow, y0 - grow, y1 + grow
        left = above if cut < 90 else low
        f.block(m, GREY, s0, s1, top - wide, top, .002, o)
        f.block(m, GREY, s0, s0 + wide, left, top - wide - .001, .002, o - .001)
        f.block(m, GREY, s1 - wide, s1, low, top - wide - .001, .002, o - .001)
        if cut > 90:
            f.block(m, GREY, s0 + wide + .001, s1 - wide - .001, low, low + wide, .002, o)


def plinth(m, f, sign):
    """The foot under the moulding; west of the portico it stops at the breach, its end carries a tag."""
    for a, b in ((-HALF - .06, -6.22), (-4.75, -OUTER - .03)) if sign < 0 else ((OUTER + .03, HALF + .06),):
        f.block(m, WHITE, a, b, -5.2, -2.46, .002, .06)
        f.block(m, GREY, a, b, -2.459, -2.36, .002, .15)
