"""Stone gateway, yard wall and house on Dovha street 21 (OpenStreetMap way 274565465).

Photograph a-dov-21/00 (September 2017) looks from the street at the gate: two grey plastered posts under pyramids, a
wall with an arched top and a flat-arched doorway between them, a dark metal door with seven rings, two steps, a red
metal gate with scrolls to the left; the wall has a level coping, a plinth of rough stone and lower posts of blocks
with caps. Behind it the house: dark corrugated slate with a break under the ridge, hipped, a dormer over a lean-to
porch with an eight-sided window in a frame of pink bricks, a chimney. Photograph a-dov-21/01 (May 2016) shows the wall
to the street: rubble below, patched brick above that stands out 8 cm, a wide brown window, red-pink blocks and pale
plaster to the right. Bricks of 25 cm give the scale there: the plinth ends 1.5 m, the coping 3 m above the ground at
the house. A camera fitted to 18 points of photograph 00 puts the gate 12 m up the street from the house.
guess: that distance (a metre either way; the shorter one is built, for the next house stands close), the two posts
nearest the house, the red gate's width and its far post, the storeys under the house where the slope falls 4 m, the
windows to the yard, south and east, the second window to the street (only the edge of its pink frame is seen).
Left out: the number plate. Outline © OpenStreetMap contributors, ODbL.
"""
from dovha_21_house import house
from dovha_21_parts import (CAP, COPING, IRON, PLASTER, PLINTH, POST, RED, blocks, chance, curtain, pyramid, rings,
                            rough, scroll, sweep)
from sight_kit import Frame, Hole, Sight, bush, keep_clear, leaves, shade, sprout, walls

WAY = 274565465
FOOT, TOP = 38.45, 39.95                                    # top of the stone plinth and of the yard wall
SILL, HEAD = 38.5, 41.4                                     # threshold of the gate, top of its posts
REACH = 18.0
POSTS = (1.5, 3.65, 5.85, 8.1)                             # of the yard wall, metres from the house
GATE = (11.3, 11.96, 13.08, 13.82)                          # the right-hand post and the left-hand one
DOOR, SCROLL = 'metal_painted__3b2a2a', 'metal_painted__8f8a80'


class Street:
    """The line of the yard wall: metres to the north of the corner of the house, seen from the street."""

    def __init__(self, corner, d):
        self.f = Frame((corner[0] + d[0] * REACH, corner[1] + d[1] * REACH), corner)

    def block(self, m, mat, t0, t1, y0, y1, o0, o1):
        self.f.block(m, mat, REACH / 2 - t1, REACH / 2 - t0, y0, y1, o0, o1)

    def s(self, t):
        return REACH / 2 - t

    def at(self, t, o=0.0):
        return self.f.at(REACH / 2 - t, o)


def low_post(m, w, t, low):
    """A post of the yard wall: courses of blocks, a slab and a pyramid."""
    w.block(m, POST, t, t + .45, low, TOP + .22, -.36, .1)
    if m.full:
        y, k = FOOT + .02, 0
        while y < TOP + .1:
            cut = t + (.15 if k % 2 else .3)
            for a, b in ((t - .012, cut - .006), (cut + .006, t + .462)):
                w.block(m, shade(POST, .92 + .16 * chance(k, a)), a, b, y, y + .235, .05, .115)
            y, k = y + .245, k + 1
    pyramid(m, w.f, CAP, w.s(t + .225), -.13, .33, TOP + .22, .1, .36)


def yard_wall(m, w, grade):
    """Plastered wall on rough stone between low posts; the piece beside the house is bare brick."""
    low = min(grade(*w.at(t, o)) for t in (0, 4, 8, 11.3) for o in (-.4, .3)) - .9
    for t0, t1 in zip([t + .45 for t in POSTS], (*POSTS[1:], GATE[0] + .02)):
        w.block(m, PLASTER, t0, t1, FOOT - .3, TOP - .05, -.27, 0)
        w.block(m, COPING, t0, t1, TOP - .05, TOP, -.3, .035)
        for k in range(7 if m.full else 0):                    # bricks where the plaster has gone under the coping
            if t0 > 8:
                a = t0 + .6 + .13 * k
                w.block(m, 'brick_old__b5705c', a, a + .115, TOP - .14, TOP - .06, -.01, .008)
    rough(m, w.f, w.s(GATE[0]), w.s(1.5), low, FOOT, -.33, .1, PLINTH, 21)
    for t in POSTS:
        low_post(m, w, t, low)
    rough(m, w.f, w.s(1.5), w.s(-.05), low, FOOT, -.33, .02, 'stone_rubble__a3a79f', 33, mortar=True)
    blocks(m, w.f, w.s(1.5), w.s(-.05), FOOT, TOP + .06, -.28, .02, 35)
    m.solid(w.at(GATE[0], -.13), w.at(0, -.13), .27, low, TOP + .1)


def gateway(m, w, grade):
    """The two high posts, the arched wall between them and the door behind it."""
    low = min(grade(*w.at(t, o)) for t in (GATE[0], GATE[3]) for o in (-.6, 1)) - .8
    f, (right, left, end, last) = w.f, GATE
    for t0, t1 in ((right, left), (end, last)):
        w.block(m, PLASTER, t0, t1, low, HEAD, -.55, .16)
        pyramid(m, f, CAP, w.s((t0 + t1) / 2), -.195, .365, HEAD, .0, .38, (t1 - t0) / 2 + .01)
    a, b, mid = w.s(end), w.s(left), w.s((left + end) / 2)
    door = Hole(0, SILL, b - a - .06, 2.12, .24, 'open' if m.full else DOOR, .5)
    m.panel(PLASTER, f.at(a, .06), f.at(b, .06), SILL - .4, HEAD - .4, [door], u0=mid)
    back = Hole(0, SILL, b - a - .06, 2.12, .24, 'open', .0)
    m.panel(PLASTER, f.at(b, -.42), f.at(a, -.42), SILL - .4, HEAD - .4, [back] if m.full else [door], u0=mid)
    steps = 10 if m.full else 3
    curve = [(a + (b - a) * k / steps, HEAD - .4 + .3 * (1 - (2 * k / steps - 1) ** 2)) for k in range(steps + 1)]
    f.shape(m, PLASTER, [*curve, (b, HEAD - .41), (a, HEAD - .41)], .06, .48)
    leaf(m, f, a + .035, b - .035, mid)
    w.block(m, COPING, right - .1, end + .12, low, SILL - .0, -.5, .62)
    w.block(m, COPING, right - .3, end + .0, low, SILL - .17, .5, .98)
    m.solid(w.at(right, -.2), w.at(last, -.2), .36, low, HEAD)
    if m.full:                                             # iron let into the plaster: old hinges of the red gate
        w.block(m, 'metal_painted__4d3a30', end + .06, last - .06, SILL + 1.72, SILL + 1.77, .15, .172)
        w.block(m, 'metal_painted__4d3a30', last - .08, last - .03, SILL + .3, SILL + 2.0, .15, .175)
        sweep(m, f, a, b, SILL, 2.12, .24, mid)


def leaf(m, f, s0, s1, mid):
    """The metal door in its frame, a flower of seven rings welded on it."""
    top = [(s1 - (s1 - s0) * k / 8, SILL + 1.84 + .22 * (1 - (k / 4 - 1) ** 2)) for k in range(9)]
    f.shape(m, DOOR, [(s0, SILL + .02), (s1, SILL + .02), *top], -.24, .05)
    if not m.full:
        return
    for s in (s0, s1 - .05):
        f.block(m, shade(DOOR, 1.3), s, s + .05, SILL + .01, SILL + 1.86, -.3, -.2)
    rings(m, f, mid + .02, SILL + 1.0, .085, -.235, IRON)
    f.block(m, IRON, s0 + .12, s0 + .15, SILL + .92, SILL + 1.14, -.21, -.185)


def red_gate(m, w, grade):
    """Two metal leaves with a row of scrolls under the top rail and a plain post at the far end."""
    t0, t1, f = GATE[3] + .02, 16.55, w.f
    y0 = max(grade(*w.at(t, -.1)) for t in (t0, t1)) + .06
    low, top = min(grade(*w.at(t, o)) for t in (t0, 17) for o in (-.4, .3)) - .8, y0 + 2.2
    w.block(m, PLASTER, t1, t1 + .45, low, top + .25, -.4, .1)
    pyramid(m, f, CAP, w.s(t1 + .225), -.15, .3, top + .25, .06, .28)
    middle = (t0 + t1) / 2
    for a, b in ((t0 + .02, middle - .01), (middle + .01, t1 - .02)):
        w.block(m, RED, a, b, y0, top - .42, -.12, -.09)
        for y, e in ((top - .05, .05), (top - .17, .04), (top - .46, .06), (y0, .06)):
            w.block(m, shade(RED, 1.12), a, b, y, y + e, -.14, -.07)
        for t in (a, b - .05):
            w.block(m, shade(RED, 1.12), t, t + .05, y0, top, -.145, -.065)
        for k in range(4 if m.full else 0):
            c = a + .05 + (b - a - .1) * (k + .5) / 4
            for sign in (-1, 1):
                scroll(m, f, w.s(c) + sign * .085, top - .33, .07, sign, -.105, SCROLL)
                scroll(m, f, w.s(c) + sign * .07, top - .215, .045, -sign, -.105, SCROLL)
        for k in range(3 if m.full else 0):
            t = a + (b - a) * (k + 1) / 4
            w.block(m, shade(RED, .85), t - .012, t + .012, y0 + .07, top - .47, -.09, -.078)
    m.solid(w.at(t0, -.13), w.at(t1 + .45, -.13), .27, low, top)


def green(m, w, grade):
    """A vine on its trellis behind the wall, a shrub, grass at the foot."""
    wood = 'wood_raw__6e6254'
    for t in (6.1, 8.3):
        c = w.at(t, -.75)
        m.beam(wood, (c[0], grade(*c) - .3, c[1]), (c[0], TOP + .5, c[1]), .07)
    a, b = w.at(5.9, -.75), w.at(8.5, -.75)
    m.beam(wood, (a[0], TOP + .3, a[1]), (b[0], TOP + .3, b[1]), .06)
    for k, (t, r, h) in enumerate(((6.0, .55, .85), (6.65, .72, 1.1), (7.4, .75, 1.2), (8.1, .55, .8))):
        leaves(m, w.at(t, -.78), TOP - .25, r, h, ('plain__5d8033', 'plain__6d9438')[k % 2])
    ground = min(grade(*w.at(t, -.8)) for t in (6, 8.3))
    curtain(m, w.f, w.s(8.75), w.s(5.6), ground, TOP + .75, -.82)
    bush(m, w.at(10.3, -2.1), 2.8)
    for k in range(46 if m.full else 0):
        c = w.at(-6 + 17.0 * chance(k, 1), .2 + .75 * chance(k, 2) ** 2)
        sprout(m, ('plain__56732f', 'plain__6f8c3a', 'plain__47632c')[k % 3], c, grade(*c) - .02, .16,
               .2 + .3 * chance(k, 3), 5, k)


def build(m, grade):
    ring = walls(WAY)
    corner, west = min(ring, key=lambda p: p[1]), min(ring, key=lambda p: p[0])
    way = Frame(west, corner)
    w = Street(corner, way.d)
    yard_wall(m, w, grade)
    gateway(m, w, grade)
    red_gate(m, w, grade)
    green(m, w, grade)
    house(m, ring, grade, FOOT)
    keep_clear(m, grade, [w.at(-7.7, .3), w.at(17.5, .3), w.at(17.5, 3.2), w.at(-7.7, 3.2)])
    keep_clear(m, grade, [w.at(.5, -.5), w.at(9.5, -.5), w.at(9.5, -4), w.at(.5, -4)])


SIGHTS = {'dovha-21': Sight('Кам’яна брама садиби на вулиці Довгій, 21', WAY, build, replaces=(WAY,), reach=30)}
