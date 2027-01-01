"""Masonry of the powder stores: arches, loose stones, the stone doorway with its motto, the green door."""
import math

from sight_kit import Hole

STONE, WORN = 'stone_rubble__a8a294', 'stone_rubble__857f71'
GREY = 'stone_rubble__9b9890'                             # the side towards the river
PALE, FRIEZE, CROWN = 'stone_plinth__c4bfae', 'stone_plinth__b5b09f', 'stone_plinth__625c4e'
PLASTER, BARE = 'plaster_worn__b3aea2', 'stone_rubble__5a5751'
GROOVE, EARTH, BRICK = 'plain__6d675a', 'floor_stone_rubble__8a7f6c', 'brick_red__b0583a'
RING, GREEN = 'stone_rubble__b9b5a8', 'wood_planks__2f6b50'
MOULD = 'stone_plinth__9a9582'
FLOOR = 12.1                                              # sill of the doors and floor of the halls
DOOR = (1.27, 2.35)
FACE, VAULT, BACK, WIDE = 1.5, 14.0, 14.5, 3.1            # hall: its front and springing, its end, half of its width
RISE = 2.5
# Strokes of the capitals in a box one unit high: x0, y0, x1, y1.
LETTERS = {'N': (.62, [(0, 0, 0, 1), (0, 1, .5, 0), (.5, 0, .5, 1)]), 'I': (.14, [(0, 0, 0, 1)]),
           'A': (.66, [(0, 0, .27, 1), (.27, 1, .54, 0), (.12, .36, .42, .36)]),
           'V': (.64, [(0, 1, .26, 0), (.26, 0, .52, 1)]),
           'F': (.5, [(0, 0, 0, 1), (0, .97, .4, .97), (0, .52, .32, .52)]), 'T': (.6, [(.25, 0, .25, 1), (0, .97, .5, .97)]),
           'R': (.56, [(0, 0, 0, 1), (0, .97, .36, .9), (.36, .9, .36, .6), (.36, .6, 0, .5), (.12, .5, .44, 0)]),
           'O': (.74, [(.1, .1, .1, .9), (.1, .9, .3, 1), (.3, 1, .52, .9), (.52, .9, .52, .1), (.52, .1, .3, 0),
           (.3, 0, .1, .1)]),
           'C': (.6, [(.45, .9, .25, 1), (.25, 1, .05, .8), (.05, .8, .05, .2), (.05, .2, .25, 0), (.25, 0, .45, .1)]),
           ' ': (.2, [])}


def chance(*key):
    """A number from 0 to 1 that depends on the key alone."""
    v = math.sin(sum(k * w for k, w in zip(key, (12.9898, 78.233, 37.719, 4.581)))) * 43758.5453
    return v - math.floor(v)


class Arch(Hole):
    """An opening with a round top in twelve pieces; `power` over 2 makes it flatter, like a basket."""
    power = 2

    def top(self, grow=0.0, steps=12):
        half, rise, spring = self.w / 2 + grow, self.arch + grow, self.y + self.h - self.arch
        steps = max(6, steps)
        curve = (bow(math.pi * k / steps, self.power) for k in range(steps + 1))
        return [(self.s + half * a, spring + rise * b) for a, b in curve]


class Low(Arch):
    power = 2.8


def bow(a, power):
    """Point of a unit arch at the angle `a`."""
    c, s = math.cos(a), max(0.0, math.sin(a))
    return math.copysign(abs(c) ** (2 / power), c), s ** (2 / power)


def plate(m, f, mat, outline, o, deep=.05):
    """A stone in the face of a wall: its front and its edges."""
    f.shape(m, mat, outline, o)
    middle = [sum(p[i] for p in outline) / len(outline) for i in (0, 1)]
    for (s0, y0), (s1, y1) in zip(outline, outline[1:] + outline[:1]):
        side = ((s0 + s1) / 2 - middle[0], (y0 + y1) / 2 - middle[1])
        m.face(mat, [f.p(s0, y0, o), f.p(s1, y1, o), f.p(s1, y1, o - deep), f.p(s0, y0, o - deep)],
               (f.d[0] * side[0], side[1], f.d[1] * side[0]))


def rock(m, mat, c, long, wide, y0, y1, seed):
    """A loose stone with six uneven sides, narrower at its top."""
    turn = 3 * chance(seed, 91)
    ring = [(long / 2 * r * math.cos(a), wide / 2 * r * math.sin(a)) for a, r in
            ((math.pi * k / 3, .8 + .4 * chance(seed, k, 92)) for k in range(6))]
    at = lambda q, by: (c[0] + (q[0] * math.cos(turn) - q[1] * math.sin(turn)) * by,
                        c[1] + (q[0] * math.sin(turn) + q[1] * math.cos(turn)) * by)
    for p, q in zip(ring, ring[1:] + ring[:1]):
        (ax, az), (bx, bz), (cx, cz), (dx, dz) = at(p, 1), at(q, 1), at(q, .78), at(p, .78)
        m.face(mat, [(ax, y0, az), (bx, y0, bz), (cx, y1, cz), (dx, y1, dz)], ((ax + bx) / 2 - c[0], .1, (az + bz) / 2 - c[1]))
    m.lid(mat, [at(p, .78) for p in ring], y1)


def brick(m, c, y, turn, tilt=0.0):
    """A loose brick, .25 m long."""
    dx, dz = math.cos(turn) * .125, math.sin(turn) * .125
    m.beam(BRICK, (c[0] - dx, y - tilt, c[1] - dz), (c[0] + dx, y + tilt, c[1] + dz), .12, .07)


def voussoirs(m, f, c, arch, o, wide, mats, proud):
    """Rough stones on edge round an arch, about `wide` metres thick, up to `proud` before the wall."""
    half, rise, spring, power = arch.w / 2, arch.arch, arch.y + arch.h - arch.arch, arch.power
    fine = [(half * x, rise * y) for x, y in (bow(math.pi * k / 240, power) for k in range(241))]
    run = [0.0]
    for p, q in zip(fine, fine[1:]):
        run.append(run[-1] + math.dist(p, q))
    count = round(run[-1] / wide)

    def at(u, r):
        x, y = fine[min(range(241), key=lambda k: abs(run[k] - u * run[-1]))]
        n = (math.copysign(abs(x / half) ** (power - 1), x) / half, (y / rise) ** (power - 1) / rise)
        size = math.hypot(*n)
        return c + x + n[0] / size * r, spring + y + n[1] / size * r
    for k in range(count):
        a, b, long = (k + .05) / count, (k + .95) / count, .33 + .17 * chance(c, k)
        mat, ring = mats[int(chance(c, k, 3) * len(mats))], [at(a, 0), at(b, 0), at(b, long), at(a, long)]
        if proud > .01:
            plate(m, f, mat, ring, o + proud * (.5 + .5 * chance(c, k, 2)))
        else:
            f.shape(m, mat, ring, o + proud)


def crest(m, mat, f, s0, s1, y0, top, thick=.5):
    """The worn top of a wall: one line through the heights `top`, flush with the wall below it."""
    count = max(2, round((s1 - s0) / (.7 if m.full else 5)))
    at = [s0 + (s1 - s0) * k / count for k in range(count + 1)]
    middle = (s0 + s1) / 2
    for a, b in zip(at, at[1:]):
        ya, yb = top(a), top(b)
        m.face(mat, [f.p(a, y0), f.p(b, y0), f.p(b, yb), f.p(a, ya)], f.out,
               [(a - middle, -y0), (b - middle, -y0), (b - middle, -yb), (a - middle, -ya)])
        m.face(mat, [f.p(a, y0, -thick), f.p(b, y0, -thick), f.p(b, yb, -thick), f.p(a, ya, -thick)], tuple(-k for k in f.out))
        m.face(mat, [f.p(a, ya), f.p(b, yb), f.p(b, yb, -thick), f.p(a, ya, -thick)], (0, 1, 0))
    for s, sign in ((s0, -1), (s1, 1)):
        m.face(mat, [f.p(s, y0), f.p(s, top(s)), f.p(s, top(s), -thick), f.p(s, y0, -thick)], (f.d[0] * sign, 0, f.d[1] * sign))


def stop(m, f, s0, s1, niches, set_back, deep):
    """Nobody passes: piers between the niches and the wall behind them."""
    edges = [s0, *(c + d * w / 2 for c, w in niches for d in (-1, 1)), s1]
    for a, b in zip(edges[::2], edges[1::2]):
        o = -set_back - deep / 2
        m.solid(f.at(a, o), f.at(b, o), deep / 2, 10.5, 17.3)
    o = -set_back - deep - .3
    m.solid(f.at(s0, o), f.at(s1, o), .3, 10.5, 17.3)


def quoins(m, f, p, half):
    """Longer stones at the corners of a gabled front, each a little out of line."""
    for side in (-1, 1):
        y, k = 11.7, 0
        while y < 15.6:
            high, long = .13 + .16 * chance(p, side, k), .3 + .5 * chance(p, side, k, 2)
            a, b = sorted((p + side * (half + .03), p + side * (half - long)))
            if chance(p, side, k, 3) > .35:
                f.block(m, PALE if chance(k, p) > .85 else STONE, a, b, y, y + high, -.4, .02 + .03 * chance(k, side))
            y, k = y + high + .03, k + 1


def doorway(m, f, p, line, motto):
    """Frame of the door, frieze, cornice and the slab above, up to the raking cornice `line`."""
    head, half = FLOOR + DOOR[1], DOOR[0] / 2
    bar = lambda mat, a, b, y0, y1, o: f.block(m, mat, p + a, p + b, y0, y1, -.1, o)
    if not m.full:
        for a, b in ((-1.12, -half), (half, 1.12)):
            bar(PALE, a, b, FLOOR - .4, head, .1)
        bar(PALE, -1.12, 1.12, head, 15.27, .1)
        f.shape(m, PALE, [(p + a, y) for a, y in ((-1.1, 15.27), (1.1, 15.27), (1.1, line(1.1, .2)), (0, line(0, .2)),
                                                  (-1.1, line(1.1, .2)))], .08)
        return
    for sign in (-1, 1):
        for a, b, y0, y1, o in ((half - .02, 1.0, FLOOR - .4, head - .02, .1), (.98, 1.12, FLOOR - .4, 14.8, .05)):
            bar(PALE, *sorted((sign * a, sign * b)), y0, y1, o)
        for a, b, o in ((.72, .97, .11), (.95, 1.09, .05)):
            f.shape(m, PALE, [(p + sign * a, 15.25), (p + sign * b, 15.25), (p + sign * b, line(b, .4)),
                              (p + sign * a, line(a, .4))], o, .2)
    bar(PALE, -1.0, 1.0, head - .02, 14.82, .1)
    f.block(m, FRIEZE, p - .98, p + .98, 14.82, 15.14, -.08, .07)
    bar(PALE, -1.04, 1.04, 15.12, 15.2, .13)
    bar(PALE, -1.1, 1.1, 15.19, 15.28, .2)
    f.shape(m, FRIEZE, [(p - .73, 15.25), (p + .73, 15.25), (p + .73, 16.8), (p + .3, 16.93), (p + .1, 16.88),
                        (p - .35, 16.96), (p - .73, 16.78)], .05, .1)
    f.block(m, PALE, p - .85, p + .85, FLOOR - .5, FLOOR + .015, -FACE - .02, .28)
    if motto:
        carve(m, f, 'NON IN CAVA FVTVRI', p - .9, p + .9, 14.88, .19)


def carve(m, f, text, s0, s1, y, high):
    """Capitals cut into the frieze: dark strokes a hair before it."""
    scale = (s1 - s0) / sum(LETTERS[c][0] for c in text)
    s = s0
    for c in text:
        wide, strokes = LETTERS[c]
        for x0, y0, x1, y1 in strokes:
            a, b = (s + x0 * scale, y + y0 * high), (s + x1 * scale, y + y1 * high)
            n = math.dist(a, b)
            u, v = (b[1] - a[1]) / n * .009, (a[0] - b[0]) / n * .009
            f.shape(m, GROOVE, [(a[0] - u, a[1] - v), (b[0] - u, b[1] - v), (b[0] + u, b[1] + v), (a[0] + u, a[1] + v)], .073)
        s += wide * scale


def raking_cornice(m, f, p, line):
    """Mossy slabs up to the apex; under them two mouldings which break forward over the middle, with a peak of their own."""
    def bent(mat, a, b, down, thick, o, deep):
        """A piece between two distances from the middle, down both slopes when it crosses it."""
        ds = [a, 0, b] if a < 0 < b else [a, b]
        f.shape(m, mat, [(p + d, line(d, down)) for d in ds] + [(p + d, line(d, down + thick)) for d in ds[::-1]], o, deep)
    bent(CROWN, -3.2, 3.2, 0, .21, .38, 1.28)
    if not m.full:
        return
    bent(WORN, -3.1, 3.1, .18, .18, .25, 1.12)
    bent(WORN, -3.0, 3.0, .33, .15, .12, .96)
    for a, b, more in ((-1.22, -.385, 0), (-.365, .365, .025), (.385, 1.22, 0)):
        bent(MOULD, a, b, .19, .18, .345 + more, .3)
        bent(MOULD, a, b, .35, .15, .235 + more, .3)
    bent(CROWN, -.37, .37, -.05, .25, .42, .9)
    f.shape(m, MOULD, [(p - .36, line(.36, .49)), (p + .36, line(.36, .49)), (p, line(0, .49))], .2, .3)


def green_door(m, f, c):
    """Back of the fourth niche from the east: a small arched door over a slope of broken masonry that reaches its sill."""
    a, b = f.at(c - 1.3, -1.9), f.at(c + 1.3, -1.9)
    m.panel(WORN, a, b, 11.0, 15.7, [Arch(.45, 12.3, 1.25, 2.0, .6, back=GREEN, deep=.4)])

    def heap(s, o):
        up = min(1, max(0, (.25 - o) / 1.9))
        return 11.36 + .95 * up ** .8 * (1 - .28 * max(0, -s - .2)) + (.09 * chance(s, o, 5) - .05 if o > -1.7 else 0)
    ss, oo = [-1.27 + 2.54 * k / 6 for k in range(7)], [-1.93, -1.5, -1.1, -.7, -.3, .05, .35]
    for s0, s1 in zip(ss, ss[1:]):
        for o0, o1 in zip(oo, oo[1:]):
            q = [f.p(c + s, heap(s, o), o) for s, o in ((s0, o0), (s1, o0), (s1, o1), (s0, o1))]
            m.face(WORN, q[:3], (0, 1, 0))
            m.face(WORN, [q[0], q[2], q[3]], (0, 1, 0))
    for k in range(22):
        s, o, size = 2 * chance(k, 1) - 1, -1.65 + 1.8 * chance(k, 2), .2 + .3 * chance(k, 4)
        if k % 6 == 1:
            brick(m, f.at(c + s, o), heap(s, o) + .02, 3 * chance(k, 6), .02)
        else:
            y = heap(s, o)
            rock(m, (WORN, STONE, GREY)[k % 3], f.at(c + s, o), size, size * .7, y - .12, y + .02 + size * .2, k)
    m.deck(1.1, (*f.at(c, .1), 11.55), (*f.at(c, -1.8), 12.28))


def brick_chips(m, f, middles):
    """Red chips set between the stones of the river wall, most of them beside the niches."""
    for k in range(64):
        near, side = middles[k % 8], 1 if chance(k, 101) > .5 else -1
        s, y = near + side * (1.3 + 1.15 * chance(k, 102) ** 1.4), 11.9 + 4.9 * chance(k, 103)
        wide, high = .035 + .08 * chance(k, 104) ** 2, .025 + .025 * chance(k, 105)
        if y < 14 or abs(s - near) > 1.85 or y > 16.3:
            ring = [(s - wide, y - high), (s + wide, y - high * .8), (s + wide * .9, y + high), (s - wide, y + high)]
            plate(m, f, BRICK, ring, .012)
