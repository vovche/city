"""The slate roof of Ohiienka street 59 over the mapped U, its eaves, cornices and chimneys."""
import math

from boys_gymnasium_kit import offset
from lesi_38_parts import Wall
from lesi_52_parts import quad
from ohiienka_59_balconies import roof as gable_roof
from ohiienka_59_parts import TOP
from shevchenka_35_parts import course
from sight_kit import UP, shade

SLATE, RIDGE, BRICKS = 'roof_slate__6b6864', 'roof_tin__9da1a1', 'brick_red__8a5444'
IN, EAVE, RIDGE_Y = 1.0, 13.25, 15.75                       # the slope starts behind the attics and arched niches
CORNICE = [(-.16, TOP), (.1, TOP), (.12, TOP + .12), (.2, TOP + .14), (.22, TOP + .26), (.38, TOP + .3),
           (.42, TOP + .44), (-.1, TOP + .5)]
PLAIN = [(-.02, TOP + .05), (.1, TOP + .08), (.1, TOP + .22), (.24, TOP + .26), (.26, TOP + .42), (-.1, TOP + .5)]
OVER = [(.3, TOP + .43), (.5, TOP + .5), (.52, TOP + .58), (-IN, EAVE)]
FLAT = [(-.3, EAVE), (-IN, EAVE)]                           # what lies between an attic and the slope


def meet(p, q, r, s):
    """Where the lines pq and rs cross."""
    u, v = (q[0] - p[0], q[1] - p[1]), (s[0] - r[0], s[1] - r[1])
    t = ((r[0] - p[0]) * v[1] - (r[1] - p[1]) * v[0]) / (u[0] * v[1] - u[1] * v[0])
    return p[0] + u[0] * t, p[1] + u[1] * t


def slopes(m, ring, y):
    """ring: ne, nw, wn, ws, sw, se, then the yard: se, s, n, ne. One height of the ridge, hips at the ends."""
    ne, nw, wn, ws, sw, se, ye, ys, yn, yw = offset(ring, -IN)
    half = lambda p, q, t=.5: tuple(p[k] + (q[k] - p[k]) * t for k in (0, 1))
    north = (half(meet(nw, ne, wn, ws), yn), half(ne, yw))
    south = (half(meet(sw, se, wn, ws), ys), half(se, ye))
    west = (north[0], south[0])
    a, b = west
    end = lambda line, back: half(line[1], line[0], back / math.dist(*line))
    c, d = end(north, 6.6), end(south, 7.5)
    low, high = lambda p: (p[0], y + EAVE, p[1]), lambda p: (p[0], y + RIDGE_Y, p[1])
    for eaves, tops in (((ne, nw), (a, c)), ((nw, wn), (a,)), ((wn, ws), (b, a)), ((ws, sw), (b,)), ((sw, se), (d, b)),
                        ((se, ye), (d,)), ((ye, ys), (b, d)), ((ys, yn), (a, b)), ((yn, yw), (c, a)), ((yw, ne), (c,))):
        pts = [low(p) for p in eaves] + [high(p) for p in tops]
        m.face(SLATE, pts[:3], UP)
        if len(pts) == 4:
            m.face(SLATE, [pts[0], *pts[2:]], UP)
    for p, q in ((a, b), (a, c), (b, d)):
        m.beam(RIDGE, high(p), high(q), .2, .1)
    for p, q in ((nw, a), (wn, a), (ws, b), (sw, b), (ne, c), (yw, c), (se, d), (ye, d)) if m.full else ():
        m.beam(RIDGE, low(p), high(q), .2, .1)


def corner_flat(m, points, y):
    """The tin gutter behind the attic of a cut corner: from the end of one front to the start of the next."""
    m.lid('roof_tin__7d8182', offset(points, -.2), y + EAVE - .04)


def eaves(m, paths, y):
    """Cornices and the slate over them: (path, profile of the cornice, colour, is it slate)."""
    for path, profile, mat, roofed in paths:
        if roofed:
            course(m, SLATE, path, y, profile if m.full or profile is FLAT else profile[1:])
        else:
            course(m, mat, path, y, profile if m.full else [profile[0], profile[-2], profile[-1]])


def chimney(m, f, s, o, long=2.3):
    """A long brick stack across the roof with a stepped head and dark flues; `o`: metres behind the front."""
    top = 16.75
    f.block(m, BRICKS, s - .42, s + .42, 13.3, top, -o - long / 2, -o + long / 2)
    f.block(m, shade(BRICKS, .85), s - .48, s + .48, top - .3, top - .14, -o - long / 2 - .06, -o + long / 2 + .06)
    if m.full:
        f.block(m, shade(BRICKS, .7), s - .3, s + .3, top - .01, top + .06, -o - long / 2 + .1, -o + long / 2 - .1)
        for k in range(3):
            u = -o - long / 2 + long * (k + .5) / 3
            f.block(m, 'plain__1c1a19', s - .13, s + .13, top + .05, top + .07, u - .13, u + .13)


def dormers(m, f, s, o):
    """Four small stepped gables of red-brown tin with light fronts behind the southern risalit (photograph 01)."""
    for k in range(4):
        u, top = s + 1.2 * k, 14.2 - .1 * k
        f.block(m, 'plain__d9dcdc', u - .5, u + .5, 13.0, top, -o - 1.7, -o)
        quad(m, f, 'glass__48545b', u - .3, u + .3, 13.45, top - .12, -o + .02)
        gable_roof(m, f, u - .5, u + .5, top, -o - 2.6, -o, 'gable')


def sheds(m, f, s, o):
    """A tall box of pale tin and a dormer with light sheets behind the chimney of the western front (photograph 00)."""
    f.block(m, 'roof_tin__aab6bf', s - .75, s + .75, 13.3, 16.5, -o - 1.6, -o)
    a, b, low, high = s + 2.6, s + 5.0, 13.2, 15.3
    f.block(m, 'wood_planks__4a4540', a, b, low, high, -3.4, -1.3)
    f.block(m, 'roof_tin__8b9092', a - .15, b + .15, high - .01, high + .1, -3.6, -1.1)
    for k in range(5) if m.full else ():
        for j in range(3):
            u, y = a + .08 + .46 * k, low + .5 + .52 * j
            quad(m, f, 'plain__c5cccd', u, u + .38, y, y + .44, -1.28)
        end = Wall(f.at(a, -3.4), f.at(a, -1.3), f.y)       # the end that looks to the square
        if k < 4:
            quad(m, end, 'plain__c5cccd', .1 + .5 * k, .5 + .5 * k, low + 1.0, high - .15, .02)


def aerial(m, f, s, o):
    """A thin mast on the ridge."""
    if m.full:
        m.beam('metal_painted__5c6063', f.p(s, 15.3, -o), f.p(s, 18.6, -o), .05)
        for y in (17.6, 18.3):
            m.beam('metal_painted__5c6063', f.p(s - .5, y, -o), f.p(s + .5, y, -o), .03)


