"""The cells and the refectory of the Dominican monastery (see dominican.py).

Heights are metres above the pavement of Dominikanska Street.
"""
import math

from dominican_kit import BRICK, GLASS, GREY, PALE, RUBBLE, SHADE, STONE, arc, cartouche, cornice, disc, leaf, row, wall, y
from old_roofs import Roof
from sight_kit import DOWN, Frame, outline

TILE, WING, RED_BRICK, DARK_WOOD = 'roof_metal_tile__8a3f3a', 'plaster_worn__c6c4bd', 'brick_old__a4604c', 'wood_raw__5b4838'
PLASTER = 'plaster_worn__b0a99d'
CELLS, REFECTORY, EAVE = 193652269, 193652301, 8.3
COURT, CORNER = (-122.81, 280.67), (-111.46, 259.01)        # ends of the street wall of the cells on the map


def street(s, behind=0.0):
    """A point `s` metres from the court along the street front of the cells and so far behind it."""
    n = math.dist(COURT, CORNER)
    d = ((CORNER[0] - COURT[0]) / n, (CORNER[1] - COURT[1]) / n)
    return COURT[0] + d[0] * s - d[1] * behind, COURT[1] + d[1] * s + d[0] * behind


def pieces(points, gap):
    """A convex (x, z) polygon without its overhang between two places of a wall. `gap`: (frame, from, to)."""
    if not gap:
        return [points]
    f, s0, s1 = gap
    mid = f.at(0)
    along = lambda p: (p[0] - mid[0]) * f.d[0] + (p[1] - mid[1]) * f.d[1]
    behind = lambda p: -(p[0] - mid[0]) * f.n[0] - (p[1] - mid[1]) * f.n[1]
    middle = Roof.cut(Roof.cut(points, lambda p: along(p) - s0), lambda p: s1 - along(p))
    out = [Roof.cut(points, lambda p: s0 - along(p)), Roof.cut(points, lambda p: along(p) - s1), Roof.cut(middle, behind)]
    return [part for part in out if len(part) > 2]


def tiled(m, ring, eave, pitch=.75, over=.45, gables=(), gap=None):
    """A hipped roof with a soffit; `gables` are numbers of the walls of the ring that carry none."""
    roof = Roof(ring, [(0, 0), (1, pitch)], over, gables)
    for i, face in roof.faces():
        n = roof.sides[i][4]
        for part in pieces([(x, z) for x, _, z in face], gap):
            m.face(TILE, [(p[0], eave + roof.rise(roof.inset(i, p)), p[1]) for p in part], (n[0] * .5, 1, n[1] * .5))
    for part in pieces(roof.outline(), gap):
        m.lid(DARK_WOOD, part, eave - over * pitch, DOWN)


def dormer(m, f, s, o, foot, slope):
    """A brick dormer under a bent red cap (photographs 02, 03)."""
    w, top = .62, foot + 1.35
    if not m.full:
        f.block(m, RED_BRICK, s - w, s + w, foot - .4, top + .2, o - 1.4, o)
        return
    f.block(m, RED_BRICK, s - w, s + w, foot - .4, top, o - 2.0, o)
    cap = [(s + (w + .14) * math.cos(math.pi * k / 6), top + .38 * math.sin(math.pi * k / 6)) for k in range(7)]
    f.shape(m, RED_BRICK, [(s + (x - s) * .82, top - .05 + (h - top) * .8) for x, h in cap], o - .04, 1.8)
    outer = [(s - w - .3, top - .08), (s - w - .3, top + .04)] + [(x, h + .1) for x, h in cap[::-1]] + [
        (s + w + .3, top + .04), (s + w + .3, top - .08)] + cap
    f.shape(m, TILE, outer, o + .16, 2.2)
    f.wall(m, PALE, s - .36, s + .36, foot + .1, foot + 1.2, o + .02)
    f.wall(m, GLASS, s - .28, s + .28, foot + .18, foot + 1.12, o + .04)
    if m.full:
        f.block(m, PALE, s - .025, s + .025, foot + .18, foot + 1.12, o + .02, o + .07)


def street_wing(m, grade, f, low):
    """The white wall on the street: small barred windows, a doorway between paired pilasters under a pediment
    with a cartouche (photographs 03, 04, 05, 11). `f` runs from the tower to the district court."""
    half, eave = f.length / 2, y(EAVE)
    at = lambda s: half - s                               # `s` is metres from the court
    door = at(5.25)
    upper = [(at(s), y(5.5), .85, 1.55, 0, 'bars') for s in (1.7, 5.25, 8.65, 11.6, 14.3, 16.85, 19.5)]
    lower = [(at(s), y(1.2), .9, 2.1, .45, 'bars') for s in (1.65, 8.65, 11.25, 16.7, 19.5)]
    entry = [(door, y(.35), 1.05, 2.25, 0, 'door'), (door, y(2.9), .7, 1.05, .35, 'sash')]
    wall(m, WING, f, low, eave, upper + lower + entry, deep=.2)
    for s, *_ in lower if m.full else ():                 # drip mouldings
        f.block(m, WING, s - .65, s + .65, y(3.56), y(3.67), -.05, .13)
    for s0, s1 in ((-half, door - 3.0), (door + 3.0, half)):
        cornice(m, f, eave, WING, s0, s1)
    f.block(m, GREY, -half + .03, half - .03, low, y(.3), -.05, .05)
    f.block(m, GREY, door - 1.2, door + 1.2, low, y(.17), 0, 1.0)
    f.block(m, GREY, door - .9, door + .9, low, y(.33), 0, .6)
    f.block(m, PALE, door - .75, door + .75, y(2.62), y(2.82), -.05, .13)
    hood(m, f, door)
    for e in (-1, 1):
        for s, w, o in ((2.2, .42, .3), (2.72, .3, .16)):
            c = door + e * s
            f.block(m, WING, c - w, c + w, low, y(1.25), -.05, o + .12)
            f.block(m, WING, c - w + .08, c + w - .08, y(1.25), y(7.6), -.05, o)
            f.block(m, PALE, c - w - .04, c + w + .04, y(7.6), y(7.85), -.05, o + .16)
            f.block(m, WING, c - w + .04, c + w - .04, y(7.84), y(8.45), -.05, o + .11)
            f.block(m, PALE, c - w - .1, c + w + .1, y(8.45), y(8.75), -.05, o + .24)
        if m.full:
            c = door + e * 2.2                            # one carving from the capital down: scrolls and a shield
            cartouche(m, f, c, y(6.92), .44, .29)
            f.block(m, PALE, c - .36, c + .36, y(7.42), y(7.62), .28, .42)
            for k in (-1, 1):
                f.shape(m, STONE, disc(c + k * .32, y(7.42), .17, 10), .5, .22)
                f.shape(m, SHADE, disc(c + k * .32, y(7.42), .07, 6), .52, .04)
    pediment(m, f, door, eave)
    gutters(m, f, low, eave, (at(.75), at(9.9), at(20.2)), ((-half, door - 3.05), (door + 3.05, half)))
    m.deck(.9, (*f.at(door, 0), y(.33)), (*f.at(door, .55), y(.33)), (*f.at(door, 1.4), min(y(.2), grade(*f.at(door, 1.4)))))
    for s, o, w, top in ((4.3, -1.2, .33, 11.9), (7.2, -2.0, .42, 13.4)):     # two stone chimneys by the pediment
        c = f.at(at(s), o)
        m.box(GREY, c, f.d, w, w, y(9.4), y(top - .1))
        m.box(GREY, c, f.d, w + .09, w + .09, y(top - .3), y(top - .13), bottom=True)
        m.box('stone_plinth__7d776c', c, f.d, w + .16, w + .16, y(top - .13), y(top), bottom=True)
    for k in range(5):
        dormer(m, f, at(10.7 + 2.25 * k), -.75, y(8.75), .75)


def hood(m, f, c):
    """A bent hood with a small carving over the fanlight, above it a plain field in a frame (photo 03)."""
    curve = [(-.88, 4.14), (-.56, 4.14), (-.42, 4.3), (-.22, 4.43), (0, 4.48), (.22, 4.43), (.42, 4.3), (.56, 4.14), (.88, 4.14)]
    curve = curve if m.full else curve[::4]
    for rise, thick, o in ((0, .1, .16), (.09, .13, .34)):
        f.shape(m, PALE, [(c + s, y(h + rise)) for s, h in curve] + [(c + s, y(h + rise + thick)) for s, h in curve[::-1]],
                o, o + .05)
    f.block(m, WING, c - .82, c + .82, y(5.1), y(5.22), -.05, .15)
    if not m.full:
        return
    for e in (-1, 1):
        f.block(m, WING, c + e * .72 - .06, c + e * .72 + .06, y(4.36), y(5.1), -.05, .08)
        f.block(m, PALE, c + e * .7 - .1, c + e * .7 + .1, y(3.85), y(4.15), -.05, .13)
    for k in range(5):
        leaf(m, f, STONE, c, y(4.6), math.pi * (k + .5) / 5, .32, .2, .36, .35)


def surround(m, f, s, y0, w, h, arch, side, low, high):
    """A flat stone frame with a level top; the opening in it may be arched. `side`, `low`, `high`: its widths."""
    if not m.full:
        return
    a, b, spring = w / 2, w / 2 + side, y0 + h - arch
    head = arc(s, spring, a, arch, 6) if arch else [(s + a, spring), (s - a, spring)]
    f.shape(m, PALE, [(s + a, y0), (s + b, y0), (s + b, y0 + h + high), (s - b, y0 + h + high), (s - b, y0), (s - a, y0)] +
            head[::-1], .06, .06)
    f.block(m, PALE, s - b, s + b, y0 - low, y0, 0, .06)


def pediment(m, f, c, eave):
    """The gable over the doorway on an entablature of its own; its carving is only a plain shield in leaves."""
    w, foot, peak = 2.95, y(8.75), y(11.4)
    f.block(m, WING, c - 2.8, c + 2.8, y(7.5), y(8.46), -.3, .24)
    f.block(m, PALE, c - 1.8, c + 1.8, y(7.62), y(7.82), .2, .34)
    f.block(m, PALE, c - 2.85, c + 2.85, y(8.44), y(8.6), -.3, .36)
    f.block(m, PALE, c - w - .02, c + w + .02, y(8.59), foot - .01, -.3, .5)
    f.shape(m, WING, [(c - w, foot - .02), (c + w, foot - .02), (c, peak)], .24, .8)
    for e in (-1, 1):
        m.beam(TILE, f.p(c + e * (w + .16), foot + .03, -2.5), f.p(c, peak + .17, -2.5), 6.1, .12)
        f.shape(m, PALE, [(c + e * k, h) for k, h in ((w, foot), (w - .5, foot), (0, peak - .48), (0, peak - .02))], .44, .3)
    f.shape(m, SHADE, [(c - 2.3, foot + .02), (c + 2.3, foot + .02), (c, peak - .55)], .262)
    cartouche(m, f, c, y(9.62), .72, .27)
    for e in (-1, 1) if m.full else ():
        for k, (s, h, turn, size) in enumerate(((.5, 8.95, .25, .75), (.85, 8.85, .1, .75), (.75, 9.15, .75, .7),
                                                (1.35, 8.85, .3, .6), (.45, 10.1, 1.2, .5), (1.05, 9.2, .2, .5))):
            leaf(m, f, STONE if k % 2 else PALE, c + e * s, y(h), turn if e > 0 else math.pi - turn, size, .27, .3, .35)


def gutters(m, f, low, eave, places, eaves):
    for s0, s1 in eaves if m.full else ():
        m.beam('metal_painted__6b2f2c', f.p(s0, eave - .36, .5), f.p(s1, eave - .36, .5), .13)
    for s in places if m.full else ():
        m.beam('metal_painted__3b2a2a', f.p(s, low + .5, .12), f.p(s, eave - 1.0, .12), .11)
        m.beam('metal_painted__3b2a2a', f.p(s, eave - 1.0, .12), f.p(s + .3, eave - .3, .5), .11)


def plain_wall(m, a, b, low, eave, solid=True, mat=WING):
    """A side no photograph shows: two rows of the same small windows (guess)."""
    f = Frame(a, b)
    if f.length > 5:
        places = row(f.length, 3.4, 2.0)
        wins = [(s, y(5.4), .95, 1.55, 0, 'sash') for s in places] + [(s, y(1.7), .95, 1.8, .45, 'sash') for s in places]
    else:
        wins = [(0, y(5.4), .95, 1.55, 0, 'sash')]
    wall(m, mat, f, low, eave, wins, deep=.25)
    cornice(m, f, eave, mat)
    if solid:
        m.solid(a, b, .4, low, eave)


def cells(m, grade, joint):
    """Three wings round the closed yard. `joint`: metres from the court to the tower."""
    ring = outline(CELLS)
    low, eave = min(grade(*p) for p in ring) - 1.2, y(EAVE)
    p = dict(enumerate(ring))
    front = Frame(street(joint), COURT)
    street_wing(m, grade, front, low)
    m.solid(front.a, front.b, .4, low, eave)
    for a, b in ((12, 13), (13, 14), (14, 0)):            # the court stands against the first two of them
        f = Frame(p[a], p[b])
        if a == 14:
            plain_wall(m, p[a], p[b], low, eave)
        else:
            f.wall(m, WING, -f.length / 2, f.length / 2, low, eave)
    for a, b in ((0, 1), (1, 2), (2, 3)):
        plain_wall(m, p[a], p[b], low, eave)
    for a, b in ((5, 6), (6, 7), (7, 8)):
        plain_wall(m, p[a], p[b], low, eave, False)
    # roofs run into each other: every wing ends under the slope of the next one
    door = front.length / 2 - 5.25
    tiled(m, [p[12], p[13], street(9.5, 11.2), p[8], street(joint, 7.2), street(joint)], eave, gables=(3, 4),
          gap=(front, door - 3.0, door + 3.0))
    tiled(m, [p[13], p[0], (-62.7, 301.5), p[7]], eave)
    tiled(m, [p[4], p[3], p[2], (-77.5, 300.0), (-91.45, 292.24), p[5]], eave)
    tiled(m, [p[2], p[1], (-64.6, 306.3), (-77.3, 301.3)], eave)


def refectory(m, grade):
    """Two storeys of bare rubble, a hipped red roof with eyebrow dormers and a brick chimney (photographs 10, 15)."""
    ring = outline(REFECTORY)
    low, eave = min(grade(*p) for p in ring) - 1.2, y(8.1)
    west, north, east = Frame(ring[5], ring[0]), Frame(ring[4], ring[5]), Frame(ring[3], ring[4])
    upper = lambda places: [(s, y(5.2), .95, 1.75, 0, 'panes') for s in places]
    wall(m, RUBBLE, west, low, eave, upper((-3.9, .2, 3.6)) + [(.2, y(1.3), 1.0, 1.9, .3, 'cage')], trim=None, deep=.3)
    wall(m, RUBBLE, north, low, eave, upper((-2.6, .3, 3.2)) + [(.3, y(1.6), .95, 1.6, .3, 'cage')], trim=None, deep=.3)
    for f, places, ground in ((west, (-3.9, .2, 3.6), (.2, 1.3, 1.0, 1.9)), (north, (-2.6, .3, 3.2), (.3, 1.6, .95, 1.6))):
        s, foot, w, h = ground
        surround(m, f, s, y(foot), w, h, .3, .25, .25, .25)
        for s in places:
            surround(m, f, s, y(5.2), .95, 1.75, 0, .27, .27, .24)
    east.wall(m, RUBBLE, -east.length / 2, east.length / 2, low, eave)
    for f in (west, north, east):
        cornice(m, f, eave, PLASTER)
        m.solid(f.a, f.b, .4, low, eave)
        if m.full:                                       # old plaster under the cornice
            f.block(m, PLASTER, -f.length / 2, f.length / 2, y(7.15), y(7.4), -.05, .025)
    if m.full:
        old_plaster(m, west, north)
    tiled(m, [ring[5], ring[0], ring[2], ring[4]], eave, .82, gables=(1,))
    for f, s in ((north, .4), (west, -1.2)):
        eyebrow(m, f, s, eave)
    chimney(m, east, -1.9, -3.8)


def chimney(m, f, s, o):
    """A narrow brick stack under a tin cap; lower stacks lean on its side like steps (photo 10)."""
    m.box(RED_BRICK, f.at(s, o), f.d, .27, .27, y(9.6), y(12.5))
    m.box(TILE, f.at(s, o), f.d, .36, .36, y(12.5), y(12.58), bottom=True)
    m.box(TILE, f.at(s, o), f.d, .18, .18, y(12.58), y(12.8))
    for k, top in ((1, 11.75), (2, 11.1)) if m.full else ((1, 11.75),):
        a, b = s + .26 + .34 * (k - 1), s + .26 + .34 * k
        f.block(m, RED_BRICK, a, b, y(9.4), y(top), o - .24, o + .24)
        m.beam(TILE, f.p(b + .08, y(top + .02), o), f.p(a, y(top + .24), o), .56, .07)


def old_plaster(m, west, north):
    """Smooth grey plaster left on the rubble and brick laid round the windows (photographs 10, 15)."""
    end, far = -west.length / 2 + .06, north.length / 2 - .06
    for f, mat, points in (
            (west, PLASTER, ((end, 1.9), (-6.0, 2.2), (-5.7, 3.4), (-4.7, 4.2), (-4.42, 4.9), (-4.42, 7.15), (end, 7.15))),
            (west, PLASTER, ((-3.38, 4.9), (-2.7, 4.5), (-2.2, 4.9), (-2.35, 5.9), (-1.9, 6.5), (-1.2, 7.15), (-3.38, 7.15))),
            (west, PLASTER, ((1.2, 6.8), (1.9, 6.5), (2.4, 6.75), (2.5, 7.15), (1.0, 7.15))),
            (west, BRICK, ((-.85, 5.1), (-.5, 5.0), (-.5, 6.8), (-.75, 6.7), (-.7, 5.9), (-.95, 5.7))),
            (west, BRICK, ((.9, 5.0), (1.2, 5.2), (1.08, 5.9), (1.24, 6.4), (.9, 6.6))),
            (west, BRICK, ((2.7, 5.0), (2.94, 5.0), (2.94, 6.9), (2.6, 6.7), (2.75, 6.0))),
            (west, BRICK, ((4.26, 5.1), (4.5, 5.3), (4.45, 6.1), (4.7, 6.6), (4.26, 6.8))),
            (west, BRICK, ((3.0, 4.75), (4.0, 4.7), (4.3, 5.0), (3.0, 5.0))),
            (north, PLASTER, ((3.9, 4.6), (far, 3.2), (far, 7.15), (3.9, 7.15))),
            (north, PLASTER, ((.95, 4.9), (2.55, 4.4), (2.55, 7.15), (.95, 7.15))),
            (north, BRICK, ((-2.0, 5.1), (-1.6, 5.4), (-1.75, 6.5), (-2.0, 6.8)))):
        f.shape(m, mat, [(s, y(h)) for s, h in points], .025)


def eyebrow(m, f, s, eave):
    """A half-round dormer window under a bent sheet of the roof."""
    n, o, foot = 8 if m.full else 4, -1.2, eave + .8
    bow = [(s + 1.0 * math.cos(math.pi * k / n), foot + .95 * math.sin(math.pi * k / n)) for k in range(n + 1)]
    f.shape(m, TILE, bow, o, 1.6)
    f.shape(m, GLASS, [(s + (a - s) * .72, foot + .1 + (h - foot) * .72) for a, h in bow], o + .03)
    if m.full:
        f.block(m, PALE, s - .03, s + .03, foot + .1, foot + .78, o + .02, o + .07)
