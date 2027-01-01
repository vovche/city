"""The door of Lesi Ukrainky 55 with its forged canopy, the gate and the fences beside the house, the pavement in front."""
import math

from lesi_55_parts import BROWN, GLASS, IRON, ROUGH, SLATE, STONE, Wall, disc, plane, sash, sheet
from sight_kit import leaves, shade

PANEL, STEEL, KERB = 'plaster_worn__bdb9aa', 'metal_painted__6f7a80', 'stone_plinth__c9c7bf'
PAVING, CANOPY = 'floor_cobble_setts__b0a49b', 'roof_tin__8f9a9f'
LEAF, POST = 'metal_painted__a7aaa0', 'metal_painted__7d827f'
NEAR, END = 3.08, 8.3                                       # the kerb of the pavement, the edge of the street
LEFT, RIGHT, SILL, HEAD, BACK = 13.0, 14.72, -.88, 3.0, -.28


def door(m, f):
    """Two leaves with raised panels under a barred light (photograph 00, 2015)."""
    c = (LEFT + RIGHT) / 2
    if not m.full:
        f.block(m, BROWN, LEFT + .05, RIGHT - .05, SILL, 2.5, -.05, .2)
        f.block(m, GLASS, LEFT + .05, RIGHT - .05, 2.5, HEAD, -.05, .19)
        return
    for s, sign in ((LEFT, 1), (RIGHT, -1)):
        m.face(STONE, [f.p(s, SILL, BACK - .02), f.p(s, SILL, .22), f.p(s, 0, .22), f.p(s, 0, BACK - .02)],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    f.block(m, STONE, LEFT - .02, RIGHT + .02, SILL - .8, SILL, BACK - .1, .34)
    f.block(m, shade(BROWN, .8), LEFT, RIGHT, SILL, HEAD - .01, BACK - .08, BACK)
    lit, deep = shade(BROWN, 1.18), shade(BROWN, .7)
    part = lambda a, b, u, v, o, mat=BROWN: f.block(m, mat, a, b, u, v, BACK - .01, BACK + o)
    for a, b in ((LEFT, LEFT + .13), (RIGHT - .13, RIGHT)):
        part(a, b, SILL, HEAD - .01, .12)
    part(LEFT + .13, RIGHT - .13, 2.42, 2.55, .13)
    part(LEFT + .13, RIGHT - .13, HEAD - .1, HEAD - .01, .12)
    part(LEFT + .13, RIGHT - .13, 2.55, HEAD - .1, .015, GLASS)
    for k in range(1, 6):
        s = LEFT + .13 + (RIGHT - LEFT - .26) * k / 6
        part(s - .015, s + .015, 2.55, HEAD - .1, .06)
    part(c - .04, c + .04, SILL + .02, 2.42, .1, lit)
    disc(m, f, lit, c, 2.36, .06, BACK + .13, .04)
    for k in (-1, 1):
        a, b = sorted((c + k * .05, c + k * (RIGHT - LEFT - .28) / 2))
        part(a, b, SILL + .02, 2.41, .035)
        middle = (a + b) / 2
        for u, v, half in ((1.82, 2.3, .13), (.72, 1.6, .27), (.1, .55, .27), (-.72, -.08, .27)):
            for s in (middle - .17, middle + .17) if half < .2 else (middle,):
                part(s - half, s + half, u, v, .055, lit)
                part(s - half + .04, s + half - .04, u + .04, v - .04, .06, deep)
                part(s - half + .09, s + half - .09, u + .09, v - .09, .085)
        for y in (.63, 1.71):
            part(a + .02, b - .02, y - .035, y + .035, .07, lit)
    f.tube(m, 'metal_painted__b09a5a', [(c + .1, .28, BACK + .13), (c + .1, .62, BACK + .13)], .03)


def scroll(m, points, width=.022):
    for a, b in zip(points, points[1:]):
        m.beam(IRON, a, b, width)


def curl(f, s, y, o, r, turns=1.4, sign=1, along=True):
    """A spiral of iron: in the plane of the wall or square to it."""
    out = []
    for k in range(11):
        t = k / 10
        a, q = math.pi * 2 * turns * t, r * (1 - .75 * t)
        u, v = sign * q * math.cos(a), q * math.sin(a)
        out.append(f.p(s + u, y + v, o) if along else f.p(s, y + v, o + u))
    return out


def canopy(m, f, grade):
    """A low gable of sheet metal from the wall to two forged posts at the edge of the pavement (photographs 00, 03, 04)."""
    c, half, low, top, near, far = 13.86, 1.5, 3.0, 3.42, .2, 2.95
    for k in (-1, 1):
        sheet(m, CANOPY, [f.p(c + k * half, low, near), f.p(c, top, near), f.p(c, top, far), f.p(c + k * half, low, far)], .03)
    for s in (12.5, 15.2):
        y = grade(*f.at(s, 2.65)) - f.y
        if not m.full:
            f.block(m, IRON, s - .05, s + .05, y - .2, low, 2.6, 2.7)
            continue
        for u, v in ((-.05, 0), (.05, 0), (0, .06)):
            f.tube(m, IRON, [(s + u, y - .1, 2.65 + v), (s + u, low + .02, 2.65 + v)], .024)
        for h in (.5, 1.25, 2.6):
            f.block(m, IRON, s - .08, s + .08, y + h, y + h + .03, 2.6, 2.75)
        for k in (-1, 1):
            f.tube(m, IRON, [(s + k * .22, y - .04, 2.65), (s + k * .1, y + .35, 2.65), (s + k * .05, y + .75, 2.65)], .025)
            f.tube(m, IRON, [(s, y - .04, 2.65 + k * .2), (s, y + .7, 2.65 + k * .03)], .025)
            scroll(m, curl(f, s + k * .14, y + 1.2, 2.65, .1, 1.2, k))
        m.solid(f.at(s - .08, 2.65), f.at(s + .08, 2.65), .08, f.y + y, f.y + y + 2.5)
    if not m.full:
        return
    for s in (c - half + .06, c + half - .06):
        f.tube(m, IRON, [(s, low - .05, near), (s, low - .05, far - .06)], .04)
        f.tube(m, IRON, [(s, 2.1, near + .03), (s, 2.55, near + .12), (s, low - .06, near + .75)], .03)
        scroll(m, curl(f, s, 2.62, near + .3, .19, 1.5, 1, False))
        scroll(m, curl(f, s, 2.25, near + .14, .1, 1.3, 1, False))
        for k in range(14):                                 # the sawn fringe under the edges
            o = near + .1 + .19 * k
            for sign in (1, -1):
                m.face(IRON, [f.p(s, low - .05, o), f.p(s, low - .05, o + .19), f.p(s, low - .17, o + .095)],
                       (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    for o in (near + .05, far - .06):
        f.tube(m, IRON, [(c - half + .06, low - .05, o), (c + half - .06, low - .05, o)], .04)
        f.tube(m, IRON, [(c - half + .06, low - .03, o), (c, top - .05, o), (c + half - .06, low - .03, o)], .03)
    for k in range(-5, 6):
        s = c + k * .24
        f.tube(m, IRON, [(s, low - .05, far - .06), (s, top - .07 - abs(k) * .068, far - .06)], .018)
    for k in (-1, 1):
        scroll(m, curl(f, c + k * .5, low + .12, far - .02, .09, 1.2, k))


def gate(m, f, s0, s1, grade):
    """The grey sheet-iron gate of the yard: two leaves of ribbed sheets, a thick round post at the house."""
    y = min(grade(*f.at(s)) for s in (s0, s1)) - f.y
    top = y + 2.6
    f.block(m, STEEL, s0, s1, y + .06, top, -.03, .0)
    if m.full:
        count = round((s1 - s0) / .16)
        for k in range(count):
            s = s0 + (s1 - s0) * (k + .5) / count
            f.block(m, shade(STEEL, 1.1), s - .035, s + .035, y + .08, top - .02, -.01, .025)
        for s in (s0 + .03, (s0 + s1) / 2, s1 - .03):
            f.block(m, shade(STEEL, .85), s - .04, s + .04, y + .05, top + .02, -.04, .04)
    f.block(m, shade(STEEL, 1.2), s1 - .01, s1 + .19, y - .6, top + .5, -.12, .05)
    f.block(m, shade(STEEL, .85), s0 - .14, s0 + .01, y - .6, top + .1, -.1, .07)
    f.solid(m, s0, s1, y, y + 2.6, -.05, .1)


def concrete(m, f, s0, s1, grade, height=1.95):
    """A fence of pale concrete panels between posts, stepping with the ground."""
    count = max(1, round((s1 - s0) / 2.5))
    for k in range(count):
        a, b = (s0 + (s1 - s0) * q / count for q in (k, k + 1))
        ground = [grade(*f.at(s)) - f.y for s in (a, b)]
        top = max(ground) + height
        f.block(m, PANEL, a, b, min(ground) - .6, top, -.12, 0)
        f.block(m, PANEL, a - .09, a + .09, min(ground) - .6, top + .05, -.16, .05)
        if m.full:
            f.block(m, shade(PANEL, .9), a + .09, b - .09, max(ground) + .4, max(ground) + .47, -.02, .02)
            f.block(m, shade(PANEL, .94), a + .3, b - .3, max(ground) + .7, top - .2, -.02, .025)
        f.solid(m, a, b, min(ground), top, -.06, .1)


def pavement(m, f, s0, s1, grade):
    """Small clay-grey setts in front of the house between the wall and a pale kerb, 4 cm over the ground."""
    count = round((s1 - s0) / 2)
    rows = (.0, 1.5, 2.95)
    at = lambda s, o: (f.at(s, o)[0], grade(*f.at(s, o)) + .04, f.at(s, o)[1])
    for k in range(count):
        a, b = (s0 + (s1 - s0) * q / count for q in (k, k + 1))
        for u, v in zip(rows, rows[1:]):
            m.face(PAVING, [at(a, u), at(b, u), at(b, v), at(a, v)], (0, 1, 0))
        if m.full:
            p, q = at(a, 3.02), at(b, 3.02)
            m.beam(KERB, (p[0], p[1] - .06, p[2]), (q[0], q[1] - .06, q[2]), .12, .2)


def path(m, f, s0, s1, grade, sides, across=()):
    """Setts from the pavement to the street with pale kerbs at the places `sides`, low sills at the distances `across`."""
    at = lambda s, o, up=.04: (f.at(s, o)[0], grade(*f.at(s, o)) + up, f.at(s, o)[1])
    rows, middle = [NEAR + (END - NEAR) * k / 3 for k in range(4)], (s0 + s1) / 2
    for u, v in zip(rows, rows[1:]):
        for a, b in ((s0, middle), (middle, s1)):
            m.face(PAVING, [at(a, u), at(b, u), at(b, v), at(a, v)], (0, 1, 0))
        for s in sides if m.full else ():
            m.beam(KERB, at(s, u, .0), at(s, v, .0), .14, .24)
    for o in across if m.full else ():
        m.beam(shade(KERB, .8), at(s0, o, .0), at(s1, o, .0), .12, .13)


def outbuilding(m, f, grade):
    """The low building with a gable and a grey roof far behind the gate. guess: everything but its height and right end."""
    a, b, front, back = -5.6, -.1, -15.6, -22.6
    zero = min(grade(*f.at(s, o)) for s in (a, b) for o in (front, back)) - .9
    low, top, c = grade(*f.at(b, front)) + 3.25 - f.y, grade(*f.at(b, front)) + 4.25 - f.y, (a + b) / 2
    corners = [f.at(a, front), f.at(b, front), f.at(b, back), f.at(a, back)]
    for k in range(4):
        w = Wall(corners[k], corners[(k + 1) % 4], f.y)
        floor = grade(*w.at(w.length / 2)) - f.y
        places = (1.5, 4.0) if k % 2 == 0 else (2.0, 5.0)
        holes = [sash(m, w, s - .5, s + .5, floor + 1.0, floor + 2.2, floor + 1.8) for s in places]
        plane(m, w, ROUGH, 0, w.length, zero - f.y, low, 0, holes)
        if k % 2 == 0:
            half = w.length / 2
            m.face(ROUGH, [w.p(0, low), w.p(2 * half, low), w.p(half, top)], w.f.out)
        w.solid(m, 0, w.length, zero - f.y, low)
    slope = (top - low) / (b - c)
    for k in (-1, 1):
        edge = c + k * (b - c + .35)
        sheet(m, SLATE, [f.p(edge, low - .35 * slope + .1, front + .35), f.p(c, top + .1, front + .35),
                         f.p(c, top + .1, back - .35), f.p(edge, low - .35 * slope + .1, back - .35)], .09)


def enclosure(m, line, f, grade):
    """guess: the concrete fence goes on round the mapped yard, up to the back corner of the house."""
    north, east = -line.length + f.length, -23.6
    corners = [f.at(f.length - .1, -11.3), f.at(f.length - .1, east), f.at(north + .1, east), f.at(north + .1, -.05)]
    for a, b in zip(corners, corners[1:]):
        w = Wall(a, b, f.y)
        concrete(m, w, 0, w.length, grade)


def yard(m, line, f, grade):
    """`line` is the whole mapped front, `f` the front of the house on its southern part."""
    start = line.length - f.length
    canopy(m, f, grade)
    outbuilding(m, f, grade)
    enclosure(m, line, f, grade)
    gate(m, line, start - 3.3, start - .2, grade)
    concrete(m, line, 0, start - 3.4, grade)
    end = f.length
    concrete(m, f, end + .1, end + 1.0, grade)
    y = grade(*f.at(end + 1.5)) - f.y
    f.block(m, LEAF, end + 1.12, end + 2.1, y - .1, y + 1.95, -.08, -.03)
    for a, b in ((end + .98, end + 1.14), (end + 2.08, end + 2.24)):    # steel posts close the joints with the panels
        f.block(m, POST, a, b, y - .6, y + 2.02, -.15, .07)
    if m.full:
        f.block(m, shade(LEAF, .85), end + 1.14, end + 2.08, y + .9, y + .96, -.09, -.015)
        f.block(m, POST, end + 1.14, end + 2.08, y + 1.93, y + 1.98, -.1, -.01)
    f.solid(m, end + 1.05, end + 2.15, y, y + 2, -.05, .1)
    concrete(m, f, end + 2.22, end + 6.6, grade)
    pavement(m, f, -3.4, end + 6.2, grade)
    path(m, f, 12.75, 15.75, grade, (15.82,), (6.1,))
    path(m, f, -3.4, -.4, grade, (-.33,))
    for s, o, r, high in ((11.8, 3.85, .62, .95), (12.2, 4.75, .42, .75), (16.6, 3.75, .5, .8)):     # clipped bushes by the door
        leaves(m, f.at(s, o), grade(*f.at(s, o)) - .05, r, high, 'plain__3f5a2c')
