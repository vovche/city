"""The names over the stadium gate: cut letters that stand in iron frames on the roof, and the number of the house.

Measured on the original of c12-stadium/00 (3840 px) laid flat with the camera of the gate. Over the arches, along the
whole arcade: dark letters with slab feet, half a metre high, `ІМ. Г.А. ТОНКОЧЕЄВА`, in a frame held by two long bars
that rest on the crowns, with stays to the rear bar. Over both flat bays: `СТАДІОН` in plain blue letters. On the north
ticket house: 29, stencilled on two small plates. In the photograph the number hangs just beside the pilaster; the
pilaster of the model is broader, so the plates are screwed to it, 7 cm farther to the north.
guess: that the letters are 4 cm thick, how far the rear bar stands behind the front one.
"""
import math

DARK, BLUE = '2b2126', '1c4678'
PLATE, INK = 'metal_painted__c4ccd9', 'metal_painted__15161c'
THICK, RAIL = .04, .035


def rect(u0, u1, v0, v1):
    return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


def foot(u0, u1, left, right, low, high, top0, top1=None):
    """A stem between `left` and `right` with a slab under it and another on top."""
    return [rect(u0, u1, 0, low), rect(left, right, low, high), rect(top0, top1 or u1, high, 49.5)]


def strip(outer, inner):
    """The band between two lines of equally many points, as four-cornered pieces."""
    return [[a, b, d, c] for a, b, c, d in zip(outer, outer[1:], inner, inner[1:])]


def bend(c, rx, ry, straight, high, angles):
    """Points of an upright oval whose halves stand `straight` off the middle, cut off at the rails."""
    return [(c[0] + rx * math.cos(a), min(max(c[1] + math.copysign(straight, math.sin(a)) + ry * math.sin(a), 0), high))
            for a in map(math.radians, angles)]


def oval(c, out, hole, high, steps, first=0, last=360):
    """A letter О or a part of it; `out` and `hole`: half width, height of the round end, half of the straight side."""
    turn = [first + (last - first) * (k + .5 * (last - first == 360)) / steps for k in range(steps + 1)]
    return strip(bend(c, *out, high, turn), bend(c, *hole, high, turn))


def slab(steps):
    """Letters of the long name in centimetres from their left foot, 49.5 high: pieces that do not overlap."""
    mid = 24.75
    yes = lambda first, last, n: oval((23.5, mid), (23.5, 27.5, 0), (9, 9, 10.5), 49.5, n, first, last)
    arc = yes(65, 295, steps)
    top, low = arc[0], arc[-1]
    bowls = (strip([(20.5, 49.5), (40, 49.5), (48, 46), (52, 40), (52.5, 34), (50, 29), (44, 25)],
                   [(20.5, 42.5), (30, 42.5), (34, 41), (36.5, 36), (35, 31), (31, 28), (20.5, 28)])
             + [[(44, 25), (20.5, 28), (20.5, 23)]]
             + strip([(44, 25), (50, 22), (53.5, 15), (53, 9), (49, 3), (45, 0), (20.5, 0)],
                     [(20.5, 23), (31, 22.5), (35, 19), (36.5, 13), (34, 7.5), (30, 4), (20.5, 4)]))
    return {
        'І': [rect(0, 9.5, 0, 49.5)],
        'М': [rect(0, 10.5, 0, 49.5), rect(25, 35.5, 0, 49.5),
              [(10.5, 49.5), (18, 26.5), (24, 49.5), (25, 49.5), (25, 33), (17.5, 9.5), (10.5, 32)]],
        '.': [rect(0, 12, 0, 12)],
        'Г': [rect(0, 25, 0, 5), rect(5, 20, 5, 43.5), rect(0, 51.5, 43.5, 49.5), rect(39, 51.5, 37.5, 43.5)],
        'А': [rect(0, 23, 0, 5), [(4.3, 5), (20, 5), (21.5, 13), (24, 19), (28, 32), (28, 44), (15, 44)],
              rect(33.5, 56.5, 0, 5), [(37, 5), (53, 5), (41.5, 44), (28, 44), (28, 32), (33, 19), (35, 13)],
              rect(12.5, 44, 44, 49.5), [(21.5, 13), (35, 13), (33, 19), (24, 19)]],
        'Т': [*foot(15, 41, 20.5, 36.5, 5.5, 44, 0, 56.5), rect(0, 13, 38, 44), rect(43.5, 56.5, 38, 44)],
        'О': oval((23.5, mid), (23.5, 27.5, 0), (8, 8, 11.5), 49.5, steps + 4),
        'Н': [*foot(0, 25.5, 7, 21.5, 4.5, 43.5, 0, 26), rect(21.5, 37, 22.5, 28),
              *foot(31, 57, 37, 51.5, 4.5, 43.5, 32)],
        'К': [*foot(0, 30, 5.5, 20.5, 4, 42, 0, 25),
              [(20.5, 18), (33.5, 4), (31.5, 4), (31.5, 0), (57, 0), (57, 4), (53, 4), (35, 26.5), (51, 42), (57, 42),
               (57, 49.5), (30.5, 49.5), (30.5, 42), (35, 42), (20.5, 28)]],
        'Ч': [[(0, 49.5), (0, 43.5), (6, 43.5), (5.5, 32), (8, 26), (14, 22), (35.5, 22), (35.5, 28), (26, 28),
               (22.5, 29), (20.5, 32.5), (20.5, 43.5), (25.5, 43.5), (25.5, 49.5)],
              *foot(30, 56.5, 35.5, 51, 4.5, 43.5, 30.5)],
        'Е': [[(0, 0), (50.5, 0), (50.5, 11.5), (37, 11.5), (37, 4), (21, 4), (21, 21), (36.5, 21), (36.5, 26),
               (21, 26), (21, 42.5), (36, 42.5), (36, 36), (50, 36), (50, 49.5), (0, 49.5), (0, 43.5), (6, 43.5),
               (6, 5), (0, 5)]],
        'Є': [*arc, [top[0], (44.5, 49.5), (44.5, 35.5), (35, 35.5), (33, 40), top[3]],
              [low[1], (37, 0), (45, 10), (35, 10), low[2]], rect(14.5, 31.5, 20, 26)],
        'В': [[(0, 0), (20.5, 0), (20.5, 49.5), (0, 49.5), (0, 43), (4.5, 43), (4.5, 5), (0, 5)], *bowls]}


def plain(steps):
    """Letters of the word over the flat bays, 52 high."""
    out, hole = (13, 15, 12), (4.8, 4.8, 12.2)
    half = [(26, 34), *bend((13, 26), *out, 52, [180 * k / steps + .1 for k in range(steps)] + [179.9])]
    gap = [(17.8, 34), *bend((13, 26), *hole, 52, [180 * k / steps + .1 for k in range(steps)] + [179.9])]
    down = lambda line: [(u, 52 - v) for u, v in line][::-1]
    half, gap = half + down(half), gap + down(gap)
    half[-1], gap[-1] = (26, 20), (17.8, 20)
    return {
        'С': strip(half, gap),
        'Т': [[(9, 0), (17, 0), (17, 43.5), (25.5, 43.5), (25.5, 52), (0, 52), (0, 43.5), (9, 43.5)]],
        'А': [[(0, 0), (8, 0), (9.3, 8), (10.3, 17), (13.3, 26.5), (13.3, 52), (8.5, 52)],
              [(18, 0), (26.5, 0), (18, 52), (13.3, 52), (13.3, 26.5), (15.5, 17), (17, 8)],
              [(9.3, 8), (17, 8), (15.5, 17), (10.3, 17)]],
        'Д': [rect(0, 27.5, 0, 8), [(2, 8), (10, 8), (13.5, 25.5), (13.5, 52), (9, 52)],
              [(17.5, 8), (26, 8), (18.5, 52), (13.5, 52), (13.5, 25.5)]],
        'І': [rect(0, 8, 0, 52)],
        'О': oval((13, 26), out, (4.5, 4.5, 12.2), 52, 2 * steps),
        'Н': [rect(0, 8, 0, 52), rect(8, 17.5, 22.5, 30), rect(17.5, 25.5, 0, 52)]}


NAME = (('І', -5.525), ('М', -5.125), ('.', -4.70), ('Г', -4.19), ('.', -3.86), ('А', -3.305), ('.', -2.685),
        ('Т', -2.265), ('О', -1.437), ('Н', -.70), ('К', .175), ('О', 1.037), ('Ч', 1.79), ('Е', 2.65), ('Є', 3.40),
        ('В', 4.125), ('А', 4.935))
WORD = (('С', -8.54), ('Т', -8.19), ('А', -7.88), ('Д', -7.525), ('І', -7.145), ('О', -6.945), ('Н', -6.565))


def metal(m, colour):
    """Under `plain` the light model keeps the letters: the far tiles leave out what is called metal."""
    return f'{"metal_painted" if m.full else "plain"}__{colour}'


def standing(m, f, letters, shapes, y, o, mat):
    """Letters cut from sheet, to be seen from both sides; from afar without their narrow edges."""
    for sign, left in letters:
        for piece in shapes[sign]:
            ring = [(left + u / 100, y + v / 100) for u, v in piece]
            f.shape(m, mat, ring, o + THICK / 2, THICK if m.full else 0)
            if not m.full:
                Back(f).shape(m, mat, ring, o - THICK / 2)


class Back:
    """The frame `f` with its faces turned to the yard; places stay where they are."""
    def __init__(self, f):
        self.p, self.out, self.shape = f.p, tuple(-k for k in f.out), lambda *a: type(f).shape(self, *a)


def bar(m, f, mat, a, b, wide=RAIL):
    """A bar between two points (along, height, outwards)."""
    m.beam(mat, *[f.p(*q) for q in (a, b)], wide)


def long_name(m, f, zero):
    """`ІМ. Г.А. ТОНКОЧЕЄВА` over the arches with its frame."""
    mat, front, rear, foot = metal(m, DARK), .1, -.95, zero + 9.77
    y0, y1, beam = foot - RAIL / 2, foot + .495 + RAIL / 2, zero + 9.535
    standing(m, f, NAME, slab(10 if m.full else 5), foot, front, mat)
    for y in (y0, y1):
        bar(m, f, mat, (-5.785, y, front), (5.665, y, front))
    bar(m, f, mat, (-6.18, beam, front), (6.1, beam, front), .09)
    bar(m, f, mat, (-5.95, beam, rear), (5.95, beam, rear), .07)
    for u in (-5.765, -1.935, 1.878, 5.645):
        bar(m, f, mat, (u, beam, front), (u, y0 if -5 < u < 1 else y1, front), .045)
        bar(m, f, mat, (u, y1 if abs(u) > 5 else y0, front - .02), (u, beam, rear), .03)
        bar(m, f, mat, (u, beam, front), (u, beam, rear), .035)
        bar(m, f, mat, (u, beam, rear), (u, zero + 8.98, rear), .035)
    if m.full:
        for u, a, b in ((-3.82, .115, .44), (-.035, 0, .495), (3.765, .1, .36), (2.045, 0, .225)):
            bar(m, f, mat, (u, foot + a, front), (u, foot + b, front), .012)


def stadium_word(m, f, zero, shift):
    """`СТАДІОН` on the parapet of a flat bay. The southern one is the same with its frame against the arcade wall."""
    iron, blue, o, foot = metal(m, DARK), metal(m, BLUE), .17, zero + 8.27
    y0, y1 = foot - RAIL / 2, foot + .52 + RAIL / 2
    standing(m, f, [(sign, u + shift) for sign, u in WORD], plain(6 if m.full else 3), foot, o, blue)
    left, right = (-8.665, -6.235) if not shift else (6.0, 8.4)
    for y in (y0, y1):
        bar(m, f, iron, (left - .017, y, o), (right + .017, y, o))
    bar(m, f, iron, (min(left, 8) - .03, zero + 8.085, o), (right + .03, zero + 8.085, o), .065)
    for u in (left, right) if not shift else (right,):
        bar(m, f, iron, (u, zero + 8.08, o), (u, y1, o))
    if m.full:
        for u in (-8.6, -6.66) if not shift else (6.2, 8.36):
            bar(m, f, iron, (u, y1, o - .02), (u, zero + 8.05, -.45), .03)
        u = -8.325 + shift
        bar(m, f, iron, (u, foot + .2, o), (u, foot + .34, o), .008)


# 29 as it is stencilled, in units of a third of a millimetre from the upper left corner of the first plate
DIGITS = ([(15, 167), (15, 72), (45, 45), (225, 42), (250, 87), (225, 99), (85, 102), (73, 167)],
          [(195, 127), (250, 127), (257, 222), (110, 432), (63, 422), (185, 242)], rect(27, 263, 454, 507),
          [(457, 302), (457, 72), (485, 42), (523, 42), (523, 334), (487, 334)], rect(527, 623, 44, 92),
          rect(527, 623, 292, 341), [(640, 42), (675, 42), (690, 282), (695, 442), (670, 490), (645, 490)],
          rect(492, 623, 447, 507))


def house_number(m, f, zero):
    if not m.full:
        return
    left, top, o = -11.035, zero + 2.88, .09
    for a, b in ((0, .118), (.121, .24)):
        f.block(m, PLATE, left + a, left + b, top - .265, top, o - .02, o + .012)
    for line in DIGITS:
        f.shape(m, INK, [(left + u / 3000, top - .045 - v / 3000) for u, v in line], o + .027)


def lettering(m, f, zero):
    """`f`: the line of the front columns, `zero` their foot."""
    long_name(m, f, zero)
    stadium_word(m, f, zero, 0)
    stadium_word(m, f, zero, 14.68)
    house_number(m, f, zero)
