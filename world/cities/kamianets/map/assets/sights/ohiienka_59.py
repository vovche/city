"""Apartment house of the 1950s at Ohiienka street 59 by Vidrodzhennia Square (OpenStreetMap way 103475116).

A U of four storeys (the map says five). Its cut north-western corner looks at the square, its cut south-western one
at the yards beyond. Photographs c12-ohi-59/00 (May 2017) and 02 (May 2016) are taken from the square, north-west of
the house; 03 (May 2016) shows the ground storey in Ohiienka street; 01 (July 2024) the south-western corner. The
places in credits.json agree with that for 00, 02 and 03.

Two cameras were fitted to 00 and 02 together (about 60 points, most within 2 pixels; the mapped outline gives the
scale): storeys 3.02 m, sills of the upper windows 3.8, 6.85 and 9.9 m, cornice 12.3 m, attics 13.8 m over the ground.
North front: a risalit with four windows 2.27 m apart between five pilasters, then a balcony bay, two windows, a
staircase, two windows, a balcony bay whose niche breaks the cornice and ends in a round arch, two windows, a
staircase, two windows. A third camera fitted to 01 gives the same rhythm for the southern front. Both cut corners
stand .5 m before the mapped line, 4.4 to 5.2 m wide, between niches with balconies. Grey plaster on the north and at
the northern end of the western front, bare brick for the rest (01: brick from the south-western corner on; 00: dark
brick past the second bay); the ground storey pink around the southern staircase in the street (03, 01), cream under
the risalit south of it (01), both up to the sills of the second storey. Grooves lie eight rows of brick apart (.6 m);
door heads and window heads keep one groove. The shop door with steps, rails and a canopy stands at the northern end
of the cream risalit (01). Inscriptions: ohiienka_59_letters.py and ohiienka_59_plaque.py.

State: 2024 for the south and the south-west, 2016-2017 for the north.
guess: the cut face behind the billboards on the square (built as the other corner), the middle of the western front
behind trees, the depth of the additions on the roof, the last bay of the northern front, the doors behind the kiosks,
the yard and the eastern ends, the chimneys to the south. The kiosks before the corner are buildings of the map.
Outline © OpenStreetMap contributors, ODbL.
"""
from lesi_38_parts import Wall
from ohiienka_59_bays import SHOP, front
from ohiienka_59_corner import ATTICS, BLOCK, arch_attic, attic, corner, corner_pipes, head, niche_balconies
from ohiienka_59_letters import door_tags, niche_words, plate, sign
from ohiienka_59_parts import (BARE, BRICK, FOOT, FRAMED, GREY, LEMON, PALE, PLASTER, ROSE, Bay, pipe, plinth_at,
                               shade)
from ohiienka_59_plaque import plaque
from ohiienka_59_roof import CORNICE, FLAT, OVER, PLAIN, aerial, chimney, corner_flat, dormers, eaves, sheds, slopes
from ohiienka_59_yard import WARM, apron, green, steps, yards
from sight_kit import Sight, walls

WAY, ZERO = 103475116, 79.3
CORNERS = ((974.19, -102.77), (927.35, -104.46), (920.84, -97.38), (916.94, -34.33), (923.72, -28.69), (971.33, -26.83),
           (971.16, -46.18), (931.7, -47.78), (934.31, -89.35), (974.39, -88.15))
WEST = 1.9, .9                                              # the western front starts and ends so far inside its line
SOUTH = .8                                                  # and the southern one
PLASTERED = 17.4                                            # how far the plaster goes round into Ohiienka street
NICHE = 1.15
ROUND = 1.7                                                 # the slope over a cut corner starts so far along the fronts


def wing(start, step, end, paint, framed, first, arch, last, door):
    """Bays from the square corner of a wing to its far end, `start` metres from the mapped corner."""
    u = lambda s: s + start
    axes = tuple(u(.26 + step * (k + .5)) for k in range(4))
    far = u(.52 + 4 * step)
    k = (end - far) / (47.2 - 9.6)                          # the rest is stretched to the length of the wing
    at = lambda s: far + (s - 9.6) * k
    pair = lambda a, b, p, q: Bay('plain', at(a), at(b), (at(p), at(q)), framed)
    return [Bay('risalit', start, far, axes, paint),
            Bay('balcony', at(9.6), at(12.3), (at(10.95),), framed, first),
            pair(12.3, 17.3, 13.83, 16.18),
            Bay('stair', at(17.3), at(21.3), (at(19.3),), framed, door=door),
            pair(21.3, 26.4, 22.53, 24.76),
            Bay('arch', at(26.4), at(28.8), (at(27.6),), framed, arch),
            pair(28.8, 34.2, 30.54, 33.0),
            Bay('stair', at(34.2), at(38.2), (at(36.14),), framed, door=door),
            pair(38.2, 43.2, 39.5, 41.8),
            Bay('balcony', at(43.2), at(46.4), (at(44.8),), framed, last),
            Bay('pier', at(46.4), end, (), framed)]


def north_bays(length):
    """The front to the square, listed from the corner; mirrored, for the corner is at its right end."""
    bays = wing(0, 2.27, length, GREY, FRAMED, ('white', 'siding', 'iron'), ('sheet', 'iron', 'dark red'),
                ('white', 'solid', 'flat'), True)
    return [b.mirrored(length) for b in reversed(bays)]


def south_bays(length):
    return wing(SOUTH, 2.2, length, BARE, BARE, ('sheet', 'grille', 'gable'), ('white', 'red iron', 'iron'),
                ('metal', 'brown', 'top white'), False)


def west_bays(length):
    """Ohiienka street from the square to the south: plaster, bare brick, a pink ground storey, a cream one."""
    a, b = WEST[0], length - WEST[1]
    start = a + .52 + 4 * 1.69
    end = b - .52 - 4 * 2.3
    k = (end - start) / 42.4
    at = lambda s: start + s * k
    row = lambda u, v, count, paint, wide=1.2: Bay('plain', at(u), at(v), tuple(at(u + (v - u) * (j + .5) / count)
                                                                               for j in range(count)), paint, wide=wide)
    stair = lambda u, paint: Bay('stair', at(u), at(u + 4.1), (at(u + 2.05),), paint, door=True)
    end_axes = tuple(end + .26 + 2.3 * (j + .5) for j in range(4))
    return [Bay('risalit', a, start, tuple(a + .26 + 1.69 * (j + .5) for j in range(4)), GREY, wide=1.0),
            Bay('balcony', at(0), at(3), (at(1.5),), FRAMED, ('flat', 'iron', 'grille')),
            row(3, 8, 2, FRAMED),
            stair(8, BARE), row(12.1, 20, 3, BARE),
            Bay('arch', at(20), at(22.4), (at(21.2),), BARE, ('brown', 'red iron', 'sheet')),
            row(22.4, 30.3, 3, BARE), stair(30.3, ROSE), row(34.4, 39.4, 2, ROSE),
            Bay('balcony', at(39.4), at(42.4), (at(40.9),), ROSE, ('old green', 'iron', 'white')),
            Bay('risalit', end, b, end_axes, LEMON, door=True)]


def cut(left, right, s_left, s_right, reach):
    """The six points of a cut corner between the end of one front and the start of the next (see corner.corner)."""
    return [left.at(s_left), left.at(s_left, -NICHE), left.at(left.length + reach[0], -NICHE),
            right.at(-reach[1], -NICHE), right.at(s_right, -NICHE), right.at(s_right)]


def fronts(m, grade, sides, bays, cuts):
    """The three street fronts and the two corners with their niches."""
    for f, row in zip(sides, bays):
        front(m, f, row, grade)
    north, west, south = sides
    corner(m, cuts[0], ZERO, GREY, grade)
    corner(m, cuts[1], ZERO, BARE, grade)
    end = west.length - WEST[1]
    niche_balconies(m, north, north.length + .02, north.length + 2.45, ('brown', 'flat', 'lean-to'), NICHE)
    niche_balconies(m, west, -1.1, WEST[0] - .02, ('white', 'green', 'brown iron'), NICHE)
    niche_balconies(m, west, end + .02, end + 2.6, ('white', 'lattice', 'top white'), NICHE)
    niche_balconies(m, south, -1.65, SOUTH - .02, ('flat', 'ribbed', 'metal'), NICHE)


def tops(m, sides, bays, cuts, ring):
    """Cornices, roofs, attics, chimneys."""
    north, west, south = sides
    grey, brown = PLASTER, shade(BRICK, .92)
    turn = next(b.b for b in bays[1] if b.kind == 'plain')
    first, last = bays[1][0].b, bays[1][-1].a
    left, right = north.at(bays[0][-1].a), south.at(bays[2][0].b)
    arches = [next(b.axes[0] for b in row if b.kind == 'arch') for row in bays]
    (n0, n1), (w0, w1), (s0, s1) = [(f.at(s - BLOCK + .01), f.at(s + BLOCK - .01)) for f, s in zip(sides, arches)]
    slate = [([right, s0], OVER), ([s1, *ring[5:], ring[0], n0], OVER), ([n1, left], OVER),
             ([west.at(first), w0], OVER), ([w1, west.at(last)], OVER),
             ([left, north.at(north.length - ROUND - .9)], FLAT),
             ([west.at(WEST[0] + ROUND + .9), west.at(first)], FLAT),
             ([west.at(last), west.at(west.length - WEST[1] - ROUND - .9)], FLAT),
             ([south.at(SOUTH + ROUND + .9), right], FLAT)]
    eaves(m, [*((path, CORNICE, shade(grey, 1.08), 0) for path in ([ring[0], n0], [n1, *cuts[0], west.at(turn)])),
              *((path, CORNICE, brown, 0) for path in ([west.at(turn), w0], [w1, *cuts[1], s0], [s1, ring[5]])),
              ([ring[5], *ring[6:], ring[0]], PLAIN, WARM, 0), *((path, how, '', 1) for path, how in slate)], ZERO)
    back = [(north, north.length - ROUND), (west, WEST[0] + ROUND), (west, west.length - WEST[1] - ROUND),
            (south, SOUTH + ROUND)]
    slopes(m, [ring[0], *(f.at(s) for f, s in back), *ring[5:]], ZERO)      # it keeps behind the niches
    for points, (f, s), (g, t) in zip(cuts, back[::2], back[1::2]):
        corner_flat(m, [f.at(s - 1), *points, g.at(t + 1), g.at(t + 1, -1.8), f.at(s - 1, -1.8)], ZERO)
    attic(m, [left, *cuts[0], west.at(first)], ZERO, ATTICS[True])
    attic(m, [west.at(last), *cuts[1], right], ZERO, ATTICS[False])
    for points, plaster in zip(cuts, (True, False)):
        head(m, Wall(points[2], points[3], ZERO), ATTICS[plaster], 14.9 if plaster else 14.45)
    for f, s, *mats in zip(sides, arches, (ATTICS[True], ATTICS[False], PALE), (grey, BRICK, BRICK)):
        arch_attic(m, f, s, *mats)
    for f, places in ((north, (10.8, 6.8, 28.0, 24.0)), (west, (14.5, 33.0, 47.5)), (south, (16.2, 21.5, 33.0))):
        for s in places:
            chimney(m, f, s, 3.7 if f is not south else 4.6)
    aerial(m, north, 14.0, 7.0)
    dormers(m, south, bays[2][0].b + .7, -.12)
    sheds(m, west, 18.0, 2.4)


def build(m, grade):
    known = walls(WAY)
    ring = [min(known, key=lambda p: (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2) for q in CORNERS]
    sides = north, west, south = [Wall(ring[k], ring[k + 1], ZERO) for k in (0, 2, 4)]
    bays = north_bays(north.length), west_bays(west.length), south_bays(south.length)
    end = west.length - WEST[1]
    cuts = [cut(north, west, north.length, WEST[0], (2.7, 1.4)), cut(west, south, end, SOUTH, (2.0, 1.9))]
    fronts(m, grade, sides, bays, cuts)
    yards(m, ring, ZERO)
    tops(m, sides, bays, cuts, ring)
    for f, row in zip(sides, bays):
        for bay in row:
            if bay.kind == 'stair':
                pipe(m, f, bay.a + .1, grade, bay.out)
                pipe(m, f, bay.b - .1, grade, bay.out)
    for points, plaster in zip(cuts, (True, False)):
        corner_pipes(m, points, ZERO, grade, plaster)
    pipe(m, south, bays[2][0].b - .1, grade, 0)
    steps(m, west, bays[1][-1].axes[0], SHOP, grade)
    for f, a, b in ((north, 0, north.length), (west, WEST[0], end), (south, SOUTH, south.length)):
        apron(m, f, grade, a, b)
    for points in cuts:
        apron(m, Wall(points[2], points[3], ZERO), grade, 0, 4.4, 2.2)
    green(m, south, grade)
    inscriptions(m, west, bays[1], cuts[1], end, grade)
    solids(m, sides, ring, cuts, bays)


def inscriptions(m, west, bays, points, end, grade):
    """Shop sign, street plate and memorial plaque in Ohiienka street, painted words at the south-western corner."""
    sign(m, west, end)
    bay = next(b for b in bays if b.paint is ROSE)          # the plaque hangs between the door and the downpipe
    plaque(m, west, bay.axes[0] + .77, bay.out + .2)
    if not m.full:
        return
    plate(m, west, end)
    niche, face = (Wall(a, b, ZERO) for a, b in zip(points[1:3], points[2:4]))
    niche_words(m, niche, plinth_at(niche, 0, niche.length, grade))
    door_tags(m, face, grade(*face.at(face.length / 2, .3)) - face.y + .1)


def solids(m, sides, ring, cuts, bays):
    for f, row in zip(sides, bays):
        for bay in row:
            f.solid(m, bay.a, bay.b, FOOT, 12.8, o=bay.out - .3)
    for points in cuts:
        for a, b in zip(points[1:], points[2:-1]):
            Wall(a, b, ZERO).solid(m, 0, Wall(a, b, ZERO).length, FOOT, 12.8)
    for a, b in zip(ring[5:], [*ring[6:], ring[0]]):
        f = Wall(a, b, ZERO)
        f.solid(m, 0, f.length, FOOT, 12.8)


SIGHTS = {'ohiienka-59': Sight('Житловий будинок на Огієнка, 59', WAY, build, replaces=(WAY,), reach=45)}
