"""The bell tower of the cathedral at Tatarska 20, a model of its own.

It stands on the line of the street, turned with the outline of the house. Its plan and heights were
solved from eight photographs taken from all sides (cbell_000, 004, 009, 014, 016, 021, 025, 028): the
square tower is 13 m wide on a thicker foot that fills the outline, about 41 m to the ball. All four
sides are alike above the first cornice. Guess: the street side of the foot, which no photograph shows
from the front, and the depth of the small openings.
"""
from math import pi

from castle_kit import lerp
from town_kit import DOWN, IRON, UP, Hole, cross
from cathedral_parts import (CREAM, RED, RUBBLE, STONE, STONE_DARK, STONE_PALE, STONES, YELLOW, Frame, ball, capital, curve,
                             disc, foot, ledge, moulding, noise, rib)
from cathedral_wing import C, U, at, wing

LOUVRE, DARK_WOOD, SLATE = 'wood_planks__4a2c25', 'wood_planks__3b211c', 'roof_slate__5d6064'
CORNICE = 'plaster_smooth__9a8a74'
BASE, BELL, TOP = 6.5, 6.2, 5.65            # half widths of the three storeys
FOOT, STREET, YARD = 5.75, 6.85, 7.2        # height of the thick foot, how far it goes east and to both ends


def square(h):
    """Corners of a square about the middle of the tower: SW, SE, NE, NW, seen left to right from outside."""
    return [at(-h, -h), at(h, -h), at(h, h), at(-h, h)]


def sides(h):
    ring = square(h)
    return [Frame(a, b) for a, b in zip(ring, ring[1:] + ring[:1])]


def shutters(m, f, y, w, h, o, rows):
    """Closed wooden shutters under a flat arch, in a stone frame with ears and a keystone."""
    half, head = w / 2, y + h
    arc = lambda r, up: [(r, up), (r * .5, up + .13), (0, up + .17), (-r * .5, up + .13), (-r, up)]
    out = o + .16
    f.shape(m, STONE, [(-half - .34, y), (half + .34, y)] + arc(half + .34, head + .3), out, .3 if m.full else 0)
    f.shape(m, LOUVRE, [(-half, y + .02), (half, y + .02)] + arc(half, head), out + .025)
    if not m.full:
        return
    for s in (-1, 1):
        f.block(m, STONE_PALE, *sorted((s * (half + .3), s * (half + .5))), head - .5, head + .22, o - .05, out + .03)
        f.block(m, STONE_DARK, *sorted((s * half, s * (half + .07))), y, head - .02, o, out + .07)
    f.block(m, STONE_PALE, -.17, .17, head + .12, head + .62, o, out + .1)
    for k in range(rows):
        low = y + .12 + (h - .2) * k / rows
        f.block(m, DARK_WOOD, -half + .03, half - .03, low, low + h / rows * .38, out, out + .07)
    f.block(m, DARK_WOOD, -.05, .05, y + .04, head + .1, out, out + .1)


def quoins(m, h, y0, y1, wide, course=.48):
    """Corner stones of two lengths in turn, bonded round every corner."""
    count = round((y1 - y0) / course) if m.full else 1
    for k in range(count):
        low, high = y0 + (y1 - y0) * k / count, y0 + (y1 - y0) * (k + 1) / count
        for i, f in enumerate(sides(h)):
            tone = STONES[int(noise(k, y0, i) * 3)]
            for sign in (-1, 1):
                a, b = sign * (h + .04), sign * (h - wide[(k + (sign > 0)) % 2])
                f.wall(m, tone, min(a, b), max(a, b), low, high, .04)
                m.panel(tone, *(f.at(b, o) for o in ((0, .04) if sign > 0 else (.04, 0))), low, high)


def lower(m, y, low):
    """The smooth storey: a thick foot under a slate slope on three sides, small deep windows higher up."""
    corners = [at(-BASE, -YARD), at(STREET, -YARD), at(STREET, YARD), at(-BASE, YARD)]
    for a, b in zip(corners, corners[1:]):
        f = Frame(a, b)
        f.wall(m, YELLOW, -f.length / 2, f.length / 2, low, y + FOOT)
        m.solid(a, b, .34, low, y + FOOT)
    line = corners[1:3]
    f = Frame(*line)
    f.block(m, RUBBLE, -f.length / 2 - .06, f.length / 2 + .06, low, y + .75, -.05, .1)
    moulding(m, SLATE, corners, y + FOOT - .04, [(-.72, 0), (.16, 0), (.16, .06), (-.74, .72)])
    for sign in (-1, 1):                    # the ends of the foot over the roof of the wing
        m.panel(YELLOW, *(at(-BASE, sign * n) for n in ((YARD, BASE) if sign > 0 else (BASE, YARD))), y + 4.4, y + FOOT)
    small = {0: Hole(.35, y + 10.35, 1.25, 1.55, back='plaster_worn__d9c795', deep=.45),
             2: Hole(-2.9, y + 12.85, 1, 1.05, back=LOUVRE, deep=.3)}
    for k, f in enumerate(sides(BASE)):
        f.wall(m, YELLOW, -BASE, BASE, y + 4.4, y + 14.9, holes=[small[k]] if k in small else [])
        m.solid(f.a, f.b, .34, y + 4.4, y + 36)
        if k in small and m.full:
            h = small[k]
            f.block(m, STONE_PALE, h.s - h.w / 2 - .12, h.s + h.w / 2 + .12, h.y + h.h, h.y + h.h + .13, -.05, .1)
            f.block(m, STONE_DARK, h.s - h.w / 2 - .06, h.s + h.w / 2 + .06, h.y - .07, h.y, -.05, .08)
    if m.full:
        quoins(m, BASE, y + 6.5, y + 14.6, (.52, .98), .45)
    moulding(m, CORNICE, square(BASE), y + 14.55, ledge(.6, .84), True)
    moulding(m, SLATE, square(BASE), y + 15.41, [(-.1, 0), (.68, 0), (.68, .06), (.2, .5), (-.4, .82)], True)


def oculus(m, f, y):
    """The round window with a scroll above and below."""
    disc(m, f, STONE, 0, y, 1.04, 0 if m.full else .06, .17 if m.full else 0, 20)
    disc(m, f, LOUVRE, 0, y, .68, .03 if m.full else .1, 0, 20)
    if not m.full:
        return
    ring = curve(16, .74, y=y)
    for p, q in zip(ring, ring[1:]):
        rib(m, STONE_PALE, f, p, q, .04, .13, .1)
    for k in range(5):
        half = .68 * (1 - ((k - 2) * .27 / .68) ** 2) ** .5
        f.block(m, DARK_WOOD, -half + .04, half - .04, y + (k - 2) * .27 - .05, y + (k - 2) * .27 + .05, .02, .07)
    for sign in (-1, 1):
        for s, r in ((-.17, .11), (.17, .11), (0, .13)):
            ball(m, STONE_PALE, f.p(s, y + sign * (1.04 + (.1 if s == 0 else 0)), .08), r, 6)


def bell_storey(m, f, y):
    """Shutters and a round window in an arched field between two pilasters, yellow fields beside them."""
    holes = [Hole(0, y + .3, 2.7, 9.25, 1.35, back=YELLOW, deep=.2)]
    holes += [Hole(s * 4.55, y + .45, 2, 8.65, back=YELLOW, deep=.1) for s in (-1, 1)]
    f.wall(m, CREAM, -BELL, BELL, y - .6, y + 12, holes=holes)
    inner = Frame(f.at(-1, -.2), f.at(1, -.2))
    shutters(m, inner, y + .32, 1.6, 3.65, 0 if m.full else .2, 14)
    oculus(m, inner if m.full else f, y + 7.1)
    for sign in (-1, 1):
        s = sign * 2.15
        f.block(m, CREAM, s - .48, s + .48, y + .1, y + 9.1, -.05, .2)
        capital(m, f, s, y + 8.95, .56, 1.2, .46, STONE)
        f.block(m, CREAM, s - .56, s + .56, y + 10.6, y + 11.85, -.05, .13)
        f.block(m, STONE, *sorted((sign * 1.2, sign * 1.64)), y + 7.95, y + 8.25, -.05, .24)
        if m.full:
            f.block(m, STONE, s - .66, s + .66, y - .05, y + .34, -.05, .36)
            f.block(m, STONE, s - .57, s + .57, y + .32, y + .58, -.05, .29)
            f.block(m, STONE_PALE, *sorted((sign * 1.14, sign * 1.645)), y + 8.25, y + 8.38, -.05, .32)
            f.block(m, STONE_PALE, s - .72, s + .72, y + 11.95, y + 12.45, .1, .72)
    if m.full:
        arc = curve(14, 1.52, 0, pi, 0, y + 8.2)
        for p, q in zip(arc, arc[1:]):
            rib(m, STONE, f, p, q, .06, .34, .28)
        for s in (-.17, 0, .17):
            f.block(m, STONE_PALE, s - .07, s + .07, y + 9.5, y + 10.15, 0, .32)


def top_storey(m, f, y):
    holes = [Hole(s * 4.2, y + 1.45, 1.55, 3.25, back=YELLOW, deep=.1) for s in (-1, 1)]
    f.wall(m, CREAM, -TOP, TOP, y - .6, y + 5.4, holes=holes)
    shutters(m, f, y + .3, 1.5, 3.6, .02, 14)
    for sign in (-1, 1):
        f.block(m, CREAM, sign * 2.4 - .47, sign * 2.4 + .47, y + .1, y + 5.05, -.05, .16)
        if m.full:
            f.block(m, STONE, sign * 2.4 - .62, sign * 2.4 + .62, y - .05, y + .36, -.05, .3)
            f.block(m, STONE, sign * 2.4 - .54, sign * 2.4 + .54, y + .34, y + .55, -.05, .23)


def roof(m, y):
    """A tent of red sheet, flatter at the eaves, with standing seams, a ball and a cross."""
    rows = [(TOP + .52, 0), (TOP + .5, .07), (3.9, 1.5), (1.8, 3.3), (.12, 4.75)]
    m.lid(RED, square(rows[0][0]), y, DOWN)
    rings = [[(x, y + up, z) for x, z in square(h)] for h, up in rows]
    for low, high in zip(rings, rings[1:]):
        for k, f in enumerate(sides(1)):
            j = (k + 1) % 4
            m.face(RED, [low[k], low[j], high[j], high[k]], (f.out[0], 1, f.out[2]))
    middle = (C[0], y + 4.75, C[1])
    ball(m, RED, (C[0], y + 5.08, C[1]), .43, 10)
    cross(m, C, y + 5.4, 2.8, along=U)
    if not m.full:
        return
    for k in range(4):                      # hips, rain spouts at the corners, seams
        for low, high in zip(rings[1:], rings[2:]):
            m.beam(RED, low[k], high[k], .1)
        a, b = rings[1][k], rings[1][(k + 1) % 4]
        m.beam(IRON, a, tuple(a[i] + (a[i] - middle[i]) * .07 if i != 1 else a[1] + .05 for i in range(3)), .13)
        c, d = rings[2][k], rings[2][(k + 1) % 4]
        for t in range(1, 10):
            p = lerp(a, b, t / 10)
            u = (t / 10 - .5) * rows[1][0] / rows[2][0] + .5
            if .02 < u < .98:
                m.beam(RED, p, lerp(c, d, u), .055)
                v = (u - .5) * rows[2][0] / rows[3][0] + .5
                if .02 < v < .98:
                    m.beam(RED, lerp(c, d, u), lerp(rings[3][k], rings[3][(k + 1) % 4], v), .055)


def tower(m, y, low):
    lower(m, y, low)
    bell, top = y + 16.6, y + 30.6
    for f in sides(BELL):
        bell_storey(m, f, bell)
    for f in sides(TOP):
        top_storey(m, f, top)
    if m.full:
        quoins(m, BELL, bell + .35, bell + 10.1, (.6, .72))
        quoins(m, BELL, bell + 10.6, bell + 11.7, (.5, .8), .4)
        quoins(m, TOP, top + .35, top + 4.9, (.42, .72))
    moulding(m, STONE_PALE, square(BELL), y + 16.05, foot(.12, .55), True)
    moulding(m, STONE, square(BELL), bell + 10.18, ledge(.26, .36, 2), True)
    moulding(m, STONE_PALE, square(BELL), bell + 11.7, ledge(.62, .78), True)
    moulding(m, SLATE, square(BELL), y + 29.12, [(-.1, 0), (.7, 0), (.7, .06), (.1, .55), (-.62, .98)], True)
    moulding(m, STONE_PALE, square(TOP), y + 30.0, foot(.1, .6), True)
    moulding(m, CREAM, square(TOP), y + 35.45, ledge(.42, .52), True)
    roof(m, y + 36)


def build(m, grade):
    y = grade(*C)
    low = min(grade(*at(e, n)) for e in (-26, -12, 7) for n in (-7, 0, 7)) - 1
    tower(m, y, low)
    wing(m, y, low, grade)


ASSETS = {'cathedral-belfry': ('Дзвіниця кафедрального костелу, Татарська, 20', 665970587, build, [])}
