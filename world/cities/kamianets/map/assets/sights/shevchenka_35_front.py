"""The long house number 37: its walls with windows and niches, the mouldings round it, the roof, the parapet over the street.

Measured on the mapped 32.86 m of the front with cameras fitted to a-shev-37/03 and a-ohi-20a/04 (two pixels rms): end pavilions
of 5.86 m with one wide window between two niches, four windows in pairs in each wall between them and the porch.
"""
from shevchenka_17_kit import panel, wire
from shevchenka_35_parts import (BAND, CORNICE, CREAM, EDGE, IRON, PLINTH, STRING, TIN, WHITE, YELLOW, Low, Wall, corner_pipe,
                                 course, fan, grille, joints, niche, pipe, post, rail, railing, window)
from sight_kit import UP, shade

LONG, DEEP = 32.86, 19.76
WING, INNER, PORCH = 5.86, .55, (14.12, 18.74)               # width of an end pavilion, how far the wall between lies back
DOOR = 16.43                                                # the middle of the door
STAND = .1                                                  # the porch lies behind the pavilions by this much
RETURN = .12                                                # how far the main cornice turns round a corner of the porch
WIDE = (3.0, 29.86)
PAIRS = (7.08, 8.88, 11.33, 12.93, 19.93, 21.53, 23.98, 25.78)
WIDTH = 1.2
JOINT = 'plaster_worn__cdbf9c'
SMALL = ((7.72, 8.42), (9.42, 10.88), (11.8, 12.42), (13.3, 14.05), (20.3, 20.9), (21.86, 23.4), (24.36, 25.04))


def plan(f):
    """The outline of the house with its recesses, from the northern corner of the front on."""
    a, b = PORCH
    points = [(0, 0), (WING, 0), (WING, -INNER), (a, -INNER), (a, -STAND), (b, -STAND), (b, -INNER), (LONG - WING, -INNER),
              (LONG - WING, 0), (LONG, 0), (LONG, -DEEP), (0, -DEEP)]
    return [f.at(s, o) for s, o in points]


def house(m, f, sides):
    """`sides`: the walls towards the gate, the back and the south."""
    front(m, f)
    axes = ((8.23, 12.0), (3, 6.8, 10.6, 14.4, 18.2, 22, 25.8, 29.6), (3.2, 7.2, 11.2, 15.2))
    for w, axes, door in zip(sides, axes, (True, False, False)):
        flank(m, w, axes, door)
    ring = plan(f)
    jambs = [f.at(DOOR + side * .94, -STAND) for side in (1, -1)]
    course(m, PLINTH, [jambs[0], *ring[5:], *ring[:5], jambs[1]], f.y, [(.05, f.foot), (.05, -.03), (0, .01)])
    slim = lambda profile: profile if m.full else [profile[0], profile[-2], profile[-1]]
    course(m, WHITE, ring, f.y, slim(STRING), True)
    # The main cornice goes round the house and ends on both corners of the porch: before the porch it is bent up (gable).
    a, b = PORCH
    around = [*ring[6:], *ring[:4]]
    course(m, WHITE, [f.at(b - RETURN, -STAND), ring[5], *around, ring[4], f.at(a + RETURN, -STAND)], f.y, slim(CORNICE))
    course(m, TIN, [f.at(b, .32), *around, f.at(a, .32)], f.y, slim(EDGE))
    for s, sign in ((a + RETURN, 1), (b - RETURN, -1)):
        end = [f.p(s, y, o - STAND) for o, y in ((0, 4.1), (.42, 4.42), (0, 4.45))]
        m.face(WHITE, end, (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    roof(m, f)
    parapet(m, f)


def bays(m, f, s0, s1, axes, o, wide):
    """A piece of the front between two corners: windows, joints, the band between the windows."""
    grilled = [s for s in axes if s in PAIRS[6:] or s == WIDE[1]]
    holes = [window(m, f, s, wide, o, rise=.22 if wide > 1.5 else .15, light=wide > 1.5 or s > 18) for s in axes]
    gaps = [(h.s - wide / 2 - .12, h.s + wide / 2 + .12, 2.95, 3.56) for h in holes]
    gaps += [(h.s - wide / 2 - .01, h.s + wide / 2 + .01, .7, 3.1) for h in holes]
    for h in holes:
        fan(m, f, JOINT, h, o)
    for s in grilled:
        grille(m, f, s, wide, o - .05)
    if wide > 1.5:
        for s in (1.12, 4.8) if s0 < 1 else (LONG - 4.8, LONG - 1.12):
            holes.append(niche(m, f, s, o))
            gaps.append((s - .52, s + .52, .8, 2.1))
    joints(m, f, JOINT, s0, s1, gaps, o)
    panel(m, f, CREAM, s0, s1, f.foot, 4.47, holes, o)
    return axes


def front(m, f):
    for s0, axis in ((0, WIDE[0]), (LONG - WING, WIDE[1])):
        bays(m, f, s0, s0 + WING, (axis,), 0, 1.66)
    for a, b, axes in ((WING, PORCH[0], PAIRS[:4]), (PORCH[1], LONG - WING, PAIRS[4:])):
        bays(m, f, a, b, axes, -INNER, WIDTH)
    turns = [Wall(f.at(WING), f.at(WING, -INNER), f.y, f.foot), Wall(f.at(LONG - WING, -INNER), f.at(LONG - WING), f.y, f.foot)]
    for w in turns:
        panel(m, w, CREAM, 0, INNER, f.foot, 4.47)
        joints(m, w, JOINT, 0, INNER, ())
    slim = BAND if m.full else [BAND[0], BAND[4], BAND[5]]
    band = lambda *path: course(m, WHITE, [f.at(s, o) for s, o in path], f.y, slim)
    half = 1.66 / 2
    band((0, -1.9), (0, 0), (WIDE[0] - half, 0))
    band((WIDE[0] + half, 0), (WING, 0), (WING, -INNER), (PAIRS[0] - WIDTH / 2, -INNER))
    for a, b in zip(PAIRS, PAIRS[1:]):
        if (a, b) != (PAIRS[3], PAIRS[4]):
            band((a + WIDTH / 2, -INNER), (b - WIDTH / 2, -INNER))
    band((PAIRS[-1] + WIDTH / 2, -INNER), (LONG - WING, -INNER), (LONG - WING, 0), (WIDE[1] - half, 0))
    band((WIDE[1] + half, 0), (LONG, 0), (LONG, -1.9))
    if m.full:
        for s, wide, o in ((3.05, 1.6, 0), (12.1, 1.5, -INNER), (21.6, 1.35, -INNER), (24.7, 1.5, -INNER)):
            vent(m, f, s, wide, o + .05)
    for s in (13.92, 18.95, LONG - WING - .2):
        pipe(m, f, s, .49, -.72, -INNER)
    pipe(m, f, WING + .25, .49, -.72, -INNER, True)
    corner_pipe(m, f, 0, -1)
    corner_pipe(m, f, LONG, 1)


def vent(m, f, s, wide, o):
    """A walled up cellar window: a darker sunk panel, shadow under its upper edge."""
    f.shape(m, shade(PLINTH, .86), [(s - wide / 2, -.64), (s + wide / 2, -.64), (s + wide / 2, -.36), (s - wide / 2,
                                                                                                       -.36)], o + .02)
    f.shape(m, shade(PLINTH, .5), [(s - wide / 2, -.39), (s + wide / 2, -.39), (s + wide / 2, -.35), (s - wide / 2, -.35)],
            o + .04)


def flank(m, w, axes, door):
    """The yellow sides. Towards the gate (photographs a-shev-37/00 to 02): joints on the first 1.9 m from the corner, a blind
    window, a window, a brown arched door far behind. guess: every other opening."""
    end = w.length
    at = (lambda s: end - s) if door else (lambda s: s)
    holes = [window(m, w, at(s), 1.3) for s in axes]
    if door:
        holes += [Low(at(2.58), w.y + .5, 1.3, 2.65, arch=.18, back=YELLOW, deep=.12), doorway(m, w, at(17.0))]
        joints(m, w, shade(YELLOW, .86), end - 1.9, end, [(end - 3.3, end - 1.88, 0, 3.2)])
    panel(m, w, YELLOW, 0, end, w.foot, 4.47, holes)
    for s in (at(13.6),) if door else (.3 * end, .7 * end):
        pipe(m, w, s, .49, max(w.foot + 1, -.8))


def doorway(m, w, s):
    """Two brown leaves under an arched light."""
    brown = 'wood_planks__5c3a28'
    if m.full:
        for a, b, c, d in ((-.03, .03, -.45, 2.1), (-.65, .65, 2.05, 2.15), (-.03, .03, 2.15, 2.8)):
            rail(m, w, shade(brown, .75), s + a, s + b, c, d, -.28, -.2)
        for side in (-1, 1):
            for y0, y1 in ((-.3, .45), (.6, 1.95)):
                rail(m, w, shade(brown, 1.15), s + side * .34 - .22, s + side * .34 + .22, y0, y1, -.28, -.24)
    return Low(s, w.y - .45, 1.3, 3.35, arch=.3, back=brown, deep=.28)


def roof(m, f):
    """A hipped tin roof behind the parapet. guess: its slope, low enough to stay hidden from the street as in the photographs."""
    pitch, y = .4, 4.63
    front_, back = -INNER, -DEEP
    half = (front_ - back) / 2
    a, b, c, d = (f.p(s, y, o) for s, o in ((0, front_), (LONG, front_), (LONG, back), (0, back)))
    p, q = (f.p(s, y + half * pitch, front_ - half) for s in (half, LONG - half))
    for face in ([a, b, q, p], [b, c, q], [c, d, p, q], [d, a, p]):
        m.face(TIN, face, UP)
    edge = lambda s, o: f.p(s, 4.47, o)
    out = .43
    low = [(-out, front_), (-out, back - out), (LONG + out, back - out), (LONG + out, front_)]
    high = [f.p(s, y, o) for s, o in ((0, front_), (0, back), (LONG, back), (LONG, front_))]
    for k in range(3):
        m.face(TIN, [edge(*low[k]), edge(*low[k + 1]), high[k + 1], high[k]], UP)
    # Over the front: the sheet on the cornice, stepped with the pavilions.
    # Before the porch there is none: the sheet of the gable covers it.
    pieces = [(-out, WING + out, 0), (WING + out, PORCH[0] - out, -INNER), (PORCH[1] + out, LONG - WING - out, -INNER),
              (LONG - WING - out, LONG + out, 0)]
    for s0, s1, o in pieces:
        m.face(TIN, [edge(s0, o + out), edge(s1, o + out), f.p(min(s1, LONG), y, front_), f.p(max(s0, 0), y, front_)], UP)
        for s, sign in ((s0, -1), (s1, 1)):
            if 0 < s < LONG and o > -INNER:
                m.face(TIN, [edge(s, o + out), edge(s, front_ + out), f.p(s, y, front_)], (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    for s, s1 in ((-out, 0), (LONG + out, LONG)):           # both corners of that sheet
        m.face(TIN, [edge(s, out), edge(s, front_), f.p(s1, y, front_)], UP)
    if m.full:
        for k in range(1, 41):                              # standing seams on the slope over the street
            s = k * .8
            deep = min(s, LONG - s, half)
            if deep > .5:
                m.beam(TIN, f.p(s, y + .02, front_ - .02), f.p(s, y + deep * pitch + .02, front_ - deep), .035)


def parapet(m, f):
    """Posts and railings: long ones over the pavilions, long and short ones by turns between them, whitened at the foot."""
    for a, b in ((.06, 1.92), (3.92, 5.74), (LONG - 5.74, LONG - 3.92), (LONG - 1.92, LONG - .06)):
        post(m, f, a, b, -.52, .1)
    for a, b in SMALL:
        post(m, f, a, b, -INNER - .5, -INNER + .1)
    for a, b in ((1.98, 3.86), (LONG - 3.86, LONG - 1.98)):
        railing(m, f, a, b, -.16)
    marks = [(WING, WING), *SMALL[:4]], [*SMALL[4:], (LONG - WING, LONG - WING)]
    for row in marks:
        for (_, a), (b, _) in zip(row, row[1:]):
            railing(m, f, a + .05, b - .05, -INNER - .16)
    if m.full:
        wire(m, f, IRON, [(1.0, 5.45), (1.0, 7.4)], -1.2, .025)
