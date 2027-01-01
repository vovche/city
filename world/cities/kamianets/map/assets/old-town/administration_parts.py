"""Parts of the district administration (administration.py): mouldings, windows, pillars, entablature.

`y0` is the floor of the building, `f` the wall a part belongs to.
"""
import math

from old_roofs import Roof, edges
from town_kit import DOWN, RUBBLE, Frame, Hole

LOW, HIGH, TOP = 'plaster_worn__e1bb9d', 'plaster_worn__ecc6a8', 'plaster_worn__e9c4a7'
WHITE, ZINC, PIPE = 'plaster_worn__f4f2ec', 'roof_seam__8f989f', 'metal_painted__a9b0b4'
TIN, DARK, STONE = 'metal_painted__7f888e', 'metal_painted__4a4c4e', 'stone_plinth__a39a8a'
WOOD, DOOR, GLASS = 'wood_planks__392c26', 'wood_planks__33211b', 'glass__344047'
BLUE, YELLOW, GREEN = 'plain__2456a6', 'plain__e8c22e', 'plain__4f7a35'
PLATE = 'metal_painted__27364a'

STEP, OUT, HALF = 3.264, .58, 8.62           # axes of the pillars, their front, their outer edge
UPPER = 4.29, 6.31                           # sill and head of the upper windows of the wings
DEEP = .12                                   # how far the glass stands behind the wall
FRAME, BAND, LINTEL = .22, .17, .69          # widths of the lower frames and the arch bands, half a lintel


class Arch(Hole):
    """A round-headed opening with a finer curve."""

    def top(self, grow=0.0, steps=14):
        return super().top(grow, max(steps, 6))


def moulding(m, mat, plan, y0, rows):
    """A mitred profile round a closed plan: rows of (metres out of the wall, height)."""
    rims = [Roof(plan, [], d).outline() for d, _ in rows]
    sides = edges(rims[0])
    for (low, high), ((d0, h0), (d1, h1)) in zip(zip(rims, rims[1:]), zip(rows, rows[1:])):
        for i, (*_, n) in enumerate(sides):
            j = (i + 1) % len(sides)
            face = [(*low[i], h0), (*low[j], h0), (*high[j], h1), (*high[i], h1)]
            m.face(mat, [(x, y0 + h, z) for x, z, h in face], (n[0] * (h1 - h0), d0 - d1, n[1] * (h1 - h0)))


def pane(m, f, s, y, w, top, spring=0.0):
    """Dark casements: a transom, the mullion under it, for arches a second bar at the springing."""
    def bar(s0, s1, low, high, proud):
        f.block(m, WOOD, s + s0, s + s1, low, high, -DEEP - .02, proud - DEEP)
    bar(-w, .07 - w, y, top - spring, .06)
    bar(w - .07, w, y, top - spring, .06)
    bar(.06 - w, w - .06, y, y + .08, .04)
    middle = top - (1.24 if spring else .62)
    bar(.06 - w, w - .06, middle - .05, middle + .05, .08)
    bar(-.06, .06, y + .07, middle - .04, .06)
    if spring:
        bar(.06 - w, w - .06, top - .78, top - .7, .04)
        bar(-.035, .035, middle + .04, top - .77, .06)
    else:
        bar(.06 - w, w - .06, top - .08, top, .04)


def sill(m, f, s, w, y, plain=False):
    """A dark tin sill over a white shelf on two short legs; to the north only a thin light shelf (t_006)."""
    if plain:
        f.block(m, WHITE, s - w, s + w, y - .07, y + .025, -.1, .2)
        return
    f.block(m, DARK, s - w, s + w, y - .05, y + .025, -.1, .2)
    f.block(m, WHITE, s - w + .06, s + w - .06, y - .15, y - .06, -.04, .13)
    for side in (-1, 1):
        c = s + side * (w - .2)
        f.block(m, WHITE, c - .11, c + .11, y - .36, y - .14, -.04, .09)


def surround(m, f, s, y, w, top):
    """A flat white frame with a raised outer edge round a lower window or the door."""
    for grow, deep in ((0, .05), (.14, .1)):
        a, b = w + grow, w + (.15 if not grow else FRAME)
        for side in (-1, 1):
            f.block(m, WHITE, *sorted((s + side * a, s + side * b)), y, top + b - w, -.04, deep)
        f.block(m, WHITE, s - a, s + a, top + a - w, top + b - w, -.04, deep)


def upper(m, f, s, y0):
    """Upstairs in the wings: the glass almost flush, no frame, a white lintel hardly wider than it."""
    low, top, w = y0 + UPPER[0], y0 + UPPER[1], .6
    pane(m, f, s, low, w, top)
    f.block(m, DARK, s - w - .04, s + w + .04, low - .07, low + .025, -.1, .1)
    f.block(m, WHITE, s - LINTEL, s + LINTEL, top, top + .42, -.04, .07)
    f.block(m, WHITE, s - LINTEL - .04, s + LINTEL + .04, top + .4, top + .48, -.04, .12)
    f.block(m, WHITE, s - LINTEL - .09, s + LINTEL + .09, top + .46, top + .56, -.04, .18)


def arched(m, f, h):
    """The plain white band of an arch and the tin sill on the storey band."""
    for grow, wide, deep, back, mat in ((0, BAND, .06, 0, WHITE), (-.07, 0, .06 - DEEP, -DEEP, WOOD)):
        inner, outer = ([(h.s + h.w / 2 + g, h.y)] + h.top(g) + [(h.s - h.w / 2 - g, h.y)] for g in (grow, wide))
        for a, b, c, d in zip(inner, outer, outer[1:], inner[1:]):
            m.face(mat, [f.p(*p, deep) for p in (a, b, c, d)], f.out)
            for (p, q), sign in (((b, c), 1), ((a, d), -1)):
                side = ((q[1] - p[1]) * sign, (p[0] - q[0]) * sign)
                m.face(mat, [f.p(*p, deep), f.p(*q, deep), f.p(*q, back), f.p(*p, back)],
                       (f.d[0] * side[0], side[1], f.d[1] * side[0]))
    pane(m, f, h.s, h.y, h.w / 2, h.y + h.h, h.arch)
    f.block(m, DARK, h.s - .92, h.s + .92, h.y - .07, h.y + .025, -.1, .27)
    f.block(m, WHITE, h.s - .86, h.s + .86, h.y - .2, h.y - .06, -.04, .14)


def doors(m, f, y0):
    """Two panelled leaves under a dark overlight; a small console over the frame."""
    w, top = .68, y0 + 2.63
    for side in (-1, 1):
        for low, high in ((.12, .8), (.92, 1.86)):
            f.block(m, WOOD, *sorted((side * .1, side * (w - .1))), y0 + low, y0 + high, -.29, -.2)
        f.block(m, TIN, *sorted((side * .04, side * .08)), y0 + .95, y0 + 1.3, -.29, -.15)
    f.block(m, WOOD, -w, w, y0 + 1.95, y0 + 2.06, -.29, -.16)
    f.block(m, GLASS, -w + .08, w - .08, y0 + 2.08, top - .07, -.29, -.24)
    surround(m, f, 0, y0, w, top)
    f.shape(m, WHITE, [(-.1, top + .06), (.1, top + .06), (.2, top + .38), (0, top + .46), (-.2, top + .38)], .17, .2)


def leaf(m, f, s, y, w, h, o):
    """A broad acanthus leaf: a pointed plate and the tip that curls outwards."""
    f.shape(m, WHITE, [(s - w * .8, y), (s + w * .8, y), (s + w, y + h * .55), (s + w * .5, y + h * .88), (s, y + h),
                       (s - w * .5, y + h * .88), (s - w, y + h * .55)], o + .04, .06)
    f.block(m, WHITE, s - w * .45, s + w * .45, y + h * .7, y + h * .94, o, o + .085)


def capital(m, f, s, y):
    """A square capital: a thick roll at the neck, a block that widens upwards, broad leaves, scrolls and a rosette."""
    half = .46
    for grow, low, high in ((.07, -.05, -.01), (.12, -.01, .08), (.07, .08, .12), (0, .1, .44), (.035, .44, .74),
                            (.08, .66, .75), (.13, .73, .86)):
        if m.full or grow != .07:
            f.block(m, WHITE, s - half - grow, s + half + grow, y + low, y + high, -.02, OUT + grow)
    if not m.full:
        return
    front = Frame(f.at(s - half, OUT), f.at(s + half, OUT))
    sides = [Frame(f.at(s - half, .02), f.at(s - half, OUT)), Frame(f.at(s + half, OUT), f.at(s + half, .02))]
    for g in (front, *sides):
        n = 3 if g is front else 2
        for k in range(n):
            leaf(m, g, (k - (n - 1) / 2) * g.length / n, y + .12, g.length / n * .47, .33, 0)
        for side in (-1, 1):
            for r, o in ((.12, .08), (.06, .11)):
                c, turn = side * (g.length / 2 - .11), [math.pi * j / 5 for j in range(10)]
                g.shape(m, WHITE, [(c + r * math.cos(a), y + .55 + r * math.sin(a)) for a in turn], o, .06)
        if n == 3:
            turn = [math.pi * j / 4 for j in range(8)]
            g.shape(m, WHITE, [(.09 * math.cos(a), y + .57 + .09 * math.sin(a)) for a in turn], .09, .07)


def pillar(m, f, s, y0):
    """A smooth square pillar over both storeys on a low stepped base."""
    for grow, low, high in ((.12, -.03, .27), (.09, .26, .36), (.05, .35, .47), (0, .46, 6.92)):
        f.block(m, WHITE, s - .46 - grow, s + .46 + grow, y0 + low, y0 + high, -.02, OUT + grow)
    capital(m, f, s, y0 + 6.9)


def entablature(m, f, y0):
    """Architrave, peach frieze and the bracketed cornice; returns its plan and its back edge."""
    back = -5.2
    plan = [f.at(-HALF, back), f.at(-HALF, OUT), f.at(HALF, OUT), f.at(HALF, back)]
    m.lid(WHITE, Roof(plan, [], .02).outline(), y0 + 7.74, DOWN)
    moulding(m, WHITE, plan, y0, [(.02, 7.74), (.02, 7.98), (.05, 7.99), (.05, 8.24), (.1, 8.28), (.1, 8.36), (.2, 8.44),
                                  (.2, 8.5)] if m.full else [(.02, 7.74), (.05, 8.24), (.2, 8.5)])
    moulding(m, DARK, plan, y0, [(.2, 8.5), (.22, 8.5), (.22, 8.53), (0, 8.56)])
    moulding(m, TOP, plan, y0, [(0, 8.56), (0, 9.16)])
    moulding(m, WHITE, plan, y0, [(0, 9.16), (.06, 9.16), (.06, 9.25), (.16, 9.34), (.16, 9.4), (.22, 9.4), (.22, 9.68),
                                  (.6, 9.68), (.6, 9.76), (.7, 9.98), (.74, 9.98), (.74, 10.05)]
             if m.full else [(0, 9.16), (.22, 9.4), (.22, 9.68), (.6, 9.68), (.74, 10.05)])
    moulding(m, DARK, plan, y0, [(.74, 10.05), (.79, 10.05), (.79, 10.1)])
    m.lid(ZINC, Roof(plan, [], .79).outline(), y0 + 10.1)
    if not m.full:
        return
    for i in range(21):
        bracket(m, f, (i - 10) * .84, OUT + .22, y0 + 9.42)
    for a, b in ((plan[0], plan[1]), (plan[2], plan[3])):
        g = Frame(a, b)
        for i in range(6):
            s = g.length / 2 - .1 - i * .84
            bracket(m, g, s if a is plan[0] else -s, .22, y0 + 9.42)


def bracket(m, f, s, o, y):
    """One scrolled bracket under the corona."""
    f.block(m, WHITE, s - .13, s + .13, y + .12, y + .27, o - .02, o + .33)
    f.block(m, WHITE, s - .1, s + .1, y, y + .13, o - .02, o + .17)


def attic(m, f, y0):
    """A plain course that comes forward over the cornice, three rising steps with copings behind it."""
    f.block(m, TOP, -8.9, 8.9, y0 + 10.05, y0 + 10.56, -.86, OUT + .5)
    f.block(m, TIN, -8.95, 8.95, y0 + 10.55, y0 + 10.6, -.9, OUT + .55)
    for half, inner, low, high, o in ((8.4, 5.0, 10.45, 11.2, 0), (5.0, 2.15, 10.45, 11.98, .04),
                                      (2.15, 0, 10.45, 12.98, .08)):
        f.block(m, TOP, -half, half, y0 + low, y0 + high, -.72 - o, o)
        for left, right in ([(-half, -inner + .1), (inner - .1, half)] if inner else [(-half, half)]):
            f.block(m, WHITE, left - .07, right + .07, y0 + high - .06, y0 + high + .04, -.8 - o, o + .08)
            f.block(m, TIN, left - .11, right + .11, y0 + high + .03, y0 + high + .07, -.84 - o, o + .12)


def entrance(m, f, y0, foot, grade):
    """The rubble platform under the pillars and the steps to the door between two of them."""
    f.block(m, RUBBLE, -HALF - .16, HALF + .16, foot, y0 - .1, -.05, OUT + .18)
    f.block(m, STONE, -HALF - .2, HALF + .2, y0 - .12, y0 - .02, -.02, OUT + .22)
    ground = min(grade(*f.at(s, 2.6)) for s in (-1.4, 0, 1.4))
    count = max(1, math.ceil((y0 - ground) / .165))
    for k in range(count):
        f.block(m, STONE, -1.45, 1.45, foot, y0 - .04 - (y0 - ground - .02) * k / count, OUT + .2, OUT + .3 + .32 * k)
    end = OUT + .3 + .32 * count
    m.deck(1.0, (*f.at(0, end), ground), (*f.at(0, OUT + .3), y0), (*f.at(0, -.1), y0))
    for a, b in ((-HALF, -1.17), (1.17, HALF)):
        m.solid(f.at(a, .37), f.at(b, .37), .37, foot, y0 + 7)
    if not m.full:
        return
    for i, mat in ((1, PLATE), (2, 'metal_painted__5a2f2a'), (3, PLATE), (4, 'metal_painted__2f6fa8')):
        s, small = (i - 2.5) * STEP, i == 4   # blank plates: the texts are not for the model
        f.block(m, mat, s - .28, s + .24, y0 + (1.5 if small else 1.3), y0 + (1.85 if small else 2.0), OUT - .02, OUT + .04)
    flag(m, f, -.5 * STEP, y0 + 3.15, ((BLUE, 0, .46), (YELLOW, .46, .92)))
    flag(m, f, .5 * STEP, y0 + 3.15, ((YELLOW, 0, .64), (GREEN, .64, .92)))


def flag(m, f, s, y, stripes):
    """A short pole leaning from a pillar, a flag of (colour, from, to) stripes hanging along it in folds."""
    foot, tip = (s, y, OUT - .02), (s - .9, y + 1.75, OUT + 1.0)
    m.beam('wood_raw__3a2c22', f.p(*foot), f.p(*tip), .045)
    at = lambda t: tuple(p + (q - p) * t for p, q in zip(foot, tip))
    for k in range(4):
        (s0, y0, o0), (s1, y1, o1) = at(.5 + .08 * k), at(.5 + .08 * (k + 1))
        o0, o1 = o0 + .05 * (k % 2), o1 + .05 * ((k + 1) % 2)
        for mat, high, low in stripes:
            face = [f.p(s0, y0 - high, o0), f.p(s1, y1 - high, o1), f.p(s1, y1 - low, o1), f.p(s0, y0 - low, o0)]
            for sign in (-1, 1):
                m.face(mat, face, (f.d[0] * sign, 0, f.d[1] * sign))
