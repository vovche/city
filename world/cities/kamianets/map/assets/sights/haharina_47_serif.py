"""Bold capitals with serifs for the two plaques at the door of Haharina street 47, Latin and Cyrillic.

A letter is (its width, its parts) in a box one unit high. Parts: 'I' x: an upright with serifs; 'i' x, y0, y1: one
without; 'B' and 'b' x0, y0, x1, y1: a broad and a thin line with level ends; '-' x0, x1, y: a thin level line;
'f' x, y: a serif; 'O' cx, cy, rx, ry, from, to: a piece of a ring (degrees), broad at its sides, thin above and below.
"""
import math

BROAD, THIN, SERIF = .21, .09, .36
BAR = THIN / 2                                              # a level line along the foot of a letter


def bowl(y0, y1, out=.76):
    """The half ring of В, Р, Ь and D on the upright at .22."""
    middle, half = (y0 + y1) / 2, (y1 - y0) / 2
    return ('-', .22, .38, y0 + BAR), ('-', .22, .38, y1 - BAR), ('O', .36, middle, out - .36, half, -90, 90)


A = .96, [('b', .15, 0, .45, 1), ('B', .47, 1, .78, 0), ('-', .25, .66, .34), ('f', .15, 0), ('f', .78, 0)]
E = .8, [('I', .22), ('-', .22, .72, 1 - BAR), ('-', .22, .54, .52), ('-', .22, .76, BAR),
         ('b', .69, .74, .7, 1), ('b', .74, 0, .75, .28), ('b', .53, .38, .53, .66)]
P = .8, [('I', .22), *bowl(.44, 1)]
C = .86, [('O', .47, .5, .42, .52, 42, 318), ('b', .79, .66, .79, 1)]
O = .96, [('O', .48, .5, .43, .52, 0, 360)]
H = .98, [('I', .22), ('I', .76), ('-', .22, .76, .5)]
K = .98, [('I', .22), ('b', .3, .4, .74, 1), ('B', .46, .58, .82, 0), ('f', .74, 1), ('f', .83, 0)]
M = 1.2, [('b', .17, 0, .17, 1), ('B', .2, 1, .56, 0), ('b', .58, 0, .92, 1), ('I', .97), ('f', .17, 0), ('f', .12, 1)]
T = .86, [('I', .43), ('-', .07, .79, 1 - BAR), ('b', .08, .72, .08, 1), ('b', .78, .72, .78, 1)]
B = .84, [('I', .22), *bowl(.48, 1, .72), *bowl(0, .57, .79)]
I = .44, [('I', .22)]
Y = .94, [('B', .17, 1, .46, .44), ('b', .5, .44, .78, 1), ('i', .47, 0, .47), ('f', .47, 0), ('f', .17, 1),
          ('f', .78, 1)]
SHORT_I = .98, [('I', .22), ('I', .76), ('b', .28, .08, .7, .92)]

GLYPHS = {
    'A': A, 'B': B, 'C': C, 'E': E, 'H': H, 'I': I, 'K': K, 'M': M, 'O': O, 'P': P, 'T': T, 'Y': Y,
    'А': A, 'В': B, 'С': C, 'Е': E, 'Н': H, 'І': I, 'К': K, 'М': M, 'О': O, 'Р': P, 'Т': T, 'И': SHORT_I,
    'D': (.94, [('I', .22), *bowl(0, 1, .88)]),
    'F': (.78, [*E[1][:3], E[1][4], E[1][6]]),
    'G': (.96, [*C[1], ('i', .76, .04, .44), ('f', .76, .44)]),
    'L': (.8, [('I', .22), ('-', .22, .74, BAR), ('b', .73, 0, .73, .3)]),
    'N': (.94, [('b', .17, 0, .17, 1), ('B', .2, 1, .74, 0), ('b', .77, 0, .77, 1), ('f', .17, 0), ('f', .12, 1),
                ('f', .77, 1)]),
    'R': (.92, [*P[1], ('B', .45, .5, .76, 0), ('f', .78, 0)]),
    'S': (.7, [('O', .35, .74, .28, .28, 40, 235), ('B', .24, .66, .46, .36), ('O', .35, .26, .28, .28, -140, 55),
               ('b', .58, .7, .58, 1), ('b', .1, 0, .1, .3)]),
    'U': (.94, [('i', .22, .32, 1), ('O', .47, .32, .355, .34, 180, 320), ('b', .78, .3, .78, 1),
                ('b', .74, .1, .78, .32), ('f', .22, 1), ('f', .78, 1)]),
    'V': (.94, [('B', .17, 1, .47, 0), ('b', .49, 0, .79, 1), ('f', .17, 1), ('f', .79, 1)]),
    'Г': (.76, [('I', .22), ('-', .22, .7, 1 - BAR), ('b', .68, .7, .69, 1)]),
    'Д': (.96, [('b', .2, .05, .32, 1), ('i', .68, .05, 1), ('-', .24, .86, 1 - BAR), ('-', .07, .88, BAR),
                ('b', .08, -.2, .08, .06), ('b', .87, -.2, .87, .06)]),
    'Є': (.86, [*C[1], ('-', .2, .6, .5)]),
    'Ї': (.44, [('I', .22), ('-', .04, .17, 1.15), ('-', .27, .4, 1.15)]),
    'Й': (.98, [*SHORT_I[1], ('O', .49, 1.24, .17, .15, 180, 360)]),
    'Л': (.94, [('b', .2, .03, .32, 1), ('-', .04, .22, BAR), ('-', .24, .8, 1 - BAR), ('I', .72)]),
    'П': (.98, [('I', .22), ('I', .76), ('-', .22, .76, 1 - BAR)]),
    'У': (.9, [('B', .17, 1, .49, .36), ('b', .77, 1, .42, .1), ('-', .16, .44, .07), ('f', .17, 1), ('f', .77, 1)]),
    'Ф': (1.1, [('I', .55), ('O', .5, .5, .43, .34, 90, 270), ('O', .6, .5, .43, .34, -90, 90)]),
    'Ц': (.98, [('I', .22), ('I', .72), ('-', .22, .92, BAR), ('b', .9, -.2, .9, .06)]),
    'Ч': (.94, [('I', .72), ('i', .22, .6, 1), ('O', .48, .62, .36, .2, 180, 270),
                ('-', .46, .72, .465), ('f', .22, 1)]),
    'Ь': (.82, [('I', .22), *bowl(0, .57, .78)]),
    'Я': (.92, [('I', .7), ('-', .54, .7, .485), ('-', .54, .7, 1 - BAR), ('O', .56, .72, .4, .28, 90, 270),
                ('B', .47, .5, .16, 0), ('f', .14, 0)]),
    '-': (.42, [('-', .07, .35, .34), ('-', .07, .35, .29)]),
    '’': (.3, [('B', .17, 1.02, .12, .74)])}


def pieces(part):
    """The four-cornered faces of one part of a letter."""
    kind, *v = part
    if kind == 'I':
        return [q for p in (('i', v[0], 0, 1), ('f', v[0], 0), ('f', v[0], 1)) for q in pieces(p)]
    if kind == 'i':
        return pieces(('B', v[0], v[1], v[0], v[2]))
    if kind in 'Bb':
        x0, y0, x1, y1 = v
        h = (BROAD if kind == 'B' else THIN) / 2
        return [[(x0 - h, y0), (x0 + h, y0), (x1 + h, y1), (x1 - h, y1)]]
    if kind in '-f':
        x0, x1, y = v if kind == '-' else (v[0] - SERIF / 2, v[0] + SERIF / 2, v[1] + (BAR if v[1] < .5 else -BAR))
        return [[(x0, y - BAR), (x1, y - BAR), (x1, y + BAR), (x0, y + BAR)]]
    cx, cy, rx, ry, a0, a1 = v
    n = max(3, round(abs(a1 - a0) / 30))
    ends = [math.radians(a0 + (a1 - a0) * k / n) for k in range(n + 1)]
    at = lambda q, cut, low: (cx + (rx - cut) * math.cos(q), cy + (ry - low) * math.sin(q))
    broad, thin = min(BROAD, rx * .7), min(THIN, ry * .5)
    return [[at(a, 0, 0), at(b, 0, 0), at(b, broad, thin), at(a, broad, thin)] for a, b in zip(ends, ends[1:])]


def line(m, f, mat, text, s0, s1, y, high, o, gap=.3):
    """A line of text from s0 to s1 on the wall, letters `high` metres; a word space is `gap` letters' heights wide."""
    wide = (s1 - s0) / sum(gap if c == ' ' else GLYPHS[c][0] for c in text)
    s = s0
    for c in text:
        width, parts = (gap, ()) if c == ' ' else GLYPHS[c]
        for part in parts:
            for piece in pieces(part):
                f.shape(m, mat, [(s + x * wide, y + v * high) for x, v in piece], o)
        s += width * wide
