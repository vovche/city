"""The side of Shevchenka street 18 along the crossing street: the shops under a tin roof, plain storeys over them.

Photograph a-shev-18/00 (August 2016) shows, between and under the trees: brown-pink plaster parted by grey strips, a
white fascia under a red tin roof at the corner and again 22 to 29 m farther west, a white door at 7 m, a glazed front
with a white door at 13 to 15.5 m, a wide one behind low red-brick steps at 21 to 24.5 m, a pipe, a white door at 30 m.
guess: the storeys over the shops, the front at 18.5 m and everything west of 31 m. Signs and posters are left out.
"""
from shevchenka_18_parts import WHITE, door, moulding, pipe, window
from shevchenka_18_walls import BASE, EAVE, GREY, ROSE, SHOP, WEST, foot, storeys

PANE, HEAD = 'glass__39434a', 92.3
FRONTS = ((10.0, 1.2, 90.3, None), (14.35, 2.3, None, 1), (18.6, 2.0, None, -1), (22.85, 3.1, None, 1))
DOORS, WINDOWS = (6.87, 30.2, 35.4), (27.9, 33.0, 37.6)
STRIPS = ((2.1, 2.4), (3.92, 4.24), (5.88, 6.2), (7.55, 8.25), (12.2, 12.55), (16.3, 16.6), (20.55, 20.85),
          (24.75, 25.05), (26.45, 26.75), (31.6, 31.9), (36.35, 36.65))


def front(m, w, s, wide, low, leaf):
    """A glazed front in a white frame; `leaf`: the side of its door, or none. Returns the opening."""
    a, b = s - wide / 2, s + wide / 2
    if not m.full:
        w.shape(m, WHITE, [(s - .06, low), (s + .06, low), (s + .06, HEAD), (s - .06, HEAD)], .07)
        return a, b, low, HEAD, PANE, .24
    cut = s if leaf is None else (b - 1.0 if leaf > 0 else a + 1.0)
    for u, v, seen in ((a, a + .08, 'fr'), (b - .08, b, 'fl'), (cut - .05, cut + .05, 'flr')):
        w.rod(m, WHITE, u, v, low, HEAD, -.22, -.12, seen)
    for y, high, seen in ((low, .1, 'fu'), (HEAD - .08, .08, 'fd'), (HEAD - .52, .07, 'fud')):
        w.rod(m, WHITE, a + .08, b - .08, y, y + high, -.22, -.132, seen)
    if leaf:
        p, q = (cut + .05, b - .08) if leaf > 0 else (a + .08, cut - .05)
        for u, v in ((p, p + .09), (q - .09, q)):
            w.rod(m, WHITE, u, v, low + .1, HEAD - .52, -.22, -.1, 'flr')
        for y in (low + .1, low + .95):
            w.rod(m, WHITE, p + .09, q - .09, y, y + .12, -.22, -.11, 'fud')
        w.block(m, 'metal_painted__9aa3a8', (p + .12 if leaf > 0 else q - .15), (p + .15 if leaf > 0 else q - .12),
                low + .95, low + 1.3, -.1, -.05)
    return a, b, low, HEAD, PANE, .24


def shops(m, w, grade):
    """Shops along the crossing street, three storeys of plain windows over them."""
    at = lambda u: WEST - u
    level = lambda u: grade(*w.at(at(u), .6))
    storeys(m, w, [at(u) for u in (36.6, 33.2, 29.6, 26.2, 22.6, 19.2, 15.6, 12.2, 8.7, 5.15)], ROSE, worn=.12)
    holes = [front(m, w, at(u), wide, low or level(u) + .2, leaf) for u, wide, low, leaf in FRONTS]
    holes += [door(m, w, at(u), .48, level(u) + .1, HEAD, WHITE, light=.3) for u in DOORS]
    holes += [window(m, w, at(u), .8, 90.6, HEAD - .02, WHITE, sill=GREY) for u in WINDOWS]
    foot(m, w, 0, w.length, SHOP, holes)
    for u0, u1 in STRIPS:
        w.block(m, GREY, at(u1), at(u0), BASE, 92.44, -.02, .03)
    if m.full:
        w.block(m, GREY, w.length - .3, w.length + .03, BASE, 92.45, -.02, .03)
        for u in (10.0, *WINDOWS):
            w.block(m, GREY, at(u) - .85, at(u) + .85, BASE, 90.0, -.02, .025)
    for u in DOORS:
        w.block(m, 'stone_plinth__8b8378', at(u) - .7, at(u) + .7, BASE, level(u) + .09, 0, .6)
    steps(m, w, at(26.0), at(20.6), level(23.0))
    for u in (14.35, 18.6):
        w.block(m, 'stone_plinth__8b8378', at(u) - 1.2, at(u) + 1.2, BASE, level(u) + .1, 0, .6)
    for u0, u1, tin in ((0, 29.0, 'roof_tin__8f3335'), (29.0, WEST, 'roof_tin__6d7274')):
        ends = (at(u1) + .02, at(u0) - .02, (0, 0))
        moulding(m, w, 'plaster_worn__dddad4', [(0, 92.5), (.46, 92.52), (.46, 92.98)], *ends)
        moulding(m, w, tin, [(.46, 92.98), (.54, 92.98), (.54, 93.03), (0, 93.36)], *ends)
    pipe(m, w, at(17.4), EAVE, 93.5)
    pipe(m, w, at(26.0), 92.45, level(26.0), .15)


def steps(m, w, s0, s1, ground):
    """Two low steps of red brick before the widest shop."""
    for o, high in ((1.15, .1), (.7, .2)):
        w.block(m, 'brick_red__8d4a3c', s0 + .3 * (o < 1), s1 - .3 * (o < 1), BASE, ground + high - .001, 0, o)
    m.deck(.34, (*w.at(s0 + .4, .36), ground + .2), (*w.at(s1 - .4, .36), ground + .2))
