"""Town Hall of the Polish magistrate on the Polish Market: two storeys, an arcade with a terrace
towards the street, a tower with a clock. Storeys and tiers are measured on photographs against the
mapped length of the house."""
import math

import old_houses
from castle_kit import DARK
from town_kit import (DOWN, GLASS, GOLD, IRON, PALE, RUBBLE, UP, WHITE, Frame, Hole, annulus, ball, balustrade,
                      circle, pole, ring)

PEACH, ORANGE, YELLOW = 'plaster_worn__e0ad82', 'plaster_worn__c98452', 'plaster_worn__e6c07c'
RED, DOME = 'roof_seam__8c332b', 'wood_shingle__3b3a3c'
BODY = [(-111.3, 139.7), (-106.1, 119.7), (-109.6, 118.9), (-107.0, 108.5), (-99.0, 110.7), (-100.7, 117.3),
        (-94.1, 119.0), (-88.1, 120.3), (-94.2, 144.1)]
TOWER = [(-99.0, 110.7), (-92.4, 112.4), (-94.1, 119.0), (-100.7, 117.3)]
WINDOW = {'window': [1.05, 1.5], 'arch': 0}


def body(m, grade):
    y = max(grade(*p) for p in BODY) + .12
    spec = {'base': y, 'socle': .35, 'floors': [3.9, 4.3], 'wall': PEACH, 'trim': WHITE, 'roof': RED, 'pitch': 23, 'step': 3.6,
            'window': [1.05, 1.55], 'chimneys': 3, 'chimney': WHITE, 'cornice': .5, 'corners': False, 'doors': {},
            'storeys': {'0': {'window': [.85, .95]}}, 'socleMat': RUBBLE}
    sides = old_houses.edges(old_houses.outward(BODY))
    faces = {}
    for k, (a, b, length, d, n) in enumerate(sides):
        if n[0] < -.9 and length > 15:
            faces[str(k)] = {'storeys': {'0': {'skip': range(9)}, '1': {'skip': [2, 3]}}, 'bays': 6, 'doors': {}}
        elif n[0] < -.9:                                   # the south part: one window over a small one
            faces[str(k)] = {'bays': 1, 'doors': {}}
        elif n[1] > .9 or n[0] > .9:
            faces[str(k)] = {'bays': max(1, round(length / 4)), 'doors': {}}
        else:
            faces[str(k)] = {'doors': {}}
    foot, floor, eave, top = old_houses.house(m, BODY, {**spec, 'faces': faces}, grade, hole=Hole)
    west = Frame((-106.1, 119.7), (-111.3, 139.7))
    terrace(m, west, floor, eave, grade)
    for k in range(len(BODY)):
        a, b = BODY[k], BODY[(k + 1) % len(BODY)]
        m.solid(a, b, .35, foot, eave)
    return floor, eave


def terrace(m, west, floor, eave, grade):
    """Four arches of white stone, the terrace over them and the stair at its south end."""
    deep, h = 3.6, west.length / 2
    s0, s1, y = -h, h - 4.2, floor + 3.7
    ground = min(grade(*west.at(s, deep)) for s in (s0, 0, s1)) - .8
    step = (s1 - s0) / 4
    front = Frame(west.at(s0, deep), west.at(s1, deep))
    arches = [Hole(-(s1 - s0) / 2 + step * (k + .5), floor - .3, step - .95, 3.2, 1.45, back='open', deep=.6) for k in range(4)]
    m.panel(PALE, front.a, front.b, ground, y, arches)
    side = Frame(front.b, west.at(s1))
    side.wall(m, PALE, -deep / 2, deep / 2, ground, y, 0, [Hole(0, floor - .3, 2.0, 2.7, 1.0, back='open', deep=.5)])
    west.wall(m, RUBBLE, s0, s1, ground, y, .04)
    m.lid(PALE, [west.at(s0), west.at(s1), west.at(s1, deep + .15), west.at(s0, deep + .15)], y)
    m.lid(WHITE, [west.at(s0), west.at(s1), west.at(s1, deep), west.at(s0, deep)], y - .45, DOWN)
    m.lid('floor_stone_rubble__848074', [west.at(s0), west.at(s1), west.at(s1, deep), west.at(s0, deep)], floor - .28)
    west.block(m, PALE, s0, s1, y - .2, y + .02, deep, deep + .2)
    balustrade(m, PALE, west.at(s0, deep), west.at(s1, deep), y)
    balustrade(m, PALE, west.at(s0, 0), west.at(s0, deep), y, post=4)
    for k in range(5):
        c = front.at(-(s1 - s0) / 2 + step * k, -.3)
        m.solid((c[0] - .3, c[1]), (c[0] + .3, c[1]), .3, ground, y)
    # stair along the wall, down to the square
    low = grade(*west.at(h, 1.0))
    count = 20
    for k in range(count if m.full else 6):
        n = count if m.full else 6
        t0, t1 = s1 + (4.2 + 1.6) * k / n, s1 + (4.2 + 1.6) * (k + 1) / n
        west.block(m, PALE, t0, t1, low - .8, y - (y - low) * (k + .5) / n, .0, 1.9)
    for o in (1.9,):
        a, b = west.p(s1, y + .95, o), west.p(s1 + 5.8, low + 1.0, o)
        m.beam(PALE, a, b, .26, .16)
        for k in range(17 if m.full else 0):
            t = (k + .5) / 17
            x, top, z = (p + (q - p) * t for p, q in zip(a, b))
            m.box(PALE, (x, z), west.d, .07, .07, top - 1.0, top - .06)
    m.deck(1.6, [*west.at(s0 + .3, 1.8), y], [*west.at(s1, 1.8), y])
    m.deck(.95, [*west.at(s1 - .1, .95), y], [*west.at(s1 + 5.9, .95), low + .05])
    m.solid(west.at(s0, deep), west.at(s1, deep), .12, y, y + 1.0)
    # pediment, the door and the plaque over it
    peak, half, mid = 2.6, 3.6, (s0 + s1) / 2 + .6
    west.shape(m, PEACH, [(mid - half, eave), (mid + half, eave), (mid, eave + peak)], .12, .6)
    for a, b in (((mid - half - .3, eave - .05), (mid, eave + peak + .18)), ((mid + half + .3, eave - .05), (mid, eave + peak + .18))):
        m.beam(WHITE, west.p(a[0], a[1], .25), west.p(b[0], b[1], .25), .3, .26)
        ridge = west.p(mid, eave + peak + .3, -7.0)
        m.face(RED, [west.p(a[0], a[1] + .16, .4), west.p(b[0], b[1] + .16, .4), ridge], (0, 1, 0))
    west.shape(m, WHITE, [(mid + .55 * math.cos(math.pi * k / 6), eave + 1.0 + .55 * math.sin(math.pi * k / 6)) for k in range(12)], .16)
    west.wall(m, 'wood_planks__4c3426', mid - .6, mid + .6, y, y + 2.3, .05)
    west.wall(m, 'stone_plinth__6d2f27', mid - .85, mid + .85, y + 2.45, y + 4.0, .06)
    for s in (-.72, .72):
        west.block(m, WHITE, mid + s - .1, mid + s + .1, y, y + 2.4, .0, .1)


def square(m, mat, c, wide, y0, y1, turn, grow=0.0, openings=None):
    """Four walls of a tower; `openings(k)` gives the holes of side k (north, east, south, west)."""
    low = [(c[0] + wide / 2 * math.sqrt(2) * math.cos(turn + math.pi * (k * .5 + 1.25)),
            c[1] + wide / 2 * math.sqrt(2) * math.sin(turn + math.pi * (k * .5 + 1.25))) for k in range(4)]
    k1 = (wide + grow) / wide
    high = [(c[0] + (p[0] - c[0]) * k1, c[1] + (p[1] - c[1]) * k1) for p in low]
    for k in range(4):
        # Seen from outside the walls run against the order of the corners.
        a, b = (k + 1) % 4, k
        m.panel(mat, low[a], low[b], y0, y1, openings(k) if openings else (), high[a], high[b])
    return high


def slab(m, mat, c, wide, y0, y1, turn):
    corners = square(m, mat, c, wide, y0, y1, turn)
    m.lid(mat, corners, y1)
    m.lid(mat, corners, y0, DOWN)
    return corners


def tower(m, grade):
    c = tuple(sum(p[k] for p in TOWER) / 4 for k in (0, 1))
    turn = math.atan2(TOWER[1][1] - TOWER[0][1], TOWER[1][0] - TOWER[0][0])
    g = min(grade(*p) for p in TOWER)
    wide = math.dist(TOWER[0], TOWER[1]) + .1
    square(m, RUBBLE, c, wide + .7, g - 1.2, g + 3.6, turn, -.5)
    tall = lambda k: [Hole(0, g + 4.6, 1.5, 3.4, .75, back=GLASS, deep=.35, trim=WHITE),
                      Hole(0, g + 9.4, 1.15, 1.9, .5, back=GLASS, deep=.3, trim=WHITE)] if k in (0, 1) else []
    square(m, ORANGE, c, wide, g + 3.6, g + 12.0, turn, openings=tall)
    slab(m, WHITE, c, wide + .25, g + 12.0, g + 12.25, turn)
    square(m, ORANGE, c, wide, g + 12.25, g + 14.6, turn, openings=lambda k: [
        Hole(0, g + 12.8, 1.0, 1.0, .5, back='plain__3a2a24', deep=.25)])
    corners = square(m, ORANGE, c, wide, g + 14.55, g + 14.6, turn)
    if m.full:                                   # grey quoins
        for p in corners:
            for i in range(11):
                w = .5 if i % 2 else .34
                m.box('stone_plinth__8b8578', (c[0] + (p[0] - c[0]) * .985, c[1] + (p[1] - c[1]) * .985),
                      (math.cos(turn), math.sin(turn)), w, .84 - w, g + 3.7 + i * .98, g + 4.4 + i * .98)
    gallery = g + 15.4
    for k in range(4):                           # brackets under the gallery
        a = turn + math.pi / 2 * k
        n, d = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
        for i in range(6):
            s = (i / 5 - .5) * (wide - .4)
            p = (c[0] + n[0] * (wide / 2 + .55) + d[0] * s, c[1] + n[1] * (wide / 2 + .55) + d[1] * s)
            m.box(WHITE, p, n, .6, .19, g + 14.75, gallery - .2, bottom=True)
            if m.full:
                m.box(WHITE, (p[0] - n[0] * .3, p[1] - n[1] * .3), n, .3, .17, g + 14.35, g + 14.75, bottom=True)
    edge = slab(m, WHITE, c, wide + 2.5, gallery - .22, gallery, turn)
    inset = [(c[0] + (p[0] - c[0]) * .965, c[1] + (p[1] - c[1]) * .965) for p in edge]
    for k in range(4):
        balustrade(m, WHITE, inset[(k + 1) % 4], inset[k], gallery, 1.05, 1.9)
    w, y = 5.5, gallery                          # belfry with twin openings
    square(m, YELLOW, c, w, y, y + 5.3, turn, openings=lambda k: [
        Hole(s, y + 1.6, 1.0, 2.3, .5, back=DARK, deep=.5, trim=WHITE) for s in (-.95, .95)])
    pilasters(m, c, w, y, y + 5.1, turn, .62)
    slab(m, WHITE, c, w + .5, y + 5.1, y + 5.45, turn)
    w, y = 4.8, gallery + 5.45                   # clock
    square(m, YELLOW, c, w, y, y + 4.9, turn, openings=lambda k: [Hole(0, y + .15, 1.1, 1.7, 0, back=DARK, deep=.3, trim=WHITE)])
    pilasters(m, c, w, y, y + 4.7, turn, .5)
    slab(m, WHITE, c, w + .5, y + 4.6, y + 4.8, turn)
    slab(m, WHITE, c, w + 1.0, y + 4.8, y + 5.1, turn)
    for k in range(4):
        a = turn + math.pi / 2 * k
        n, d = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
        centre = (c[0] + n[0] * (w / 2 + .02), c[1] + n[1] * (w / 2 + .02))
        f = Frame((centre[0] + d[0], centre[1] + d[1]), (centre[0] - d[0], centre[1] - d[1]))
        dial = lambda r, sides=20: [(r * math.cos(2 * math.pi * i / sides), y + 3.2 + r * math.sin(2 * math.pi * i / sides)) for i in range(sides)]
        f.shape(m, GOLD, dial(1.02), .04)
        f.shape(m, 'plain__26282c', dial(.92), .06)
        if m.full:
            for i in range(12):
                t = math.pi * i / 6
                f.shape(m, GOLD, [(.78 * math.cos(t) + u, y + 3.2 + .78 * math.sin(t) + v) for u, v in ((-.05, -.05), (.05, -.05), (.05, .05), (-.05, .05))], .08)
            m.beam(GOLD, f.p(0, y + 3.2, .1), f.p(-.28, y + 3.55, .1), .07)
            m.beam(GOLD, f.p(0, y + 3.2, .1), f.p(.38, y + 3.75, .1), .05)
        s = .95                                  # little balcony under the dial
        f.block(m, WHITE, -s, s, y - .02, y + .14, 0, .75)
        if m.full:
            balustrade(m, WHITE, f.at(-s, .68), f.at(s, .68), y + .14, .85, 2.0)
    helmet(m, c, w, y + 5.1, turn)


def pilasters(m, c, w, y0, y1, turn, wide):
    for k in range(4):
        a = turn + math.pi / 4 + math.pi / 2 * k
        r = w / math.sqrt(2) - wide * .55
        p = (c[0] + r * math.cos(a), c[1] + r * math.sin(a))
        m.box(WHITE, p, (math.cos(turn), math.sin(turn)), wide / 2 + .07, wide / 2 + .07, y0, y1)


def helmet(m, c, w, y, turn):
    """Four-sided dome of dark scales, an open lantern, an onion, a gilded weathercock."""
    four = lambda rows: ring(m, DOME, c, [(r * math.sqrt(2), y + h) for r, h in rows], 4, turn=turn + math.pi / 4, smooth=False)
    four([(w / 2 + .55, 0), (w / 2 + .35, .5), (w / 2 + .1, 1.25), (w / 2 - .45, 2.0), (w / 2 - 1.2, 2.55), (.95, 2.8)])
    eight = lambda rows, mat=DOME: ring(m, mat, c, [(r, y + h) for r, h in rows], 8, turn=math.pi / 8 + turn)
    eight([(1.15, 2.8), (1.15, 3.0)])
    annulus(m, DOME, c, .1, 1.15, y + 3.0, 8, UP, math.pi / 8 + turn)
    for p in circle(c, .85, 8, math.pi / 8 + turn):
        m.box(DOME, p, (1, 0), .11, .11, y + 3.0, y + 4.6)
    ring(m, 'plain__17181a', c, [(.55, y + 3.0), (.55, y + 4.6)], 6)
    annulus(m, DOME, c, .1, 1.2, y + 4.6, 8, DOWN, math.pi / 8 + turn)
    eight([(1.2, 4.6), (1.2, 4.75), (.75, 4.95), (.62, 5.2), (1.05, 5.65), (1.12, 6.0), (.9, 6.4), (.42, 6.8), (.12, 7.2), (.05, 7.9)])
    top = y + 7.9
    ball(m, GOLD, (c[0], top, c[1]), .16)
    d = (math.cos(turn), math.sin(turn))
    pole(m, IRON, c, top - .2, d, 1.3, .06, (.3, 1.23, 1.35))
    f = Frame((c[0] - d[0], c[1] - d[1]), (c[0] + d[0], c[1] + d[1]))
    for flip in (1, -1):
        g = f if flip > 0 else Frame(f.b, f.a)
        g.shape(m, GOLD, [(s * flip, top + h) for s, h in ((-.35, .9), (.1, .8), (.42, 1.15), (.2, 1.2), (.05, 1.08), (-.3, 1.4))], .01)


def build(m, grade):
    body(m, grade)
    tower(m, grade)
    g = min(grade(*p) for p in TOWER)
    for k in range(4):
        m.solid(TOWER[k], TOWER[(k + 1) % 4], .5, g - 1, g + 30)
