"""Colours, levels and openings of the Armenian trade house. Heights are metres over its threshold."""
from sight_kit import Hole

OCHRE, CREAM = 'plaster_worn__e2c88c', 'plaster_worn__eee1bf'
WHITE, PALE, QUOIN = 'plaster_worn__dfddd4', 'plaster_worn__d2ccbc', 'stone_plinth__a9a18e'
RUBBLE, PLINTH = 'stone_rubble__a9a08a', 'stone_plinth__5c5a55'
TILE, DARK_TILE = 'roof_clay_tile__9a7462', 'roof_clay_tile__7c5a4a'
DARK_WOOD, PLANKS, IRON = 'wood_raw__4a3a2e', 'wood_planks__6e6457', 'metal_painted__2b2b2c'
GLASS, FLOOR = 'glass__2a333c', 'floor_cobble_setts__8a857a'

BELT, CORNICE, EAVE, BREAK, RIDGE = 4.08, 7.45, 7.9, 10.2, 13.6
GATE, SOUTH_GATE = (2.55, 2.52), (2.95, 2.4)                   # middle, from the western corner, and width
PASSAGE = (1.15, 4.3)                                          # its sides, from the western corner


def wall(m, f, mat, s0, s1, y0, y1, o, holes):
    """Part of a front; the openings are given from the middle of the whole front."""
    for h in holes:
        h.s -= (s0 + s1) / 2
    m.panel(mat, f.at(s0, o), f.at(s1, o), y0, y1, holes, edge=WHITE)


def lattice(m, f, s, y, w, h, o, mat=IRON, step=.3, slope=1.35, bar=.018, top=None):
    """Crossed bars over an opening; `top(s)`: height of a curved opening there."""
    ceiling = top or (lambda q: y + h)
    for sign in (-1, 1):
        n = int((w + h / slope) / step) + 1
        for k in range(1, n + 1):
            start = -sign * (w / 2) + sign * (k * step - h / slope)            # foot of the bar at the sill
            run = [(start + sign * t * h / slope, y + t * h) for t in (i / 24 for i in range(25))]
            run = [(q, v) for q, v in run if abs(q) <= w / 2 and v <= ceiling(s + q) + 1e-6]
            if len(run) > 2:
                (q0, v0), (q1, v1) = run[0], run[-1]
                m.beam(mat, f.p(s + q0, v0, o + sign * .008), f.p(s + q1, v1, o + sign * .008), bar)


def surround(m, f, s, y, w, h, o, mat, wide=.17, proud=.05, sides=True):
    """A flat frame round an opening."""
    a, b = s - w / 2, s + w / 2
    f.block(m, mat, a - wide, b + wide, y - wide, y, o - .1, o + proud)
    f.block(m, mat, a - wide, b + wide, y + h, y + h + wide, o - .1, o + proud)
    for s0, s1 in ((a - wide, a), (b, b + wide)):
        f.block(m, mat, s0, s1, y, y + h, o - .1, o + proud)


def facade_window(m, f, s, y, w, h, o, frame, flat=False):
    """A window with wooden bars behind an iron lattice. Returns its opening; `flat`: the pane lies on the wall."""
    deep = -.03 if flat else .24
    if m.full:
        surround(m, f, s, y, w, h, o, frame, .17 if frame == WHITE else .12)
        back = o - deep
        for q in (-w / 2 + .04, 0, w / 2 - .04):
            f.block(m, DARK_WOOD, s + q - .035, s + q + .035, y, y + h, back - .05, back + .05)
        for v, t in ((.04, .04), (h * .68, .04), (h * .34, .018), (h - .04, .04)):
            f.block(m, DARK_WOOD, s - w / 2, s + w / 2, y + v - t, y + v + t, back - .05, back + .04)
        lattice(m, f, s, y, w, h, o + (.05 if flat else -.03))
        if flat:
            f.wall(m, GLASS, s - w / 2, s + w / 2, y, y + h, o + .02)
    elif frame == WHITE:
        f.wall(m, frame, s - w / 2 - .17, s + w / 2 + .17, y - .17, y + h + .17, o + .02)
        if flat:
            f.wall(m, GLASS, s - w / 2, s + w / 2, y, y + h, o + .05)
    return Hole(s, y, w, h, back=GLASS, deep=deep)


def shutters(m, f, s, y, w, h, o):
    """Two old plank leaves on long iron hinges."""
    if m.full:
        surround(m, f, s, y, w, h, o, WHITE)
        for side in (-1, 1):
            c = s + side * w / 4
            f.block(m, PLANKS, c - w / 4 + .012, c + w / 4 - .012, y + .02, y + h - .02, o - .07, o - .015)
            for v in (.2, h - .3):
                edge = s + side * w / 2
                f.block(m, IRON, min(edge, edge - side * .22), max(edge, edge - side * .22), y + v, y + v + .04, o - .03, o + .01)
                f.block(m, IRON, min(edge - side * .19, edge - side * .22), max(edge - side * .19, edge - side * .22),
                        y + (v - .12 if v < 1 else v), y + (v if v < 1 else v + .16), o - .03, o + .008)
    else:
        f.wall(m, WHITE, s - w / 2 - .17, s + w / 2 + .17, y - .17, y + h + .17, o + .02)
    return Hole(s, y, w, h, back=IRON if m.full else PLANKS, deep=.1)


def quoins(m, f, s, sign, y0, y1, o):
    """Bare ashlar that shows at a corner; `sign` is the way into the wall."""
    y, k = y0, 0
    while y < y1 - .4:
        if k % 3 != 1:
            a, b = sorted((s, s + sign * (.7 if k % 2 else .35)))
            f.block(m, QUOIN, a, b, y, y + .3, o - .2, o + .012)
        y, k = y + .42, k + 1
