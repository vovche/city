"""Parts of the corner house on Danyla Halytskoho street 10: a wall, trims, windows, hoods, pilasters, mouldings.

A wall is counted from its left end, heights are metres over the top of the plinth, `o` is metres outwards.
Colours: photograph a-dan-10/00 was taken in rain, 01 in the shade of the front; both are scaled by their white
frames.
"""
import math

import lesi_38_parts
from lesi_38_parts import coil, disc, leaf
from sight_kit import DOWN, UP, Hole, shade
from shevchenka_17_kit import arc, rail, ribbon

ORANGE, SALMON = 'plaster_worn__c6967b', 'plaster_worn__c79c86'
ROSE, MAUVE, DUSK = 'plaster_worn__b79a8f', 'plaster_worn__a67f76', 'plaster_worn__9c7067'
WHITE, STONE, GREY = 'plaster_worn__dfdfdf', 'plaster_worn__c9bdaa', 'plaster_worn__a9a49a'
CREAM, JOINT = 'plaster_worn__d3c7ac', 'plaster_worn__b08e84'
TILE, BLACK = 'stone_plinth__6e6f73', 'stone_plinth__45433f'
GLASS, PLASTIC, DARKWOOD = 'glass__3a464d', 'plain__e9ebec', 'wood_planks__3a2620'
SHUTTER, BRICK, BROWN = 'metal_painted__cfd3d8', 'brick_old__9a5a42', 'wood_planks__6b382f'
SHEET, ZINC, IRON = 'metal_painted__3d2b27', 'metal_painted__9aa1a5', 'metal_painted__262322'
FOOT = -1.7
LOW_BELT = [(0, 2.95), (.05, 2.97), (.06, 3.08), (.12, 3.14), (.12, 3.2), (.05, 3.27), (0, 3.28)]
SILL_BELT = [(0, 4.2), (.04, 4.21), (.05, 4.29), (.11, 4.34), (.11, 4.38), (0, 4.4)]
CORNICE = [(0, 7.12), (.05, 7.14), (.05, 7.23), (.11, 7.27), (.13, 7.35), (.23, 7.4), (.26, 7.47), (.32, 7.49),
           (.32, 7.53), (0, 7.54)]


class Arch(Hole):
    """An opening whose curve has as many corners as the band round it, so that no wall shows between them."""

    def top(self, grow=0.0, steps=12):
        return super().top(grow, max(steps, 6))


class Wall(lesi_38_parts.Wall):
    """The same wall; a block that begins on it is drawn without its hidden back."""

    def block(self, m, mat, s0, s1, y0, y1, o0, o1):
        if o0 != 0:
            super().block(m, mat, s0, s1, y0, y1, o0, o1)
            return
        d = self.f.d
        m.face(mat, [self.p(s0, y0, o1), self.p(s1, y0, o1), self.p(s1, y1, o1), self.p(s0, y1, o1)], self.f.out)
        for y, out in ((y0, DOWN), (y1, UP)) if m.full else ():
            m.face(mat, [self.p(s0, y, 0), self.p(s1, y, 0), self.p(s1, y, o1), self.p(s0, y, o1)], out)
        for s, sign in ((s0, -1), (s1, 1)):
            m.face(mat, [self.p(s, y0, 0), self.p(s, y0, o1), self.p(s, y1, o1), self.p(s, y1, 0)],
                   (d[0] * sign, 0, d[1] * sign))

    def opening(self, s, y, w, h, arch=0.0, back=GLASS, deep=.3):
        return Arch(s, self.y + y, w, h, arch=arch, back=back, deep=deep)


# --- windows upstairs ---
def round_trim(m, f, s, mat):
    """The moulded band round an arched window: legs with small imposts, two rings."""
    steps = 12 if m.full else 6
    for k in (-1, 1):
        f.block(m, mat, *sorted((s + k * .54, s + k * .7)), 4.4, 5.86, 0, .06)
        f.block(m, mat, *sorted((s + k * .7, s + k * .78)), 4.4, 5.86, 0, .1)
        if m.full:
            f.block(m, mat, *sorted((s + k * .55, s + k * .82)), 5.8, 5.88, 0, .125)
            f.block(m, mat, *sorted((s + k * .55, s + k * .81)), 4.39, 4.5, 0, .13)
    for r0, r1, o in ((.54, .7, .06), (.7, .78, .1)):
        ribbon(m, f, mat, arc(s, 5.86, r0, r0, steps=steps), arc(s, 5.86, r1, r1, steps=steps), o, o)


def hood(m, f, s, mat):
    """The little cornice over a window with a carved crest: a palmette between two long scrolls."""
    f.block(m, mat, s - .87, s + .87, 6.68, 6.76, 0, .08)
    f.block(m, mat, s - .94, s + .94, 6.76, 6.86, 0, .16)
    if not m.full:
        return
    f.block(m, mat, s - .9, s + .9, 6.72, 6.76, 0, .12)
    crest = shade(mat, 1.04)
    for k in (-1, 1):
        coil(m, f, crest, s + k * .5, 6.94, .085, (60, -330), k, .0, .06, .03, 9)
        wave = [(.05, 7.07), (.14, 7.08), (.23, 7.03), (.31, 6.96), (.4, 6.93), (.5, 7.0)]
        inner = [(s + k * a, b - .025) for a, b in wave]
        ribbon(m, f, crest, inner, [(s + k * a, b + .03) for a, b in wave], .055, .055, ends=True)
        for u, v, a, long in ((.12, 6.97, 30, .16), (.24, 6.92, -10, .16), (.36, 7.0, 40, .13), (.6, 6.9, -15, .14)):
            leaf(m, f, crest, s + k * u, v, k * a, long, .07, .012, .045)
    disc(m, f, crest, s, 6.96, .07, .06, .06, 8)
    leaf(m, f, crest, s, 7.05, 90, .16, .1, .02, .06)


def round_window(m, f, s, paint=PLASTIC, bars=True, sink=.2):
    """An arched window, its frame `sink` behind the wall: a light under the arch, two casements below."""
    w, y, spring, r = 1.08, 4.42, 5.86, .54
    if m.full:
        o, back = -sink, -sink - .09
        ribbon(m, f, paint, arc(s, spring, r - .075, r - .075, steps=12), arc(s, spring, r, r, steps=12), o, .09)
        for a, b, c, d in ((s - r, s - r + .075, y, spring), (s + r - .075, s + r, y, spring),
                           (s - r, s + r, y, y + .08)):
            rail(m, f, paint, a, b, c, d, back, o)
        rail(m, f, paint, s - r + .07, s + r - .07, 5.68, 5.78, back, o + .015)
        rail(m, f, paint, s - .055, s + .055, y + .08, 5.68, back, o + .01)
        if bars:                                            # the brown windows keep small panes over the casements
            rail(m, f, paint, s - r + .07, s - .055, 5.38, 5.43, back, o)
            rail(m, f, paint, s + .055, s + r - .07, 5.38, 5.43, back, o)
        f.block(m, paint if paint == PLASTIC else ZINC, s - r + .01, s + r - .01, y - .015, y + .03, back + .01, .14)
    else:
        f.block(m, paint, s - .06, s + .06, y, 5.7, 0, .06)
        f.block(m, paint, s - r, s + r, 5.66, 5.78, 0, .07)
    return f.opening(s, y, w, spring + r - y, r, deep=sink + .1)


def bricked_window(m, f, s, light):
    """An arched window closed with bricks round a small plastic one, whose middle is `light` off the axis (01)."""
    c, y0, y1, o = s + light, 4.44, 5.56, -.1
    f.block(m, PLASTIC, c - .34, c + .34, y0, y1, -.2, o + .02 if m.full else .075)
    f.block(m, GLASS, c - .265, c + .265, y0 + .08, y1 - .08, -.2, o + .03 if m.full else .09)
    if m.full:
        for a, b, d, e in ((c - .34, c - .25, y0, y1), (c + .25, c + .34, y0, y1), (c - .25, c + .25, y0, y0 + .09),
                           (c - .25, c + .25, y1 - .09, y1)):
            f.block(m, PLASTIC, a, b, d, e, -.12, o + .06)
        f.block(m, BLACK, c - .42, c + .42, y1, y1 + .07, -.12, -.07)
    return f.opening(s, 4.42, 1.08, 1.98, .54, BRICK, .11)


# --- the ground floor ---
def low_trim(m, f, s, inner, outer, y, spring, mat, rise=.16):
    """The wide band round a low window or a door; its head is a flat arch. `spring`: where that arch begins."""
    steps = 12 if m.full else 3
    for k in (-1, 1):
        f.block(m, mat, *sorted((s + k * inner, s + k * (outer - .08))), y, spring, 0, .06)
        f.block(m, mat, *sorted((s + k * (outer - .08), s + k * outer)), y, spring, 0, .1)
    band = outer - inner
    bow = lambda half, high: arc(s, spring - .12 + high, half, rise, 0, 180, steps)
    full = [(s + outer, spring), *[(max(s - outer, min(s + outer, a)), b) for a, b in bow(outer, band * .72)],
            (s - outer, spring)]
    edge = [(s + (a - s) * (outer - .08) / outer, b - (.08 if 0 < k < len(full) - 1 else 0)) for k,
            (a, b) in enumerate(full)]
    hole = [(s + inner, spring), *arc(s, spring - .1, inner, .1, 0, 180, steps), (s - inner, spring)]
    ribbon(m, f, mat, hole, edge, .06, .06)
    ribbon(m, f, mat, edge, full, .1, .1)


def low_window(m, f, s, mat, paint=PLASTIC, half=.5, y=.42, top=2.0, back=GLASS, sink=.17):
    """A low window under a flat arch, its frame `sink` behind the wall: a light above, two casements."""
    low_trim(m, f, s, half, .78, y - .02, top, mat)
    if back == GLASS and m.full:
        o, behind = -sink, -sink - .07
        for a, b, c, d in ((s - half, s - half + .075, y, top), (s + half - .075, s + half, y, top),
                           (s - half, s + half, y, y + .08), (s - half, s + half, top - .15, top - .02)):
            rail(m, f, paint, a, b, c, d, behind, o)
        rail(m, f, paint, s - half + .07, s + half - .07, 1.42, 1.52, behind, o + .015)
        rail(m, f, paint, s - .055, s + .055, y + .08, 1.42, behind, o + .01)
    elif back == GLASS:
        f.block(m, paint, s - .06, s + .06, y, 1.45, 0, .055)
        f.block(m, paint, s - half, s + half, 1.42, 1.54, 0, .065)
    if m.full:
        f.block(m, mat, s - half - .06, s + half + .06, y - .07, y + .015, -sink - .05, .13)
    return f.opening(s, y, 2 * half, top - y, .1, back, sink + .08)


def grille(m, f, s, half=.5, y=.42, top=1.93):
    """White iron bars before the window (01)."""
    for k in range(6) if m.full else ():
        x = s - half + .06 + (2 * half - .12) * k / 5
        f.tube(m, PLASTIC, [(x, y + .03, -.05), (x, top, -.05)], .016)
    for k in range(9) if m.full else ():
        h = y + .1 + (top - y - .2) * k / 8
        f.tube(m, PLASTIC, [(s - half, h, -.04), (s + half, h, -.04)], .014)


def shutter(m, f, s0, s1, y0, y1, box=True):
    """A closed roller shutter in its rails."""
    if m.full:
        count = round((y1 - y0) / .1)
        for k in range(count):
            y = y0 + (y1 - y0) * k / count
            rail(m, f, SHUTTER, s0 + .05, s1 - .05, y + .012, y + .088, -.1, -.075)
        for a in (s0, s1 - .06):
            f.block(m, PLASTIC, a, a + .06, y0, y1, -.1, .025)
    if box:
        f.block(m, PLASTIC, s0 - .03, s1 + .03, y1, y1 + .17, 0, .16)
    return f.opening((s0 + s1) / 2, y0, s1 - s0, y1 - y0, back=shade(SHUTTER, .8) if m.full else SHUTTER, deep=.1)


# --- the wall itself ---
def quoins(m, f, s0, s1, mat, y0, y1, o=.06, joint=JOINT):
    """Blocks 0.33 m high with sunk joints."""
    f.block(m, joint if m.full else mat, s0 + .01, s1 - .01, y0, y1, 0, o - .035 if m.full else o)
    count = round((y1 - y0) / .33)
    for k in range(count) if m.full else ():
        a, b = (y0 + (y1 - y0) * q / count for q in (k, k + 1))
        f.block(m, mat, s0, s1, a + .018, b - .018, 0, o)


def pilaster(m, f, s0, s1, mat, field, reach=(0, 0)):
    """The corner upstairs: a pedestal and a shaft with sunk fields, a capital of scrolls over leaves.
    `reach`: how far its ends run on round a corner."""
    a, b, o = s0 - reach[0], s1 + reach[1], .07
    f.block(m, mat, a, b, 3.28, 4.2, 0, o)
    f.block(m, mat, a, b, 4.4, 7.12, 0, o)
    c, half = (s0 + s1) / 2, (s1 - s0) / 2 - .17
    if not m.full:
        f.block(m, mat, a, b, 6.7, 7.1, 0, o + .06)
        return
    for y0, y1 in ((3.42, 4.08), (4.62, 6.46)):             # fields with notched corners inside a raised rim
        notch = [(-1, .1), (-.72, .1), (-.72, 0), (.72, 0), (.72, .1), (1, .1)]
        low = [(c + u * half, y0 + v) for u, v in notch]
        high = [(c + u * half, y1 - v) for u, v in reversed(notch)]
        f.shape(m, field, low + high, o + .012)
        ring = low + high
        for (p, q), (r, t) in zip(ring, ring[1:] + ring[:1]):
            f.tube(m, mat, [(p, q, o + .012), (r, t, o + .012)], .036)
    f.block(m, mat, a, b, 6.62, 6.67, 0, o + .03)
    f.block(m, mat, s0 + .02, s1 - .02, 7.04, 7.1, 0, o + .11)
    f.block(m, shade(mat, .85), s0 + .1, s1 - .1, 6.92, 7.03, 0, o + .05)
    for k in (-1, 1):
        x = c + k * ((s1 - s0) / 2 - .06)
        disc(m, f, shade(mat, .75), x, 6.95, .1, o + .06, .06, 10)
        coil(m, f, mat, x, 6.95, .11, (100, -380), k, o + .055, .05, .035, 11)
    count = 4
    for k in range(count):
        x = s0 + .12 + (s1 - s0 - .24) * k / (count - 1)
        leaf(m, f, mat, x, 6.79, 90, .24, .15, o + .005, .06)
        disc(m, f, mat, x, 6.88, .04, o + .075, .07, 6)


def mouldings(m, f, mats, spans, steps=(), mitre=(0, 0)):
    """The two belts and the cornice. `spans`: (from, to, which of the pair of colours); `steps`: where they stand
    forward."""
    for a, b, k in spans:
        ends = (mitre[0] if a == 0 else 0, mitre[1] if b == f.length else 0)
        for profile in (LOW_BELT, SILL_BELT, CORNICE):
            f.moulding(m, mats[k], profile, a, b, ends)
    for a, b, k, ends in steps:
        for profile in (LOW_BELT, SILL_BELT, CORNICE):
            f.moulding(m, mats[k], profile, a, b, ends, .06)


def dado(m, f, places, mat, wide=.22):
    """Flat uprights between the two belts, under both sides of every window."""
    for s in places:
        f.block(m, mat, s - wide / 2, s + wide / 2, 3.28, 4.2, 0, .04)
