"""The balconies of Ohiienka street 59: no two neighbours alike, on rough concrete slabs.

A style is (parapet, its paint, glazing, its paint, roof). From the photographs: plastic with white panels, ribbed
sheet metal, a dark red lattice under old small panes, green and brown boards, a lean-to of blue tin, open iron
railings with plain bars or an ornamental grille, a grille kept in front of new plastic under a small gable.
"""
from dataclasses import dataclass

from lesi_38_parts import Wall
from lesi_52_parts import quad, slat
from ohiienka_59_parts import GLASS, IRON, OAK, PLASTIC
from sight_kit import DOWN, UP, shade

CONCRETE, THICK, RAIL = 'stone_plinth__8a857b', .16, 1.0
WHITE, PANEL, RIBBED = 'plain__d9dcdc', 'plain__c9cdcf', 'plain__8f999e'


@dataclass(frozen=True)
class Style:
    """`parapet`: panel, ribs, lattice, boards, bars, grille; `glass`: '' (open), pvc, wide, small, film."""
    parapet: str
    paint: str
    glass: str = ''
    frame: str = PLASTIC
    roof: str = ''


STYLES = {
    'white': Style('panel', WHITE, 'pvc'),
    'flat': Style('plain', PANEL, 'pvc'),
    'ribbed': Style('ribs', PANEL, 'wide'),
    'metal': Style('ribs', RIBBED, 'film', 'plain__c5cccd'),
    'lattice': Style('lattice', 'metal_painted__7b3a34', 'small', 'plain__cdd3d2'),
    'green': Style('boards', 'wood_planks__35503f', 'pvc'),
    'brown': Style('boards', OAK, 'pvc'),
    'dark red': Style('boards', 'wood_planks__5b2c2b', 'film', 'plain__c3ccd0'),
    'siding': Style('siding', WHITE, 'pvc'),
    'lean-to': Style('boards', 'plain__a9b7bd', 'film', 'plain__94a6ae', 'lean'),
    'top white': Style('plain', PANEL, 'wide', roof='lean'),
    'gable': Style('grille', IRON, 'pvc', roof='gable'),
    'old green': Style('plain', 'brick_old__97938a', 'small', 'wood_planks__4d5c50'),
    'iron': Style('bars', IRON),
    'grille': Style('grille', IRON),
    'red iron': Style('grille', 'metal_painted__7a332c'),
    'sheet': Style('ribs', PANEL),
    'brown iron': Style('bars', 'metal_painted__4a3428'),
    'solid': Style('plain', 'plaster_worn__8b887f'),
}


def bar(m, mat, a, b, w=.022):
    """A thin bar of four sides, open at its ends (they stand in the rails)."""
    m.beam(mat, a, b, w)
    del m.groups[mat][-4:]


def three_sides(f, a, b, o0, o1):
    """The left, front and right side as walls of their own."""
    ring = [f.at(a, o0), f.at(a, o1), f.at(b, o1), f.at(b, o0)]
    return [Wall(p, q, f.y) for p, q in zip(ring, ring[1:])]


def balcony(m, f, a, b, floor, o0, o1, name):
    """One balcony between `a` and `b` along the wall, from the wall at `o0` out to `o1`."""
    style = STYLES[name]
    f.block(m, CONCRETE, a - .04, b + .04, floor - THICK, floor, o0 - .03, o1 + .06)
    sides = three_sides(f, a, b, o0, o1)
    sill, top = floor + RAIL + .02, floor + 3.0 - THICK     # the frames stand in the cap of the parapet
    if style.roof:
        top = floor + 2.55
    if style.parapet in ('bars', 'grille'):
        rails(m, sides, floor, style)
    else:
        parapet(m, f, sides, a, b, floor, o0, o1, style)
    if style.glass:
        keep = .07 if style.parapet in ('bars', 'grille') else .04
        glazing(m, f, a + keep, b - keep, floor if keep > .05 else sill, top, o0, o1 - keep, style, sill)
    if style.roof:
        roof(m, f, a, b, top, o0, o1, style.roof)


def parapet(m, f, sides, a, b, floor, o0, o1, style):
    """A closed parapet and what covers it."""
    low, high, mat = floor - .1, floor + RAIL, style.paint
    ground = shade(mat, .86) if style.parapet in ('ribs', 'boards', 'lattice') else mat
    if style.glass:
        f.block(m, ground, a, b, low, high, o0 - .02, o1)
    else:                                                   # an open balcony: three thin walls round its floor
        f.block(m, ground, a, b, low, high, o1 - .07, o1)
        for s in (a, b - .07):
            f.block(m, ground, s, s + .07, low, high, o0 - .02, o1 - .07)
    if not m.full:
        return
    for e in sides:
        long = e.length
        if style.parapet == 'ribs':
            count = round(long / .24)
            for k in range(count):
                slat(m, e, mat, long * k / count + .02, long * k / count + .1, low, high, 0, .022)
        elif style.parapet == 'boards':
            count = round(long / .24)
            for k in range(count):
                u, v = (long * q / count for q in (k, k + 1))
                quad(m, e, shade(mat, .95 if k % 2 else 1.08), u + .012, v - .012, low, high, .012)
        elif style.parapet == 'lattice':
            for k in range(9):
                slat(m, e, shade(mat, 1.15), 0, long, low + .02 + .12 * k, low + .08 + .12 * k, 0, .025)
        elif style.parapet == 'siding':
            for k in range(1, 8):
                quad(m, e, shade(mat, .8), 0, long, low + .137 * k, low + .137 * k + .014, .006)
        elif style.parapet == 'panel':
            count = max(2, round(long / .62))
            for k in range(1, count):
                quad(m, e, shade(mat, .72), long * k / count - .008, long * k / count + .008, low, high, .006)
    f.block(m, shade(mat, 1.05), a - .03, b + .03, high, high + .04, o0 - .02 if style.glass else o1 - .1, o1 + .03)


def rails(m, sides, floor, style):
    """An open iron railing: plain bars, or a grille with rhombs between two rails."""
    for k, e in enumerate(sides):
        long, mat, p = e.length, style.paint, e.p
        for y in (.08, .82, RAIL) if m.full else (RAIL,):
            (m.beam if y == RAIL else lambda *q: bar(m, *q))(mat, p(0, floor + y, -.03), p(long, floor + y, -.03),
                                                             .045 if y == RAIL else .03)
        if not m.full:
            quad(m, e, shade(mat, 1.1), 0, long, floor + .1, floor + RAIL, -.03)
            continue
        step = .19 if style.parapet == 'bars' else .5
        count = max(2, round(long / step))
        for j in range(count + (k == 1)):
            s = long * j / count
            bar(m, mat, p(s, floor, -.03), p(s, floor + RAIL, -.03))
            if style.parapet == 'grille' and j < count:
                t, y = s + long / count / 2, floor + .45    # four bars make a rhomb that touches its neighbours
                rhomb = [(t, y - .32), (s + long / count, y), (t, y + .32), (s, y)]
                for u, v in zip(rhomb, rhomb[1:] + rhomb[:1]):
                    bar(m, mat, p(*u, -.03), p(*v, -.03), .02)


def glazing(m, f, a, b, low, top, o0, o1, style, sill):
    """Glass in frames on three sides. pvc: narrow leaves under lights; wide: large panes; small: two rows and a
    crossbar of old wood; film: panes pasted over from inside."""
    glass = 'glass__a3afb3' if style.glass == 'film' else GLASS[1]
    f.block(m, glass, a, b, low, top, o0 - .02, o1)
    sides, w = three_sides(f, a, b, o0, o1), .035
    levels = {'pvc': (sill, sill + (top - sill) * .72), 'wide': (sill,), 'small': (sill, sill + .62, sill + 1.2),
              'film': (sill, sill + .95)}[style.glass]
    step = {'pvc': .8, 'wide': .9, 'small': .5, 'film': .62}[style.glass]
    if not m.full:
        for y in (sill + .03, top - .04):
            quad(m, sides[1], style.frame, 0, sides[1].length, y - .04, y + .05, .03)
        return
    for e in sides:
        long, count = e.length, max(1, round(e.length / step))
        for y in levels:
            slat(m, e, style.frame, 0, long, y, y + .07, 0, .035)
        slat(m, e, style.frame, 0, long, top - .08, top, 0, .035)
        for k in range(count + 1):
            u = min(max(long * k / count, w), long - w)
            slat(m, e, style.frame, u - w, u + w, sill, top, 0, .042)
        if style.glass == 'pvc':
            u = long * (count // 2) / count
            quad(m, e, 'plain__aeb4b4', u + .06, u + min(.4, long / count - .06), sill + .1, levels[1] - .02, .01)


def roof(m, f, a, b, top, o0, o1, kind):
    """A sheet of tin over the topmost balcony: leaning, or a small gable."""
    tin, u, v, near = 'roof_tin__77858c', a - .1, b + .1, o1 + .18
    if kind == 'lean':
        rise = top + .42
        ring = [f.p(u, top + .03, near), f.p(v, top + .03, near), f.p(v, rise, o0 - .02), f.p(u, rise, o0 - .02)]
        m.face(tin, ring, UP)
        m.face(shade(tin, .7), [(x, y - .035, z) for x, y, z in ring], DOWN)
        quad(m, f, shade(tin, .85), u, v, top - .01, top + .03, near)
        for s, k in ((a + .04, -1), (b - .04, 1)):
            m.face(PLASTIC, [f.p(s, top, o1 - .04), f.p(s, rise - .03, o0), f.p(s, top, o0)],
                   (f.f.d[0] * k, 0, f.f.d[1] * k))
        return
    c, brown = (a + b) / 2, 'roof_tin__5b4038'
    for s, k in ((u, -1), (v, 1)):
        ring = [f.p(s, top, near), f.p(c, top + .62, near), f.p(c, top + .62, o0 - .02), f.p(s, top, o0 - .02)]
        m.face(brown, ring, UP)
        m.face(shade(brown, .7), [(x, y - .04, z) for x, y, z in ring], DOWN)
        edge = [f.p(s, top, near), f.p(c, top + .62, near), f.p(c, top + .58, near), f.p(s, top - .04, near)]
        m.face(shade(brown, .85), edge, f.f.out)
    m.face('wood_planks__7d6a58', [f.p(a, top, o1 - .06), f.p(b, top, o1 - .06), f.p(c, top + .55, o1 - .06)], f.f.out)
