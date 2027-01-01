"""The open wooden shelter in the yard of the Sacred Heart church, between the vestry and the chapel.

Photograph 06 shows its north-east corner at the left edge: a platform of rubble with a step along the road side, brown
posts with braces, a dark pitched roof, a lattice at the back. guess: its length (6 m), depth and the whole south end.
"""
from sacred_heart_church_grotto import STONES, rough
from sacred_heart_church_parts import at, brick, east, west, Flank
from sight_kit import flight

U0, U1, V0, V1 = 24.6, 29.0, 14.7, 20.7                          # the platform: along the axis, south of it
RUBBLE, TOP, WOOD = 'stone_rubble__8f897d', 'stone_plinth__8a8781', 'wood_raw__6b3a22'
SHINGLE, HIGH, EAVE, RIDGE = 'roof_slate__3a3330', .6, 2.75, 4.0


def shelter(m, grade):
    y = max(grade(*at(u, v)) for u in (U0, U1) for v in (V0, V1))
    low, floor = y - 1.2, y + HIGH
    mid, half = (V0 + V1) / 2, (V1 - V0) / 2
    m.box(RUBBLE, at((U0 + U1) / 2, mid), (1.0, 0.0), (U1 - U0) / 2, half, low, floor - .06)
    m.box(TOP, at((U0 + U1) / 2, mid), (1.0, 0.0), (U1 - U0) / 2 + .04, half + .04, floor - .06, floor, bottom=True)
    flight(m, RUBBLE, at(U0 - .8, mid), at(U0 - .045, mid), half, grade(*at(U0 - .8, mid)), floor, .3, grade)
    m.deck(half, (*at(U0 - .045, mid), floor), (*at(U1, mid), floor))
    posts = [(u, v) for u in (U0 + .3, U1 - .3) for v in (V0 + .3, mid, V1 - .3)]
    for u, v in posts:
        x, z = at(u, v)
        m.beam(WOOD, (x, floor, z), (x, y + EAVE, z), .17)
        m.solid(at(u - .1, v), at(u + .1, v), .1, floor, y + EAVE)
    roof(m, y, mid, half)
    if m.full:
        timber(m, y, mid)
        masonry(m, y, floor)
        lattice(m, floor, mid, half)
    m.solid(at(U1 - .3, V0 + .3), at(U1 - .3, V1 - .3), .06, floor, floor + 1.7)
    for v in (V0, V1):
        m.solid(at(U0 + .2, v), at(U1, v), .08, low, floor - .1)


def roof(m, y, mid, half):
    """Two slopes with the ridge along the front, boards below, a gable of planks at both ends."""
    c, reach, long = (U0 + U1) / 2, (U1 - U0) / 2 + .35, half + .45
    p = lambda k, s, h: (at(c - k, 0)[0], y + h, at(0, mid + s)[1])
    for k in (-1, 1):
        for lift, sign, mat in ((0, 1, SHINGLE), (-.09, -1, 'wood_planks__5d3522')):
            m.face(mat, [p(k * reach, -long, EAVE + lift), p(k * reach, long, EAVE + lift), p(0, long, RIDGE + lift),
                         p(0, -long, RIDGE + lift)],
                   (k * .5 * sign, sign, 0))
        m.face(SHINGLE, [p(k * reach, -long, EAVE - .09), p(k * reach, long, EAVE - .09), p(k * reach, long, EAVE),
                         p(k * reach, -long, EAVE)],
               (k, 0, 0))
        for s, q in ((-long, -1), (long, 1)):
            m.face(SHINGLE, [p(k * reach, s, EAVE - .09), p(0, s, RIDGE - .09), p(0, s, RIDGE), p(k * reach, s, EAVE)],
                   (0, 0, q))


def timber(m, y, mid):
    """Plates along both rows of posts, ties across, braces."""
    a, b = V0 + .3, V1 - .3
    p = lambda u, v, h: (at(u, 0)[0], y + h, at(0, v)[1])
    for u, k in ((U0 + .3, 1), (U1 - .3, -1)):
        m.beam(WOOD, p(u, V0 - .3, EAVE + .06), p(u, V1 + .3, EAVE + .06), .14)
        for v, turns in ((a, (1,)), (mid, (-1, 1)), (b, (-1,))):
            for t in turns:
                m.beam(WOOD, p(u, v, EAVE - .6), p(u, v + .55 * t, EAVE), .09)
    for v in (a, mid, b):
        m.beam(WOOD, p(U0 + .3, v, EAVE + .02), p(U1 - .3, v, EAVE + .02), .12)
        m.beam(WOOD, p((U0 + U1) / 2, v, EAVE), p((U0 + U1) / 2, v, RIDGE - .1), .1)


def masonry(m, y, floor):
    """Split stones in two courses round the platform, but for the side with the steps."""
    for j, f in enumerate((Flank(1).wall(U0, U1, V1), west(U1, V0, V1), Flank(-1).wall(U0, U1, -V0))):
        h = f.length / 2
        for row, (h0, h1) in enumerate(((-.12, .24), (.24, .52))):
            s, k = -h, 0
            while s < h - .1:
                long = min(.35 + .35 * rough(j, row, k), h - s)
                brick(m, STONES[int(rough(k, j, row) * 6.99)], f, s + .01, s + long - .01, y + h0 + .01, y + h1 - .01,
                      .02 + .05 * rough(row, k, j), 0, False)
                s, k = s + long, k + 1


def lattice(m, floor, mid, half):
    """Crossed laths between the posts of the back."""
    f = east(U1 - .3, mid - half + .3, mid + half - .3)
    h, top = f.length / 2, floor + 1.7
    for y in (floor + .1, top):
        m.beam(WOOD, f.p(-h, y), f.p(h, y), .06)
    n = 9
    for k in range(n):
        s = -h + 2 * h * k / n
        for a, b, o in ((s, s + 2 * h / n, .02), (s + 2 * h / n, s, -.02)):
            m.beam(WOOD, f.p(a, floor + .1, o), f.p(b, top, o), .035)
