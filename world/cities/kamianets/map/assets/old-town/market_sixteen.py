"""Polskyi Rynok 16-A (s_019, s_039, s_040, s_113), grey and beige under a red mansard.

A gate with an iron grille, three arched windows under a row of wide ones with balusters, a taller corner bay over
the entrance. The north side: market_sixteen_north.py. A guess: the back. Lettering is not copied.
"""
import math

from front_kit import downpipe
from market_parts import LEDGE, Round, clear_seam, key, ledge, pane, part, rustic
from market_sixteen_north import north_side
from pink_parts import Arch, band, framed, mould, wall
from rows_troitska import clear_wall
from town_kit import GLASS, IRON, WHITE, Frame, ring as turned, wall_to
from zarvanska_upper import surround

BEIGE, SAND, SEAM = 'plaster_worn__c9bfa6', 'plaster_worn__d2c5a0', 'plaster_worn__94896c'
STONE, FRAME, DARK = 'stone_plinth__c9bd9c', 'wood_planks__3a2a26', 'plain__191613'
TILE, PIPE = 'roof_metal_tile__7f2a2b', 'metal_painted__dcdad2'
TOWER, TALL = (4.42, 8.45), 6.0         # the corner bay: its ends and its eave above the string course


def scroll(m, f, s, y, r, turn, o):
    """A spiral of thin iron."""
    line = [(s + turn * r * (1 - k / 11) * math.cos(k * .8), y + r * (1 - k / 11) * math.sin(k * .8)) for k in range(10)]
    for (s0, y0), (s1, y1) in zip(line, line[1:]):
        m.beam(IRON, f.p(s0, y0, o), f.p(s1, y1, o), .024)


def grille(m, f, x):
    """The gate: bars in the middle, scrolls along the sides and in the head, a lattice at the foot."""
    if not m.full:
        return
    o, spring, half = -.22, x.y + x.h - x.arch, x.w / 2
    arc = [(s, y) for s, y in x.top(-.02, 14)]
    for (s0, y0), (s1, y1) in zip(arc, arc[1:]):
        m.beam(IRON, f.p(s0, y0, o), f.p(s1, y1, o), .05)
    for k in range(9):
        s = (k / 8 - .5) * x.w * .56
        m.beam(IRON, f.p(x.s + s, x.y + .04, o), f.p(x.s + s, spring, o), .05 if k in (0, 4, 8) else .024)
    for u in (-1, 1):
        m.beam(IRON, f.p(x.s + u * half * .97, x.y, o), f.p(x.s + u * half * .97, spring, o), .05)
        for k in range(4):
            scroll(m, f, x.s + u * half * .77, x.y + .8 + .42 * k, .2, u * (-1) ** k, o)
        for a, r in ((.32, .2), (.75, .21), (1.2, .2)):
            scroll(m, f, x.s + u * (half - .24) * math.cos(a), spring + (x.arch - .24) * math.sin(a), r, u, o)
        scroll(m, f, x.s + u * .2, spring + .3, .19, u, o)
    for y in (x.y + .05, x.y + .3, x.y + .55, spring, x.y + 1.35):
        m.beam(IRON, f.p(x.s - half, y, o), f.p(x.s + half, y, o), .035)
    for k in (1, 2, 14, 15):
        s = (k / 16 - .5) * x.w
        m.beam(IRON, f.p(x.s + s, x.y, o), f.p(x.s + s, x.y + .55, o), .022)


def shop_window(m, f, x):
    """Dark frames with a fan in the round head."""
    if not m.full:
        return
    spring, o = x.y + x.h - x.arch, -x.deep + .03
    for s in (-.4, .4):
        f.block(m, FRAME, x.s + s - .035, x.s + s + .035, x.y, spring, o, o + .06)
    f.block(m, FRAME, x.s - x.w / 2, x.s + x.w / 2, spring - .05, spring + .05, o, o + .07)
    for a in (.25, .5, .75):
        c, s = math.cos(a * math.pi) * x.arch, math.sin(a * math.pi) * x.arch
        m.beam(FRAME, f.p(x.s + c * .4, spring + s * .4, o + .03), f.p(x.s + c * .98, spring + s * .98, o + .03), .05)
    band(m, f, Round(x.s, x.y, x.w - .1, x.h - .05, x.arch - .05), 0, .05, x.y, .015)


def pier(m, f, s, half, belt, high):
    """A white pilaster on a pedestal with a sunk panel."""
    f.block(m, WHITE, s - half - .06, s + half + .06, belt + .04, belt + .82, -.03, .16)
    f.block(m, LEDGE, s - half - .1, s + half + .1, belt + .82, belt + .87, -.03, .2)
    f.block(m, WHITE, s - half, s + half, belt + .87, belt + high, -.03, .1)
    framed(m, f, s - half + .04, s + half - .04, belt + .18, belt + .68, .06, .19)
    if m.full:
        for y0, y1, o in ((.36, .3, .13), (.2, .1, .15), (.1, 0, .21)):
            f.block(m, WHITE, s - half - o + .1, s + half + o - .1, belt + high - y0, belt + high - y1, -.03, o)


def pair(m, f, s, belt):
    """Two narrow windows with flat arched heads over sunk panels."""
    for x in (pane(s - .68, belt + .9, .82, 1.7, .14), pane(s + .68, belt + .9, .82, 1.7, .14)):
        band(m, f, x, 0, .17, x.y, .07)
        key(m, f, x.s, x.y + x.h + .02, .26, .08, .11)
        f.block(m, WHITE, x.s - .56, x.s + .56, belt + .25, belt + .74, -.03, .05)
        framed(m, f, x.s - .56, x.s + .56, belt + .25, belt + .74, .05, .085)
    ledge(m, f, s - 1.4, s + 1.4, belt + .9)


def dormer(m, f, s, y, back=1.5):
    """A white front with a small pediment, set in the steep slope."""
    o, top = .02, y + 1.38
    part(f, s - .62, s + .62, o).wall(m, WHITE, -.62, .62, y, top, holes=[Arch(0, y + .1, .56, 1.15, 0, GLASS, .1)])
    for u in (-1, 1):
        m.face(WHITE, [f.p(s + u * .62, h, d) for h, d in ((y, o), (top, o), (top, -back), (y, -back))],
               (f.d[0] * u, 0, f.d[1] * u))
        m.face(TILE, [f.p(s + u * .92, top - .02, .2), f.p(s, top + .56, .2), f.p(s, top + .56, -back - .9),
                      f.p(s + u * .92, top - .02, -back)], (f.d[0] * u, 2, f.d[1] * u))
        m.beam(WHITE, f.p(s + u * .84, top + .02, .1), f.p(s, top + .5, .1), .18, .12)
        if m.full:
            f.block(m, WHITE, s + u * .47 - .09, s + u * .47 + .09, top - .28, top - .02, 0, .13)
    f.shape(m, WHITE, [(s - .8, top - .02), (s + .8, top - .02), (s, top + .5)], .06, .06)
    f.block(m, WHITE, s - .84, s + .84, top - .06, top + .06, -.03, .15)
    if m.full:
        f.block(m, FRAME, s - .02, s + .02, y + .1, y + 1.25, -.08, -.04)
        f.block(m, FRAME, s - .28, s + .28, y + .75, y + .79, -.08, -.04)


def tower(m, f, belt, eave):
    """The corner bay above the eave of the house: a top floor and a mansard of its own."""
    s0, s1, top, deep = *TOWER, belt + TALL, -4.0
    corner = [f.at(s, o) for s, o in ((s0, .1), (s1, .1), (s1, deep), (s0, deep))]
    walls = [Frame(a, b) for a, b in zip(corner, corner[1:] + corner[:1])]
    middle = (s0 + s1) / 2
    row = [Arch(u, belt + 4.28, .72, 1.08, 0, GLASS, .08) for u in (-.62, .62)]
    wall(m, walls[0], BEIGE, -walls[0].length / 2, walls[0].length / 2, eave - .3, top, row, FRAME)
    wall(m, walls[1], BEIGE, -walls[1].length / 2, walls[1].length / 2, eave - .3, top, row, FRAME)
    for g in walls[:2]:
        for x in row:
            surround(m, g, x, .16)
        mould(m, g, -g.length / 2, g.length / 2, belt + 4.12, [(-.58, -.46, .05), (-.46, -.24, .1), (-.26, 0, .2)])
    for u in (-1, 1):
        s = u * (walls[1].length / 2 - .28)
        walls[1].block(m, WHITE, s - .25, s + .25, belt + 4.12, top - .36, -.03, .1)
        if m.full:
            walls[1].block(m, WHITE, s - .3, s + .3, top - .85, top - .5, -.03, .15)
    for g in walls[2:]:
        g.wall(m, BEIGE, -g.length / 2, g.length / 2, eave - .3, top)
    for g in walls:
        h = g.length / 2
        mould(m, g, -h, h, top, [(-.5, -.38, .08), (-.38, -.12, .16), (-.14, .03, .32)], (1, 1))
    for s in (s0 + .34, s1 - .28):
        f.block(m, WHITE, s - .25, s + .25, belt + 4.12, top - .36, -.03, .2)
        if m.full:
            f.block(m, WHITE, s - .3, s + .3, top - .85, top - .5, -.03, .25)
    # Two slopes on every side: rows of (inset, height).
    a, b = (s1 - s0) / 2, (.1 - deep) / 2
    centre = Frame(f.at(s0, (.1 + deep) / 2), f.at(s1, (.1 + deep) / 2))
    at = lambda u, v, inset, y: centre.p(u * (a - inset), y, v * (b - inset))
    rows, turns = ((-.2, .02), (.55, 1.75), (1.75, 2.4)), ((-1, 1), (1, 1), (1, -1), (-1, -1))
    for (i0, y0), (i1, y1) in zip(rows, rows[1:]):
        for g, p, q in zip(walls, turns, turns[1:] + turns[:1]):
            m.face(TILE, [at(*p, i0, top + y0), at(*q, i0, top + y0), at(*q, i1, top + y1), at(*p, i1, top + y1)],
                   (g.n[0], .6, g.n[1]))
    m.face(TILE, [at(*p, 1.75, top + 2.4) for p in turns], (0, 1, 0))
    for g in (walls[0], walls[1], walls[3]):
        dormer(m, g, 0, top + .08, .9)


def entrance(m, f, s, foot, y, ground):
    """A barrel hood and a broad flight of steps."""
    count = max(2, round((y - ground) / .16))
    for k in range(count):
        out, high = .32 * k, y - .02 - (y - ground) * k / count
        f.block(m, STONE, s - 1.35 - out, s + 1.4 + min(out, .5), foot, high, 0, 1.15 + out)
    r, base, line = 1.05, y + 2.05, []
    for k in range(9):
        a = math.pi * k / 8
        line.append((s + r * math.cos(a), base + .85 * math.sin(a)))
    for (s0, y0), (s1, y1) in zip(line, line[1:]):
        for side in (1, -1):
            quad = [f.p(s0, y0 - (.03 if side < 0 else 0), .03), f.p(s1, y1 - (.03 if side < 0 else 0), .03),
                    f.p(s1, y1 - (.03 if side < 0 else 0), 1.2), f.p(s0, y0 - (.03 if side < 0 else 0), 1.2)]
            lift = ((s0 + s1) / 2 - s) * side
            m.face('roof_seam__57483f', quad, (f.d[0] * lift, side * .5, f.d[1] * lift))
    for u in (-r, r):
        m.beam(IRON, f.p(s + u, base - .5, .03), f.p(s + u, base, 1.15), .035)


def loggia(m, f, belt, x):
    """A deep opening with broad glazing at its back and balusters across the front."""
    a, b = x.s - x.w / 2, x.s + x.w / 2
    f.block(m, WHITE, a, b, belt + .8, belt + .92, -.28, .02)
    f.block(m, WHITE, a, b, belt + .06, belt + .2, -.28, .02)
    if not m.full:
        f.block(m, WHITE, a, b, belt + .05, belt + .8, -.2, .05)
        return
    for k in range(9):
        s = a + x.w * (k + .5) / 9
        turned(m, WHITE, f.at(s, -.13), [(.05, belt + .19), (.09, belt + .36), (.045, belt + .62), (.07, belt + .82)], 5)
    o = -x.deep + .03
    for s in (a + .04, x.s, b - .04):
        f.block(m, FRAME, s - .05, s + .05, x.y, x.y + x.h, o, o + .07)
    for y in (belt + 1.0, belt + 1.75, x.y + x.h - .05):
        f.block(m, FRAME, a, b, y - .04, y + .04, o, o + .06)


def ground_floor(m, f, foot, floor, belt, street):
    """Banded masonry on a smooth foot: the gate, three windows, the entrance."""
    h, y = f.length / 2, floor + .85
    gate = Round(-6.0, street(-6) + .2, 2.05, belt - 1.2 - street(-6), 1.02, DARK, 1.6)
    shops = [Round(s, y, 1.75, 2.55, .875, GLASS, .3) for s in (-2.45, .55, 3.35)]
    door = Round(6.4, y, 1.6, 2.5, .8, DARK, .9)
    upper = Round(gate.s, y, gate.w, gate.y + gate.h - y, gate.arch, DARK, 1.6)
    m.panel(STONE, f.a, f.b, foot, y, [Arch(gate.s, gate.y, gate.w, y - gate.y, 0, DARK, 1.6)], edge=SAND)
    m.panel(SEAM if m.full else SAND, f.a, f.b, y, belt, [upper, *shops, door], edge=SAND)
    clear_seam(m, f, [gate], y)
    rustic(m, f, SAND, y, belt - .14, [(x, .02) for x in (upper, *shops, door)], .46)
    for x in (gate, *shops, door):
        key(m, f, x.s, x.y + x.h + .03, belt - .2 - x.y - x.h, .2, .07, SAND)
    f.block(m, STONE, gate.s - 1.35, gate.s + 1.35, foot, gate.y - .02, 0, .35)
    grille(m, f, gate)
    for x in shops:
        shop_window(m, f, x)
    entrance(m, f, door.s, foot, y, street(door.s))
    mould(m, f, -h, h, belt, [(-.2, -.08, .1), (-.09, .04, .2)])


def market_sixteen(m, ring, foot, floor, eave, top, grade):
    f = wall_to(ring, (1, .3))
    clear_wall(m, f, floor, eave)
    h, belt = f.length / 2, floor + 4.2
    street = lambda s: grade(*f.at(s, .3))
    ground_floor(m, f, foot - .08, floor, belt, street)
    pairs, wide = (-5.95, 6.4), [Arch(s, belt + .06, 2.2, 2.55, 0, GLASS, .75) for s in (-2.42, .56, 3.33)]
    small = [pane(s + u, belt + .9, .82, 1.7, .14) for s in pairs for u in (-.68, .68)]
    for a, b, holes in ((-h, -3.9, small[:2]), (-3.9, TOWER[0] + .2, wide), (TOWER[0] + .2, h, small[2:])):
        wall(m, f, BEIGE, a, b, belt, eave, holes, FRAME)
    for s in pairs:
        pair(m, f, s, belt)
    for x in wide:
        loggia(m, f, belt, x)
    for s, half in ((-h + .32, .3), (-3.93, .33), (-.93, .26), (2.03, .26), (4.72, .26), (h - .3, .27)):
        pier(m, f, s, half, belt, 3.78)
    for a, b in ((-h + .62, -4.27), (-3.6, -1.2), (-.66, 1.76), (2.3, 4.45), (4.99, h - .58)):
        mould(m, f, a, b, belt + 2.95, [(-.12, -.04, .05), (-.04, .04, .09)])
    if not m.full:                                      # one plain course hides the edge of the roof
        f.block(m, WHITE, -h, TOWER[0], eave - .4, eave - .11, -.05, .27)
    mould(m, f, -h, TOWER[0], eave, [(-.5, -.39, .1), (-.4, -.1, .17), (-.12, .03, .3)])
    for s in (-5.95, -2.45, .55, 3.3):
        dormer(m, f, s, eave + .06)
    tower(m, f, belt, eave)
    north_side(m, ring, foot - .08, floor, belt, eave, grade, pier, pair)
    for s in (-h + .1, -3.55, TOWER[0] + .05):
        downpipe(m, f, s, street(s), eave, PIPE)
    for s in (-1.6, 3.0):                               # broad stacks with tiled caps behind the ridge
        f.block(m, BEIGE, s - 1.0, s + 1.0, top - 1.6, top + .75, -5.6, -4.8)
        f.block(m, WHITE, s - 1.06, s + 1.06, top + .55, top + .8, -5.66, -4.74)
        f.block(m, TILE, s - 1.15, s + 1.15, top + .8, top + 1.0, -5.8, -4.6)
