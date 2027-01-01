"""Parts of the house at Lesi Ukrainky street 34: windows, lintels, flat piers, belt, patterned courses and the cornice.

Heights are metres over the top of the plinth. Colours: sunlit places of photographs a-lesi-34/00 and 01.
"""
import math

from lesi_38_parts import Wall
from sight_kit import Hole, shade

PAINT, BRICK = 'brick_red__87403a', 'brick_old__a06a54'
RAISED, FAN = shade(BRICK, 1.06), (shade(BRICK, .92), shade(BRICK, 1.08))
WHITE, BELT, PALE = 'plaster_worn__e4e0d6', 'plaster_worn__b9bab6', 'plaster_worn__c9bfa9'
STONE, PLINTH = 'stone_plinth__7f8386', 'stone_plinth__8f9294'
TILE, YELLOW, BLUE = 'plain__ac7050', 'plain__c9a75f', 'plain__3b4350'
FRAME, UPPER, SASH, PVC = 'wood_planks__8a5a34', 'wood_planks__874b33', 'plain__d8dad6', 'plain__e6e8e6'
GLASS, DARK, SILL = 'glass__2c353a', 'plain__1d1c1b', 'metal_painted__8d959a'
ZINC, IRON = 'metal_painted__8f999f', 'metal_painted__33292a'
FRIEZE = ('brick_old__927664', 'brick_old__876a5a')         # weathered upright bricks under the cornice
FOOT = -1.9
CUT = 2.0                                                   # metres the corner takes off each side
WING_E, WING_N = 5.1, 5.45                                  # ends of the attic wings, metres from the uncut corner


# --- small figures ---
def diamond(m, f, s, y, r, o, mat=TILE):
    if m.full:
        f.shape(m, mat, [(s, y - r), (s + r, y), (s, y + r), (s - r, y)], o + .02, .04)


def bars(m, f, mat, rows, o0, o1):
    """Boxes (s0, s1, y0, y1) between two distances from the wall."""
    for s0, s1, y0, y1 in rows:
        f.block(m, mat, s0, s1, y0, y1, o0, o1)


def rim(s0, s1, y0, y1, w):
    """The four strips of a frame inside an opening."""
    return (s0, s0 + w, y0, y1), (s1 - w, s1, y0, y1), (s0 + w, s1 - w, y0, y0 + w), (s0 + w, s1 - w, y1 - w, y1)


# --- ground floor ---
def ground_window(m, f, s, door=False, frame=FRAME):
    """A window with one crossbar, sunk .3 m between white reveals, a raised apron of brick under it."""
    half, y0, y1, rail = .52, (-.2 if door else .46), 2.77, 2.02
    if m.full:
        bars(m, f, frame, rim(s - half, s + half, y0, y1, .07), -.28, -.17)
        bars(m, f, frame, ((s - half + .07, s + half - .07, rail - .06, rail + .06),), -.28, -.14)
        bars(m, f, frame, ((s - .05, s + .05, y0 + .07, rail - .06),), -.28, -.16)
        if door:
            bars(m, f, frame, ((s - half + .07, s + half - .07, y0 + .07, .95),), -.28, -.2)
        else:
            f.block(m, PAINT, s - .78, s + .78, .27, .37, -.05, .085)
            f.block(m, PAINT, s - .7, s + .7, .1, .27, -.05, .045)
            f.block(m, SILL if frame == FRAME else frame, s - half, s + half, y0 - .015, y0 + .03, -.2, .05)
    else:
        f.block(m, frame, s - half, s + half, rail - .06, rail + .06, -.05, .06)
    return f.hole(s - half, s + half, y0, y1, GLASS, .3)


def lintel(m, f, s, key=True):
    """The white wedge over a ground floor window and its stepped keystone."""
    f.shape(m, WHITE, [(s - .63, 2.78), (s + .63, 2.78), (s + .75, 3.22), (s - .75, 3.22)], .09, .14)
    if not key:
        return
    if not m.full:
        f.block(m, WHITE, s - .19, s + .19, 3.2, 3.64, -.05, .14)
        return
    f.shape(m, WHITE, [(s - .1, 2.78), (s + .1, 2.78), (s + .15, 3.3), (s - .15, 3.3)], .13, .1)
    for half, y0, y1, o in ((.14, 3.28, 3.36, .13), (.18, 3.36, 3.43, .15), (.22, 3.43, 3.5, .17), (.26, 3.5, 3.58, .2),
                            (.17, 3.58, 3.67, .16)):
        f.block(m, WHITE, s - half, s + half, y0, y1, -.05, o)


class Round(Hole):
    """A round-headed opening with a smoother curve."""

    def top(self, grow=0.0, steps=12):
        return super().top(grow, max(steps, 4))


def arch(m, f, s, door):
    """A round-headed opening of the southern end with a white frame and a white archivolt down to its springing."""
    half, edge, spring = .7, .87, 2.22
    y0 = -.18 if door else .68
    if m.full:
        for (a, b), (c, d) in zip(half_round(12), half_round(12)[1:]):
            f.shape(m, PVC, [(s + r * p, spring + r * q) for r, p, q in ((half, a, b), (half, c, d), (.63, c, d), (.63, a, b))],
                    -.1, .085)
        bars(m, f, PVC, ((s - half, s - half + .07, y0, spring), (s + half - .07, s + half, y0, spring),
                         (s - half + .07, s + half - .07, y0, y0 + .07),
                         (s - half + .07, s + half - .07, 2.02, 2.14)), -.185, -.1)
        bars(m, f, PVC, ((s - .05, s + .05, y0 + .07, 2.02),), -.185, -.09)
        if door:
            for k in (-1, 1):
                bars(m, f, PVC, ((*sorted((s + k * .05, s + k * .63)), -.11, .62),), -.185, -.12)
            f.block(m, IRON, s + .07, s + .1, .85, 1.1, -.1, -.05)
        else:
            f.block(m, PVC, s - half - .04, s + half + .04, y0 - .05, y0 + .02, -.2, .08)
    ends = half_round(12 if m.full else 4)
    for (a, b), (c, d) in zip(ends, ends[1:]):
        f.shape(m, WHITE, [(s + r * p, spring + r * q) for r, p, q in ((half, a, b), (edge, a, b), (edge, c, d), (half, c, d))],
                .1, .1)
    for k in (-1, 1):
        f.block(m, WHITE, *sorted((s + k * half, s + k * edge)), spring - .2, spring, -.05 * (not m.full), .1)
    return Round(s, f.y + y0, 2 * half, spring + half - y0, arch=half, back=GLASS, deep=.2)


def half_round(steps):
    """Directions from the right end of a half circle over its top to the left end."""
    return [(math.cos(math.pi * k / steps), math.sin(math.pi * k / steps)) for k in range(steps + 1)]


# --- upper floor ---
def upper_window(m, f, s, rich=True, balcony=False):
    """Three panes over the crossbar, two leaves below; fanned bricks above, a sunk panel with diamonds under the sill.
    Returns the openings: the window and the panel. `balcony`: a glazed door."""
    half, y0, y1, rail = .52, (4.16 if balcony else 4.8), 7.0, 6.34
    fan(m, f, s, half, y1 + .02, rich)
    if not m.full:
        f.block(m, UPPER, s - half, s + half, rail - .06, rail + .06, -.05, .06)
        f.block(m, UPPER, s - .06, s + .06, y0, rail, -.05, .05)
        return [f.hole(s - half, s + half, y0, y1)]
    leaves(m, f, s, half, y0, y1, rail)
    holes = [f.hole(s - half, s + half, y0, y1, GLASS, .28)]
    if not balcony:
        f.block(m, SILL, s - half - .07, s + half + .07, 4.71, 4.79, -.05, .12)
        holes.append(f.hole(s - .58, s + .58, 4.22, 4.5, shade(BRICK, .9), .07))
        for k in range(-2, 3) if rich else ():
            diamond(m, f, s + .215 * k, 4.36, .1, -.05)
    return holes


def leaves(m, f, s, half, y0, y1, rail):
    """The wooden parts of an upper window or balcony door and the pale inner sashes behind the glass."""
    a, b = s - half + .07, s + half - .07
    bars(m, f, UPPER, rim(s - half, s + half, y0, y1, .07), -.265, -.14)
    bars(m, f, UPPER, ((a, b, rail - .07, rail + .05),), -.265, -.11)
    bars(m, f, UPPER, [(s + k * half / 3 - .02, s + k * half / 3 + .02, rail + .05, y1 - .07) for k in (-1, 1)], -.265, -.17)
    bars(m, f, UPPER, ((s - .065, s + .065, y0 + .07, rail - .07),), -.265, -.12)
    for u, v in ((a, s - .065), (s + .065, b)):
        bars(m, f, UPPER, ((u, v, 5.94, 5.99), (u, v, 5.1, 5.15)), -.265, -.17)
        bars(m, f, SASH, ((u + .03, u + .09, 5.15, 5.94), (v - .09, v - .03, 5.15, 5.94)), -.265, -.235)
        if y0 < 4.5:
            bars(m, f, UPPER, ((u, v, y0 + .07, 4.85), ((u + v) / 2 - .02, (u + v) / 2 + .02, 4.85, 5.94)), -.265, -.2)
            bars(m, f, shade(UPPER, 1.12), ((u + .08, v - .08, y0 + .17, 4.75),), -.265, -.175)


def fan(m, f, s, half, y, rich=True, count=13):
    """The flat arch of bricks set on edge; `rich`: its middle bricks a little forward, a small bracket under the string."""
    low, high = half + .02, half + .1
    f.shape(m, FAN[0], [(s - low, y), (s + low, y), (s + high, y + .4), (s - high, y + .4)], .025, .06)
    if not m.full:
        return
    for k in range(count):
        a, b = (2 * (k + e) / count - 1 for e in (.08, .92))
        key = rich and abs(k - count // 2) < 2
        f.shape(m, FAN[k % 2], [(s + a * low, y + .01), (s + b * low, y + .01), (s + b * high, y + .39), (s + a * high, y + .39)],
                .06 if key else .045, .04 if key else 0)
    for w, y0, y1, o in ((.1, .4, .55, .04), (.14, .55, .61, .07), (.175, .61, .7, .11), (.13, .7, .78, .07)) if rich else ():
        f.block(m, RAISED, s - w, s + w, y + y0, y + y1, -.05, o)


def pier(m, f, s0, s1, blocks=True):
    """A flat pier through both floors; upstairs with four white blocks."""
    f.block(m, PAINT, s0, s1, 0, 3.84, -.05, .06)
    f.block(m, BRICK, s0, s1, 4.0, 7.84, -.05, .06)
    for y in (4.75, 5.68, 6.68, 7.54) if blocks else ():
        f.block(m, PALE, s0 + .05, s1 - .05, y, y + .2, -.05, .085)


# --- courses along the walls ---
def row(m, f, mat, pitch, wide, y0, y1, o0, o1):
    """Equal blocks along the whole wall."""
    count = round(f.length / pitch) if m.full else 0
    for k in range(count):
        s = f.length * (k + .5) / count
        f.block(m, mat, s - wide / 2, s + wide / 2, y0, y1, o0, o1)


def belt(m, f, mitre):
    """The pale belt between the floors: a band over a row of stepped teeth."""
    f.moulding(m, BELT, [(0, 3.93), (.13, 3.931), (.13, 4.0), (.17, 4.02), (.17, 4.08), (0, 4.12)], 0, f.length, mitre)
    row(m, f, BELT, .19, .1, 3.8, 3.94, -.02, .115)


def courses(m, f, mitre, smooth):
    """The string course and the frieze over it: dull upright bricks on the long sides, a smooth painted band on the cut."""
    f.moulding(m, RAISED, [(0, 7.8), (.08, 7.801), (.08, 7.87), (.11, 7.88), (.11, 7.94), (0, 7.96)], 0, f.length, mitre)
    if smooth:
        f.block(m, 'plaster_worn__a5746c', .06, f.length - .06, 7.96, 8.1, -.05, .03)
        return
    f.block(m, FRIEZE[1], 0, f.length, 7.95, 8.17, -.05, .01)
    row(m, f, FRIEZE[0], .16, .125, 7.95, 8.15, -.02, .022)


def cornice(m, f, mitre, cut):
    """Corbelled courses with two rows of teeth, a white strip, a course in its shade and the thin edge of the metal.
    `cut`: over the cut corner strip and metal lie .04 m higher and further out, with square ends."""
    row(m, f, RAISED, .23, .1, 8.07, 8.17, .0215, .1)
    row(m, f, RAISED, .23, .11, 8.23, 8.32, .1, .25)
    f.moulding(m, BRICK, [(0, 8.16), (.13, 8.161), (.13, 8.24), (.17, 8.241), (.17, 8.31), (.29, 8.311), (.29, 8.38),
                          (.4, 8.381), (.4, 8.45), (.52, 8.451), (.52, 8.59), (0, 8.595)], 0, f.length, mitre)
    f.moulding(m, BRICK if cut else WHITE, [(0, 8.58), (.66, 8.581), (.66, 8.685), (0, 8.69)], 0, f.length, mitre)
    f.moulding(m, BRICK, [(0, 8.68), (.6, 8.681), (.6, 8.76), (0, 8.765)], 0, f.length, mitre)
    f.moulding(m, BRICK if cut else ZINC, [(0, 8.75), (.8, 8.751), (.8, 8.8), (0, 8.92)], 0, f.length, mitre)
    if cut:
        f.moulding(m, WHITE, [(0, 8.61), (.74, 8.611), (.74, 8.725), (0, 8.73)], -.34, f.length + .34)
        f.moulding(m, ZINC, [(0, 8.79), (.88, 8.791), (.88, 8.84), (0, 8.96)], -.4, f.length + .4)
