"""Armenian Market 3 with its two iron balconies, and Dominikanska 2 with the green dragon under its eaves.

Market 3: st 25, 77, 83, 96, 111 (2016, 2017). Trees hide the upper windows of the right half of its front to the square:
they repeat the ground floor. Dominikanska 2: st 26, 81, 97, 105 as it has stood since 2023 (dark tile, plastered dormers;
in 2016 the tile was brown and the dormers bare timber). A guess: everything towards the yards, the ground floor behind
the plot wall. The memorial board and the house signs are left out.
"""
import math

import old_houses
from cleopatra_roof import meet
from consistory_front import slopes
from court_front import pipe, quoins
from front_kit import course
from old_roofs import Roof, wings
from pink_parts import Arch, framed, wall
from rows_troitska import clear_wall
from town_kit import GLASS, IRON, PALE, RUBBLE, Frame, Hole, wall_to
from zarvanska_upper import surround

LIME, EDGE, GREY = 'plaster_worn__e4e2dc', 'plaster_worn__f1efea', 'plaster_worn__97989b'
BLUE, SILL, BROWN, DOOR = 'metal_painted__7fb0c4', 'metal_painted__8fabae', 'wood_planks__3f2a26', 'wood_planks__5a2f28'
CREAM, APRICOT, TRIM = 'plaster_worn__f0e3bd', 'plaster_worn__e8c08c', 'plaster_worn__f1efe8'
TILE, GUTTER, OAK, COPPER = 'roof_metal_tile__43372f', 'metal_painted__35302e', 'wood_planks__4a2c22', 'metal_painted__3f8f86'


def scroll(m, f, s, y, reach):
    """An iron bracket: two arms at the wall and under the floor, a curl between them."""
    m.beam(IRON, f.p(s, y - .72, .03), f.p(s, y - .04, .03), .05)
    m.beam(IRON, f.p(s, y - .05, .02), f.p(s, y - .05, reach), .04)
    curl = [(.05 + (reach - .1) * t, y - .7 + .62 * t ** .6) for t in (0, .2, .45, .75, 1)]
    curl += [(.3 + .14 * math.cos(k * math.pi / 3), y - .24 + .13 * math.sin(k * math.pi / 3)) for k in range(6)]
    for a, b in zip(curl, curl[1:]):
        if a != curl[4]:
            m.beam(IRON, f.p(s, a[1], a[0]), f.p(s, b[1], b[0]), .03)


def iron_balcony(m, f, l, r, y, deep=1.05):
    f.block(m, 'metal_painted__3a3634', l, r, y - .1, y, -.03, deep)
    for k in range(4) if m.full else ():
        scroll(m, f, l + .15 + (r - l - .3) * k / 3, y - .1, deep - .1)
    line = [(l + .03, .02), (l + .03, deep - .04), (r - .03, deep - .04), (r - .03, .02)]
    for (s0, o0), (s1, o1) in zip(line, line[1:]):
        at = lambda t, h: f.p(s0 + (s1 - s0) * t, y + h, o0 + (o1 - o0) * t)
        for h, t in ((1.0, .055), (.84, .03), (.2, .03), (.06, .04)):
            m.beam(IRON, at(0, h), at(1, h), t)
        n = round(math.dist((s0, o0), (s1, o1)) / .15) if m.full else 0
        for k in range(n):
            m.beam(IRON, at(k / n, 0), at(k / n, 1.0), .05 if not k else .022)
            m.beam(IRON, at((k + .15) / n, .52), at((k + .85) / n, .52), .06, .13)      # the ornament in the middle


def plain(m, f, h, below, wide=.16):
    """A flat surround whose sides run down to `below`, a painted sill, a sunk panel under it."""
    a, b, top = h.s - h.w / 2, h.s + h.w / 2, h.y + h.h
    for l, r, y0, y1 in ((a - wide, a, below, top), (b, b + wide, below, top), (a - wide, b + wide, top, top + wide)):
        f.block(m, EDGE, l, r, y0, y1, -.03, .05)
    f.block(m, SILL, a - .1, b + .1, h.y - .06, h.y - .01, -.05, .12)
    framed(m, f, a + .05, b - .05, below + .14, h.y - .2, .05, .04)


def three(m, ring, foot, floor, eave, top, grade):
    """The front to the square: two bays, the door under the balcony, three bays; the side to the lane: 2 + 7."""
    south, lane = wall_to(ring, (-.27, .96)), wall_to(ring, (.84, .54))
    belt, foot = floor + 3.75, foot - .06
    for f in (south, lane):
        clear_wall(m, f, floor, eave)
    door = Arch(-1.4, floor - 1.15, 1.35, 3.75, 0, DOOR, .3)
    low = [Arch(s, floor + .75, 1.2, 1.95, 0, GLASS, .22) for s in (-6.4, -3.95, 1.15, 3.7, 6.15)]
    high = [Arch(s, belt + .85, 1.1, 1.8, 0, GLASS, .22) for s in (-6.4, -3.95, 1.15, 3.7, 6.15)]
    out = Arch(-1.4, belt + .08, 1.15, 2.6, 0, DOOR, .25)
    far = Arch(9.6, floor - .1, 1.05, 2.75, 0, DOOR, .25)
    low_e = [Arch(s, floor + .88, w, 1.85, 0, GLASS, .22) for s, w in
             ((-10.5, 1.15), (-8.5, 1.15), (-4.3, 1.05), (-1.8, 1.0), (.75, .95), (2.8, .95), (4.85, .95), (6.8, .95))]
    high_e = [Arch(s, belt + .9, .98, 1.75, 0, GLASS, .22) for s in (-4.6, .55, 2.5, 4.55, 6.5, 8.9)]
    blind = [Arch(s, belt + .85, 1.05, 1.85, 0, LIME, .1) for s in (-10.5, -8.5)]
    out_e = Arch(-2.25, belt + .08, 1.0, 2.6, 0, DOOR, .25)
    for f, rows, ways, doors in ((south, (low, high), door, out), (lane, (low_e, high_e), far, out_e)):
        h = f.length / 2
        cut = floor - .1
        split = [Arch(ways.s, ways.y, ways.w, cut - ways.y, 0, DOOR, ways.deep)] if ways.y < cut - .05 else []
        rest = Arch(ways.s, cut, ways.w, ways.y + ways.h - cut, 0, DOOR, ways.deep)
        wall(m, f, GREY, -h, h, foot, cut, split)
        wall(m, f, LIME, -h, h, cut, belt, [*rows[0], rest], BROWN)
        wall(m, f, LIME, -h, h, belt, eave, [*rows[1], doors, *(blind if f is lane else ())], BROWN)
        for l, r in ((-h, ways.s - ways.w / 2 - .16), (ways.s + ways.w / 2 + .16, h)):
            f.block(m, GREY, l, r, foot, floor, -.03, .07)
        for x in rows[0]:
            plain(m, f, x, floor + .02)
        for x in (*rows[1], *(blind if f is lane else ())):
            plain(m, f, x, belt + .1)
        for x in (ways, doors):
            surround(m, f, Arch(x.s, x.y + .16, x.w, x.h - .16, 0), .16, EDGE)
            f.block(m, BROWN, x.s - x.w / 2, x.s + x.w / 2, x.y + x.h - .78, x.y + x.h - .7, -x.deep, -x.deep + .08)
            f.block(m, GLASS, x.s - x.w / 2 + .1, x.s + x.w / 2 - .1, x.y + x.h - .68, x.y + x.h - .1, -x.deep, -x.deep + .05)
            for u in (-1, 1) if m.full else ():
                c, w = x.s + u * x.w / 4, x.w / 4 - .08
                for y0, y1 in ((.15, .8), (.95, x.h - .9)):
                    f.block(m, BROWN, c - w, c + w, x.y + y0, x.y + y1, -x.deep, -x.deep + .05)
        for s in (-h + .02, h - .62, *((-7.1,) if f is lane else ())):
            for y0, y1 in ((floor + .05, belt - .2), (belt + .15, eave - .75)):
                quoins(m, f, s, s + .6, y0, y1, LIME, .03, .5)
        ground = grade(*f.at(ways.s, .8))
        for k in range(max(1, round((ways.y - ground) / .17))):
            f.block(m, PALE, ways.s - 1, ways.s + 1, ground - .5, ways.y - .02 - .17 * k, .02, .5 + .3 * k)
    line = [south.a, south.b, lane.b]
    course(m, EDGE, line, (belt - .2, belt - .06, .07), (belt - .06, belt + .06, .16))
    course(m, EDGE, line, (eave - .72, eave - .62, .06))
    course(m, EDGE, line, (eave - .4, eave - .24, .14), (eave - .24, eave - .1, .24), (eave - .1, eave, .32))
    at = [tuple(p) for p in ring]                         # the roof: along the square, along the lane, over the north step
    k = at.index(min(at, key=lambda p: math.dist(p, lane.b)))
    d, e, f, g, h = (at[(k + j) % len(at)] for j in range(1, 6))
    yard, inner, north = Frame(g, h), Frame(f, g), Frame(e, f)
    tip = meet(lane, north, 0, 0)
    back = [(e[0] + north.d[1] * 4, e[1] - north.d[0] * 4), (tip[0] - lane.d[0] * 4, tip[1] - lane.d[1] * 4)]
    slopes(m, 'roof_tin__878b8c', 'roof_tin__9a9fa0', [([h, south.a, south.b, meet(lane, yard, 0, 0)], .4),
                                                       ([south.b, tip, f, meet(inner, south, 0, 0)], .4),
                                                       ([lane.b, d, *back], .3)], eave, .46)
    iron_balcony(m, south, -3.9, .1, belt + .06)
    iron_balcony(m, lane, -3.15, .95, belt + .06)
    for f, spots in ((south, (-south.length / 2 + .2, south.length / 2 - .2)), (lane, (-.55, lane.length / 2 - .2))):
        for s in spots:
            pipe(m, f, s, grade(*f.at(s, .3)), eave, BLUE, reach=.4)


def basket(m, f, h):
    """A bowed grille of crossed bars with a crest of curls."""
    if not m.full:
        return
    a, b, y0, y1, o = h.s - h.w / 2 - .03, h.s + h.w / 2 + .03, h.y + .02, h.y + h.h + .05, .16
    for p, q in (((a, y0), (b, y0)), ((a, y1), (b, y1)), ((a, y0), (a, y1)), ((b, y0), (b, y1))):
        m.beam(IRON, f.p(*p, o), f.p(*q, o), .03)
    for s, y in ((a, y0), (b, y0), (a, y1), (b, y1)):
        m.beam(IRON, f.p(s, y, 0), f.p(s, y, o), .03)
    step = (b - a) / 5
    rows = (y1 - y0) / step
    for k in range(-math.ceil(rows), 5):
        lo, hi = max(0, k), min(5, k + rows)
        if hi - lo > .3:
            for flip in (0, 1):
                p, q = [(b - s * step if flip else a + s * step, y0 + (s - k) * step) for s in (lo, hi)]
                m.beam(IRON, f.p(*p, o), f.p(*q, o), .02)
    for u in (-.3, 0, .3):
        m.beam(IRON, f.p(h.s + u - .08, y1, o), f.p(h.s + u, y1 + .14 + (.1 if not u else 0), o), .025)
        m.beam(IRON, f.p(h.s + u + .08, y1, o), f.p(h.s + u, y1 + .14 + (.1 if not u else 0), o), .025)


def eared_window(m, f, h, belt):
    """The upper windows: a flat frame with a keystone, a sill and two strips down to the string course."""
    a, b, top = h.s - h.w / 2, h.s + h.w / 2, h.y + h.h
    for l, r, y0, y1, o in ((a - .2, a, h.y, top, .06), (b, b + .2, h.y, top, .06), (a - .2, b + .2, top, top + .2, .06),
                            (h.s - .11, h.s + .11, top + .02, top + .32, .12), (a - .2, a - .03, belt + .1, h.y - .1, .05),
                            (b + .03, b + .2, belt + .1, h.y - .1, .05)):
        f.block(m, TRIM, l, r, y0, y1, -.03, o)
    f.block(m, 'plaster_worn__a9a198', a - .3, b + .3, h.y - .11, h.y - .01, -.03, .15)


def dragon(m, f, s, eave):
    """The copper dragon: a curled tail over the eaves, a long body, open jaws, thin stays to the wall."""
    tail = [(.62, -.02), (.55, .3), (.6, .62), (.74, .88)]
    curl = ((.24, 1.9), (.25, 1.1), (.25, .2), (.22, -.7), (.17, -1.7), (.12, -2.9), (.08, -4.2))
    tail += [(.98 + r * math.cos(a), .82 + r * math.sin(a)) for r, a in curl]
    body = [(.62, -.02), (.8, -.26), (1.05, -.42), (1.4, -.52), (1.75, -.58), (1.95, -.55)]
    jaws = [[(1.95, -.52), (2.2, -.5), (2.42, -.62), (2.5, -.78)], [(1.95, -.6), (2.1, -.78), (2.3, -.92)]]
    ears = [[(1.95, -.5), (1.72, -.3)], [(2.0, -.48), (1.86, -.24)], [(.95, -.32), (.98, -.14)], [(1.3, -.46), (1.36, -.3)]]
    if not m.full:
        for a, b in ((tail[0], tail[3]), (body[0], body[4])):
            m.beam(COPPER, f.p(s, eave + a[1], a[0]), f.p(s, eave + b[1], b[0]), .2)
        return
    sizes = [(tail, .22, .05), (body, .24, .2), *((j, .14, .06) for j in jaws), *((e, .05, .03) for e in ears)]
    for line, first, last in sizes:
        for k, (a, b) in enumerate(zip(line, line[1:])):
            t = first + (last - first) * k / max(1, len(line) - 2)
            over = .02 / math.dist(a, b)
            b = (b[0] + (b[0] - a[0]) * over, b[1] + (b[1] - a[1]) * over)
            m.beam(COPPER, f.p(s, eave + a[1], a[0]), f.p(s, eave + b[1], b[0]), t)
    for (o, y), u, down in (((.75, -.2), .2, -1.0), ((.75, -.2), -.3, -.75),
                         ((1.15, -.45), .28, -1.5), ((1.15, -.45), -.35, -1.35)):
        knee = (s + u * .5, y - .2, o - .15)
        m.beam(COPPER, f.p(s, eave + y, o), f.p(knee[0], eave + knee[1], knee[2]), .08)
        m.beam(IRON, f.p(knee[0], eave + knee[1], knee[2]), f.p(s + u, eave + down, .02), .03)
        f.block(m, COPPER, s + u - .05, s + u + .05, eave + down - .05, eave + down + .05, -.02, .06)


def dormers(m, ring, eave, yard):
    from shapely.geometry import Polygon
    roof = Roof(wings(Polygon(ring))[0], [(0, 0), (1, math.tan(math.radians(46)))], .12)
    side = max(roof.sides, key=lambda e: e[4][0] * yard.n[0] + e[4][1] * yard.n[1] + e[2] * .01)
    spec = {'wall': CREAM, 'roof': TILE}
    for s in (-4.6, -.5, 3.7):
        old_houses.dormer(m, roof, spec, side[0], side[3], side[4], side[2] / 2 + s, eave, Hole, .95, 1.6, .95, .95)
        foot = eave + roof.rise(.95)
        for u in (-1, 1):                                # white boards along the little gable
            m.beam(TRIM, yard.p(s + u * 1.0, foot + 1.5, -.9), yard.p(s, foot + 2.48, -.9), .1, .16)


def back_gable(m, f, foot, belt, eave):
    """The end over the guest house (st 126, 2025): cream, corner strips, a window near the yard; the other is a guess."""
    h = f.length / 2
    wall(m, f, APRICOT, -h, h, foot, belt)
    bays = [Arch(s, belt + .85, 1.05, 1.45, 0, GLASS, .2) for s in (-2.1, 2.1)]
    wall(m, f, CREAM, -h, h, belt, eave, bays, OAK)
    for x in bays:
        eared_window(m, f, x, belt)
    for s in (-h + .5, h - .5):
        f.block(m, TRIM, s - .24, s + .24, belt + .08, eave - .62, -.03, .09)
    course(m, TRIM, [f.a, f.b], (belt - .22, belt - .06, .08), (belt - .06, belt + .06, .18))
    course(m, TRIM, [f.a, f.b], (eave - .58, eave - .4, .07), (eave - .4, eave - .2, .18), (eave - .2, eave - .1, .28))


def dominikanska(m, ring, foot, floor, eave, top, grade):
    yard, street = wall_to(ring, (-.44, .9)), wall_to(ring, (.86, .5))
    belt, foot, h, w = floor + 3.6, foot - .06, street.length / 2, yard.length / 2
    for f in (yard, street):
        clear_wall(m, f, floor, eave)
    door = Arch(3.75, floor - .12, 1.05, 2.4, 0, OAK, .25)
    low = [Arch(s, floor + .85, k, 1.45, 0, GLASS, .2) for s, k in ((-3.7, 1.15), (.05, 1.0))]
    high = [Arch(s, belt + .85, k, 1.45, 0, GLASS, .2) for s, k in ((-3.7, 1.1), (-.1, 1.0), (3.3, .95))]
    bays = (-7.4, -4.65, -.6, 3.4, 7.0)
    low_y = [Arch(s, floor + .85, 1.05, 1.45, 0, GLASS, .2) for s in bays]
    high_y = [Arch(s, belt + .85, 1.05, 1.45, 0, GLASS, .2) for s in bays]
    for f, a, b, more in ((street, low, high, [door]), (yard, low_y, high_y, [])):
        l = f.length / 2
        wall(m, f, RUBBLE, -l, l, foot, floor - .12)
        wall(m, f, APRICOT, -l, l, floor - .12, belt, [*a, *more], OAK)
        wall(m, f, CREAM, -l, l, belt, eave, b, OAK)
        for u, v in ((-l, door.s - .8), (door.s + .8, l)) if more else ((-l, l),):
            f.block(m, RUBBLE, u, v, foot, floor + .02, -.03, .07)
        for x in a:
            surround(m, f, Arch(x.s, x.y + .2, x.w, x.h - .2, 0), .2, TRIM, .06)
            f.block(m, TRIM, x.s - x.w / 2 - .22, x.s + x.w / 2 + .22, x.y + x.h + .18, x.y + x.h + .4, -.03, .1)
            f.block(m, TRIM, x.s - x.w / 2 - .32, x.s + x.w / 2 + .32, x.y + x.h + .4, x.y + x.h + .5, -.03, .2)
            f.block(m, TRIM, x.s - x.w / 2 - .32, x.s + x.w / 2 + .32, x.y - .12, x.y - .01, -.03, .16)
            if f is street:
                basket(m, f, x)
        for x in b:
            eared_window(m, f, x, belt)
    quoins(m, street, -h + .02, -h + .72, floor + .05, belt - .2, TRIM, .06, .42)
    for f, spots in ((street, (-h + .3, -h + .82)), (yard, (-w + .4, -2.1, 1.35, w - .4))):
        for s in spots if f is yard else spots[:1]:
            f.block(m, TRIM, s - .24, s + .24, belt + .08, eave - .62, -.03, .09)
            f.block(m, TRIM, s - .17, s + .17, belt + .4, eave - .9, 0, .13)
            f.block(m, TRIM, s - .33, s + .33, eave - .75, eave - .58, -.03, .17)
    line = [yard.a, yard.b, street.b]
    course(m, TRIM, line, (belt - .22, belt - .06, .08), (belt - .06, belt + .06, .18))
    course(m, TRIM, line, (eave - .58, eave - .4, .07), (eave - .4, eave - .2, .18), (eave - .2, eave - .1, .28))
    course(m, GUTTER, line, (eave - .1, eave + .02, .5))
    surround(m, street, Arch(door.s, door.y + .16, door.w, door.h - .16, 0), .18, TRIM, .06)
    y, l, r = floor + 2.95, door.s - 1.15, min(h - .1, door.s + 1.15)
    street.block(m, GUTTER, l, r, y, y + .06, .02, .95)
    street.shape(m, GUTTER, [(l, y + .05), (r, y + .05), (r - .35, y + .28), (l + .35, y + .28)], .5, .45)
    for s in (l + .06, r - .06) if m.full else ():       # lattice brackets of the canopy
        for a, b in (((y - 1.1, .04), (y, .04)), ((y - 1.1, .04), (y - .1, .85)), ((y - .75, .04), (y, .62)),
                     ((y - .4, .04), (y, .32)), ((y - .55, .48), (y, .1)), ((y - .25, .72), (y, .4))):
            m.beam(IRON, street.p(s, *a), street.p(s, *b), .03)
    street.block(m, PALE, door.s - .8, door.s + .8, foot, door.y - .02, .02, .7)
    pipe(m, yard, w - 1.0, grade(*yard.at(w - 1, .3)), eave, GUTTER, reach=.45)
    pipe(m, street, h - .25, grade(*street.at(h - .25, .3)), eave, GUTTER, reach=.45)
    back_gable(m, Frame((-136.5, 241.98), (-140.69, 250.91)), foot, belt, eave)
    dormers(m, ring, eave, yard)
    dragon(m, street, -h + 1.4, eave)
