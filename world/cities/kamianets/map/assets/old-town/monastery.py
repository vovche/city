"""Zarvanska 10A: the cells of the Basilian monastery, two whitewashed wings behind Trinity Church.

South front: t_084, t_101, tri_022, s_062, s_098, s_121, s_122; west side: t_097; north end and east
side: tri_013, tri_015, tri_035, tri_039, tri_056. The stations of the windows are measured on them.
Left out: the garage that leans on the east end. The outline of the next house leaves 1.6 m there, narrowing to 0.5 m.
Guess: the ground floor behind the sheds of the west side and in the courtyard, all of the east end but one window.
"""
import math

from front_kit import course, downpipe, patch, sash, steps
from rows_troitska import frames
from town_kit import DOWN, GLASS, IRON, PALE, UP, Hole

LIME, MOULD = 'plaster_worn__e6e2d8', 'plaster_worn__dedacf'
BROWN, MAROON, PVC = 'wood_planks__60372b', 'wood_planks__6b2f2c', 'wood_planks__e2ddd0'
BARE, OLD = 'plaster_worn__b9b1a2', 'plaster_worn__dacfb9'
BLACK_DOOR, BROWN_DOOR = 'wood_planks__241d1b', 'wood_planks__452a20'
VINE = ('plain__4f6b2b', 'plain__3f5a24', 'plain__647f38')
UPPER, FRIEZE = 3.45, 1.1               # the floor of the upper storey; the thin moulding below the eave
# Metres from the east end of the south front: every upper bay, the third one is walled up.
SOUTH = ((3.3, BROWN), (7.3, BROWN), (9.8, None), (12, BROWN), (14.6, PVC), (17.2, PVC), (20.6, PVC), (24.8, PVC),
         (28.9, BROWN), (32.8, BROWN), (36.1, BROWN))


def strip(m):
    """Drop the plain walls of the generator (their entry in rows_troitska.py has a colour of its own)."""
    m.groups.pop('blank', None)


def window(m, f, s, y, w, h, wood, deep=.3, board=PALE):
    """Joinery at the back of a deep reveal without a surround, a sloping sill board."""
    sash(m, f, s, y, w, h, deep, wood)
    if m.full:
        m.face(board, [f.p(s - w / 2 - .07, y - .03, .09), f.p(s + w / 2 + .07, y - .03, .09),
                       f.p(s + w / 2 + .07, y + .05, -deep), f.p(s - w / 2 - .07, y + .05, -deep)], UP)
        f.block(m, board, s - w / 2 - .07, s + w / 2 + .07, y - .09, y - .03, -.02, .09)


def storey(m, f, y0, y1, windows, others=()):
    """One floor of a wall: windows (station, sill, width, height, timber) and other openings."""
    holes = [Hole(s, y, w, h, back=GLASS, deep=.3) for s, y, w, h, _ in windows]
    f.wall(m, LIME, -f.length / 2, f.length / 2, y0, y1, holes=[*holes, *others])
    for s, y, w, h, wood in windows:
        window(m, f, s, y, w, h, wood, board='wood_planks__7d3a36' if wood == MAROON else PALE)


def chimney(m, f, s, depth, ridge, high=1.15, half=.68, mat='plaster_worn__dcd8cc'):
    """A broad whitewashed stack on the ridge with a plain projecting head."""
    f.block(m, mat, s - half, s + half, ridge - 1.6, ridge + high - .03, -depth - .36, -depth + .36)
    f.block(m, mat, s - half - .07, s + half + .07, ridge + high - .26, ridge + high, -depth - .43, -depth + .43)
    for u in (-half / 2, half / 2) if m.full else ():
        f.block(m, IRON, s + u - .17, s + u + .17, ridge + high - .02, ridge + high + .03, -depth - .17, -depth + .17)


def aerial(m, f, s, depth, y, height):
    """A television mast with a few rods."""
    if m.full:
        m.beam(IRON, f.p(s, y - .8, -depth), f.p(s, y + height, -depth), .045)
        for k in range(4):
            half, rod = .5 - .07 * k, y + height - .15 - .28 * k
            m.beam(IRON, f.p(s - half, rod, -depth), f.p(s + half, rod, -depth), .025)


def noise(*seed):
    v = math.sin(sum((k + 1.7) * n * 12.9898 for k, n in enumerate(seed, 1))) * 43758.5453
    return v - math.floor(v)


def clump(m, p, r, seed):
    """A handful of vine leaves: an uneven little ball."""
    n = 6 if m.full else 4
    rows = [[(p[0] + r * c * (.75 + .5 * noise(k, i, seed)) * math.cos(2 * math.pi * k / n), p[1] + r * v,
              p[2] + r * c * (.75 + .5 * noise(k, i, seed)) * math.sin(2 * math.pi * k / n)) for k in range(n)]
            for i, (c, v) in enumerate(((.1, -.9), (.95, -.3), (.9, .35), (.1, .85)))]
    for low, high in zip(rows, rows[1:]):
        for k in range(n):
            pts = [low[k], low[(k + 1) % n], high[(k + 1) % n], high[k]]
            out = tuple(sum(q[j] for q in pts) / 4 - p[j] for j in range(3))
            m.face(VINE[int(noise(k, seed) * 3)], pts, out)


def leaf(m, p, r, seed):
    """One loose leaf at the edge of the green, seen from both sides."""
    a, tilt = 2 * math.pi * noise(seed, 1), r * (noise(seed, 2) - .5)
    x, z = r * math.cos(a), r * math.sin(a)
    pts = [(p[0] - x, p[1], p[2] - z), (p[0] + tilt, p[1] - r * 1.3, p[2] - tilt), (p[0] + x, p[1], p[2] + z),
           (p[0], p[1] + r * .8, p[2])]
    for sign in (-1, 1):
        m.face(VINE[int(noise(seed, 3) * 3)], pts, (z * sign, .01, -x * sign))


def vines(m, f, drops, top, grade):
    """Grapes on a light pergola by the wall: a canopy at the string course with a ragged curtain under it.
    `drops`: (from, to, how far down), metres from the middle of the wall."""
    first, last = drops[0][0], drops[-1][1]
    for s in (first + .3, (first + last) / 2 + .6, last - .3) if m.full else ():
        m.beam('wood_planks__6b5643', f.p(s, grade(*f.at(s, 1.1)) - .4, 1.1), f.p(s, top, 1.1), .06)
    if m.full:
        m.beam('wood_planks__6b5643', f.p(first, top, 1.1), f.p(last, top, 1.1), .06)
    wide = .32 if m.full else 1.1
    for n, (a, b, drop) in enumerate(drops):
        count = max(1, round((b - a) / wide))
        for k in range(count):
            seed, s = k + 50 * n, a + (b - a) * (k + .5) / count
            ground = grade(*f.at(s, .6)) + .25
            low = max(ground, top - drop * (.72 + .5 * noise(seed, 1)))
            rows = max(1, round((top - low) / (.4 if m.full else 1.2)))
            for i in range(rows + 1):
                y, r = top + .1 - (top - low) * i / rows, (.3 + .12 * noise(seed, i, 2)) * (1 if m.full else 1.9)
                o = .42 + (.75 if i == 0 else .35) * noise(seed, i, 3)
                clump(m, f.p(s + .3 * noise(seed, i, 4) - .15, y + .3 * noise(seed, i, 8) - .15, o), r, seed + 7 * i)
            for i in range(14 if m.full else 0):
                y = top + .45 - (top - low + .75) * noise(seed, i, 5)
                leaf(m, f.p(s + .5 * noise(seed, i, 6) - .25, max(ground, y), .5 + .6 * noise(seed, i, 7)), .1, 31 * seed + i)


def bush(m, f, a, b, top, grade):
    """The vine at the west end, grown together into one mass down to the ground."""
    wide = .42 if m.full else .8
    columns = max(2, round((b - a) / wide))
    for k in range(columns):
        s = a + (b - a) * (k + .5) / columns
        low = grade(*f.at(s, .8)) + .15
        rows = round((top - low) / wide)
        for i in range(rows + 1):
            out = 1.15 - .35 * (i / rows) ** 3
            for o in (.45, out) if m.full else (out - .2,):
                r = (.32 + .22 * noise(k, i, o)) * (1 if m.full else 2)
                y = low + (top - low) * i / rows + (.4 * noise(k, o, i) - .2 if m.full else 0)
                clump(m, f.p(s + .4 * noise(i, k, o) - .2, max(low, y), o + .25 * noise(o, i, k) - .12), r, 60 * k + i)
            for j in range(5 if m.full else 0):
                leaf(m, f.p(s + .6 * noise(k, i, j) - .3, low + (top - low) * i / rows, out + .3 + .15 * noise(j, k, i)), .11,
                     400 + 90 * k + 5 * i + j)


def south_front(m, f, foot, floor, eave, grade):
    """Eleven uneven bays; two doors, a plaque and vines below."""
    at, mid = (lambda s: f.length / 2 - s), floor + UPPER
    low = [(at(s), max(floor + .75, grade(*f.at(at(s), .4)) + .3), 1.2, 1.72, wood)
           for s, wood in ((3.3, MAROON), (7.6, MAROON), (21.4, BROWN), (30.4, BROWN), (34, BROWN))]
    low = [(s, y, w, floor + 2.42 - y, wood) for s, y, w, _, wood in low]
    doors = [Hole(at(s), floor, 1.12, 2.18, back=mat, deep=.34) for s, mat in ((11.8, BROWN_DOOR), (16, BLACK_DOOR))]
    doors.append(Hole(at(25.9), floor + .1, 1.5, 2.45, .7, BROWN_DOOR, .34))
    storey(m, f, foot, mid, low, doors)
    blind = Hole(at(9.8), mid + 1.15, 1.15, 2, back=LIME, deep=.14)
    storey(m, f, mid, eave, [(at(s), mid + 1.15, 1.24, 2, wood) for s, wood in SOUTH if wood], [blind])
    for s, half in ((11.8, .85), (16, .85), (25.9, 1)):
        steps(m, f, at(s), half, floor, foot, grade(*f.at(at(s), .6)))
    vines(m, f, [(at(b), at(a), drop) for a, b, drop in ((29.5, 31.9, 1.5), (27, 29.5, 2.1), (24.9, 27, .75), (22.3, 24.9, 3.1),
                                                         (19.3, 22.3, .8))], floor + 3.2, grade)
    bush(m, f, at(38.6), at(35.4), floor + 3.35, grade)
    if not m.full:
        return
    s = at(16)
    for a, b, y0, y1 in ((s - .82, s - .59, floor, floor + 2.6), (s + .59, s + .82, floor, floor + 2.6),
                         (s - .59, s + .59, floor + 2.21, floor + 2.6)):
        f.block(m, 'plaster_worn__efece4', a, b, y0, y1, -.03, .05)
    f.block(m, IRON, s - .75, s + .45, floor + 2.71, floor + 2.75, 0, .5)
    for u in (-.7, .4):
        m.beam(IRON, f.p(s + u, floor + 2.72, .47), f.p(s + u, floor + 2.42, .03), .03)
    s = at(9.9)
    f.block(m, 'metal_painted__26282a', s - .19, s + .19, floor + 1.75, floor + 2.4, -.02, .035)
    for a, b, y in ((.6, 13, .16), (13, 18.6, .1)):                      # cables along the string course
        m.beam('metal_painted__2b2b2c', f.p(at(a), mid + y + .16, .12), f.p(at(b), mid + y - .04, .12), .035)
    m.beam('metal_painted__2b2b2c', f.p(at(13.2), mid + 1.3, .05), f.p(at(12.7), floor + 2.22, .05), .06)
    for s, y, half, rise, mat in ((5.6, .3, 2.6, .22, BARE), (9.6, .22, .9, .2, BARE), (14, .3, 1.1, .3, BARE),
                                  (18.9, .5, 1.2, .5, OLD), (23.6, .9, 1.2, .75, BARE),
                                  (28.2, 1, 1.4, .8, BARE), (37, .9, 1.4, .6, BARE),
                                  (10.1, 4.15, 1.2, .3, OLD),
                                  (13.3, 5.3, .42, .6, OLD), (1.6, 6.4, .7, .16, OLD), (18.9, 5.2, .7, .5, OLD)):
        patch(m, f, mat, at(s), floor + y, half, rise)


def side(m, f, foot, floor, eave, bays, w=1.08, h=1.92, wood=BROWN, white=(), low=True, doors=()):
    """An even row upstairs, the same bays more modestly below."""
    mid = floor + UPPER
    below = [(s, floor + .85, 1.0, 1.55, wood) for k, s in enumerate(bays) if low and k not in doors]
    storey(m, f, foot, mid, below, [Hole(bays[k], floor, 1.12, 2.3, back=BROWN_DOOR, deep=.3) for k in doors])
    storey(m, f, mid, eave, [(s, mid + 1.2, w, h, PVC if k in white else wood) for k, s in enumerate(bays)])


def north_end(m, f, foot, floor, eave):
    """A blank wall with one window, a flat buttress and the pipe of a stove."""
    side(m, f, foot, floor, eave, [1.55], 1.05, 1.75, white=(0,), low=False)
    f.block(m, LIME, 2.55, 3.25, foot, eave - FRIEZE - .02, -.05, .16)
    if m.full:
        m.beam(IRON, f.p(2.2, eave - 1.75, .02), f.p(2.2, eave - 1.75, .55), .16)
        m.beam(IRON, f.p(2.05, eave - 1.72, .55), f.p(3.9, eave - 1.6, .55), .17)
        for s, y, half, rise in ((-3.6, 4.6, 1.2, .5), (.4, 3.4, .8, .5), (4.9, 2.5, 1, .9)):
            patch(m, f, OLD, s, floor + y, half, rise)


def cells(m, ring, foot, floor, eave, top, grade):
    """Eight walls in the order of the outline, from the west end of the south wing round to its inner side."""
    strip(m)
    end, south, east, step, court, north, west, inner = frames(ring)
    mid, spread = floor + UPPER, lambda f, n, a, b: [a - f.length / 2 + (f.length - a - b) * k / (n - 1) for k in range(n)]
    side(m, end, foot, floor, eave, [])
    south_front(m, south, foot, floor, eave, grade)
    side(m, east, foot, floor, eave, [5.2], .95, 1.3, low=False)
    side(m, step, foot, floor, eave, [-1.6, 1.4], .95)
    side(m, court, foot, floor, eave, spread(court, 6, 2.9, 2.9), 1.15, white=(3, 4, 5), doors=(1,))
    north_end(m, north, foot, floor, eave)
    side(m, west, foot, floor, eave, spread(west, 9, 1.7, 1.75), white=(0, 1, 6), doors=(4,))
    side(m, inner, foot, floor, eave, spread(inner, 5, 1.9, 2.2), 1)
    line = [*ring, ring[0]]
    course(m, MOULD, line, (mid - .1, mid + .06, .07), (mid + .06, mid + .15, .12))
    course(m, MOULD, line, (eave - FRIEZE, eave - FRIEZE + .1, .07))
    course(m, MOULD, line, (eave - .68, eave - .56, .08), (eave - .56, eave - .44, .2), (eave - .44, eave - .3, .32),
           (eave - .3, eave - .25, .405))
    for f, s in ((court, court.length / 2 - .45), (west, -west.length / 2 + .5), (south, -south.length / 2 + .4)):
        downpipe(m, f, s, grade(*f.at(s, .4)), eave, IRON if f == court else 'metal_painted__7c7f80')
    ridge = west.length / 2
    for s in (8.2, 11.9, 20, 26.5):
        chimney(m, west, s - ridge, 6.72, top)
    for s in (5.5, 30.5):
        chimney(m, south, south.length / 2 - s - 3, 6.5, top)
    chimney(m, south, south.length / 2 - 11.3, 1.7, eave + 1.1, .5, .3, 'brick_old__7d5546')
    for f, s, depth, h in ((south, 7.6, 3, 4.2), (south, -5, 3, 4.4), (west, 1, 6.7, 3.6)):
        aerial(m, f, s, depth, top - 1.4 if depth < 5 else top, h)
