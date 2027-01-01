"""Trinity church: a stone nave with a round apse, a timber cupola and a porch.

Measured from five photographs with one solved camera each: at the width of 8.5 m from the map the eaves are
8.8 m over the north door and the cross ends 21.8 m up. The outline of the map is 4 m shorter than the church
on the photographs, so the bays are drawn together along the nave and all heights are kept.
Guesses: the south windows, how far the western buttress stands out, the open leaf of the wicket in the fence.
"""
import math

from town_kit import DOWN, GLASS, GOLD, IRON, PALE, UP, WHITE, Frame, Hole, circle, ring
from trinity_parts import DARK, FRAME, RUST, VOUSSOIR, Arch, disc, gilt, light, voussoirs
from trinity_yard import CAP, STONE, precinct, shrine

ROOF, WOOD, COPING = 'roof_seam__3c3f42', 'wood_planks__46362c', 'roof_seam__4a3835'
SCALE, DOOR = 'wood_shingle__3b3d40', 'metal_painted__24282b'
WEST = Frame((21, -153.4), (19.6, -145))
END = Frame((37.3, -142.3), (38.6, -150.7))
EAST = Frame(END.at(-END.length / 2, -4.25), END.at(END.length / 2, -4.25))
NORTH, SOUTH = Frame(EAST.b, WEST.a), Frame(WEST.b, EAST.a)
EAVE, RIDGE, GABLE = 8.86, 13.5, 14.25


def bay(m, f, low, eave, peak, sill, tall, apse=False):
    """The curved wall and roof share their end vertices with the nave; `tall` is the height of the window niche."""
    r = f.length / 2
    angles = [-90, -80, -70, -60, -50, -40, -30, -22, -12, 12, 22, 30, 40, 50, 60, 70, 80, 90]
    if not apse:
        angles = [-90, -78, -66, -54, -42, -30, 30, 42, 54, 66, 78, 90]
    arc = lambda d: [f.at(d * math.sin(math.radians(a)), d * math.cos(math.radians(a))) for a in angles]
    edge = arc(r + .2)
    for i, (a, b) in enumerate(zip(arc(r), arc(r)[1:])):
        side = Frame(a, b)
        holes = [light(m, side, 0, sill, 1.5, tall)] if angles[i] == -angles[i + 1] else []
        m.panel(STONE, a, b, low, eave, holes, axis=f.c, u0=r * math.radians(angles[i]))
        m.solid(a, b, .2, low, eave)
        p, q = edge[i:i + 2]
        m.panel(COPING if m.full else ROOF, p, q, eave, eave + .16)
        m.face(ROOF, [(p[0], eave + .16, p[1]), (q[0], eave + .16, q[1]), f.p(0, peak)], UP)
        if apse and angles[i] == 40:
            side.block(m, DARK, -.085, .085, sill + .06, sill + 3.11, .04, .2)
            side.block(m, DARK, -.8, .8, sill + 2.11, sill + 2.27, .06, .24)
            for t in (.46, 2.66) if m.full else ():
                side.block(m, IRON, -.03, .03, sill + t, sill + t + .06, -.05, .05)
        if m.full:
            m.beam(IRON, (p[0], eave + .16, p[1]), f.p(0, peak), .034, .065)
    m.lid(ROOF, edge, eave, DOWN)


def cupola(m, c, y):
    """Octagonal timber drum, scaled dome and open lantern."""
    turn = math.atan2(*NORTH.d[::-1]) + math.pi / 8
    corners = circle(c, 3.2, 8, turn)
    for k, a in enumerate(corners):
        f = Frame(a, corners[(k + 1) % 8])
        across = abs(f.n[0] * NORTH.n[0] + f.n[1] * NORTH.n[1]) > .9
        holes = [Hole(0, y + 11.45, .8, 1.65, .4, 'glass__77828b', .1)] if across else []
        m.panel(WOOD, f.a, f.b, y + 9.3, y + 14, holes)
        if m.full:
            m.beam('wood_planks__7d6c5a', (a[0], y + 9.3, a[1]), (a[0], y + 13.96, a[1]), .17)
            for h in holes:
                rim = [(.4, h.y), (.5, h.y)] + h.top(.1) + [(-.5, h.y), (-.4, h.y)] + h.top()[::-1]
                f.shape(m, DARK, rim, .03, .025)
                f.block(m, DARK, -.03, .03, h.y, h.y + 1.6, -.12, .0)
                f.block(m, DARK, -.39, .39, h.y + 1.05, h.y + 1.11, -.12, .02)
                f.block(m, DARK, -.55, .55, h.y - .08, h.y + .025, -.08, .08)
    dome = [(3.42, 14), (3.42, 14.1), (3.22, 14.4), (3.04, 14.9), (2.68, 15.5), (2.12, 16.05), (1.45, 16.45),
            (.84, 16.7), (.84, 16.9)]
    m.lid(DARK, circle(c, 3.42, 8, turn), y + 14, DOWN)
    ring(m, SCALE, c, [(r, y + h) for r, h in dome], 8, turn=turn, smooth=False)
    if m.full:
        for (r, t), (u, v) in zip(dome[1:-1], dome[2:]):
            for a, b in zip(circle(c, r, 8, turn), circle(c, u, 8, turn)):
                m.beam(IRON, (a[0], y + t, a[1]), (b[0], y + v, b[1]), .07)
    m.lid(SCALE, circle(c, .84, 8, turn), y + 16.9)
    posts = circle(c, .64, 8, turn)
    for k, a in enumerate(posts):
        m.beam(IRON, (a[0], y + 16.88, a[1]), (a[0], y + 18.72, a[1]), .14)
        if m.full:
            f = Frame(a, posts[(k + 1) % 8])
            arch = Hole(0, y + 17, .36, 1.42, .18)
            head = [(.24, y + 18.25), (.24, y + 18.74), (-.24, y + 18.74), (-.24, y + 18.25)]
            f.shape(m, IRON, arch.top()[::-1] + head, .03, .06)
            f.block(m, IRON, -.2, .2, y + 17.18, y + 17.23, -.025, .025)
    cap = [(.92, 18.7), (.95, 18.78), (.74, 18.98), (.76, 19.3), (.68, 19.68), (.45, 20), (.14, 20.2), (.06, 20.42)]
    m.lid(SCALE, circle(c, .92, 8, turn), y + 18.7, DOWN)
    ring(m, SCALE, c, [(r, y + h) for r, h in cap], 8, turn=turn, smooth=False)
    gilt(m, c, y + 20.36, 1.42)


def porch(m, low, y, grade):
    """Lean-to porch: a deep portal with a carved frame and a stepped stone gable over it."""
    f, h = WEST, WEST.length / 2
    p = Frame(f.at(-3, 3), f.at(3, 3))
    floor = grade(*p.c) + .14
    portal = Arch(0, floor, 2.2, 2.75, 1.1, PALE, .7)
    m.panel(STONE, p.a, p.b, low, y + 3.75, [portal])
    if m.full:
        voussoirs(m, p, portal)
        door = Arch(0, floor, 1.36, 2.2, .68)
        p.shape(m, DOOR, [(-.68, floor), (.68, floor)] + door.top(), -.62, .06)
        jamb = [(.86, floor)] + door.top(.18) + [(-.86, floor)]
        p.shape(m, PALE, jamb + [(-.68, floor)] + door.top()[::-1] + [(.68, floor)], -.54, .14)
        for s in (-.34, .34):
            for t, u in ((.15, .75), (.85, 1.45)):
                p.block(m, 'metal_painted__343a3e', s - .24, s + .24, floor + t, floor + u, -.62, -.585)
        p.block(m, IRON, -.02, .02, floor, floor + 2.18, -.62, -.57)
    p.shape(m, COPING, portal.top(.16) + portal.top(.09)[::-1], .55, .515)
    for a, b in ((f.at(-3), p.a), (p.b, f.at(3))):
        side = Frame(a, b)
        near = -1.5 if a == f.at(-3) else 1.5
        m.panel(STONE, a, b, low, y + 3.75, [light(m, side, 0, y + 1.3, 1.02, 1.95)])
        side.shape(m, STONE, [(-1.5, y + 3.75), (1.5, y + 3.75), (near, y + 5.3)], 0)
        side.block(m, CAP, -1.5, 1.55, y + 3.68, y + 3.8, -.05, .09)
        m.solid(a, b, .2, low, y + 4)
    m.solid(p.a, p.b, .2, low, y + 4)
    p.block(m, CAP, -3.08, 3.08, y + 3.62, y + 3.76, -.05, .1)
    m.beam(ROOF, f.p(0, y + 5.38, -.1), p.p(0, y + 3.72, .3), 6.5, .16)
    if m.full:
        for k in range(12):
            s = -3.1 + 6.2 * k / 11
            m.beam(IRON, f.p(s, y + 5.45, 0), p.p(s, y + 3.83, .28), .035, .07)
        m.beam(COPING, p.p(-3.28, y + 3.7, .36), p.p(3.28, y + 3.7, .36), .12)
    if m.full:                                              # the pipe at the corner to the street (t_002)
        line = (y + 3.66, .36), (y + 3.3, .36), (y + 2.95, .09), (grade(*p.at(2.86)) + .2, .09)
        for a, b in zip(line, line[1:]):
            m.beam(DARK, p.p(2.86, *a), p.p(2.86, *b), .1)
        p.block(m, IRON, 2.78, 2.94, y + 2.4, y + 2.45, 0, .16)
    p.block(m, STONE, -1.5, 1.5, y + 3.72, y + 4.2, -.3, .2)
    gable = ((-1.18, 4.2), (1.18, 4.2), (.24, 5.2), (.24, 5.6), (-.24, 5.6), (-.24, 5.2))
    p.shape(m, STONE, [(s, y + t) for s, t in gable], .2, .5)
    for s in (-1, 1):
        p.block(m, CAP, s * 1.34 - .22, s * 1.34 + .22, y + 4.19, y + 4.27, -.34, .25)
        m.beam(CAP, p.p(s * 1.16, y + 4.27, -.05), p.p(s * .24, y + 5.25, -.05), .6, .07)
    p.block(m, CAP, -.31, .31, y + 5.58, y + 5.66, -.35, .26)
    p.shape(m, RUST, [(-.8, y + 4.0), (.8, y + 4.0), (0, y + 5.02)], .23)
    if m.full:
        p.shape(m, 'plain__2f4c6b', [(-.66, y + 4.07), (.66, y + 4.07), (0, y + 4.92)], .255)
        for k in range(9):
            a = math.pi * (k + .5) / 9
            u, v = math.cos(a), math.sin(a)
            far = .68 / (abs(u) * 1.29 + v)
            ray = ((.1, -.02), (far, -.045), (far, .045), (.1, .02))
            p.shape(m, GOLD, [(u * r + v * t, y + 4.1 + v * r - u * t) for r, t in ray], .278)
        p.shape(m, PALE, [(-.2, y + 4.32), (0, y + 4.24), (.2, y + 4.32), (0, y + 4.42)], .3)
        disc(m, p, DOOR, 0, y + 4.33, .06, .325)
        p.block(m, IRON, -.09, .09, y + 5.28, y + 5.5, .12, .22)
    p.block(m, CAP, -1.35, 1.35, low, floor - .02, -.08, .55)


def facade(m, low, y, grade):
    """West gable: brick edges under a metal coping, a niche and a round window."""
    f, h = WEST, WEST.length / 2
    f.wall(m, STONE, -h, h, low, y + 9)
    m.solid(f.a, f.b, .22, low, y + 9)
    f.shape(m, STONE, [(-h, y + 9), (h, y + 9), (0, y + GABLE)], 0, .68)
    f.block(m, RUST, -h, h, y + 8.96, y + 9.06, -.12, .06)
    f.block(m, RUST, -h - .06, h + .06, y + 9.05, y + 9.14, -.12, .11)
    for s in (-1, 1):
        m.beam(COPING, f.p(s * (h + .16), y + 9.0, -.33), f.p(0, y + GABLE + .14, -.33), .98, .1)
        for drop, o in ((.12, .02), (.24, -.02)):
            m.beam(RUST, f.p(s * (h + .1), y + 9.02 - drop, o), f.p(0, y + GABLE + .06 - drop, o), .16, .1)
    gilt(m, f.at(0, -.33), y + GABLE + .16, .9)
    if m.full:
        for mat, r, o in ((VOUSSOIR, .98, .025), (WHITE, .76, .05), (FRAME, .5, .075), (GLASS, .44, .1)):
            disc(m, f, mat, 0, y + 6.8, r, o)
    else:
        disc(m, f, WHITE, 0, y + 6.8, .76, .04)
        disc(m, f, GLASS, 0, y + 6.8, .48, .08)
    for a, b in ((.035, .46), (.46, .035)) if m.full else ():
        f.block(m, FRAME, -a, a, y + 6.8 - b, y + 6.8 + b, .05, .13)
    wide = Arch(0, y + 9.3, 1.24, 2.3, .62)
    f.shape(m, WHITE, [(-.62, y + 9.3), (.62, y + 9.3)] + wide.top(), .035)
    pane = Arch(0, y + 9.36, .92, 1.66, .4)
    f.shape(m, GLASS, [(-.46, y + 9.36), (.46, y + 9.36)] + pane.top(), .07)
    if m.full:
        voussoirs(m, f, wide)
        rim = [(.46, y + 9.36), (.52, y + 9.36)] + pane.top(.06) + [(-.52, y + 9.36), (-.46, y + 9.36)] + pane.top()[::-1]
        f.shape(m, FRAME, rim, .11, .08)
        f.block(m, FRAME, -.03, .03, y + 9.36, y + 11.0, .06, .12)
        f.block(m, FRAME, -.46, .46, y + 10.4, y + 10.46, .05, .115)
        f.block(m, CAP, -.7, .7, y + 9.2, y + 9.31, 0, .14)
        disc(m, f, CAP, 0, y + 11.3, .16, .065)
        disc(m, f, PALE, 0, y + 11.3, .11, .09)
    porch(m, low, y, grade)


def buttress(m, s, low, y, out=1.25):
    """Wedge of masonry beside the side chapel under a strip of metal."""
    side, half = Frame(NORTH.at(s, 0), NORTH.at(s, out)), .33
    h = out / 2
    side.shape(m, STONE, [(-h, low), (h, low), (h, y + 5.3), (-h, y + 6.8)], half, 2 * half)
    m.beam(ROOF, NORTH.p(s, y + 6.91, -.06), NORTH.p(s, y + 5.27, out + .12), 2 * half + .1, .08)
    m.solid(NORTH.at(s, 0), NORTH.at(s, out), half, low, y + 5)


def vestry(m, low, y):
    """The low vestry: one plane of stone with the eastern buttress, a flared roof from the buttress to the chapel."""
    out, east, west = 1.55, -6.56, -5.9
    side, back = Frame(NORTH.at(east), NORTH.at(east, out)), Frame(NORTH.at(west, out), NORTH.at(west))
    h, middle = out / 2, (east + west) / 2
    m.panel(STONE, side.a, side.b, low, y + 5.3, [light(m, side, -.04, y + 1.35, .86, 2.0)])
    side.shape(m, STONE, [(-h, y + 5.3), (h, y + 5.3), (-h, y + 6.8)], 0)
    back.shape(m, STONE, [(-h, y + 2.9), (h, y + 2.9), (h, y + 6.8), (-h, y + 5.3)], 0)
    NORTH.wall(m, STONE, east, west, y + 2.96, y + 5.3, out)
    NORTH.wall(m, STONE, east, -4.36, low, y + 2.96, out)
    m.beam(ROOF, NORTH.p(middle, y + 6.91, -.06), NORTH.p(middle, y + 5.27, out + .12), west - east + .1, .08)
    m.solid(side.a, side.b, .19, low, y + 5)
    m.solid(side.b, NORTH.at(-4.4, out), .2, low, y + 3)
    flare = [(-.02, 4.62), (.3, 4.12), (.62, 3.72), (.96, 3.42), (1.32, 3.21), (1.76, 3.06)]
    if not m.full:
        flare = flare[::2] + flare[-1:]
    slab = [(o - h, y + t) for o, t in flare] + [(o - h, y + t - .09) for o, t in reversed(flare)]
    Frame(NORTH.at(west + .01), NORTH.at(west + .01, out)).shape(m, ROOF, slab, 0, 1.55)
    if m.full:
        for s in (-5.5, -5.05, -4.6):
            for (o, t), (u, v) in zip(flare, flare[1:]):
                m.beam(IRON, NORTH.p(s, y + t + .01, o), NORTH.p(s, y + v + .01, u), .032, .05)
        NORTH.block(m, DARK, -6.3, -4.33, y + 2.95, y + 3.06, 1.66, 1.8)
        m.beam(DARK, NORTH.p(-6.2, y + 2.98, 1.73), NORTH.p(-6.2, y + 2.7, out + .07), .09)
        m.beam(DARK, NORTH.p(-6.2, low, out + .07), NORTH.p(-6.2, y + 2.72, out + .07), .09)


def chapel(m, low, y):
    """The round side chapel between two buttresses, the low vestry in the corner east of it."""
    bay(m, Frame(NORTH.at(-5.42), NORTH.at(-1.7)), low, y + 6.3, y + 8.02, y + 2.67, 3.05)
    buttress(m, -1.37, low, y)
    vestry(m, low, y)


def north_door(m, y, low, grade):
    """The side door under a small arched hood."""
    f, s = NORTH, 3.45
    floor = grade(*f.at(s)) + .1
    door = Arch(s, floor, 1.25, y + 2.2 - floor, .3, DOOR, .27)
    f.block(m, CAP, s - .85, s + .85, low, floor - .02, -.1, .5)
    curve = Arch(s, y + 1.9, 1.9, .55, .3)
    f.shape(m, COPING, curve.top(.05) + curve.top()[::-1], .72, .74)
    if m.full:
        jamb = [(s + .8, floor)] + door.top(.18) + [(s - .8, floor), (s - .625, floor)] + door.top()[::-1] + [(s + .625, floor)]
        f.shape(m, PALE, jamb, .05, .045)
        for x in (s - .9, s + .9):
            m.beam(IRON, f.p(x, y + 1.7, .02), f.p(x, y + 2.17, .66), .04)
        f.block(m, IRON, s - .015, s + .015, floor, y + 2.15, -.26, -.23)
    return door


def nave_side(m, f, sign, y, low, grade):
    """One long wall with its slope of the roof; sign -1 is the north side."""
    if f is NORTH:
        holes = [light(m, f, s, y + 2.67, 1.42, 3.28) for s in (-.02, 3.45)] + [north_door(m, y, low, grade)]
        if m.full:
            holes.extend(light(m, f, 6.2, y + t, .56, .88) for t in (2.55, 5.52))
    else:
        holes = [light(m, f, s, y + 2.67, 1.42, 3.28) for s in (-3.45, .05, 3.6)]
    m.panel(STONE, f.a, f.b, low, y + EAVE, holes)
    m.solid(f.a, f.b, .22, low, y + EAVE)
    a, b = WEST.at(sign * (WEST.length / 2 + .2)), EAST.at(-sign * (EAST.length / 2 + .2))
    m.panel(COPING if m.full else ROOF, *([b, a] if sign < 0 else [a, b]), y + EAVE, y + EAVE + .16)
    m.face(ROOF, [(a[0], y + EAVE + .16, a[1]), (b[0], y + EAVE + .16, b[1]), EAST.p(0, y + RIDGE), WEST.p(0, y + RIDGE)], UP)
    m.lid(ROOF, [a, b, EAST.c, WEST.c], y + EAVE, DOWN)
    if not m.full:
        return
    for k in range(1, 25):
        t = k / 25
        start, end = (tuple(v + (w - v) * t for v, w in zip(p, q)) for p, q in ((a, b), (WEST.c, EAST.c)))
        m.beam(IRON, (start[0], y + EAVE + .16, start[1]), (end[0], y + RIDGE, end[1]), .035, .072)
    m.beam(IRON, WEST.p(0, y + RIDGE + .02, -.8), EAST.p(0, y + RIDGE + .02), .12)
    for x in (-6.66, -.94, 5.72) if f is NORTH else (-5.72, 1.8, 6.6):
        m.beam(DARK, f.p(x, low, .09), f.p(x, y + EAVE - .35, .09), .11)
        m.beam(DARK, f.p(x, y + EAVE - .38, .09), f.p(x, y + EAVE, .24), .11)
        for t in (1.6, 4.4, 7.2):
            f.block(m, IRON, x - .08, x + .08, y + t, y + t + .05, 0, .16)


def build(m, grade):
    y = grade(*WEST.c) - .32
    low = y - 3
    facade(m, low, y, grade)
    bay(m, EAST, low, y + EAVE, y + RIDGE, y + 2.76, 2.5, True)
    gilt(m, EAST.c, y + RIDGE - .06, .85)
    nave_side(m, NORTH, -1, y, low, grade)
    nave_side(m, SOUTH, 1, y, low, grade)
    chapel(m, low, y)
    cupola(m, WEST.at(0, -9.4), y)
    place = NORTH.at(-2.95, 4.2)
    shrine(m, place, NORTH.d, grade(*place))
    precinct(m, grade)


ASSETS = {'trinity-church': ('Троїцька церква', 121848034, build, [])}
