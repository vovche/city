"""The open terraces round the casemate at Zamkova Street: roofs on timber posts over stone floors on the slope.

pavilion: a tiled hip on posts, before it a white awning (y_001, y_002, y_006 from the west, y_000, z9_009).
tiled: the lower tiled hip south-east of it, of which only the roof is seen (z9_009, z9_010).
west: a dark sheet roof leaning on the casemate (y_001, y_002, y_006). A guess: its floor and the low wall round it.
edge: the same dark roof nearer to the bridge (y_001, y_002). In life it lies under the road; the ground of the game is
higher there, so the floor stands on it.
south: a low red-brown hip, crossed rails, a rough stone floor wall (y_001, y_006, y_003).
The outlines were laid over y_001 from a solved camera. A guess for all: the tables, the back sides, the height
of the floors, for only the roofs and the upper posts are seen over the green.
"""
from bastion_kit import OAK, PALE_STONE, STONE, crossed, deck, fresh, lines, posts, sheet
from piatnytska_kit import roof
from town_kit import Frame

TILE, CANVAS, BLACK, RED = 'roof_clay_tile__9a6248', 'metal_painted__dad6ca', 'roof_seam__4b4f54', 'roof_tin__9c5f4e'


def table(m, f, s, o, y):
    """A plain timber table with two benches."""
    f.block(m, OAK, s - .75, s + .75, y + .7, y + .77, o - .4, o + .4)
    for u in (-1, 1):
        f.block(m, OAK, s - .75, s + .75, y + .42, y + .48, o + u * .68 - .14, o + u * .68 + .14)
        f.block(m, OAK, s + u * .5 - .05, s + u * .5 + .05, y, y + .7, o - .3, o + .3)
        for v in (-1, 1):
            f.block(m, OAK, s + u * .5 - .05, s + u * .5 + .05, y, y + .42, o + v * .68 - .1, o + v * .68 + .1)


def pavilion(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    y, n = 25.7, 28.1
    strip = [(-446.7, 348.6), (-446.7, 352.95), (-436.1, 353.1), (-436.0, 348.8)]
    leg = [(-439.85, 353.08), (-439.8, 356.4), (-436.2, 356.4), (-436.1, 353.1)]
    deck(m, strip, y, grade)
    deck(m, leg, y - .04, grade)
    west, south, east, north = lines(strip)
    for f, skip in ((west, ()), (south, (3,)), (east, ()), (north, (2,))):
        count, half = posts(m, f, y, n, 2.7)
        crossed(m, f, y, count, half, skip=skip)
    roof(m, strip, n + .05, TILE, 27, .5)
    over = [(-441.6, 352.2), (-441.6, 356.9), (-436.0, 356.9), (-435.9, 352.2)]
    sheet(m, CANVAS, over, [n - .12, n - .3, n - .3, n - .12], .28, CANVAS)
    w, s, e, _ = lines(leg)
    for f in (w, s, e):
        half = f.length / 2 - .15
        for k in (-half, half) if f is s else (half,) if f is w else ():
            m.box(OAK, f.at(k, -.15), f.d, .08, .08, y - .04, n - .45)
        count, half = 1 if f is e else 2, half
        crossed(m, f, y - .04, count, half, .15, .95)
    if m.full:
        for k in (-3.2, -.6, 2.2):
            table(m, south, k, -2.2, y)
        table(m, s, 0, -1.7, y - .04)


def tiled(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    corners = [(-436.2, 356.75), (-436.5, 364.6), (-432.1, 364.8), (-431.8, 356.8)]
    y, n = 24.4, 26.75
    deck(m, corners, y, grade)
    for k, f in enumerate(lines(corners)):
        count, half = posts(m, f, y, n, 2.5)
        crossed(m, f, y, count, half, skip=(0,) if k == 3 else ())
    roof(m, corners, n + .05, TILE, 27, .5)
    if m.full:
        for k in (-2.2, 1.2):
            table(m, lines(corners)[0], k, -2.2, y)


def west(m, ring, foot, floor, eave, top, grade):
    dark_shed(m, [(-496.6, 336.7), (-497.9, 341.8), (-487.3, 344.4), (-486.0, 339.3)], 21.2, 23.15, 23.75, grade)


def edge(m, ring, foot, floor, eave, top, grade):
    dark_shed(m, [(-508.1, 333.4), (-509.2, 339.0), (-499.7, 340.8), (-498.6, 335.1)], 30.3, 32.1, 32.6, grade)


def dark_shed(m, corners, y, low, high, grade):
    """A floor on a stone foot, posts and a dark sheet roof that falls away from the first corner."""
    fresh(m)
    a, b, c, d = corners
    deck(m, [a, b, c, d], y, grade)
    sides = lines([a, b, c, d])
    for f, h0, h1, skip in ((sides[0], high, low, True), (sides[1], low, low, False), (sides[3], high, high, True)):
        half, n = f.length / 2 - .2, max(1, round(f.length / 2.6))
        m.beam(OAK, f.p(-half - .1, h0 - .14, -.2), f.p(half + .1, h1 - .14, -.2), .14, .16)
        for k in range(n + 1):
            t = k / n
            m.box(OAK, f.at(-half + 2 * half * t, -.2), f.d, .08, .08, y, h0 + (h1 - h0) * t - .2)
        if f is not sides[3]:
            crossed(m, f, y, n, half, .2, .9)
    x, z = (sum(p[k] for p in corners) / 4 for k in (0, 1))
    grow = [(x + (p[0] - x) * 1.1, z + (p[1] - z) * 1.14) for p in corners]
    sheet(m, BLACK, grow, [high + .06, low - .02, low - .02, high + .06])
    if m.full:
        for k in range(1, 18):                                      # standing seams from the top edge to the eave
            t = k / 18
            p, q = [tuple(u + (v - u) * t for u, v in zip(grow[i], grow[j])) for i, j in ((0, 3), (1, 2))]
            m.beam(BLACK, (p[0], high + .075, p[1]), (q[0], low - .005, q[1]), .04, .05)
        for k in range(3):
            table(m, sides[1], -3.4 + 3.3 * k, -2.4, y)
        for k in range(3):                                          # flower boxes on the outer edge
            sides[1].block(m, 'wood_planks__5a4636', -4.4 + 3.2 * k, -2.6 + 3.2 * k, y, y + .42, -.75, -.35)


def south(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    a, b, c, d = (-453.9, 361.5), (-455.3, 364.8), (-445.5, 368.7), (-444.2, 365.4)
    y, n = 20.55, 22.95
    deck(m, [a, b, c, d], y, grade, PALE_STONE)
    for k, f in enumerate(lines([a, b, c, d])):
        count, half = posts(m, f, y, n, 2.6)
        crossed(m, f, y, count, half, skip=(1,) if k == 3 else ())
    roof(m, [a, b, c, d], n + .04, RED, 17, .55)
    f = Frame(b, c)
    if m.full:
        for k in range(3):
            table(m, f, -3.2 + 3.2 * k, -1.75, y)
        for side in lines([a, b, c, d])[:3]:                        # loose capping stones on the edge
            n = round(side.length / .7)
            for k in range(n):
                s = side.length * (k / n - .5)
                side.block(m, STONE, s + .02, s + side.length / n - .02, y - .02, y + .08 + .05 * (k * 7 % 3), -.12, .16)
