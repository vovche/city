"""Cleopatra hotel between Troitska and Tatarska streets.

Two four-storey blocks with a low link between them. From photographs: the entrance side with its
dormer tower, portico, corner terrace and fence (t_011; heights are solved from it against Troitska 2),
the Tatarska side with the corner balconies and the porch in the recess (t_053), the plain wall
of the raised west end (cbell_002, 004, 009, 018, t_036), the south dormers (cbell_025, with a lower roof).
A guess: the length of the two steps into the court, the north end, the depth of the recess, the west wing.
"""
import cleopatra_yard as yard
from cleopatra_lodge import lodge
from cleopatra_parts import SHEET, bracket, column, corner_balcony, cornice, entablature, grille, iron_rail, pilaster, sash
from cleopatra_roof import BAY, CREAM, FLAT, HIP, meet, roof, small_dormer, tower, vent_house
from cleopatra_south import ATTIC, RECESS, SLABS, STEP, TOP, porch_bay, side_of, south_dormers, south_roof
from town_kit import DOWN, GLASS, UP, WHITE, Frame, Hole

ORNAMENT, BASE = 'plaster_worn__d6d0c2', 'stone_rubble__514a48'
PLAN = [(-90.7, -21.9), (-113.3, -28.6), (-109.4, -41.6), (-114.6, -43.2), (-103.5, -80), (-76.2, -71.9),
        (-80.7, -57.1), (-94.9, -61.3), (-98.1, -51), (-79.3, -45.4), (-84.4, -28.4), (-88.4, -29.5)]
WALLS = [Frame(b, a) for a, b in zip(PLAN, PLAN[1:] + PLAN[:1])]
LINK, DECK = 8.0, 3.7
STREET = ((1.3, 2.2), (5.05, 2.28), (9.1, 2.1), (12.45, 2.1), 11.95)       # sill over the door step, height; thin belt
YARD = ((1.3, 2.2), (5.05, 2.28), (8.95, 1.84), (11.7, 2.28), 11.4)        # the entrance side has a low third storey
ENTRY = 10.5                                         # width of the entrance block
BAY_FROM, BAY_TO, BAY_OUT = 9.5, 20.0, 1.8           # the steps into the court, metres from its street corner (t_011)


def corners():
    """The points of the upper storeys that the outline on the ground does not have."""
    front, court, back = WALLS[9], WALLS[8], WALLS[11]
    b = front.at(front.length / 2 - ENTRY)
    c = meet(back, side_of(front, b), 0, 0)
    return {'link_s': meet(WALLS[3], court, 0, 0), 'link_n': meet(WALLS[3], WALLS[6], 0, 0), 'entry': b, 'notch': c,
            'inner_w': meet(WALLS[1], court, 0, 0), 'inner_e': meet(back, court, 0, 0)}



def openings(cols, floors, levels, doors=()):
    """Holes of a wall: cols are (middle, width, lights); a door reaches down to its balcony."""
    out = []
    for k in floors:
        sill, high = levels[k]
        for j, (s, w, lights) in enumerate(cols):
            low = SLABS[k] + .03 if (j, k) in doors else sill
            out.append((Hole(s, low, w, sill + high - low, back=GLASS, deep=.2, trim=WHITE), lights, k))
    return out


def dress(m, f, y, h, lights, blind=False):
    """Timber, hood on consoles, dark sill; a blind window keeps only a strip of glass."""
    sash(m, f, h, 1 if blind else lights)
    w, t = h.w / 2, h.y + h.h
    if blind:
        f.block(m, WHITE, h.s - w, h.s + w, h.y, t - .55, -.17, -.05)
        f.block(m, WHITE, h.s - w + .2, h.s + w - .2, h.y + .15, t - .75, -.06, -.02)
    f.block(m, WHITE, h.s - w - .34, h.s + w + .34, t + .17, t + .31, -.04, .24)
    f.block(m, SHEET, h.s - w - .38, h.s + w + .38, t + .31, t + .36, -.04, .29)
    f.block(m, SHEET, h.s - w - .3, h.s + w + .3, h.y - .11, h.y - .01, -.05, .2)
    for u in (h.s - w - .27, h.s + w + .27):
        f.block(m, WHITE, u - .08, u + .08, t - .18, t + .17, -.02, .2)
        f.block(m, WHITE, u - .06, u + .06, t - .48, t - .18, -.02, .11)


def belts(m, f, y, thin):
    """The ornamented belt under the third storey and the thin one under the fourth."""
    h = f.length / 2
    f.block(m, WHITE, -h, h, y + 8.1, y + 8.67, -.06, .1)
    f.block(m, SHEET, -h, h, y + 8.67, y + 8.73, -.06, .24)
    f.block(m, WHITE, -h, h, y + thin, y + thin + .16, -.06, .12)
    if not m.full:
        return
    f.block(m, WHITE, -h, h, y + 8.53, y + 8.67, .05, .2)
    f.block(m, SHEET, -h, h, y + thin + .16, y + thin + .2, -.06, .17)
    for k in range(count := round(f.length / .5)):
        s = -h + (k + .5) * f.length / count
        f.wall(m, ORNAMENT, s - .16, s + .16, y + 8.21, y + 8.43, .125)


def facade(m, f, y, foot, cols, floors=(0, 1, 2, 3), doors=(), blind=(), pipes=(), top=TOP, levels=STREET):
    """One wall of a block from the stone foot to the eaves."""
    h, base = f.length / 2, y + .35
    m.panel(BASE, f.a, f.b, foot, base)
    f.block(m, SHEET, -h, h, base - .06, base + .02, -.05, .12)
    m.solid(f.a, f.b, .22, foot, y + top)
    rows = openings(cols, floors, levels, doors)
    for hole, _, _ in rows:
        hole.y += y
    m.panel(CREAM, f.a, f.b, base, y + top, [r[0] for r in rows], edge=WHITE)
    if top == TOP:
        belts(m, f, y, levels[4])
        cornice(m, f, -h, h, y + TOP - .2)
    if not m.full:
        return
    for hole, lights, _ in rows:
        dress(m, f, y, hole, lights, any(abs(hole.s - b) < .1 for b in blind))
    for s in pipes:
        m.beam(SHEET, f.p(s, foot + .4, .27), f.p(s, y + top - 1.2, .27), .12)
        m.beam(SHEET, f.p(s, y + top - 1.25, .27), f.p(s, y + top - .15, .74), .12)


def spread(f, count, w=1.45, lights=2, trim=0.0):
    """Evenly spaced columns of windows, `trim` metres free at either end."""
    step = (f.length - 2 * trim) / count
    return [((k + .5) * step - f.length / 2 + trim, w, lights) for k in range(count)]


def attic(m, f, y, cols, blind=(), out=0.0):
    """The storey over the main cornice; a sheet ledge covers the cornice, `out` metres round the left corner."""
    holes = [Hole(s, y + .68, w, 2.15, back=GLASS, deep=.18, trim=WHITE) for s, w, _ in cols]
    m.panel(CREAM, f.a, f.b, y - .3, y + ATTIC + .05, holes, edge=WHITE)
    h = f.length / 2
    f.block(m, WHITE, -h, h, y + 3.28, y + 3.72, -.05, .16)
    f.block(m, WHITE, -h - out, h, y - .21, y - .11, -.05, .7)
    f.block(m, SHEET, -h - out - .05, h, y - .11, y - .03, -.05, .76)
    if not m.full:
        return
    for hole, (s, w, lights) in zip(holes, cols):
        shut = any(abs(s - b) < .1 for b in blind)
        sash(m, f, hole, 1 if shut else lights)
        if shut:
            f.block(m, WHITE, s - w / 2, s + w / 2, hole.y, hole.y + 1.45, -.15, -.04)
        f.block(m, SHEET, s - w / 2 - .25, s + w / 2 + .25, hole.y - .08, hole.y - .01, -.05, .14)



def court_wall(m, f, s0, s1, y, foot, cols, **more):
    """A straight piece of a court wall; its columns are counted along the whole wall like s0 and s1."""
    part = Frame(f.at(s0), f.at(s1))
    facade(m, part, y, foot, [(s - (s0 + s1) / 2, w, n) for s, w, n in cols], **more)


def court_bay(m, f, s0, s1, y, foot, levels):
    """The part of a block that steps out into the court, with eaves and a low hip of its own."""
    front = Frame(f.at(s0, BAY_OUT), f.at(s1, BAY_OUT))
    facade(m, front, y, foot, spread(front, 3), pipes=(front.length / 6,), levels=levels)
    for a, b in ((f.at(s0), front.a), (front.b, f.at(s1))):
        facade(m, Frame(a, b), y, foot, [], levels=levels)
    roof(m, [front.b, front.a, f.at(s0, -4.5), f.at(s1, -4.5)], y + TOP, (BAY, BAY, None, BAY), shift=.03)
    small_dormer(m, front, 0, y + TOP)


def south_block(m, y, foot, at):
    v, t = PLAN, y + TOP
    south, west, court = WALLS[0], WALLS[1], Frame(PLAN[9], at['link_s'])
    front, back = Frame(at['entry'], v[9]), Frame(v[0], at['notch'])
    left = lambda f, s: s - f.length / 2
    cols = [(left(south, s), w, n) for s, w, n in (
        (2.2, 1.45, 2), (6.05, 1.45, 2), (11.2, 1.45, 2), (16.4, 1.45, 2), (20.9, 1.9, 3))]
    facade(m, south, y, foot, cols, pipes=(left(south, 8.6), left(south, 13.8), south.length / 2 - .35))
    bays = spread(west, 3)
    facade(m, west, y, foot, bays, pipes=(bays[0][0] + 2.2, west.length / 2 - .3))
    facade(m, WALLS[2], y, foot, spread(WALLS[2], 1))
    wing = Frame(at['link_s'], v[3])
    facade(m, wing, y, foot, spread(wing, 2), pipes=(0,))
    half = court.length / 2
    court_wall(m, court, -half, BAY_FROM - half, y, foot, spread(court, 8)[:2], pipes=(.35 - BAY_FROM / 2,), levels=YARD)
    court_bay(m, court, BAY_FROM - half, BAY_TO - half, y, foot, YARD)
    court_wall(m, court, BAY_TO - half, half, y, foot, [(half - RECESS / 2, 1.8, 3)], doors=[(0, k) for k in (1, 2, 3)],
               levels=YARD)
    porch_bay(m, court, y)
    facade(m, front, y, foot, [(front.length / 2 - 6.85, 2.05, 3)], floors=(1, 2, 3),
           pipes=(-front.length / 2 + .3, front.length / 2 - 2.6), levels=YARD)
    facade(m, Frame(at['notch'], at['entry']), y, foot, [(0, 1.0, 2)], floors=(1, 2, 3), levels=YARD)
    setback = [(back.length / 2 - s, w, n) for s, w, n in ((1.45, 1.2, 2), (5.05, 1.5, 2), (9.3, 1.5, 2), (13.3, 1.3, 2))]
    facade(m, back, y, foot, setback, blind=(setback[1][0],), pipes=(back.length / 2 - 3.2, -back.length / 2 + .35), levels=YARD)
    inner = Frame(v[0], back.at(back.length / 2 + 3.6))
    attic(m, inner, t, [(s - 1.8, w, n) for s, w, n in setback], (setback[1][0] - 1.8,), .7)
    f = Frame(south.at(left(south, STEP)), v[0])
    attic(m, f, t, [(s - STEP - f.length / 2, w, n) for s, w, n in (
        (6.05, 1.45, 2), (11.2, 1.45, 2), (16.4, 1.45, 2), (20.9, 1.9, 3))])
    south_roof(m, t, at, PLAN)
    south_dormers(m, south, t, foot)
    tower(m, Frame(front.at(front.length / 2 - 7.5), front.at(front.length / 2 - 5.5)), t)
    if m.full:
        for s, _, _ in bays:
            grille(m, west, s, y + 1.3)
            bracket(m, west, s + 1.5, y + 2.8)



def north_block(m, y, foot, at):
    v, t = PLAN, y + TOP
    north, east, south, west = WALLS[4], WALLS[5], Frame(at['link_n'], v[6]), Frame(v[4], at['link_n'])
    half = west.length / 2
    cols = [(s - half, 1.45, 2) for s in (2.3, 6.5, 10.7)]
    facade(m, west, y, foot, cols, pipes=(cols[0][0] + 2.1, half - 2.3))
    facade(m, north, y, foot, spread(north, 7), pipes=(-north.length / 2 + .3, north.length / 2 - .3))
    facade(m, east, y, foot, spread(east, 4), pipes=(east.length / 2 - .3,))
    side = south.length / 2
    s0, s1 = 33.1 - BAY_TO - side, 33.1 - BAY_FROM - side    # opposite the step of the south block
    court_wall(m, south, -side, s0, y, foot, [(2.1 - side, 1.1, 2)], doors=[(0, k) for k in (1, 2, 3)])
    court_bay(m, south, s0, s1, y, foot, STREET)
    court_wall(m, south, s1, side, y, foot, spread(south, 7)[6:], pipes=((side - s1) / 2 - .3,))
    for k in (1, 2, 3):
        corner_balcony(m, west, south, y + SLABS[k] - .03)
    for low, high in ((.4, 2.95), (5.1, 7.7), (8.75, 11.0), (12.15, 15.0)):
        pilaster(m, west, half - .32, y + low, y + high)
    roof(m, [v[4], v[5], v[6], at['link_n']], t, (HIP,) * 4, 6.2)
    vent_house(m, north, t)
    for f, spots in ((west, (cols[1][0], cols[2][0])), (north, (-9, -3, 3, 9)), (east, (-3.6, 3.6)), (south, (side - 2.95,))):
        for s in spots:
            small_dormer(m, f, s, t)
    if m.full:
        for s, _, _ in cols:
            grille(m, west, s, y + 1.3)
            bracket(m, west, s + 1.55, y + 2.8)


def link(m, y, foot, at, grade):
    """The two-storey part that joins the blocks; towards Tatarska it stands back behind a porch with a terrace."""
    v, line = PLAN, Frame(at['link_n'], at['link_s'])
    north, south = Frame(at['link_n'], v[6]), Frame(v[9], at['link_s'])
    a, b = north.at(RECESS - north.length / 2), south.at(south.length / 2 - RECESS)
    for f, trim in ((Frame(a, b), 0), (WALLS[7], BAY_OUT)):
        facade(m, f, y, foot, spread(f, 3, trim=trim), floors=(0, 1), top=LINK)
        f.block(m, WHITE, -f.length / 2, f.length / 2, y + LINK - .3, y + LINK - .02, -.05, .3)
    roof(m, [b, a, v[7], v[8]], y + LINK, (FLAT, None, FLAT, None))
    floor = lambda p: (p[0], grade(*p) + .1, p[1])
    m.face(yard.TREAD, [floor(p) for p in (line.a, line.b, b, a)], UP)
    m.face(yard.TREAD, [floor(line.a), floor(line.b), (line.b[0], foot, line.b[1]), (line.a[0], foot, line.a[1])], line.out)
    m.lid(yard.TREAD, [line.a, line.b, b, a], y + 4.02)
    m.lid(WHITE, [line.a, line.b, b, a], y + 3.62, DOWN)
    h = line.length / 2
    entablature(m, line, -h + .12, h - .12, y + 3.4, y + 4.0, -.4, .05)
    iron_rail(m, line, [(-h + 1.2, -.1), (h - .1, -.1)], y + 4.02)
    for s in (-h * .45, h * .25, h - .55):
        low = grade(*line.at(s, -.17))
        column(m, line, s, -.19, low, y + 3.4 - low, .17, .05, foot, 12)


def build(m, grade):
    y = grade(*WALLS[9].at(3))
    foot = min(grade(*p) for p in PLAN) - 1.3
    at = corners()
    south_block(m, y, foot, at)
    north_block(m, y, foot, at)
    link(m, y, foot, at, grade)
    yard.podium(m, WALLS, at, y, foot, DECK)
    yard.porch(m, WALLS[9], y, foot)
    yard.loggia(m, WALLS, y, foot, DECK)
    yard.fence(m, grade)
    lodge(m, grade)


ASSETS = {'cleopatra': ('Готель «Клеопатра»', 274541273, build, [])}
