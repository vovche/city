"""The graffiti on the ruin of the summer cinema and on the dry basin, as they stood in May 2015 (c12-cinema/00-03).

00: a black tag and green strokes on the near bay of the basin, two small signs on a flag inside. 01: a thin tag and a
W on the western pier of the stage, the purple arches of a large piece on the eastern one. 02: a tag in an outline on
the foot of the western wing, "a!?" on a pier of the portico. 03: yellow, teal, violet and rose lines beside the rear
openings, three lines in teal on the edge of one pier, a smiling face on the next, blue paint by the last one, a red
and a black piece on the wall of the hall behind.
Most of them are tags without a sure reading: the strokes are followed, leaves hide some of them.
"""
import math

from summer_cinema_basin import END, LEVEL, PLACE, cut, outline
from summer_cinema_kit import Side
from summer_cinema_strokes import (ARCHES, BAY, BAY2, EAST_PIER, FILL, INNER, PAINT, PIER_1, PIER_2, PILLAR, PLINTH,
                                   PURPLE, ROOM, ROOM_RED, WALL, WEST_PIER, YELLOW)

PLASTER = 'plaster_worn__c3c2bb'
LARGE = .4                                                 # a piece this high is drawn in the light model too


def ribbon(points, wide):
    """Quads along a line of points, mitred where they meet."""
    unit = [((c - a) / math.dist((a, b), (c, d)), (d - b) / math.dist((a, b), (c, d)))
            for (a, b), (c, d) in zip(points, points[1:])]
    edge = []
    for k, (s, y) in enumerate(points):
        u, v = unit[max(0, k - 1)], unit[min(k, len(unit) - 1)]
        n = (-(u[1] + v[1]), u[0] + v[0])
        long = math.hypot(*n)
        n = (n[0] / long, n[1] / long) if long > .5 else (-v[1], v[0])
        reach = wide / 2 / max(.6, n[1] * v[0] - n[0] * v[1])
        tip = (-wide * .3 if k == 0 else wide * .3 if k == len(points) - 1 else 0)
        s, y = s + v[0] * tip, y + v[1] * tip
        edge.append(((s + n[0] * reach, y + n[1] * reach), (s - n[0] * reach, y - n[1] * reach)))
    for (a, b), (c, d) in zip(edge, edge[1:]):
        yield [b, d, c, a]


def quads(piece):
    for mat, wide, layer, lines in piece:
        for line in lines:
            points = [tuple(float(v) / 100 for v in p.split(',')) for p in line.split()]
            for quad in ribbon(points, wide):
                yield mat, layer, quad


def spray(m, f, piece, o=.03):
    """The strokes of a piece on the wall line `f`; small ones only near by."""
    found = list(quads(piece))
    heights = [y for _, _, quad in found for _, y in quad]
    if m.full or max(heights) - min(heights) > LARGE:
        for mat, layer, quad in found:
            f.shape(m, mat, quad, o + .008 * layer)


def basin_tags(m):
    """Round the southern bay from facet to facet, and on the eastern side inside."""
    place = lambda p: (PLACE[0] + p[0], PLACE[1] + p[1])
    arc = [p for p in outline(m.full) if p[1] > END + .19][1:-1][::-1]
    sides = [Side(place(a), place(b), LEVEL) for a, b in zip(arc, arc[1:])]
    start = -sum(f.length for f in sides) / 2
    for f in sides:
        for mat, _, quad in [*quads(BAY), *quads(BAY2)]:
            part = cut(cut(quad, (start, 0), (-1, 0)), (start + f.length, 0), (1, 0))
            if len(part) > 2:
                f.shape(m, mat, [(s - start - f.length / 2, y) for s, y in part], .034)
        start += f.length
    if m.full:
        inner = [p for p in outline(True, .48) if p[0] > 2.5]
        a, b = min(inner, key=lambda p: p[1]), max(inner, key=lambda p: p[1])
        spray(m, Side(place(a), place(b), LEVEL), INNER, .034)


def rear_tags(m, r):
    """`r` is the rear wall, its openings at -2.7, -.72 and 1.25; the eastern edges of two piers carry plaster."""
    spray(m, r, WALL)
    if m.full:
        r.shape(m, YELLOW, FILL, .03)
        spray(m, r, PAINT)
    for s, piece, y0, y1 in ((-1.25, PIER_1, -1.68, -.86), (.72, PIER_2, -1.88, -1.04)):
        edge = Side(r.at(s, -.5), r.at(s, .5), r.zero)     # seen from the east, the front corner at 0
        if m.full:
            ring = [(-.005, y0 + .03), (-.005, y1 + .08), (-.2, y1 + .02), (-.3, y1 - .05), (-.37, y1 - .03),
                    (-.36, -1.3), (-.38, y0 + .1), (-.3, y0 + .02), (-.17, y0 - .02)]
            edge.shape(m, PLASTER, ring, .012)
        spray(m, edge, piece)


def hall_tags(m, f):
    """On the western wall of the hall, seen through the rear openings; lengths run from the front."""
    wall = Side(f.at(-3.05, .5), f.at(-3.05, -.5), f.zero)
    for piece in (ROOM, ROOM_RED):
        spray(m, wall, piece, .025)


def front_tags(m, f):
    spray(m, f, PLINTH, .09)
    spray(m, f, PILLAR)


def stage_tags(m, f):
    spray(m, f, WEST_PIER)
    f.shape(m, PURPLE, ARCHES, .022)                       # guess below -.5: weeds hide it
    spray(m, f, EAST_PIER)
