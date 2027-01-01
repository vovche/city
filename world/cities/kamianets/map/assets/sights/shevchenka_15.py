"""The apartment house on Shevchenka street 15, a corner, OpenStreetMap way 124495870. State of 2016.

Known from one photograph, a-shev-15/00 (May 2016): the northern front of 44 m seen from the north-east; the yellow
house behind its far end is the House of culture over the crossroads. A camera fitted to 90 points of it (540.4, -822.3)
gave the places: four storeys of 3 m, pink, a dark rose ground floor in courses, white bands at 2.7 and 3.4 m, a cornice
at 11.1 to 11.6 m; from the right: the corner block of four windows between pilasters under a low attic, a niche with
balconies, two windows, a staircase (tall iron window, two pairs of pilasters, a second cornice at 5.3 m), two windows,
the middle niche with balconies under an arched attic, two windows, the other staircase. Four chimneys across the house,
downpipes beside the staircases. The ground floor of the corner block is a shop with a dark red sheet-metal awning; its
green paint, signs and adverts are left out, so are the two limes and the kiosk before the front.
guess: the eastern third of the front (mirrored: the symmetry fits the mapped length with 5 % of error), the two windows
behind the lime, the doors of the staircases, the cut corner but for the balconies at its northern end, the western
front, both ends, the yard, the roof slopes, whatever of the balconies the limes hide.
Zero of all heights: 90.1 m, the pavement before the staircases. Outlines © OpenStreetMap contributors, ODbL.
"""
from shevchenka_15_balconies import DEEP, FLAT, balcony
from shevchenka_15_parts import (BAND, GLASS, NICHE, PINK, ROSE, SASH, WHITE, WINE, Piece, Wall, Win, courses, door,
                                 holes, lattice, panel, pilaster, window)
from shevchenka_15_top import (MIDDLE, SMOKE, SMOKE_WEST, SOFFIT, aerials, chimneys, corner_attic, mouldings, pipe,
                               roof, staircase_lid, vault)
from shevchenka_35_parts import course
from sight_kit import Hole, Sight, keep_clear, walls

WAY, Y = 124495870, 90.1
STEP = .3                                                   # the staircases stand before the front
TOP = 11.1
FLOORS = (2.68, 5.28, 8.25)                                 # balcony floors
FRAMED = ((3.72, 1.27), (6.45, 1.42), (9.42, 1.42))         # sill and height of the windows with surrounds
ROOM = (2.6, 2.97, 2.8)                                     # from there to the next floor, to the cornice
SLIM = ((3.71, 1.29), (6.53, 1.36), (9.37, 1.33))           # and of those between the pilasters of the corner
OLD = ((.5,), (.62,))


def pair(*axes, old=((0, 0), (0, 1), (1, 0), (1, 1))):
    """Framed windows over plain ones of the ground floor; `old`: (axis, storey) of the brown sashes."""
    out = []
    for k, s in enumerate(axes):
        out.append(Win(s, .6, 1.02, 1.42, 0, SASH, ((.5,), ())))
        for n, (y, h) in enumerate(FRAMED):
            look = (WINE, OLD) if (k, n) in old else (SASH, ((.42,), (.64,)))
            out.append(Win(s, y, .88, h, .17, *look))
    return out


def slim(first, shop=False):
    out = [Win(first + 1.67 * k, y, .84, h, 0, WINE if n == 2 and k > 1 else SASH, ((.36,), (.62,) if n == 2 else ()))
           for k in range(4) for n, (y, h) in enumerate(SLIM)]
    return out + ([] if shop else [Win(first + 1.67 * k, .6, 1.0, 1.42, 0, SASH, ((.5,), ())) for k in range(4)])


def niche(s0, s1, vaulted=False, high=(2.24, 2.5, 2.45)):
    """The way out to three balconies over a window."""
    s = (s0 + s1) / 2
    doors = [Win(s, y + .06, .9, h, .16, WINE if k else SASH, OLD, False) for k, (y, h) in enumerate(zip(FLOORS, high))]
    return Piece(s0, s1, -NICHE, [Win(s, .6, 1.02, 1.42, 0, SASH, ((.5,), ())), *doors], True, vaulted)


def staircase(c):
    """Tall window, a wide one below it, the front door."""
    return Piece(c - 1.75, c + 1.75, STEP, [Win(c, 3.72, .94, 1.27, .17, WINE, OLD)])


def northern(f):
    end = f.length
    shop = [Win(37.72, .7, 1.05, 1.4, 0), Win(41.75, .7, 2.1, 1.5, 0, SASH, ((.33, .67), ()))]
    return [Piece(0, 7.24, 0, slim(1.115)), niche(7.24, 9.49),
            Piece(9.49, 13.47, 0, pair(10.84, 12.67)), staircase(15.22),
            Piece(16.97, 20.95, 0, pair(17.76, 19.62)), niche(20.95, 22.7, True),
            Piece(22.7, 27.03, 0, pair(24.6, 26.24, old=((0, 1), (1, 2)))),
            staircase(28.78), Piece(30.53, 34.5, 0, pair(31.33, 33.16, old=((1, 0),))), 
            niche(34.5, 36.75, high=(2.24, 2.5, 2.05)),
            Piece(36.75, end, 0, [*slim(end - 6.125, True), *shop])]


def cut(f):
    c = f.length / 2
    wins = [Win(c + k * 1.95, y, .9, h, 0, SASH, ((.36,), (.62,))) for k in (-1, 0, 1) for y, h in SLIM]
    shop = [Win(c + k * 2.35, .7, 1.7, 1.5, 0, SASH, ((.33, .67), ())) for k in (-1, 1)]
    return [Piece(0, .5), niche(.5, 2.9), Piece(2.9, f.length - 2.9, 0, wins + shop),
            niche(f.length - 2.9, f.length - .5), Piece(f.length - .5, f.length)]


def western(f):
    return [Piece(0, 7.24, 0, slim(1.115)), niche(7.24, 9.49),
            Piece(9.49, 14.1, 0, pair(10.95, 12.95)), staircase(15.85),
            Piece(17.6, 22.5, 0, pair(18.75, 20.7, old=((0, 2), (1, 0)))), niche(22.5, 24.25, True),
            Piece(24.25, f.length, 0, pair(26.05, 27.85, old=((1, 1),)))]


def plain(f, axes, stairs=(), doors=()):
    """A side without mouldings: windows with bare edges, half-landings with a door below.
    `doors`: (axis, storey over the ground floor) of the doors to balconies."""
    wins = [Win(s, y, 1.0, h, 0, WINE if (k + n) % 3 == 1 else SASH, OLD) for k, s in enumerate(axes)
            for n, (y, h) in enumerate(((.6, 1.42), *FRAMED)) if (s, n - 1) not in doors]
    wins += [Win(s, FLOORS[n] + .06, .9, 2.3, 0, WINE if n else SASH, OLD, False) for s, n in doors]
    landings = [Win(s, y, 1.0, 1.4, 0, WINE, OLD) for s in stairs for y in (2.75, 5.6, 8.5)]
    return [Piece(0, f.length, 0, wins + landings)]


def raise_walls(m, f, pieces, doors=()):
    """Masonry of one side with its windows; `doors`: (s, sill, width, height)."""
    planes = [0, *(p.o if m.full or not p.niche else 0 for p in pieces), 0]
    for k, p in enumerate(pieces):
        o, gaps = planes[k + 1], [(v.s - v.w / 2, v.s + v.w / 2, v.y, v.y + v.h) for v in p.wins if v.y < 2]
        here = [q for q in doors if p.s0 < q[0] < p.s1]
        gaps += [(s - w / 2, s + w / 2, y, y + h) for s, y, w, h in here]
        opened = holes(f, p) + [Hole(s, f.y + y, w, h, back=GLASS, deep=.2) for s, y, w, h in here]
        tall = 6.34 if p.o == STEP else 0
        if tall:
            opened.append(Hole((p.s0 + p.s1) / 2, f.y + tall, .84, 4.3, back=GLASS, deep=.2))
        panel(m, f, ROSE, p.s0, p.s1, f.foot, BAND, [h for h in opened if h.y < f.y + BAND], o)
        upper = [h for h in opened if h.y >= f.y + BAND]
        panel(m, f, PINK, p.s0, p.s1, BAND, 11.6 if p.vault else TOP, upper, o)
        for v in p.wins:
            window(m, f, v, o)
        if len(pieces) > 1:
            courses(m, f, Piece(p.s0, p.s1, o), gaps)
        for s, before, after in ((p.s0, planes[k], o), (p.s1, planes[k + 2], o)):
            if after > before:
                side(m, f, s, before, after, -1 if s == p.s0 else 1)
        if p.niche and not p.vault and m.full:                # the ceiling of the niche under the cornice
            m.face(PINK, [f.p(s, TOP - .03, q) for s, q in ((p.s0, o), (p.s1, o), (p.s1, 0), (p.s0, 0))], (0, -1, 0))
        m.solid(f.at(p.s0, o - .3), f.at(p.s1, o - .3), .3, f.y + f.foot, f.y + TOP)


def side(m, f, s, o0, o1, sign):
    for mat, y0, y1 in ((ROSE, f.foot, BAND), (PINK, BAND, TOP)):
        m.face(mat, [f.p(s, y0, o0), f.p(s, y0, o1), f.p(s, y1, o1), f.p(s, y1, o0)],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))


def stair_front(m, f, p):
    """White trim of a staircase: the tall window with its strips, pairs of pilasters, a cornice below."""
    c, o = (p.s0 + p.s1) / 2, p.o
    lattice(m, f, c, 6.34, 10.64, .42, o)
    for s0, s1, y0, y1 in ((c - .62, c - .42, 5.46, 10.9), (c + .42, c + .62, 5.46, 10.9),
                           (c - .42, c + .42, 10.64, 10.9), (c - .42, c + .42, 6.2, 6.34)):
        f.block(m, WHITE, s0, s1, y0, y1, o, o + .05, sunk=True)
    for k in (-1, 1):
        for d, wide in ((1.17, .26), (1.6, .26)):
            pilaster(m, f, c + k * d, wide, 5.46, TOP, o, .4)
        f.block(m, WHITE, *sorted((c + k * .93, c + k * 1.75)), 3.54, 5.1, o, o + .05, sunk=True)
    course(m, WHITE, [f.at(p.s0), f.at(p.s0, o), f.at(p.s1, o), f.at(p.s1)], f.y, MIDDLE if m.full else MIDDLE[::2])
    staircase_lid(m, f, p)
    pipe(m, f, p.s1 + .18)


def balconies(m, f, p, kinds, more, out):
    """Three balconies before a niche, `more` metres wider at each end."""
    for floor, room, kind in zip(FLOORS, ROOM, kinds):
        balcony(m, f, p.s0 - more, p.s1 + more, floor, kind, room, (p.s0, p.s1), out)
        if kind == 'awning' and m.full:                     # soot over the awning
            spot = [(p.s0 + .95, 10.8), (p.s1 - .01, 10.45), (p.s1 - .01, 11.05), (p.s0 + 1.1, 11.05)]
            f.shape(m, SOFFIT, spot, .025 - NICHE)


def awning(m, f, s0, s1):
    """The sheet-metal awning of the shop, without its lettering."""
    red, y0, y1, out = 'roof_tin__7d2531', 3.24, 2.5, 1.0
    n = f.f.out
    for lift, sign in ((.03, 1), (0, -1)):
        m.face(red, [f.p(s0, y0 + lift, .1), f.p(s1, y0 + lift, .1), f.p(s1, y1 + lift, out), f.p(s0, y1 + lift, out)],
               (n[0] * .6 * sign, sign, n[2] * .6 * sign))
    f.block(m, red, s0, s1, y1 - .1, y1 + .03, out - .02, out + .01)
    for k in range(int((s1 - s0) / .3) + 1) if m.full else ():
        s = s0 + .02 + k * .3
        m.beam('roof_tin__8d303b', f.p(s, y0 + .03, .11), f.p(s, y1 + .03, out), .035)


def street_trim(m, north, corner, west):
    f, _ = north
    for k in range(4):
        pilaster(m, f, f.length - .28 - 1.67 * k, .56, 3.54, TOP)
        pilaster(m, f, .28 + 1.67 * k, .56, 3.54, TOP)
        pilaster(m, west[0], .28 + 1.67 * k, .56, 3.54, TOP)
    for wall, spots in ((f, (6.96, 9.74, 20.7, 22.95, 34.25, 37.03)), (west[0], (6.96, 9.74, 22.25, 24.5, 28.9))):
        for s in spots:
            pilaster(m, wall, s, .5 if s not in (6.96, 37.03) else .56, 2.8, TOP)
    c, wall = corner[0].length / 2, corner[0]
    for s, wide in ((.25, .5), (3.15, .5), (c - .975, .5), (c + .975, .5), (2 * c - 3.15, .5), (2 * c - .25, .5)):
        pilaster(m, wall, s, wide, 3.54, TOP)
    shelf = [(17.76, f), (19.62, f), (31.33, f), (33.16, f), (24.6, f), (26.24, f), (10.84, f), (12.67, f)]
    for s, wall in shelf + [(s, west[0]) for s in (10.95, 12.95, 18.75, 20.7, 26.05, 27.85)] if m.full else ():
        wall.block(m, WHITE, s - .62, s + .62, 5.46, 5.55, 0, .1, sunk=True)
    for wall, pieces in (north, west):
        for p in pieces:
            if p.o == STEP:
                stair_front(m, wall, p)


def yard_side(m, f, pieces, grade, stairs, spots):
    """Doors of the staircases with a step and a canopy, balconies."""
    doors = []
    for s in stairs:
        low = grade(*f.at(s, .6)) + .16 - f.y
        doors.append((s, low, 1.3, 2.25))
        f.block(m, 'stone_plinth__8f8b82', s - .95, s + .95, low - .9, low, 0, 1.0)
        f.block(m, 'stone_plinth__9c978c', s - 1.05, s + 1.05, low + 2.42, low + 2.54, -.05, 1.05)
    raise_walls(m, f, pieces, doors)
    for s, low, wide, high in doors:
        door(m, f, s, low, wide, high, 0)
    for k, n, s in spots:
        kind = ('open', 'glazed', 'open', 'roofed')[(k * 2 + n) % 4]
        balcony(m, f, s - 1.2, s + 1.2, FLOORS[n], kind, ROOM[n], rich=False)


def entry(m, f, s, grade):
    """The door of a staircase to the street with its stone step: (s, sill, width, height)."""
    low = grade(*f.at(s, 1)) + .16 - f.y
    f.block(m, 'stone_plinth__8f8b82', s - .85, s + .85, low - .9, low, STEP, STEP + .5)
    return s, low, 1.2, min(2.6, 2.3 - low)


def ground_shop(m, f, corner):
    """Doors of the shops, the awning."""
    white = 'metal_painted__cfd2d2'
    door(m, f, 39.3, .06, .95, 2.0, 0, white)
    door(m, corner, corner.length / 2, .06, 1.3, 2.2, 0, white)
    awning(m, f, 37.4, f.length + .1)


def build(m, grade):
    ring = walls(WAY)
    low = min(grade(*p) for p in ring) - 1 - Y
    first = max(range(len(ring)), key=lambda k: ring[k][0] - ring[k][1])
    ne, nw, wn, sw, se, inner, east = around = ring[first:] + ring[:first]          # from the north-eastern corner
    n, c, w, s, yw, yn, e = (Wall(a, b, Y, low) for a, b in zip(around, around[1:] + around[:1]))
    ends = [(s, [Piece(0, s.length, 0, pair(2.7, 6.86, 11.0))]),
            (e, [Piece(0, e.length, 0, pair(2.5, 6.33, 10.15, old=((0, 2), (2, 0))))])]
    north, corner, west = (n, northern(n)), (c, cut(c)), (w, western(w))
    yard = ((yw, (2.0, 4.8, 7.6, 10.3, 15.7, 18.5, 21.3, 23.9), (13.0,), (4.8, 18.5)),
            (yn, (2.2, 4.6, 7.0, 9.4, 14.4, 17.0, 20.4, 23.0, 28.0, 30.4, 32.8, 35.2, 38.2), (11.9, 25.5),
             (4.6, 17.0, 32.8)))
    entries = [(f, entry(m, f, s, grade)) for f, s in ((n, 15.22), (n, 28.78), (w, 15.85))]
    raise_walls(m, *north, [entries[0][1], entries[1][1], (39.3, .06, .95, 2.0)])
    raise_walls(m, *corner, [(c.length / 2, .06, 1.3, 2.2)])
    raise_walls(m, *west, [entries[2][1]])
    for f, (s, sill, wide, high) in entries:
        door(m, f, s, sill, wide, high, STEP)
    for f, pieces in ends:
        raise_walls(m, f, pieces)
        for q in (.25, f.length - .25):
            pilaster(m, f, q, .5, 3.54, TOP)
    sides = []
    for f, axes, stairs, columns in yard:
        spots = [(k, n, s) for k, s in enumerate(columns) for n in range(3) if (k + n) % 4 != 3]
        sides.append((f, plain(f, axes, stairs, [(s, n) for _, n, s in spots])))
        yard_side(m, *sides[-1], grade, stairs, spots)
    street_trim(m, north, corner, west)
    ground_shop(m, n, c)
    for f, pieces, kinds in ((*north, (('open',) * 3, ('glazed', 'open', 'open'), ('open', 'dark', 'awning'))),
                             (*corner, (('sheet', 'smooth', 'steep'), ('open', 'glazed', 'open'))),
                             (*west, (('glazed', 'open', 'open'), ('open', 'open', 'glazed')))):
        for p, kind in zip([p for p in pieces if p.niche], kinds):
            balconies(m, f, p, kind, *((.37, DEEP) if f is c else (.05, FLAT)))
    for f, pieces in (north, west):
        for p in pieces:
            if p.vault:
                vault(m, f, p)
    corner_attic(m, [n.at(36.9), nw, wn, w.at(7.1)], Y)
    streets = [north, corner, west, ends[0]]
    mouldings(m, [*streets, *sides, ends[1]], [ends[1], *streets], Y)
    out = lambda a, b, far: (b[0] + (b[0] - a[0]) * far, b[1] + (b[1] - a[1]) * far)
    roof(m, ([ne, nw, wn, out(east, inner, .333), east], [wn, sw, se, out(se, inner, .478), nw]), Y,
         ((n, 20.5, 23.3, .8), (w, 22.05, 24.85, .8)) if m.full else ())
    chimneys(m, n, SMOKE)
    chimneys(m, w, SMOKE_WEST)
    aerials(m, n)
    keep_clear(m, grade, [n.at(0, 1), n.at(n.length, 1), n.at(n.length, 9), n.at(0, 9)])
    keep_clear(m, grade, [c.at(0, 1), c.at(c.length, 1), c.at(c.length, 8), c.at(0, 8)])
    keep_clear(m, grade, [w.at(0, 1), w.at(w.length, 1), w.at(w.length, 7), w.at(0, 7)])


SIGHTS = {'shevchenka-15': Sight('Житловий будинок на вулиці Шевченка, 15', WAY, build, replaces=(WAY,))}
