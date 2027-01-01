"""Roofs and back walls of Shevchenka 41. Seen in a-shev-41/00: the eaves of the front, the shaded northern wall
with its corbel, a higher part behind with a boarded gable to the street that spans the mapped 8.65 m, a brick
chimney. guess: the rest."""
from lesi_38_parts import Wall, sheet
from shevchenka_41_parts import (BOARDS, BRICK, DARK_TIN, DULL, FOOT, FRAME, LEDGE, LOW, TIN, WHITE, YELLOW, shade,
                                 tall_window, wall)
from sight_kit import DOWN, UP, old_roofs

# depth, the line of the gable, the width of the part behind it
DEEP, HALFWAY, NORTH = 14.42, -7.2, 8.65
EAVE, PITCH, OVER = 5.1, .3, .45
RIDGE, HIGH = 8.0, 5.5
ZINC = 'roof_tin__8f9696'


def main(m, f, end):
    """A saddle roof along the street with a hip in the north, cut out where the attic and the higher part stand."""
    ring = [f.at(0), f.at(end), f.at(end, -DEEP), f.at(0, -DEEP)]
    whole = old_roofs.Roof(ring, [(0, 0), (30, 30 * PITCH)], OVER)
    south = max(range(4), key=lambda i: sum(whole.inset(i, p) < .01 for p in ring[1:3]))
    roof = old_roofs.Roof(ring, [(0, 0), (30, 30 * PITCH)], OVER, gables=(south,))
    a, d, n = f.at(0), f.f.d, f.f.n
    s = lambda p: (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]
    o = lambda p: (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]
    parts = [((s, 9.6, 99), (o, HALFWAY, 9)), ((s, .3, 9.6), (o, HALFWAY, -.25)), ((s, -9, .3), (o, HALFWAY, -.95)),
             ((s, 5, NORTH + .3), (o, -DEEP, HALFWAY)), ((s, NORTH + .3, 99), (o, -99, HALFWAY))]
    for _, face in roof.faces():
        for limits in parts:
            piece = [(x, z) for x, _, z in face]
            for value, low, high in limits:
                piece = roof.cut(piece, lambda p: value(p) - low) if len(piece) > 2 else []
                piece = roof.cut(piece, lambda p: high - value(p)) if len(piece) > 2 else []
            if len(piece) > 2:
                m.face(ZINC, [(x, f.y + EAVE + roof.height((x, z)), z) for x, z in piece], UP)


def eaves(m, f, s0, s1, y=EAVE):
    f.block(m, DARK_TIN, s0, s1, y - .22, y - .13, -.05, OVER)


def seams(m, f, end):
    for k in range(round((end - 9.8) / .62)) if m.full else ():
        s = 9.9 + k * .62
        m.beam(shade(ZINC, .93), f.p(s, EAVE - .4 * PITCH + .02, .4), f.p(s, EAVE - HALFWAY * PITCH + .02, HALFWAY),
               .035, .05)
        m.beam(shade(ZINC, .93), f.p(s, EAVE - .4 * PITCH + .02, -DEEP - .4),
               f.p(s, EAVE - HALFWAY * PITCH + .02, HALFWAY), .035, .05)


def behind(m, f):
    """The higher part: a boarded gable to the street, a plastered one to the yard, sheet metal on two slopes, a
    chimney."""
    c, slope = NORTH / 2, (RIDGE - HIGH) / (NORTH / 2)
    f.shape(m, YELLOW, [(0, 4.6), (NORTH, 4.6), (NORTH, HIGH), (0, HIGH)], HALFWAY)
    f.shape(m, BOARDS, [(0, HIGH), (NORTH, HIGH), (c, RIDGE)], HALFWAY + .02)
    for k in (-1, 1):
        s = c + k * (c + .35)
        low = HIGH - .35 * slope + .07
        near, far = HALFWAY + .4, -DEEP - .35
        sheet(m, TIN, [f.p(s, low, near), f.p(c, RIDGE + .07, near), f.p(c, RIDGE + .07, far), f.p(s, low, far)], .07)
        if m.full:
            for q in range(1, 12):
                o = near + (far - near) * q / 12
                m.beam(shade(TIN, .93), f.p(s, low + .02, o), f.p(c, RIDGE + .09, o), .035, .05)
    f.block(m, BRICK, 4.4, 5.0, 6.4, 10.05, -8.85, -8.1)
    f.block(m, BRICK, 4.35, 5.05, 7.6, 7.9, -8.91, -8.04)
    f.block(m, BRICK, 4.35, 5.05, 9.85, 10.05, -8.91, -8.04)
    f.block(m, shade(BRICK, 1.25), 4.38, 5.02, 10.05, 10.12, -8.88, -8.07)


def north(m, side):
    """`side` runs from the yard to the street; no opening is seen in it."""
    split = side.length + HALFWAY
    wall(m, side, DULL, 0, split, LOW, HIGH + .02)
    wall(m, side, DULL, split, side.length, LOW, 5.12)
    side.block(m, shade(DULL, .8), 0, side.length - 1, LOW, LEDGE - .2, -.05, .06)
    eaves(m, side, split + .02, side.length - .97)
    if m.full:                                              # bricks step out under the eaves at the far corner
        for k in range(4):
            side.block(m, BRICK, -.02 - .05 * k, .5 - .05 * k, 4.95 + .11 * k, 5.06 + .11 * k, -.1, .06 + .05 * k)
    side.solid(m, 0, side.length, LOW, 5.5)


def east(m, back, end):
    """`back` runs from south to north, `end` metres long."""
    split = end - NORTH
    places = [split * (k + .5) / 3 for k in range(3)]
    wall(m, back, DULL, 0, split, LOW, 5.12, [tall_window(m, back, c, .55, .3, 2.6) for c in places[2:]])
    wall(m, back, DULL, split, end, LOW, HIGH, [tall_window(m, back, split + c, .55, .3, 2.6) for c in (2.2, 6.4)])
    back.shape(m, DULL, [(split, HIGH), (end, HIGH), (split + NORTH / 2, RIDGE)], 0)
    back.block(m, shade(DULL, .8), 0, end, LOW, LEDGE - .2, -.05, .06)
    eaves(m, back, 0, split - .36)
    back.solid(m, 0, end, LOW, 5.5)


def hipped(m, ring, y, over, pitch, mat, seamed=(0, 1, 2, 3)):
    """A plain hip roof with a dark edge; `seamed`: the sides that show their seams."""
    roof = old_roofs.Roof(ring, [(0, 0), (30, 30 * pitch)], over)
    base, brim = y + over * pitch, roof.outline()
    for _, face in roof.faces():
        m.face(mat, [(x, base + h, z) for x, h, z in face], UP)
    m.lid(shade(WHITE, .8), brim, y - .06, DOWN)
    for i, (a, b) in enumerate(zip(brim, brim[1:] + brim[:1])):
        f = Wall(a, b, y)
        f.panel(m, DARK_TIN, 0, f.length, -.06, 0)
        half = min(f.length, *(Wall(p, q, y).length for p, q in zip(brim, brim[1:] + brim[:1]))) / 2
        for k in range(1, round(f.length / .7)) if m.full and i in seamed else ():
            s = f.length * k / round(f.length / .7)
            reach = min(s, f.length - s, half) - .05
            m.beam(shade(mat, .92), f.p(s, .02, -.02), f.p(s, .02 + reach * pitch, -reach), .035, .05)


def wing(m, ring, y, high):
    """guess: a low outbuilding of the yard; `ring` begins with its western side, which another building covers."""
    for k, a in enumerate(ring):
        w = Wall(a, ring[(k + 1) % 4], y)
        count = max(1, round(w.length / 3.6))
        step = w.length / count
        for i in range(count):
            hole = [] if k == 0 else [w.hole(step * (i + .5) - .5, step * (i + .5) + .5, .9, 2.3)]
            wall(m, w, DULL, step * i, step * (i + 1), -1.6, high, hole)
            if m.full and hole:
                w.block(m, FRAME, step * (i + .5) - .035, step * (i + .5) + .035, .9, 2.3, -.23, -.12)
                w.block(m, TIN, step * (i + .5) - .55, step * (i + .5) + .55, .87, .925, -.1, .1)
        w.block(m, FOOT, 0, w.length, -1.6, .35, -.05, .06)
        w.solid(m, 0, w.length, -1.6, high)
    hipped(m, ring, y + high, .4, .3, TIN)
