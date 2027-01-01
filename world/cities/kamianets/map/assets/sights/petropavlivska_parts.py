"""The bell tower of Saints Peter and Paul's Orthodox church, and the shapes it shares with the yard.

Photograph peter-paul/22 (30.08.2020) shows its west front squarely: a tall storey with a rayed arch over the
door and a frieze of short posts, a plain attic, a belfry with two columns in each opening, a cornice that
sweeps out, a green dome of diamond sheets and a thin spire. guess: the other three sides repeat the front
without its arch; the door under the arch is seen only in part, through the gate.
"""
import math

from sight_kit import DOWN, Frame, Hole, ball, lathe, ring
from sky import crucifix

WALL, WHITE = 'plaster_worn__dcc391', 'plaster_worn__ebe4d3'
CREAM, PALE = 'plaster_worn__e0c99b', 'plaster_worn__e6d8b8'   # the upper cornice, the capitals of the belfry
SILL = 1.28                                                     # the door of the tower above the street
GREEN, DOME, SEAM = 'roof_tin__2f5a50', 'metal_painted__47766a', 'metal_painted__315a50'
PIPE, GOLD, DARK, ICON = 'metal_painted__2a463f', 'metal_painted__c99a3a', 'plain__1b1917', 'plain__2d4d78'
IRON, DOOR, GLASS, STONE = 'metal_painted__1d1e20', 'wood_planks__4b2a1f', 'glass__20282e', 'stone_rubble__92836a'


def arc(s, y, r, steps, start=0.0, end=math.pi):
    """Points of an arc in a wall, from the right springing over the top to the left one."""
    return [(s + r * math.cos(start + (end - start) * k / steps), y + r * math.sin(start + (end - start) * k / steps))
            for k in range(steps + 1)]


def arch(m, f, mat, s, y, r0, r1, o, deep, steps=20, start=0.0, end=math.pi):
    """A curved band on a wall between the radii r0 and r1."""
    steps = steps if m.full else 6
    f.shape(m, mat, arc(s, y, r1, steps, start, end) + arc(s, y, r0, steps, start, end)[::-1], o, deep)


def square(f, half, o):
    """Four walls of a square body, the first one parallel to `f`; its middle is `o` metres out of f."""
    ring4 = [f.at(s * half, o + t * half) for s, t in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    return [Frame(a, b) for a, b in zip(ring4, ring4[1:] + ring4[:1])]


def skirt(m, mat, f, o, low, high, close=True):
    """A sheet roof between two squares given as (half width, height)."""
    for a, b in zip(square(f, low[0], o), square(f, high[0], o)):
        out = (a.out[0], 2.0, a.out[2])
        m.face(mat, [a.p(-low[0], low[1]), a.p(low[0], low[1]), b.p(high[0], high[1]), b.p(-high[0], high[1])], out)
        a.wall(m, mat, -low[0], low[0], low[1] - .06, low[1])
    ring4 = [f.at(s * low[0], o + t * low[0]) for s, t in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    if close:
        m.lid(WHITE, ring4, low[1] - .06, DOWN)


def pipe(m, points):
    """A rainwater pipe through [(x, y, z), ...] from the gutter to the ground."""
    for a, b in zip(points, points[1:]) if m.full else ():
        m.beam(PIPE, a, b, .085)


def guard(m, w, half, low, high):
    """What stops a walker at a wall: it stands inside the wall, for the yard is narrow."""
    m.solid(w.at(-half, -.25), w.at(half, -.25), .3, low, high)


def tower(m, grade, f, y, half):
    """`f`: the west front; `y`: the level of the street at the gate; `half`: half the side of the tower."""
    body, low = square(f, half, -half), min(grade(*f.at(s, o)) for s in (-half, half) for o in (0, -2 * half)) - 1
    for k, w in enumerate(body):
        w.wall(m, WALL, -half, half, low, y + 8.4, 0, front_holes(m, y) if k == 0 else ())
        if k in (1, 3):
            a, b = (-half + .02, half + .03) if k == 1 else (-half - .03, half - .3)
            w.block(m, STONE, a, b, low, y + 1.75, -.05, .08)
        storey(m, w, y, half, k)
        guard(m, w, half, low, y + 12)
    front(m, f, y)
    skirt(m, GREEN, f, -half, (half + .42, y + 8.41), (half - .2, y + 8.6))
    for w in square(f, half - .18, -half):
        w.wall(m, WALL, -half + .18, half - .18, y + 8.5, y + 9.42)
    skirt(m, GREEN, f, -half, (half - .12, y + 9.46), (half - .5, y + 9.5))
    for w in square(f, half - .47, -half):
        belfry(m, w, y, half - .47)
    skirt(m, GREEN, f, -half, (half - .06, y + 12.28), (1.5, y + 12.85))
    dome(m, f.at(0, -half), y + 12.03, 2.5)
    spire(m, f, f.at(0, -half), y + 14.45)
    drains(m, grade, f, y, half)


def front_holes(m, y):
    """The door and the round window over it."""
    door = Hole(0, y + SILL - .02, 1.5, 4.72 - SILL, 0, back=DOOR, deep=.4)
    return [door] + ([Hole(0, y + 5.72, 1.56, .78, .775, back=ICON, deep=.2)] if m.full else [])


def storey(m, w, y, half, k):
    """String course, frieze of short posts between mouldings, cornice."""
    long = half + .1 if k % 2 == 0 else half
    for y0, y1, o in ((5.36, 5.56, .08), (7.48, 7.6, .07), (7.6, 7.69, .13),
                     (8.02, 8.14, .11), (8.14, 8.25, .2), (8.25, 8.37, .32)):
        if m.full or y0 in (5.36, 7.6, 8.02, 8.25):
            w.block(m, WHITE, -long - o + .1, long + o - .1, y + y0, y + y1, -.05, o)
    if m.full:
        m.face(GREEN, [w.p(-half, y + 5.66, .0), w.p(half, y + 5.66, .0), w.p(half, y + 5.57, .14), w.p(-half, y + 5.57, .14)],
               (w.out[0], 2, w.out[2]))
        m.face(GREEN, [w.p(-half, y + 5.57, .14), w.p(half, y + 5.57, .14), w.p(half, y + 5.55, 0),
                       w.p(-half, y + 5.55, 0)], DOWN)
    for i in range(10 if m.full else 0):
        s = (i - 4.5) * (2 * half - .21) / 9
        w.block(m, WHITE, s - .085, s + .085, y + 7.67, y + 8.04, -.04, .08)
        w.block(m, WHITE, s - .085, s + .085, y + 8.06, y + 8.15, .05, .19)


def front(m, f, y):
    """The rayed arch, its keystone, the round window with a painted icon, the door leaves and steps."""
    c = y + 5.72
    arch(m, f, WHITE, 0, c, 1.82, 1.94, .08, .1)
    arch(m, f, WHITE, 0, c, 1.32, 1.42, .06, .08)
    arch(m, f, WHITE, 0, c, 1.42, 1.56, .12, .14)
    f.shape(m, WHITE, [(-.12, c + 1.5), (.12, c + 1.5), (.19, c + 1.97), (-.19, c + 1.97)], .2, .22)
    for k in range(12 if m.full else 0):                      # a gap, not a ray, under the keystone
        a = math.pi * (k + .5) / 12
        arch(m, f, WHITE, 0, c, .92, 1.26, .05, .07, 1, a - .064, a + .064)
    arch(m, f, 'wood_raw__5a2f22', 0, c + .01, .7, .775, -.08, .1)
    if not m.full:
        f.shape(m, ICON, arc(0, c, .74, 6), .05)
        return
    # The icon is only hinted at: a pale cloth, a gilded ring round a dark middle.
    f.shape(m, 'plain__e4e0d4', [(-.5, c + .1), (.5, c + .1), (.36, c + .45), (0, c + .36), (-.36, c + .45)], -.17)
    f.shape(m, GOLD, arc(0, c + .08, .24, 10), -.155)
    f.shape(m, 'plain__5d3a2a', arc(0, c + .08, .15, 8), -.14)
    f.block(m, WHITE, -.86, -.77, y + SILL, y + 4.75, -.1, .07)
    f.block(m, WHITE, .77, .86, y + SILL, y + 4.75, -.1, .07)
    f.block(m, WHITE, -.95, .95, y + 4.72, y + 4.88, -.1, .12)
    for s in (-.375, .375):
        for y0, y1 in ((1.5, 2.3), (2.45, 3.4), (3.55, 4.5)):
            f.block(m, DOOR, s - .25, s + .25, y + y0, y + y1, -.41, -.34)
        f.block(m, GOLD, s * .24 - .02, s * .24 + .02, y + 2.3, y + 2.53, -.4, -.3)
    f.block(m, DOOR, -.03, .03, y + SILL + .02, y + 4.68, -.41, -.33)


def belfry(m, w, y, half):
    """One side of the open storey: a bay stands out of the wall, two columns stand in its opening."""
    bay, o = 1.68, .12
    w.wall(m, WALL, -half, -bay, y + 9.4, y + 12.24)
    w.wall(m, WALL, bay, half, y + 9.4, y + 12.24)
    w.wall(m, WALL, -bay, bay, y + 9.4, y + 12.24, o, [Hole(0, y + 9.84, 2.0, 1.66, 0, back=DARK, deep=.5)])
    for s, turn in ((-bay, -1), (bay, 1)):
        m.face(WALL, [w.p(s, y + 9.4, 0), w.p(s, y + 9.4, o), w.p(s, y + 12.24, o), w.p(s, y + 12.24, 0)],
               (w.d[0] * turn, 0, w.d[1] * turn))
    for y0, y1, out in ((11.62, 11.72, .05), (11.72, 11.84, .09), (11.84, 11.96, .15), (11.96, 12.1, .22), (12.1, 12.23, .3)):
        if m.full or y0 in (11.72, 12.1):
            w.block(m, CREAM if y0 != 11.72 else WALL, -half - out, half + out, y + y0, y + y1, -.05, out)
            w.block(m, CREAM if y0 != 11.72 else WALL, -bay - out, bay + out, y + y0, y + y1, -.04, out + o - .02)
    for s in (-.49, .49):
        c = w.at(s, -.12 if m.full else .2)
        lathe(m, WALL, c, y + 9.86, [(.19, .1), (.185, .6), (.165, 1.38)], 12)
        if m.full:
            w.block(m, WALL, s - .24, s + .24, y + 9.84, y + 9.97, -.36, .1)
            lathe(m, PALE, c, y + 11.18, [(.17, 0), (.21, .03), (.21, .08), (.18, .1), (.18, .16), (.23, .22), (.23, .33)], 12)
    if not m.full:
        return
    for s in (-1.34, 1.34):
        w.block(m, WHITE, s - .35, s + .35, y + 11.5, y + 11.6, o - .05, o + .05)
    for s in (-.85, 0, .85):                                  # railing and the dark lintel behind the columns
        wide = .3 if s else .29
        w.block(m, IRON, s - wide, s + wide, y + 10.66, y + 10.7, -.355, -.315)
        for i in range(4):
            r = s + (i - 1.5) * wide * .55
            w.block(m, IRON, r - .012, r + .012, y + 9.88, y + 10.78, -.347, -.323)
    w.block(m, WALL, -.99, .99, y + 11.4, y + 11.49, -.36, -.3)


def dome(m, c, y, r):
    """A flattened dome of sheets laid in diamonds; it goes down into the low roof under it."""
    sides, rows = (32, 7) if m.full else (12, 3)
    ring(m, DOME, c, [(r * .98, y - .1), (r, y)], sides)
    flat = lambda a, t, k: (c[0] + r * k * math.cos(a) * math.cos(t), c[1] + r * k * math.sin(a) * math.cos(t))
    at = lambda a, t, k=1.0: (flat(a, t, k)[0], y + r * k * math.sin(t), flat(a, t, k)[1])
    away = lambda p: (p[0] - c[0], p[1] - y, p[2] - c[1])
    top = math.pi / 2 - .1
    for j in range(rows):
        t0, t1 = top * j / rows, top * (j + 1) / rows
        for i in range(sides):
            a, b = 2 * math.pi * i / sides, 2 * math.pi * (i + 1) / sides
            pts = [at(a, t0), at(b, t0), at(b, t1), at(a, t1)]
            normals = [tuple(v / r for v in away(p)) for p in pts]
            m.face(DOME, pts, tuple(sum(p[k] for p in normals) for k in range(3)), None, normals)
    for i in range(16 if m.full else 0):                      # the raised seams
        for turn in (-1, 1):
            line = [at(2 * math.pi * i / 16 + turn * .45 * k / 6 * (1 + k / 6), top * .97 * k / 6, 1.002) for k in range(7)]
            for p, q in zip(line, line[1:]):
                m.beam(SEAM, p, q, .025)


def spire(m, f, c, y):
    """Square pedestal, a thin square spire, a gilded ball and a cross with a slanting lower bar."""
    turn = math.atan2(f.d[1], f.d[0]) + math.pi / 4
    k = math.sqrt(2)
    ring(m, SEAM, c, [(.36 * k, y - .1), (.34 * k, y + 1.2)], 4, turn=turn, smooth=False)
    m.box(SEAM, c, f.d, .4, .4, y + 1.2, y + 1.33, bottom=True)
    ring(m, SEAM, c, [(.19 * k, y + 1.33), (.075 * k, y + 3.28)], 4, turn=turn, smooth=False)
    ball(m, GOLD, (c[0], y + 3.4, c[1]), .14, 10 if m.full else 5)
    at = lambda s, h: (c[0] + f.d[0] * s, y + h, c[1] + f.d[1] * s)
    crucifix(m, GOLD, c, y + 3.4, f.d, 1.12, [(.8, .3)], .06)
    if not m.full:
        return
    m.beam(GOLD, at(-.13, 3.84), at(.13, 3.7), .08)
    for s, h in ((-.3, 4.2), (.3, 4.2), (0, 4.52)):
        for a, b in ((-.05, 0), (.05, 0), (0, .05), (0, -.05)):
            ball(m, GOLD, at(s + a, h + b), .035, 5)
    for i in range(8):
        a = math.pi / 8 + math.pi * i / 4
        m.beam(GOLD, at(.03 * math.cos(a), 4.2 + .03 * math.sin(a)), at(.19 * math.cos(a), 4.2 + .19 * math.sin(a)), .02)


def drains(m, grade, f, y, half):
    """The two rainwater pipes that follow every step of the front."""
    for k in (-1, 1):
        rows = [(half - .04, 12.2, .03), (half - .36, 11.6, -.3), (half - .36, 9.75, -.3), (half - .02, 9.5, .0),
                (half + .0, 8.85, .0), (half + .42, 8.45, .44), (half + .12, 8.0, .28), (half + .1, 5.8, .1),
                (half + .24, 5.5, .22), (half + .14, 5.2, .1), (half + .14, grade(*f.at(k * half, .1)) - y + .3, .1)]
        pipe(m, [f.p(k * s, y + h, o) for s, h, o in rows])
