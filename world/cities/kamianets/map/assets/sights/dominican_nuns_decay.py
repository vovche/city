"""Where the plaster of the Dominican nuns has gone: large ragged areas from photographs 04, 06, 07 and 08.

Horizontal and vertical edges of an area stay straight (they end at a wall, a buttress or an opening), the sloping ones
are torn. Two areas on one wall never share a plane: stains lie at 2 cm, bare masonry at 4 cm, what is left on it at 6 cm.
"""
import math

from dominican_nuns_parts import BRICK, DAMP, FRONT, HOUSE, MOSS, OCHRE, OLD, PLASTER, RUBBLE, SOUTH, WET, rnd, side

STAIN, BARE, LEFT = .02, .04, .06


def torn(a, b):
    """Points from a to b without b, thrown to both sides of the line; straight when level or upright."""
    long = math.dist(a, b)
    if abs(a[0] - b[0]) < 1e-6 or abs(a[1] - b[1]) < 1e-6 or long < .5:
        return [a]
    n, count = ((a[1] - b[1]) / long, (b[0] - a[0]) / long), max(2, round(long / .28))
    out = [a]
    for k in range(1, count):
        t = k / count
        q = (.11 * math.sin(7 * t * long / 2 + 9 * rnd(*a)) + .13 * (rnd(k, *b) - .5)) * min(1, long / 1.2)
        out.append((a[0] + (b[0] - a[0]) * t + n[0] * q, a[1] + (b[1] - a[1]) * t + n[1] * q))
    return out


def bare(m, f, mat, points, o=BARE, zero=0.0):
    """One area on the wall f; `zero` is where its first coordinate counts from."""
    pts = [(s - zero, y) for s, y in points]
    f.shape(m, mat, [p for a, b in zip(pts, pts[1:] + pts[:1]) for p in torn(a, b)] if m.full else pts, o)


def south_bays(m, foot):
    """Green runs under the cornice, ochre between the two rows of windows, bare rubble at the top and at the foot (06)."""
    top = 63.45
    for mat, o, pts in (
            (MOSS, STAIN, [(1.6, top), (1.6, 62.0), (3.0, 61.6), (5.0, 62.3), (5.0, top)]),
            (RUBBLE, BARE, [(1.6, top), (1.6, 63.0), (2.8, 62.7), (4.0, 63.1), (5.0, 62.9), (5.0, top)]),
            (MOSS, STAIN, [(6.5, top), (6.5, 61.9), (7.6, 61.95), (8.68, 61.6), (8.68, 58.3), (9.08, 57.8), (9.08, top)]),
            (RUBBLE, BARE, [(6.5, top), (6.5, 62.7), (7.4, 62.4), (8.5, 62.9), (9.08, 62.0), (9.08, top)]),
            (OCHRE, STAIN, [(6.5, 58.1), (6.5, 56.2), (7.6, 56.15), (9.08, 56.5), (9.08, 57.5), (8.3, 58.15)]),
            (RUBBLE, BARE, [(6.5, 57.7), (6.5, 56.25), (7.5, 56.2), (8.4, 56.9), (7.9, 57.8)]),
            (RUBBLE, BARE, [(6.5, foot), (9.08, foot), (9.08, 55.6), (8.6, 55.1), (8.6, 53.6), (6.9, 53.55), (6.5, 54.4)]),
            (MOSS, STAIN, [(10.42, top), (10.42, 60.2), (10.72, 60.0), (10.72, 61.4), (11.6, 61.7), (12.58, 61.3), (12.58, 59.2),
                           (12.9, 58.8), (12.9, top)]),
            (RUBBLE, BARE, [(10.42, top), (10.42, 62.9), (11.5, 63.1), (12.2, 62.6), (12.9, 62.8), (12.9, top)]),
            (OCHRE, STAIN, [(10.42, 58.15), (10.42, 56.9), (11.6, 56.85), (12.9, 56.7), (12.9, 58.1)]),
            (RUBBLE, BARE, [(10.42, 57.6), (10.42, foot), (12.9, foot), (12.9, 57.3), (12.52, 56.9), (12.52, 53.6), (10.78, 53.6),
                            (10.78, 56.6), (12.4, 56.6), (12.4, 57.3), (11.6, 57.8)]),
            (BRICK, LEFT, [(10.9, 56.62), (12.35, 56.62), (12.1, 56.95), (11.6, 57.05), (11.1, 56.9)]),
            (MOSS, STAIN, [(14.3, top), (14.3, 61.6), (15.4, 61.65), (16.4, 61.5), (16.4, 59.0), (17.5, 58.6), (17.5, top)]),
            (RUBBLE, BARE, [(17.5, top), (14.9, top), (15.6, 62.7), (16.7, 62.4), (16.9, 60.5), (16.6, 59.2), (17.0, 57.8),
                            (17.5, 57.2)]),
            (OCHRE, STAIN, [(14.3, 58.1), (14.3, 56.4), (15.6, 56.3), (17.5, 56.2), (17.5, 57.9), (16.6, 58.2)]),
            (RUBBLE, BARE, [(14.3, foot), (17.5, foot), (17.5, 56.8), (16.8, 56.7), (16.4, 55.8), (16.4, 53.6), (14.6, 53.5),
                            (14.3, 54.0)])):
        bare(m, SOUTH, mat, pts, o, SOUTH.length / 2)


def south_piers(m):
    """The faces of the buttresses, 38 cm before the wall, and what plaster is left on the bare corner (06)."""
    for mat, o, pts in (
            (RUBBLE, .405, [(.05, 58.9), (1.65, 58.9), (1.65, 61.5), (.8, 61.1), (.05, 61.4)]),
            (RUBBLE, .405, [(6.55, 60.6), (5.8, 59.7), (6.1, 58), (5.9, 54.5), (6.55, 54.5)]),
            (RUBBLE, .405, [(9.025, 54.4), (10.475, 54.4), (10.475, 55.4), (9.9, 56.2), (9.4, 55.7), (9.025, 57.4)]),
            (DAMP, .405, [(9.025, 62.2), (9.025, 59.8), (9.35, 60.3), (9.45, 61.6)]),
            (RUBBLE, .405, [(12.85, 54.4), (14.35, 54.4), (14.35, 58.6), (13.9, 58.8), (13.6, 57), (13.2, 56), (12.85, 56.3)]),
            (OCHRE, .405, [(14.35, 62.6), (13.9, 61.4), (14.0, 59.6), (14.35, 59.3)]),
            (PLASTER, .26, [(17.55, 62.3), (17.8, 61.1), (18.7, 60.9), (18.5, 62.1), (17.9, 63.1)]),
            (DAMP, .26, [(17.5, 60.7), (17.5, 58.9), (18.5, 59.2), (18.4, 60.7)]),
            (PLASTER, .26, [(18.2, 57.0), (18.3, 55.9), (19.2, 56.1), (19.1, 57.3)]),
            (PLASTER, .26, [(18.75, 63.7), (18.6, 62.2), (19.25, 61.4), (19.25, 63.7)])):
        bare(m, SOUTH, mat, pts, o, SOUTH.length / 2)


def front_walls(m, foot):
    """The front (04): stains between the pilasters, bare dark rubble from the ground up to 60 on the right."""
    f, top = FRONT, 63.69
    for mat, o, pts in (
            (MOSS, STAIN, [(-4.97, top), (-4.97, 60.6), (-4.3, 59.9), (-3.15, 59.6), (-3.15, top)]),
            (OCHRE, BARE, [(-4.97, top), (-4.97, 62.9), (-4.2, 63.2), (-3.7, 62.4), (-3.4, 61.0), (-3.15, 60.8), (-3.15, top)]),
            (RUBBLE, BARE, [(-4.97, 60.5), (-4.3, 60.8), (-3.6, 60.0), (-3.15, 60.3), (-3.15, 57.9), (-3.85, 57.2), (-4.4, 56.4),
                            (-4.97, 57.0)]),
            (MOSS, STAIN, [(-4.97, 56.9), (-4.4, 56.3), (-3.85, 56.9), (-3.85, 54.6), (-4.97, 55.2)]),
            (OCHRE, STAIN, [(-1.4, 63.3), (1.4, 63.3), (1.4, 62.5), (-1.4, 62.5)]),
            (MOSS, BARE, [(-1.4, top), (-1.4, 63.0), (0, 62.8), (1.4, 63.05), (1.4, top)]),
            (RUBBLE, BARE, [(3.15, 63.3), (3.15, 61.6), (4.2, 61.9), (4.97, 61.5), (4.97, 63.5), (4.1, 63.2)]),
            (OCHRE, STAIN, [(3.15, 61.8), (3.15, 58.7), (4.2, 58.4), (4.97, 59.0), (4.97, 61.9)]),
            (WET, BARE, [(3.85, foot), (4.97, foot), (4.97, 60.4), (4.55, 59.5), (4.0, 58.9), (3.15, 58.6), (3.15, 57.9),
                         (3.85, 57.9)]),
            (RUBBLE, .38, [(-2.75, 57.92), (-2.6, 56.6), (-2.0, 55.9), (-1.22, 55.6), (-1.22, 57.75), (1.22, 57.75), (1.22, 55.0),
                           (2.4, 54.7), (3.6, 55.2), (3.89, 57.0), (3.89, 57.92)]),
            (MOSS, .38, [(-3.89, 57.92), (-3.89, 55.6), (-3.4, 55.0), (-3.0, 56.3), (-3.2, 57.92)]),
            (OLD, .22, [(-6.63, 62.4), (-5.6, 62.9), (-4.95, 62.2), (-4.95, 58.6), (-6.63, 58.6)]),
            (RUBBLE, .24, [(-6.63, 59.7), (-5.7, 59.4), (-4.95, 59.7), (-4.95, 58.0), (-5.5, 58.4), (-6.63, 57.9)]),
            (WET, .25, [(4.93, 59.1), (6.65, 59.1), (6.65, 60.9), (6.0, 60.4), (5.5, 60.6), (4.93, 60.2)])):
        bare(m, f, mat, pts, o)


def front_gable(m):
    for mat, o, pts in (
            (RUBBLE, STAIN, [(.72, 66.6), (1.46, 66.4), (1.46, 68.9), (.9, 69.6), (.2, 69.2), (.65, 68.4)]),
            (BRICK, BARE, [(.85, 67.9), (1.4, 67.7), (1.4, 68.7), (.9, 69.1), (.7, 68.5)]),
            (BRICK, STAIN, [(-1.46, 67.8), (-1.0, 67.7), (-.85, 68.7), (-1.46, 69.0)]),
            (BRICK, STAIN, [(-1.46, 66.7), (-1.46, 65.3), (-.9, 65.3), (-1.1, 66.5)]),
            (RUBBLE, STAIN, [(3.6, 65.27), (5.9, 65.27), (5.1, 66.1), (4.2, 66.9), (3.7, 66.7)]),
            (RUBBLE, STAIN, [(-5.6, 65.27), (-3.65, 65.27), (-3.65, 66.4), (-4.0, 66.9), (-4.9, 66.2)])):
        bare(m, FRONT, mat, pts, o)


def house_walls(m, foot):
    """The small house: rubble round the red door and the right window, a lower storey nearly bare (07, 08)."""
    street, south, low, top = side(9), side(8), 56.86, HOUSE - .45
    for mat, pts in ((RUBBLE, [(5.3, 57.0), (6.1, 57.0), (6.1, top), (5.3, top)]),
                     (RUBBLE, [(7.3, 57.0), (8.1, 57.0), (8.1, top), (7.3, top)]),
                     (RUBBLE, [(8.2, top), (8.2, 58.5), (9.2, 58.9), (10.1, 58.2), (10.1, top)]),
                     (RUBBLE, [(11.3, top), (11.3, 57.4), (11.9, 57.8), (12.2, 59.0), (13.3, 59.4), (13.3, top)]),
                     (RUBBLE, [(3.7, top), (3.7, 57.4), (4.1, 58.2), (5.2, 58.9), (5.2, top)]),
                     (PLASTER, [(8.5, 57.02), (10.1, 57.02), (10.0, 57.9), (9.2, 58.3)]),
                     (PLASTER, [(.9, 57.02), (2.4, 57.02), (2.1, 58.2), (1.3, 58.6)]),
                     (RUBBLE, [(4.2, low), (4.6, 55.8), (4.9, foot), (6.1, foot), (6.1, low)]),
                     (RUBBLE, [(7.3, low), (7.3, foot), (9.4, foot), (10.3, 55.5), (11.8, 55.9), (12.9, low)])):
        bare(m, street, mat, pts, BARE if mat == RUBBLE else STAIN, street.length / 2)
    for v in (3.1, 6.7, 10.7):                             # flat arches of brick over the openings
        s, y = v - street.length / 2, 59.72 if v == 6.7 else 59.52
        street.shape(m, BRICK, [(s - .6, y), (s + .6, y), (s + .72, HOUSE - .5), (s - .72, HOUSE - .5)], LEFT)
    for pts in ([(-4.62, low), (-4.62, foot), (-.8, foot), (-.8, low)],
                [(-4.62, top), (-4.62, 57.1), (-3.4, 57.4), (-2.9, 58.7), (-3.3, top)]):
        bare(m, south, RUBBLE, pts)
