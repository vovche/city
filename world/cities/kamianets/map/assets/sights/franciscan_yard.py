"""What stands in the yards round the church: its side entrance, the gates to the street, the wall behind them.

Photographs 03, 05: rubble piers under low grey caps, beside the front two rubble posts with dark balusters between
them on a low wall, iron leaves; behind them the entrance from the yard, rubble below and yellow boards above, and a
white wall with a round-headed way through. 07: the gate south of the church with one pale pier.
Guess: how far the entrance reaches back, the height of the white wall.
"""
from dominican_kit import disc, ring_band, seal
from franciscan_kit import CAP, IRON, PLASTER, RUBBLE, STONE, TILE, bare, grille, pier
from sight_kit import Frame, Hole, lathe

BASE, NORTH_WALL = 57.0, 1.95                             # of the church
SASH, GLASS, PALE = 'wood_planks__5a3a2a', 'glass__20282e', 'plaster_worn__e2dccc'


def y(h):
    return BASE + h


def entrance(m, plan, low):
    """The low house on the yard side: a round-headed door in rubble, yellow boards with a round window above."""
    u0, u1, v0, floor, mid, eave = -21.5, -10.75, -3.7, 55.35, y(4.0), y(9.7)
    east, north, west = plan.frame((u1, NORTH_WALL), (u1, v0)), plan.frame((u1, v0), (u0, v0)), \
        plan.frame((u0, v0), (u0, NORTH_WALL))
    yellow = 'plaster_worn__d9cda0'
    s = .9                                                # the door stands clear of the front part
    bare(m, east, STONE, low, mid, [(s, floor, 1.9, 3.2, .9, 'door_oak__4d3f31')], 'limestone_slab__9b9689')
    for f, wins in ((north, [(-2.6, y(1.0), 1.0, 1.6, .3, GLASS), (2.4, y(1.0), 1.0, 1.6, .3, GLASS)]), (west, [])):
        bare(m, f, STONE, low, mid, wins, 'limestone_slab__9b9689')
    north.wall(m, yellow, -north.length / 2, north.length / 2, mid, eave)
    for f in (east, west):
        half, e = f.length / 2, 1 if f is east else -1
        f.wall(m, yellow, -half, half, mid, eave)
        f.shape(m, yellow, [(-half, eave), (half, eave), (-e * half, eave + 2.3)], 0)
    if m.full:
        east.shape(m, GLASS, disc(s, y(7.3), .55, 14), .03)
        ring_band(m, east, 'plaster_worn__c9bc8e', s, y(7.3), .55, .75, .08, .07, 14)
        east.block(m, SASH, s - .03, s + .03, y(6.75), y(7.85), .02, .06)
        for e in (-1, 1):                                 # two iron lamps and a pale frame over the door
            east.block(m, IRON, s + e * 1.35 - .08, s + e * 1.35 + .08, floor + 2.5, floor + 2.85, -.02, .2)
        east.block(m, 'wood_planks__6d4a34', s - .35, s + .35, floor + 3.6, floor + 4.0, -.02, .09)
    east.block(m, 'stone_plinth__8d897d', s - 1.3, s + 1.3, low, floor - .02, 0, .9)
    v_wall, over = NORTH_WALL, .4
    pts = lambda drop, a=u0 - over, b=u1 + .35: [
        (*(lambda p: (p[0], eave + h - drop, p[1]))(plan.at(u, v)),) for u, v, h in (
            (a, v0 - over, -.16), (b, v0 - over, -.16), (b, v_wall, 2.32), (a, v_wall, 2.32))]
    slope = (-plan.n[0] * .4, 1, -plan.n[1] * .4)
    top, under = pts(-.06), pts(.1)
    m.face(TILE, top, slope)
    m.face('wood_raw__5b4838', under, tuple(-k for k in slope))
    for k, out in ((0, (-plan.n[0], 0, -plan.n[1])), (1, (plan.d[0], 0, plan.d[1])), (3, (-plan.d[0], 0, -plan.d[1]))):
        q = (k + 1) % 4
        m.face(TILE, [top[k], top[q], under[q], under[k]], out)


def yard_gates(m, church, grid, home, grade):
    """The open gates on both sides of the church and the wall behind the northern one."""
    a, b = church.at(-.6, -.2), grid.at(65.0, -31.3)
    f = Frame(a, b)
    spots = [-f.length / 2 + 3.45, f.length / 2 - 1.9]
    for s in spots:
        c = f.at(s)
        pier(m, c, f.d, grade(*c), grade(*c) + 1.9)
    level = grade(*f.at(0))
    parapet(m, f, grade)
    grille(m, f.at(spots[1] + .4), f.at(f.length / 2 - .1), level, 1.7, 1.3)
    for s, turn in ((spots[0] + .42, .3), (spots[1] - .42, -.3)):
        grille(m, f.at(s), f.at(s + turn, -2.0), level, 1.9, 1.4)
    c = home.at(-1.25, 2.2)
    pier(m, c, home.d, grade(*c), grade(*c) + 3.0, .4, PALE, 'metal_painted__9fa3a4', .33)
    grille(m, home.at(-1.7, 2.2), home.at(-2.0, 4.0), grade(*c), 2.0, 1.4)
    inner_wall(m, church.at(-10.85, -3.6), grid.at(65.85, -22.75), grade)


def parapet(m, f, grade):
    """Two posts and a third behind them, balusters under a rail between, on a low wall of rubble."""
    left = -f.length / 2 + .42
    spots = ((left, 0), (left + 1.42, 0), (left, -1.42))
    for s, o in spots:
        ground = grade(*f.at(s, o))
        pier(m, f.at(s, o), f.d, ground, ground + 1.75, .36)
    for (s0, o0), (s1, o1) in (spots[:2], spots[::2]):
        g = Frame(f.at(s0, o0), f.at(s1, o1))
        ground, half = grade(*g.at(0)), g.length / 2 - .34
        g.block(m, RUBBLE, -half, half, ground - .8, ground + .72, -.27, .27)
        g.block(m, CAP, -half, half, ground + 1.55, ground + 1.63, -.14, .14)
        for s in (-.2, .2) if m.full else ():
            lathe(m, CAP, g.at(s), ground + .72, [(.1, 0), (.05, .1), (.11, .32), (.05, .62), (.08, .74), (.08, .83)], 7)
        m.solid(g.a, g.b, .3, ground - .5, ground + 1.6)


def inner_wall(m, a, b, grade):
    f = Frame(a, b)
    y0, top, half = min(grade(*a), grade(*b)), max(grade(*a), grade(*b)) + 4.3, f.length / 2
    s, ground = .9, grade(*f.at(.9))
    hole = lambda deep: Hole(s, ground - .02, 1.9, 2.7, .8, back='open', deep=deep, trim=PLASTER)
    white = 'plaster_worn__dcd9d0'
    f.wall(m, white, -half, half, y0 - .9, top, 0, [hole(.45)])
    back = Frame(f.at(half, -.45), f.at(-half, -.45))
    other = hole(.01)
    other.s = -s
    if m.full:
        seal(m, f, 0, hole(.45), PLASTER)
        seal(m, back, 0, other, PLASTER)
    back.wall(m, white, -half, half, y0 - .9, top, 0, [other])
    f.block(m, TILE, -half, half, top, top + .1, -.65, .2)
    for s0, s1 in ((-half, s - 1.0), (s + 1.0, half)):
        m.solid(f.at(s0, -.22), f.at(s1, -.22), .25, y0 - .5, top)
