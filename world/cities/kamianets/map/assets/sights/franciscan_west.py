"""The west wing (way 274560595): bare rubble walls over the canyon, a red bent roof with dormers.

Photographs 14 (from the court: two rows of dark openings, a string course, the east tower-like porch), 15 and the
view 11 of the nunnery next door (from the west: brick round the upper windows, a tall open porch with pale posts
under a red box, the south part a little higher than the north one), 03 and 13 (the roof beyond the street gate).
Guess: the lower rows to the canyon, the north and south ends. u runs south, v west (franciscan.GRID).
"""
from dominican_kit import arc
from franciscan_kit import BRICK, PLASTER, STONE, TILE, band, bare, chimney, cover, cover_ring, plaster
from old_houses import dormer
from sight_kit import DOWN, Hole

NORTH, SOUTH, PORCH = 60.9, 62.0, 61.2                    # eaves
BENT = [(0, 0), (.9, .6), (2.3, 3.9), (5.8, 6.2)]         # profile of the roof
RED = 'metal_painted__8c3a35'
POST = 'plaster_worn__cfcabd'
GRATE = 'wood_planks__4a3a30'


def west_wing(m, grid, grade):
    foot = lambda f: min(grade(*f.at(f.length * k / 8 - f.length / 2)) for k in range(9)) - 1.2
    court_walls(m, grid, foot)
    canyon_walls(m, grid, foot)
    # the northern roof narrows where it runs under the hip of the southern one
    ring = [grid.at(*p) for p in ((0, 0), (0, 12.94), (32.6, 12.94), (37.4, 9.0), (37.4, 5.0), (32.6, 0))]
    roof = cover_ring(m, ring, NORTH, BENT, TILE, .4, (2, 3, 4))
    dormers(m, roof, NORTH, {1: (.35, .7), 5: (.42,)})
    roof = cover(m, grid, (32.0, 1.88, 71.09, 14.08), SOUTH, BENT, TILE, .4)
    dormers(m, roof, SOUTH, {1: (.2, .52), 3: (.3, .62)})
    end = grid.frame((32.0, 1.88), (32.0, 14.08))          # rises over the lower eave of the north part
    end.wall(m, STONE, -end.length / 2, end.length / 2, NORTH - 1, SOUTH)
    hip = [(0, 0), (1, .42)]
    cover(m, grid, (28.85, -3.96, 35.6, 4.0), PORCH, hip, TILE, .3, (1,))
    cover(m, grid, (28.67, 11.0, 35.4, 17.57), PORCH, hip, TILE, .3, (3,))
    chimney(m, grid, 16.0, 7.6, NORTH + 4.5, NORTH + 7.4)


def dormers(m, roof, eave, places):
    """Little red houses on the steep part of the roof."""
    for i, shares in places.items():
        a, _, length, d, n = roof.sides[i]
        for k in shares:
            dormer(m, roof, {'wall': RED, 'roof': TILE}, a, d, n, length * k, eave, window, .6, 1.3, .85, .6)


def window(*place, **look):
    return Hole(*place, **{**look, 'trim': 'metal_painted__6e2d29'})


def dressed(m, f, eave, belt=57.0):
    """String course and the brick steps under the eave."""
    band(m, f, STONE, belt, belt + .16, .08)
    band(m, f, BRICK, eave - 1.0, eave - .7, .08)
    band(m, f, BRICK, eave - .7, eave - .33, .18)


def court_walls(m, grid, foot):
    """The side of the court, photograph 14."""
    f = grid.frame((28.85, 0), (9.55, 0))
    holes = [(s, 57.7, .95, 1.9, .1) for s in (-6.6, -2.6, 2.6, 6.8)] + [(-4.6, 52.6, 1.0, 2.0, .2), (4.4, 53.6, .9, 1.4, .2)]
    bare(m, f, STONE, foot(f), NORTH, holes, None)
    dressed(m, f, NORTH)
    f = grid.frame((9.55, 0), (0, 0))                     # over the roof of the north arm
    f.wall(m, STONE, -f.length / 2, f.length / 2, NORTH - 2, NORTH)
    f = grid.frame((71.09, 1.88), (35.6, 1.88))
    at = lambda a: f.length / 2 - a                       # metres from the porch
    upper = [(at(a), 58.0, 1.15, 2.4, .1) for a in (5.0, 9.4, 13.7, 18.0, 22.3, 26.6, 30.9)] + [(at(1.3), 57.75, .85, 1.45, .1)]
    lower = [(at(2.0), 53.7, 1.7, 1.9, .7), (at(11.5), 52.8, 1.3, 2.4, .5)] + [(at(a), 53.2, 1.2, 1.8, .4) for a in (20.1, 28.7)]
    bare(m, f, STONE, foot(f), SOUTH, upper + lower, None)
    dressed(m, f, SOUTH)
    if m.full:
        for h in lower:                                   # brick arches over the openings below
            f.shape(m, BRICK, arch(h[0], h[1] + h[3] - h[4], h[2] / 2, h[4]), .03)
        f.shape(m, BRICK, [(at(5.4), 55.9), (at(.4), 56.1), (at(.3), 57.0), (at(5.0), 57.0)], .02)
    south, east, north = (grid.frame((35.6, 1.88), (35.6, -3.96)), grid.frame((35.6, -3.96), (28.85, -3.96)),
                          grid.frame((28.85, -3.96), (28.85, 0)))
    bare(m, south, STONE, foot(south), PORCH, [(.6, 57.4, 1.0, 1.9, .1), (-1.9, 52.6, 1.1, 2.1, .1)], None)
    bare(m, east, STONE, foot(east), PORCH, [(.4, 57.4, .9, 1.9, .1), (-1.6, 53.4, .9, 1.5, .1)], None)
    bare(m, north, STONE, foot(north), PORCH, [(0, 57.4, .9, 1.9, .1)], None)
    for f in (south, east, north):
        dressed(m, f, PORCH)
    plaster(m, east, 57.3, 60.3, [(.4, 0, .9)], 6, 1)
    plaster(m, south, 53.4, 56.8, [(-1.9, 0, 1.1)], 9, 1)


def arch(s, spring, half, rise):
    """A band of brick bent over an opening."""
    return arc(s, spring, half + .32, rise + .32, 6) + arc(s, spring, half + .02, rise + .02, 6)[::-1]


def canyon_walls(m, grid, foot):
    """The side of the canyon; three rows, for the ground lies five metres lower there."""
    walls = ((grid.frame((0, 12.94), (28.67, 12.94)), NORTH, (-11.6, -7.4, -3.2, 1.0, 5.2, 9.4)),
             (grid.frame((35.4, 14.08), (54.07, 14.08)), SOUTH, (-7.8, -4.7, -.5, 4.2, 6.7)),
             (grid.frame((54.07, 14.08), (65.9, 14.08)), SOUTH, (-4.0, 0, 4.0)),
             (grid.frame((65.9, 13.23), (71.09, 13.23)), SOUTH, (.2,)),
             (grid.frame((71.09, 13.23), (71.09, 1.88)), SOUTH, (-3.2, 2.6)),
             (grid.frame((0, 0), (0, 12.94)), NORTH, (-3.6, .2, 4.0)),
             (grid.frame((28.67, 17.57), (35.4, 17.57)), PORCH, (-1.6, 1.9)),
             (grid.frame((28.67, 12.94), (28.67, 17.57)), PORCH, (0,)),
             (grid.frame((35.4, 17.57), (35.4, 14.08)), PORCH, ()),
             (grid.frame((65.9, 14.08), (65.9, 13.23)), SOUTH, ()))
    for k, (f, eave, places) in enumerate(walls):
        low = foot(f)
        upper = [(s, 57.8, 1.0, 2.35, .4) for s in places]
        middle = [(s, 53.4, 1.0, 1.9, .2) for s in places]
        cellar = [(s, 49.8, .8, 1.1, .1, GRATE) for s in places[::2]] if k != 2 else []
        bare(m, f, STONE, low, eave, upper + middle + cellar)
        dressed(m, f, eave, 56.7)
        plaster(m, f, 57.0, eave - .8, upper, 50 + k, .35)
        plaster(m, f, 53.0, 56.5, middle, 70 + k, .45)
    open_porch(m, grid, foot)


def open_porch(m, grid, foot):
    """Eight tall pale posts from the ground to a red box under a hipped roof, a thin floor half way up; behind
    them the wall of the wing with its windows (view 11 of the nunnery)."""
    u0, u1, v0, v1, floor, top = 54.07, 65.9, 14.08, 17.52, 53.0, 60.1
    sides = (grid.frame((u0, v0), (u0, v1)), grid.frame((u0, v1), (u1, v1)), grid.frame((u1, v1), (u1, v0)))
    for f in sides:
        f.block(m, RED, -f.length / 2, f.length / 2, top, SOUTH - .03, -.3, .12)
    front = sides[1]
    for k in range(8):
        s = (-.5 + k / 7) * (front.length - .5)
        low = foot(front)
        front.block(m, POST, s - .2, s + .2, low, top, -.45, -.05)
        m.solid(front.at(s - .2, -.25), front.at(s + .2, -.25), .2, low, top)
        if m.full:
            front.block(m, POST, s - .25, s + .25, top - .22, top + .02, -.5, -.02)
    ring = grid.ring(u0 + .06, v0, u1 - .06, v1 - .1)
    m.lid(PLASTER, ring, floor)
    m.lid('wood_raw__5b4838', ring, floor - .25, DOWN)
    for a, b in zip(ring[:1] + ring[1:3], ring[1:4]):
        m.panel(POST, a, b, floor - .25, floor)
    m.lid('wood_raw__5b4838', grid.ring(u0 - .11, v0, u1 + .11, v1 + .11), top + .05, DOWN)
    cover(m, grid, (u0, 11.6, u1, v1), SOUTH + .02, [(0, 0), (1, .5)], TILE, .35, (3,))
