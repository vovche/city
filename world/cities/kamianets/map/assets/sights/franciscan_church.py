"""The church of the Franciscans (way 218450999): the pale front to the street, the nave, the long western part.

Photographs 03, 05, 08, 13: a white front 16.5 m wide and 14 m to its cornice, eight pilasters that step
forward to the middle, two round windows in scrolled rings, a window with a balustrade, a picture, a walled up door
with a cross of eight points; over it a flat gable with bare shoulders and since about 2023 a grey boarded box round
the bells. 06 and views 05, 07, 11 of the nunnery next door: blue tin over the nave, a red capped
fire wall, red tile over the western part, pointed windows between buttresses on the south, a west pediment.
Photograph 05: the entrance from the yard, rubble below and yellow boards above. Heights are metres above BASE.
Guess: the north side of the nave, the lower west wall, how far the entrance reaches back.
u runs east (0 is the front), v south (franciscan.CHURCH).
"""
from dominican_kit import arc, arch_band, disc, ring_band, wall
from franciscan_kit import IRON, STONE, TILE, cover
from franciscan_yard import entrance
from sight_kit import DOWN, Hole, lathe
from sky import crucifix

BASE, EAVE, WIDE = 57.0, 71.1, 16.45
WHITE, TRIM, GREY = 'plaster_worn__e6e4de', 'plaster_worn__d3cebf', 'plaster_worn__a5a39d'
BLUE, LEAD, GOLD = 'roof_tin__3f78b4', 'roof_tin__4d5054', 'metal_painted__d8a63a'
FLARED = [(0, 0), (.9, .25), (7, 5.1)]                      # profile of the high roofs
SASH, GLASS = 'wood_planks__5a3a2a', 'glass__20282e'
BACK, SPLIT, WEST, N, S = -10.55, -24.4, -37.88, 1.95, 14.17
# Steps of the front from the outer edge to the middle: from, to, how far forward, with a base and a capital.
STEPS = ((7.65, 8.22, 0, False), (6.35, 7.65, .2, True), (4.5, 6.35, 0, False), (3.95, 4.5, .16, True),
         (3.45, 3.95, .32, True), (2.05, 3.45, .5, True))


def y(h):
    return BASE + h


def church(m, plan, grade):
    low = min(grade(*plan.at(u, v)) for u in (WEST, SPLIT, BACK, 0) for v in (0, N, S, WIDE)) - 1.2
    front = plan.frame((0, WIDE), (0, 0))
    face(m, front, min(grade(*front.at(s)) for s in (-8, 0, 8)) - 1, lambda s: grade(*front.at(s, .5)) - BASE)
    gable(m, front)
    flanks(m, plan, low)
    nave(m, plan, low)
    west_part(m, plan, low)
    bells(m, plan)
    entrance(m, plan, low)


def order(m, f, s0, s1, o, tall=True, low=None, ground=0.0):
    """One step of the wall: base on the ground, neck, capital, frieze and cornice, each a little further out."""
    lift = o * .04                                        # tops of neighbours never lie in one plane
    f.block(m, WHITE, s0, s1, low, y(13.2), -.3, o) if o else None
    if tall and m.full:
        for h0, h1, k in ((-1.5, .32, .2), (.32, .55, .14), (.55, .72, .07)):
            f.block(m, WHITE, s0 - k * .6, s1 + k * .6, y(ground + h0) if h0 >= 0 else low, y(ground + h1) + lift, -.05, o + k)
    if not m.full:
        f.block(m, WHITE, s0, s1, y(11.3), y(12.05) + lift, -.05, o + .2)
        f.block(m, WHITE, s0, s1, y(13.2), y(14.1) + lift, -.05, o + .45)
        return
    for h0, h1, k in ((10.5, 10.64, .06), (11.25, 11.5, .08), (11.5, 11.72, .15), (11.72, 11.95, .22), (11.95, 12.12, .3),
                      (13.1, 13.35, .1), (13.35, 13.6, .24), (13.6, 13.82, .4), (13.82, 14.08, .54)):
        f.block(m, WHITE, s0 - (k * .5 if tall else 0), s1 + (k * .5 if tall else 0), y(h0), y(h1) + lift, -.05, o + k)


def face(m, f, low, ground):
    """The front to the street."""
    f.wall(m, WHITE, -f.length / 2, f.length / 2, low, y(14))
    m.solid(f.a, f.b, .5, low, y(14))
    for s0, s1, o, tall in STEPS:
        for e in (-1, 1):
            order(m, f, *sorted((e * s0, e * s1)), o, tall, low, ground(e * (s0 + s1) / 2))
    order(m, f, -2.05, 2.05, .12, False, low)
    middle(m, f, ground(0))
    for e in (-1, 1):
        oculus(m, f, e * 5.42, y(8.1))
        for h0, h1 in ((9.0, 10.1), (.9, 6.5)) if m.full else ():      # sunk fields above and below
            frame(m, f, WHITE, e * 5.42 - .78, e * 5.42 + .78, y(h0), y(h1), .09, .06, 0)
    for s0, s1, o in ((7.65, 8.2, .05), (4.5, 6.35, .05), (1.34, 2.05, .17)):      # rubble shows between the bases
        for a, b in ((s0, s1), (-s1, -s0)):
            f.block(m, STONE, a, b, low, y(max(ground(a), ground(b)) + .45), -.05, o)
    for s, h, mat in ((-2.75, 4.0, 'metal_painted__3a3330'), (-2.75, 2.9, 'metal_painted__2b458c')):    # two blank plates
        f.block(m, mat, s - (.23 if h > 3.5 else .4), s + (.23 if h > 3.5 else .4), y(h), y(h + .65), .45, .54)


def frame(m, f, mat, s0, s1, y0, y1, wide, out, base):
    """Four bars round a field."""
    for a, b, c, d in ((s0 - wide, s1 + wide, y1, y1 + wide), (s0 - wide, s1 + wide, y0 - wide, y0),
                       (s0 - wide, s0, y0, y1), (s1, s1 + wide, y0, y1)):
        f.block(m, mat, a, b, c, d, base - .02, base + out)


def oculus(m, f, s, h):
    """A round window in a scrolled ring with a tassel."""
    f.shape(m, GLASS, disc(s, h, .6, 16 if m.full else 7), .03)
    if not m.full:
        return
    f.block(m, SASH, s - .03, s + .03, h - .58, h + .58, .02, .07)
    f.block(m, SASH, s - .58, s + .58, h - .03, h + .03, .02, .07)
    ring_band(m, f, TRIM, s, h, .6, .84, .16, .15, 18)
    for e in (-1, 1):
        f.shape(m, TRIM, disc(s + e * .5, h + .76, .15, 8), .2, .19)
        f.shape(m, TRIM, disc(s + e * .5, h - .78, .17, 8), .2, .19)
    f.block(m, TRIM, s - .5, s + .5, h + .8, h + .92, 0, .2)
    f.block(m, TRIM, s - .42, s + .42, h - .92, h - .78, 0, .19)
    f.shape(m, TRIM, [(s - .2, h - .92), (s, h - 1.5), (s + .2, h - .92)], .1, .1)


def middle(m, f, ground):
    """Window with a balustrade, a dark picture, the door that was walled up and the cross before it."""
    o = .12
    window = [(-1.0, y(7.7)), (1.0, y(7.7)), (1.0, y(9.95))] + arc(0, y(9.95), 1.0, .22, 6)[1:-1] + [(-1.0, y(9.95))]
    f.shape(m, GLASS, window, o + .02)
    f.shape(m, 'plain__4f4636', [(-.95, y(4.6)), (.95, y(4.6)), (.95, y(5.9)), (-.95, y(5.9))], o + .05)
    f.block(m, WHITE, -.1, .1, y(ground + .42), y(3.65), o, o + .3)
    for w, h in ((.36, 3.2), (.96, 2.6)):
        f.block(m, WHITE, -w, w, y(h - .09), y(h + .09), o + .02, o + .28)
    m.beam(WHITE, f.p(-.45, y(1.5), o + .15), f.p(.45, y(1.06), o + .15), .2)
    if not m.full:
        return
    for s0, s1, h0, h1 in ((-.04, .04, 7.7, 10.1), (-1, 1, 9.0, 9.08), (-1, -.92, 7.7, 9.95), (.92, 1, 7.7, 9.95)):
        f.block(m, SASH, s0, s1, y(h0), y(h1), o, o + .07)
    for e in (-1, 1):                                     # an eared surround under a little hood
        f.block(m, TRIM, *sorted((e * 1.0, e * 1.3)), y(6.5), y(9.7), o - .02, o + .13)
        f.block(m, TRIM, *sorted((e * 1.0, e * 1.48)), y(9.7), y(10.15), o - .02, o + .15)
    arch_band(m, f, TRIM, 0, y(9.95), 1.0, .22, .32, o + .13, .15)
    f.block(m, TRIM, -.95, .95, y(10.72), y(10.88), o - .02, o + .34)
    f.shape(m, TRIM, [(-1.25, y(10.15)), (1.25, y(10.15)), (.8, y(10.72)), (-.8, y(10.72))], o + .1, .1)
    f.block(m, TRIM, -1.0, 1.0, y(7.55), y(7.7), o, o + .22)
    f.block(m, TRIM, -1.42, 1.42, y(6.32), y(6.5), o, o + .28)
    for k in range(5):
        p = f.at(-.76 + .38 * k, o + .12)
        lathe(m, TRIM, p, y(6.5), [(.1, 0), (.06, .12), (.12, .38), (.05, .78), (.1, .92), (.1, 1.05)], 7)
    frame(m, f, SASH, -.95, .95, y(4.6), y(5.9), .08, .08, o)
    frame(m, f, WHITE, -1.0, 1.0, y(.1), y(3.8), .32, .1, o)
    f.block(m, WHITE, -1.4, 1.4, y(4.12), y(4.3), o, o + .16)
    f.block(m, STONE, -.7, .7, y(-.8), y(ground + .45), o, o + .45)


def gable(m, f):
    """A low gable with a dark edge between two sloping shoulders, the right one bare rubble."""
    foot = y(14.04)
    f.shape(m, WHITE, [(-4.15, foot), (4.15, foot), (4.15, y(16.1)), (0, y(17.75)), (-4.15, y(16.1))], .3, .55)
    for e, mat in ((-1, WHITE), (1, STONE)):
        f.shape(m, mat, [(e * 4.1, foot), (e * 7.7, foot), (e * 7.7, y(14.4)), (e * 4.1, y(15.9))], .02, .4)
        m.beam(LEAD, f.p(e * 4.45, y(16.03), .02), f.p(0, y(17.82), .02), .8, .1)
        m.beam(LEAD, f.p(e * 7.95, y(14.34), -.2), f.p(e * 4.15, y(15.96), -.2), .55, .09)
        f.block(m, LEAD, *sorted((e * 4.5, e * 8.7)), y(14.1), y(14.17), -.3, .6)
    f.block(m, LEAD, -4.5, 4.5, y(14.12), y(14.2), 0, 1.0)


def bays(m, f, low, places, wins):
    """A side wall of the front part under the same entablature, pilasters at `places`."""
    wall(m, WHITE, f, low, EAVE, wins, trim=TRIM, deep=.3)
    m.solid(f.a, f.b, .4, low, EAVE)
    order(m, f, -f.length / 2, f.length / 2, 0, False, low)
    for s in places:
        order(m, f, s - .62, s + .62, .2, True, low)


def flanks(m, plan, low):
    """The other sides of the wide front part and its blue roof."""
    north, south = plan.frame((0, 0), (BACK, 0)), plan.frame((BACK, WIDE), (0, WIDE))
    bays(m, north, low, (-4.5, -1.5, 4.5), [(1.4, y(5.5), .8, 1.5, 0, 'sash')])
    bays(m, south, low, (4.5, 1.5, -4.5), [(-1.4, y(8.2), 1.0, 1.9, .2, 'sash'), (-1.4, y(2.6), 1.0, 1.8, .2, 'sash')])
    for a, b in ((0, N), (S, WIDE)):
        f = plan.frame((BACK, a), (BACK, b))
        f.wall(m, WHITE, -f.length / 2, f.length / 2, low, EAVE)
        order(m, f, -f.length / 2, f.length / 2, 0, False, low)
        m.solid(f.a, f.b, .4, low, EAVE)
    cover(m, plan, (BACK, 0, -.25, WIDE), y(14.3), [(0, 0), (1, .2), (9, 3.3)], BLUE, .8, (2,))


def eaves(m, f, belt=True):
    """Cornice of the nave and of the western part, which alone has a string course too (view 05 of the nunnery)."""
    steps = ((12.0, 12.2, .12), (13.3, 13.6, .16), (13.6, 13.85, .32), (13.85, 14.05, .44))
    for h0, h1, k in steps[0 if belt else 1:] if m.full else ((13.4, 14.05, .4),):
        f.block(m, WHITE, -f.length / 2, f.length / 2, y(h0), y(h1), -.05, k)


def nave(m, plan, low):
    """Pointed windows between buttresses under red caps, a high blue roof hipped over the front part."""
    for k, f in enumerate((plan.frame((SPLIT, S), (BACK, S)), plan.frame((BACK, N), (SPLIT, N)))):
        holes = [Hole(s, y(7.3), 1.1, 2.6, .9, back=GLASS, deep=.35, trim=TRIM, pointed=True, sill=True)
                 for s in ((-4.7, 0, 4.7) if k == 0 else (0, -4.7))]
        f.wall(m, WHITE, -f.length / 2, f.length / 2, low, EAVE, 0, holes)
        m.solid(f.a, f.b, .4, low, EAVE)
        eaves(m, f, False)
        for h in holes if m.full else ():
            f.block(m, SASH, h.s - .03, h.s + .03, y(7.3), y(9.8), -.33, -.28)
            f.block(m, SASH, h.s - .54, h.s + .54, y(8.6), y(8.66), -.33, -.28)
        for s in (-2.35, 2.35) if k == 0 else (-2.35,):
            buttress(m, f, s, low, 11.9)
    cover(m, plan, (SPLIT, N, BACK + 4.0, S), y(14.25), FLARED, BLUE, .5, (0,))
    m.box(BLUE, plan.at(-17.5, (N + S) / 2), plan.d, .75, .4, y(18), y(19.4))
    edge = plan.frame((SPLIT - .3, N), (SPLIT - .3, S))   # the fire wall between the two roofs
    half = edge.length / 2
    edge.shape(m, WHITE, [(-half - .3, y(14.05)), (half + .3, y(14.05)), (0, y(19.35))], 0, .6)
    for e in (-1, 1):
        m.beam(TILE, edge.p(e * (half + .6), y(14.0), -.3), edge.p(0, y(19.48), -.3), .85, .2)


def buttress(m, f, s, low, top):
    """A pier against the wall under a steep red cap that ends at `top`."""
    f.block(m, WHITE, s - .5, s + .5, low, y(top - 1.15), -.05, 1.15)
    m.beam(TILE, f.p(s, y(top - 1.25), 1.35), f.p(s, y(top), -.05), 1.3, .14)
    m.beam(WHITE, f.p(s, y(top - 1.7), 1.1), f.p(s, y(top - .55), -.2), .98, .9)


def west_part(m, plan, low):
    south, north = plan.frame((WEST, S), (SPLIT, S)), plan.frame((SPLIT, N), (WEST, N))
    west = plan.frame((WEST, N), (WEST, S))
    high = lambda places: [(s, y(8.8), 1.6, 2.4, .3, 'sash') for s in places]
    under = lambda places: [(s, y(2.0), 1.3, 2.0, .4, 'sash') for s in places]
    for f, wins in ((south, high((-2.3, 3.0)) + under((-2.3, 3.0))), (north, high((-3.0, 2.3)) + under((2.3,))),
                    (west, high((-2.6, 2.6)) + under((-2.6, 2.6)))):
        wall(m, WHITE, f, low, EAVE, wins, trim=TRIM, deep=.35)
        m.solid(f.a, f.b, .4, low, EAVE)
        eaves(m, f)
        for e in (-1, 1) if f is west else ():
            f.block(m, WHITE, *sorted((e * f.length / 2, e * (f.length / 2 - .9))), low, y(12.0), -.05, .12)
    buttress(m, south, south.length / 2 - .62, low, 9.3)      # the lower one at the joint with the nave
    half = west.length / 2
    west.shape(m, WHITE, [(-half, EAVE - .1), (half, EAVE - .1), (half - 1.2, y(14.5)),
                          (0, y(18.55)), (1.2 - half, y(14.5))], 0, .3)
    west.shape(m, GLASS, [(-.3, y(15.4)), (.3, y(15.4)), (.3, y(16.6)), (-.3, y(16.6))], .03)
    for e in (-1, 1):
        m.beam(TRIM, west.p(e * (half - .75), y(13.98), .12), west.p(0, y(18.4), .12), .3, .26)
        m.beam(TILE, west.p(e * (half - .95), y(14.52), 0), west.p(0, y(18.72), 0), .75, .1)
        m.beam(TILE, west.p(e * (half + .52), y(14.14), 0), west.p(e * (half - .92), y(14.55), 0), .75, .1)
    cover(m, plan, (WEST + .02, N, SPLIT, S), y(14.25), FLARED, TILE, .5, (0, 2))


def bells(m, plan):
    """The boarded box over the front: an opening on every side, bells on beams inside, a cross with a sun."""
    u0, u1, half, foot, floor, top = -5.6, -.95, 2.95, y(15.2), y(18.1), y(22.6)
    mid = WIDE / 2
    for k, f in enumerate(plan.sides(u0, mid - half, u1, mid + half)):
        hole = [Hole(0, y(18.7), 2.3, 2.5, back='open', deep=.25)]
        f.wall(m, GREY, -f.length / 2, f.length / 2, foot, top, 0, hole)
        inside = [Hole(0, y(18.7), 2.3, 2.5, back='open', deep=.01)]
        if m.full:
            back = plan.sides(u0 + .25, mid - half + .25, u1 - .25, mid + half - .25)[k]
            m.panel('wood_raw__3b322b', back.b, back.a, floor, top, inside)
            f.block(m, GREY, -f.length / 2 + .02, f.length / 2 - .02, y(21.95), y(22.03), -.05, .025)
            f.block(m, GREY, -f.length / 2 + .02, f.length / 2 - .02, y(18.3), y(18.38), -.05, .025)
    ring = plan.ring(u0 - .12, mid - half - .12, u1 + .12, mid + half + .12)
    m.box(LEAD, plan.at((u0 + u1) / 2, mid), plan.d, (u1 - u0) / 2 + .12, half + .12, top, top + .12, bottom=False)
    m.lid('wood_raw__3b322b', ring, top, DOWN)
    f = plan.frame((-1.2, WIDE), (-1.2, 0))
    crucifix(m, GOLD, f.at(0), y(22.6), f.d, 2.0, [(1.3, .75)], .06)
    if not m.full:
        return
    m.lid('wood_raw__3b322b', ring, floor)
    for v, size, h in ((-1.5, .34, 20.7), (0, .52, 20.9), (1.5, .3, 20.7)):
        c = plan.at(-3.2, mid + v)
        lathe(m, 'metal_painted__4a4236', c, y(h - size * 2.2), [(size, 0), (size * .8, size * .35), (size * .6, size * 1.2),
                                                           (size * .45, size * 1.8), (.05, size * 2.0)], 10)
        m.beam(IRON, (c[0], y(h - .3), c[1]), (c[0], y(21.3), c[1]), .08)
    a, b = plan.at(-3.2, mid - half + .3), plan.at(-3.2, mid + half - .3)
    m.beam('wood_raw__5b4838', (a[0], y(21.35), a[1]), (b[0], y(21.35), b[1]), .24)
    m.beam(GOLD, f.p(-.42, y(23.45)), f.p(.42, y(23.15)), .09)
    f.shape(m, GOLD, disc(0, y(23.9), .24, 12), .06, .12)
