"""One length of wall of the school from the plinth to the gutter, and the walls of the street front in their order.

The front is 39.04 m long on the map. In the photograph, counted from its northern corner: a wing with three axes up
to 9.57 m, a middle that stands half a metre forward up to 30.9 m, a wing with three axes too. The middle has a bay of
one axis between pairs of pilasters on either side and three axes between them, the door under the middle one.

The southern wing: photograph s8/01 (8 March 2018), frontal; from the north (s8/02, s8/04) the middle hides its first
axis. Cameras fitted to s8/01 and s8/02 together make that wing 9.0 m long, its axes 1.2, 3.6 and 6.0 m from the
middle, its corner pilasters as wide as here. The wing is 8.14 m here, so the distances of its axes are a tenth
shorter; the windows keep their size. White plastic windows in its upper storey, old ones below.
"""
from sight_kit import Hole, shade

from shevchenka_24_kit import (BAND, BASE, BROKEN, CORNICE, FILLET, FRONT, GUTTER, HEAD, IRON, LEDGE, LOW_HALF,
                               PLASTIC, RISE, STONE, STRING, TIN, TOP, Wall, dentils, gaps, joints, lower_window,
                               pier, pilaster, pipe, sash, upper_window)

LONG, NORTH, SOUTH, STEP = 39.04, 9.57, 30.9, .5
MIDDLE = 20.18                                              # the axis of the door
WINGS = (2.77, 5.35, 7.92), (32.0, 34.15, 36.3)
AXES = (12.68, 17.43, MIDDLE, 22.9, 27.62)
PAIRS = ((9.62, 10.3, 10.46, 11.14), (14.42, 15.1, 15.34, 16.02),
         (24.34, 25.02, 25.26, 25.94), (29.22, 29.9, 30.06, 30.74))
CORNERS = ((.08, .66, .98, 1.56), (37.4, 37.98, 38.38, 38.96))
DOOR, SILL = .92, -.31                                      # half its width, its threshold
OAK = 'wood_planks__45281f'


def storeys(m, w, paint, axes, foot, mitre, pairs=(), hood='flat', rich=True, blind=(), plastic=(),
            door=None, cellar=None, teeth=None, new=()):
    """A wall with its windows at `axes`. `foot`: height of its lowest stones; `mitre`: 1 at an outer corner, -1 at an
    inner one; `pairs`: pilasters over ashlar; `blind`: axes that are niches; `cellar`: (axes, sill, head) in the
    plinth; `teeth`: from where to where the cornice has dentils; `new`: axes with white
    plastic windows in the ground storey."""
    end, holes = w.length, []
    for k, c in enumerate(axes):
        if door != c:
            tone = paint._replace(lower=PLASTIC) if c in new else paint
            holes.append(lower_window(m, w, tone, c, k, rich, c in blind))
        holes.append(upper_window(m, w, paint, c, k, hood, rich, PLASTIC if c in plastic else None, c in blind))
    if door is not None:
        holes.append(Hole(door, w.y + SILL, 2 * DOOR, HEAD - SILL, RISE, back=OAK, deep=.3))
    w.plane(m, paint.wall, 0, end, -.4, TOP, 0, holes if m.full else (), edge=paint.trim)
    spans = [(p[0] - .02, p[-1] + .02) for p in pairs]
    for (a, b), row in zip(spans, pairs):
        pier(m, w, paint, max(a, 0), min(b, end))
        for s0, s1 in zip(row[::2], row[1::2]):
            pilaster(m, w, paint, s0, s1)
    joints(m, w, paint, .02, end - .02, [c for c in axes if c != door] + ([door] if door else []), spans)
    base(m, w, paint, axes, spans, foot, mitre, door, cellar, rich)
    run = lambda mat, profile: w.moulding(m, mat, profile, 0, end, mitre)
    for profile in (FILLET, STRING, BAND) if m.full else (STRING, BAND):
        run(paint.trim, profile)
    for a, b in gaps(0, end, spans) if m.full and rich else ():
        w.slab(m, paint.trim, a, b, 5.93, 6.08, .11)
    run(paint.cornice, CORNICE if paint is FRONT else BROKEN)
    if teeth:
        dentils(m, w, paint.cornice, *teeth)


def base(m, w, paint, axes, spans, foot, mitre, door, cellar, rich):
    """The stone plinth, over it a white base with a row of sunk panels: posts under the frames of the windows."""
    holes = []
    for c in cellar[0] if cellar else ():
        low, high = cellar[1:]
        if m.full:
            holes.append(Hole(c, w.y + low, 1.1, high - low, .12, back='glass__39424a', deep=.3))
            sash(m, w, paint.lower, c, .55, low, high, .18, 0, arch=.12)
            w.slab(m, paint.trim, c - .7, c + .7, low - .12, low - .01, .24, .1)
        else:
            w.quad(m, 'glass__39424a', c - .55, c + .55, low, high, .15)
    parts = gaps(0, w.length, [(door - DOOR - .2, door + DOOR + .2)] if door else [])
    for n, (a, b) in enumerate(parts):
        ends = mitre[0] if n == 0 else 0, mitre[1] if n == len(parts) - 1 else 0
        w.plane(m, STONE, a - .12 * ends[0], b + .12 * ends[1], foot, 0, .12,
                [h for h in holes if a < h.s < b], edge=shade(STONE, .85))
        w.moulding(m, paint.trim, BASE, a, b, ends)
        if not m.full:
            w.quad(m, paint.trim, a, b, .5, 1.26, .06)
            continue
        w.moulding(m, paint.trim, LEDGE, a, b, ends)
        marks = [c + k * (LOW_HALF + .1) for c in axes if c != door for k in (-1, 1)] + [s for q in spans for s in q]
        for s in marks if rich else ():
            if a + .1 < s < b - .1:
                w.slab(m, paint.trim, s - .09, s + .09, .54, 1.01, .08)


def entrance(m, w, c):
    """The dark oak door: two leaves with panels, a light over them, a white frame."""
    y0, y1, o = SILL, HEAD, -.3
    if not m.full:
        w.quad(m, FRONT.trim, c - DOOR - .2, c + DOOR + .2, y0, y1 + .17, .02)
        w.quad(m, OAK, c - DOOR, c + DOOR, y0, y1 - .05, .045)
        return
    hole = Hole(c, y0, 2 * DOOR, y1 - y0, RISE)
    for k in (-1, 1):
        w.slab(m, FRONT.trim, *sorted((c + k * DOOR, c + k * (DOOR + .2))), y0, y1 - RISE, .13)
    w.shape(m, FRONT.trim, hole.top()[::-1] + hole.top(.2), .13, .13)
    rail = 2.38
    for a, b, u, v in ((c - DOOR, c - DOOR + .1, y0, 3.28), (c + DOOR - .1, c + DOOR, y0, 3.28),
                       (c - DOOR + .1, c + DOOR - .1, rail - .06, rail + .08), (c - .05, c + .05, y0, rail - .06),
                       (c - .03, c + .03, rail + .08, 3.36)):
        w.slab(m, OAK, a, b, u, v, o + .14, o)
    for k in (-1, 1):
        a, b = sorted((c + k * .12, c + k * (DOOR - .17)))
        for u, v in ((y0 + .2, y0 + .85), (y0 + 1.0, y0 + 1.2), (y0 + 1.35, rail - .2)):
            w.slab(m, shade(OAK, 1.2), a, b, u, v, o + .08, o)
        w.quad(m, 'glass__39424a', a, b, rail + .16, 3.2, o + .03)
    m.beam(IRON, w.p(c + .12, .72, o + .2), w.p(c + .12, 1.0, o + .2), .035)


def front(m, line, y, foot, grade):
    """The five walls of the street front from south to north; `line`(t, o): t metres from the northern corner."""
    turned = lambda a, b, rows: [tuple(sorted(a - t for t in row)) for row in rows]
    south = Wall(line(LONG), line(SOUTH), y)
    left = Wall(line(SOUTH), line(SOUTH, STEP), y)
    middle = Wall(line(SOUTH, STEP), line(NORTH, STEP), y)
    right = Wall(line(NORTH, STEP), line(NORTH), y)
    north = Wall(line(NORTH), line(0), y)
    axes = [LONG - t for t in WINGS[1]]
    storeys(m, south, FRONT, axes, foot, (1, -1), turned(LONG, 0, CORNERS[1:]), plastic=axes)
    for w, mitre in ((left, (-1, 1)), (right, (1, -1))):
        storeys(m, w, FRONT, (), foot, mitre)
    axes = [SOUTH - t for t in AXES]
    storeys(m, middle, FRONT, axes, foot, (1, 1), turned(SOUTH, 0, PAIRS), 'gable', door=axes[2],
            teeth=(SOUTH - 10.8, SOUTH - NORTH - .1))
    entrance(m, middle, axes[2])
    axes = [NORTH - t for t in WINGS[0]]
    storeys(m, north, FRONT, axes, foot, (-1, 1), turned(NORTH, 0, CORNERS[:1]), plastic=axes,
            teeth=(NORTH - 1.75, NORTH - .02))
    for w, mitre in ((south, (1, -1)), (north, (-1, 1))):
        w.moulding(m, TIN, GUTTER, 0, w.length, mitre)
    for w, s, corner in ((north, .34, 0), (north, north.length, 1), (south, 0, -1)):
        pipe(m, w, s, grade(*w.at(s, .4)) - y, corner=corner)
    return middle
