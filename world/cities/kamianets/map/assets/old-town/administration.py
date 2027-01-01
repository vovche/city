"""Troitska 4, district administration (photographs t_006, t_009, s_148 from the street).

The camera of t_006 was fitted to the outline, so counts, axes and heights of the street front and of the
north side are measured: a five-bay centre between six square pillars, wings of three windows, three
windows to the north. All heights are counted from the floor `y0`, a metre over the pavement.
A guess: the hidden inner windows of the south wing, the court side with its bay, the south end,
the steps of the entrance (a car stands before them), the relief of the capitals in detail and the
pattern of the yellow and green flag.
"""
from administration_parts import (BAND, DARK, DEEP, DOOR, FRAME, GLASS, HIGH, LINTEL, LOW, PIPE, STEP, TIN, UPPER, WHITE,
                                  ZINC, Arch, arched, attic, doors, entablature, entrance, moulding, pane, pillar, sill,
                                  surround, upper)
from old_roofs import Roof, edges
from town_kit import RUBBLE, UP, Frame, Hole, ring

THUJA = 'plain__2f4a26'
PLAN = [(-63.8, -50.1), (-61.1, -59.0), (-59.3, -58.5), (-54.2, -74.9),
        (-56.0, -75.4), (-53.7, -83.2), (-67.9, -87.5), (-72.0, -74.2),
        (-74.5, -74.9), (-76.7, -67.5), (-74.4, -66.8), (-78.2, -54.4)]
EAVE = PLAN[:2] + PLAN[4:]                  # the cornice of the wings runs in behind the centre
FRONT = 2                                   # the wall of the centre
LOWER, ARCH = (.6, 2.65), (4.38, 7.1)       # sills and heads: lower windows, arches of the centre
BAYS = {0: (-1.9, .9, 3.6), 4: (-3.15, -.58, 2.0), 5: (-4.11, -.53, 3.16), 6: (-5.1, -1.7, 1.7, 5.1),
        8: (-1.9, 1.9), 10: (-4.7, -1.57, 1.57, 4.7), 11: (-4.6, 0, 4.6)}
EAVES, PITCH, OVER = 8.52, .44, .62         # height of the eave, slope and overhang of the zinc roof


def wall(m, i, f, foot, y0):
    """One wall with its openings, peach below and paler above."""
    centre = i == FRONT
    axes = [(k - 2) * STEP for k in range(5)] if centre else BAYS.get(i, ())
    low, high = [], []
    for s in axes:
        if centre and not s:
            low.append(Hole(0, y0, 1.36, 2.63, back=DOOR, deep=.3))
        else:
            low.append(Hole(s, y0 + LOWER[0], 1.2, LOWER[1] - LOWER[0], back=GLASS, deep=DEEP))
        if centre:
            high.append(Arch(s, y0 + ARCH[0], 1.2, ARCH[1] - ARCH[0], .6, back=GLASS, deep=DEEP))
        else:
            high.append(Hole(s, y0 + UPPER[0], 1.2, UPPER[1] - UPPER[0], back=GLASS, deep=DEEP))
    m.panel(LOW, f.a, f.b, foot, y0 + 3.8, low, edge=WHITE)
    m.panel(HIGH, f.a, f.b, y0 + 3.8, y0 + 8.4, high, edge=WHITE)
    m.solid(f.a, f.b, .22, foot, y0 + 8.4)
    for h in low + high:
        if not m.full:
            flat_frame(m, f, h, FRAME if h in low else BAND if centre else 0)
        elif h.back == DOOR:
            doors(m, f, y0)
        elif h in low:
            pane(m, f, h.s, h.y, .6, h.y + h.h)
            surround(m, f, h.s, h.y, .6, h.y + h.h)
            sill(m, f, h.s, 1.0, h.y, plain=i == 5)
        elif centre:
            arched(m, f, h)
        else:
            upper(m, f, h.s, y0)


def flat_frame(m, f, h, wide):
    """The far model: the white frame alone, behind the flat pane; over the bare upper windows a lintel."""
    if wide:
        w = h.w / 2 + wide
        m.face(WHITE, [f.p(s, y, .02) for s, y in [(h.s + w, h.y), *h.top(wide), (h.s - w, h.y)]], f.out)
    else:
        f.wall(m, WHITE, h.s - LINTEL, h.s + LINTEL, h.y + h.h, h.y + h.h + .54, .02)


def pipe(m, f, s, y0, foot, reach):
    """A zinc downpipe with collars; its knee reaches `reach` metres along the wall to the gutter."""
    top = y0 + 7.15
    ring(m, PIPE, f.at(s, .17), [(.065, foot), (.065, top)], 8 if m.full else 4)
    m.beam(PIPE, f.p(s, top - .04, .17), f.p(s + reach, y0 + 8.4, .56), .12)
    if m.full:
        for k in range(1, 5):
            ring(m, PIPE, f.at(s, .17), [(.085, top - 1.6 * k), (.085, top - 1.6 * k + .07)], 8)
            f.block(m, PIPE, s - .02, s + .02, top - 1.6 * k, top - 1.6 * k + .05, -.02, .12)


def floodlights(m, f, axes, y0):
    """Small lamps on the storey band between the windows."""
    for s in axes:
        f.block(m, DARK, s - .08, s + .08, y0 + 4.24, y0 + 4.36, .02, .2)
        f.block(m, DARK, s - .02, s + .02, y0 + 3.7, y0 + 4.24, .24, .27)
        f.block(m, DARK, s - .08, s + .08, y0 + 3.62, y0 + 3.72, .16, .32)


def chimney(m, front, t, inset, y0, height):
    """A shaft clad in zinc with a tin hat, `t` metres along the front and `inset` in from it."""
    c = front.at(t - front.length / 2, -inset)
    base, top = y0 + EAVES, y0 + EAVES + PITCH * (min(inset, front.length - t) + OVER) + height
    m.box(TIN, c, front.d, .36, .34, base, top)
    hat = m.box(DARK, c, front.d, .47, .45, top, top + .06, bottom=True)
    for a, b, *_ in edges(hat):
        m.face(ZINC, [(a[0], top + .06, a[1]), (b[0], top + .06, b[1]), (c[0], top + .3, c[1])], UP)


def roof(m, y0):
    """A hipped zinc roof over the block, another over the court bay, chimneys as seen in t_006."""
    bay = Frame(PLAN[8], PLAN[9])
    for plan in ([PLAN[i] for i in (0, 5, 6, 11)], [*PLAN[8:10], bay.at(bay.length / 2, -9), bay.at(-bay.length / 2, -9)]):
        for _, face in Roof(plan, [(0, 0), (1, PITCH)], OVER).faces():
            m.face(ZINC, [(x, y0 + EAVES + PITCH * OVER + h, z) for x, h, z in face], UP)
    front = Frame(PLAN[0], PLAN[5])
    for t, inset, height in ((24.6, 1.5, 2.7), (24.7, 4.8, 1.5), (30.5, 6.4, 1.35), (30.5, 11.5, 1.1)):
        chimney(m, front, t, inset, y0, height)
    c = front.at(33.3 - front.length / 2, -13.1)
    ring(m, PIPE, c, [(.17, y0 + EAVES + .5), (.17, y0 + 10.1)], 10 if m.full else 5)
    m.box('metal_painted__5d3a34', c, front.d, .32, .28, y0 + 10.1, y0 + 10.2, bottom=True)


def thujas(m, f, grade):
    """The row of clipped thujas along the north wall."""
    for s, h in ((-1.9, 7.2), (-.8, 7.5), (1.0, 6.8), (2.2, 7.4), (3.4, 7.3)):
        c = f.at(s, 1.35)
        y = grade(*c)
        rows = [(.4, -.2), (.62, .5), (.7, h * .3), (.62, h * .6), (.46, h * .8), (.24, h * .95), (.02, h)]
        ring(m, THUJA, c, [(r, y + k) for r, k in rows], 9 if m.full else 5, turn=s)


def build(m, grade):
    frames = [Frame(a, b) for a, b, *_ in edges(PLAN)]
    front = frames[FRONT]
    y0 = grade(*front.at(0, 1.8)) + 1.0
    foot = min(grade(*f.at(i * f.length / 20)) for f in frames for i in range(-10, 11)) - 1
    for i, f in enumerate(frames):
        wall(m, i, f, foot, y0)
    moulding(m, RUBBLE, PLAN, y0, [(.1, foot - y0), (.1, -.06), (0, .02)])
    band = [(0, 3.5), (.06, 3.5), (.06, 3.88), (.1, 3.93), (.1, 4.0), (.18, 4.09), (.18, 4.17)]
    moulding(m, WHITE, PLAN, y0, band if m.full else [band[1], band[2], band[5], band[6]])
    moulding(m, DARK, PLAN, y0, [(.18, 4.17), (.21, 4.17), (.21, 4.2), (0, 4.25)])
    cove = [(0, 7.8), (.07, 7.83), (.07, 7.91), (.16, 7.96), (.2, 8.03), (.42, 8.28), (.5, 8.3), (.5, 8.42)]
    moulding(m, WHITE, EAVE, y0, cove if m.full else [cove[0], cove[4], cove[7]])
    moulding(m, TIN, EAVE, y0, [(.5, 8.42), (.6, 8.42), (.67, 8.47), (.67, 8.55), (.6, 8.55)])
    for i in range(6):
        pillar(m, front, (i - 2.5) * STEP, y0)
    entablature(m, front, y0)
    attic(m, front, y0)
    entrance(m, front, y0, foot, grade)
    for i, s, reach in ((0, -4.65 + .85, -1.3), (1, 0, -.7), (3, 0, .7), (4, 4.06 - .85, 1.3), (5, 7.1, .2), (6, -6.7, -.2),
                        (10, 6.2, .2), (11, -7.2, -.2)):
        pipe(m, frames[i], s, y0, foot, reach)
    if m.full:
        floodlights(m, frames[0], (-3.3, -.5, 2.25), y0)
        floodlights(m, frames[4], (-1.87, .71, 3.1), y0)
    roof(m, y0)
    thujas(m, frames[5], grade)


ASSETS = {'troitska-4': ('Троїцька, 4: районна адміністрація', 218450224, build, [])}
