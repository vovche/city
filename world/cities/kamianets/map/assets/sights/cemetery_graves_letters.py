"""Inscriptions and engravings of the old cemetery: strokes laid on any surface, and two alphabets of their own.

`put(s, t)` turns metres to the right and up into a point of the surface, `out` is where it looks (a vector, or a
function of the point for a round body). SLAVONIC: the cut letters on the slab under the egg, photograph 00:
tall, close, thick stems joined by thin hooks. SMALL: the lower case of the white obelisk, photograph 04.
"""
import math

from block_letters import STROKES

STEM, HAIR = .17, .07                                     # thickness of strokes, parts of the height
HOOK = (HAIR, [(.84, .86), (.58, .76), (.66, .52), (.46, .42)])
BREVE = (HAIR, [(.25, 1.2), (.42, 1.1), (.58, 1.1), (.75, 1.2)])
OVAL = [(STEM, [(.14, .74), (.08, .48), (.24, .22)]), (HAIR, [(.24, .22), (.5, .02), (.76, .22)]),
        (STEM, [(.78, .24), (.92, .52), (.84, .76)]), (HAIR, [(.84, .78), (.5, .99), (.16, .78)]),
        (HAIR, [(.5, .03), (.24, -.07)])]
LEFT, RIGHT = (STEM, [(.12, 0), (.12, 1)]), (STEM, [(.88, 0), (.88, 1)])
TOP, FOOT = (HAIR, [(.05, .97), (.95, .97)]), (HAIR, [(.05, .03), (.95, .03)])
LEAN = [RIGHT, (HAIR, [(.84, .97), (.55, .9), (.5, .6)]), (STEM * .8, [(.52, .68), (.36, .24)]),
        (HAIR, [(.36, .24), (.12, .04), (-.02, .14)])]
SLAVONIC = {
    'С': (.5, [(STEM, [(.2, .78), (.1, .5), (.26, .2)]), (HAIR, [(.2, .78), (.5, .99), (.82, .9)]),
               (STEM * .8, [(.86, .88), (.88, .7)]), (HAIR, [(.26, .2), (.6, .04), (.92, .3)]),
               (HAIR, [(.5, .06), (.2, -.08)])]),
    'І': (.17, [(STEM, [(.5, 0), (.5, 1)])]),
    'Ц': (.5, [LEFT, RIGHT, FOOT, (HAIR, [(.95, .05), (1, -.14)])]),
    'Н': (.5, [LEFT, RIGHT, (HAIR, [(.1, .52), (.9, .52)])]),
    'Ь': (.46, [LEFT, (HAIR, [(-.08, .95), (.1, .98)]), (HAIR, [(.3, .48), (.62, .56), (.9, .4)]),
                (STEM * .8, [(.9, .38), (.84, .14)]), (HAIR, [(.84, .12), (.5, .02), (.12, .04)])]),
    'К': (.5, [LEFT, (STEM, [(.86, 1), (.86, .68)]), (STEM, [(.86, .34), (.86, 0)]),
               (HAIR, [(.84, .68), (.5, .6), (.42, .5), (.5, .42), (.84, .34)])]),
    'И': (.5, [LEFT, RIGHT, HOOK]),
    'Й': (.5, [LEFT, RIGHT, HOOK, BREVE]),
    'Ю': (.72, [(STEM, [(.09, 0), (.09, 1)]), (HAIR, [(.1, .52), (.4, .52)]),
                *((w, [(.36 + .64 * u, v) for u, v in line]) for w, line in OVAL)]),
    'Х': (.54, [(STEM, [(u, v), (u, v + .36)]) for u in (.14, .86) for v in (0, .64)]
          + [(HAIR, [(.14, v), (.44, .5), (.56, .5), (.86, v)]) for v in (.36, .64)]),
    'М': (.68, [RIGHT, (STEM, [(.42, 1), (.52, .1)]), (HAIR, [(.52, .06), (.84, .96)]),
                (HAIR, [(.38, .96), (.3, .4), (.1, .03), (-.02, .14)])]),
    'О': (.52, OVAL),
    'П': (.52, [LEFT, RIGHT, TOP]),
    'В': (.5, [LEFT, TOP, FOOT, (STEM * .8, [(.84, .97), (.84, .68)]), (STEM * .8, [(.84, .36), (.84, .03)]),
               (HAIR, [(.84, .68), (.5, .6), (.42, .5), (.84, .36)])]),
    'Ч': (.5, [RIGHT, (STEM, [(.12, 1), (.12, .66)]), (HAIR, [(.12, .66), (.4, .46), (.88, .5)])]),
    'Д': (.56, [*LEAN, (HAIR, [(-.06, .03), (1.06, .03)]), (HAIR, [(-.04, .05), (-.04, -.12)]),
                (HAIR, [(1.04, .05), (1.04, -.12)])]),
    'У': (.52, [(STEM, [(.1, 1), (.48, .36)]), (HAIR, [(.94, 1), (.4, .04), (.2, .02)])]),
    'Ш': (.72, [(STEM, [(u, 0), (u, 1)]) for u in (.09, .5, .91)] + [FOOT]),
    'А': (.52, [*LEAN, (HAIR, [(.4, .38), (.86, .38)])]),
    'Л': (.54, LEAN),
    'Т': (.52, [(STEM, [(.5, 0), (.5, 1)]), TOP,
                (HAIR, [(.05, .97), (.05, .8)]), (HAIR, [(.95, .97), (.95, .8)])]),
    'Р': (.46, [LEFT, TOP, (STEM * .8, [(.86, .97), (.86, .6)]), (HAIR, [(.86, .6), (.5, .46), (.4, .56)])]),
    ' ': (.3, []), '–': (.42, [(HAIR, [(.05, .46), (.95, .46)])]),
    '1': (.2, [(.1, [(.5, 0), (.5, 1)])])}
SLAVONIC['▮'] = (.5, [(STEM, [(.05, .5), (.95, .5)])])       # a letter that is not written out
SLAVONIC |= {d: (.44, [(.1, line) for line in STROKES[d]]) for d in '35789'}

SMALL = {
    'а': [[(.08, .9), (.3, 1), (.75, 1), (1, .85), (1, 0)],
          [(1, .58), (.25, .55), (0, .4), (0, .14), (.25, 0), (1, .2)]],
    'е': [[(0, .52), (1, .52), (1, .82), (.75, 1), (.25, 1), (0, .8), (0, .2), (.25, 0), (.8, 0), (1, .14)]],
    'р': [[(0, 1), (0, -.45)], [(0, .8), (.25, 1), (.78, 1), (1, .8), (1, .2), (.78, 0), (.25, 0), (0, .2)]],
    'у': [[(0, 1), (.5, .1)], [(1, 1), (.3, -.4), (0, -.4)]],
    'б': [[(1, 1.5), (.3, 1.35), (0, 1), (0, .2), (.25, 0), (.78, 0), (1, .2), (1, .7), (.78, .9), (0, .8)]]}
ZH = [[(.5, 0), (.5, 1)],
      *([(u, v), (.5 + (u - .5) * .7, .5 + (v - .5) * .3), (.5, .5)] for u in (0, 1) for v in (0, 1))]
BLOCK = STROKES | {'Ж': ZH}
SMALL |= {c: BLOCK[c.upper()] for c in 'влгдмитчжнцпзоск'}


# Letters broader or narrower than the others of a line.
BROAD = {'Ж': 1.75, 'Ш': 1.45, 'М': 1.25, 'Ю': 1.4, 'І': .5, '.': .5}


def stroke(m, mat, put, out, line, bold):
    """A line of straight pieces, `bold` metres thick, each a little longer than its points so that they join."""
    for (s0, t0), (s1, t1) in zip(line, line[1:]):
        long = math.hypot(s1 - s0, t1 - t0)
        if long < 1e-5:
            continue
        u, v = (s1 - s0) / long * bold / 2, (t1 - t0) / long * bold / 2
        e = .5
        ring = [(s0 - u * e + v, t0 - v * e - u), (s1 + u * e + v, t1 + v * e - u),
                (s1 + u * e - v, t1 + v * e + u), (s0 - u * e - v, t0 - v * e + u)]
        pts = [put(*p) for p in ring]
        m.face(mat, pts, out(pts[0]) if callable(out) else out)


def slavonic(m, mat, put, out, word, middle, line, high, fit):
    """A word in the letters of photograph 00, `fit` metres long and centred on `middle`."""
    gap = .13
    long = sum(SLAVONIC[c][0] + gap for c in word) - gap
    k, s = fit / (long * high), middle - fit / 2
    for c in word:
        wide, strokes = SLAVONIC[c]
        for bold, points in strokes:
            stroke(m, mat, put, out, [(s + u * wide * high * k, line + v * high) for u, v in points], bold * high)
        s += (wide + gap) * high * k


def plain(m, mat, put, out, word, s0, s1, line, high, bold, dotted=False, gap=.32):
    """Block capitals, or the small letters of the obelisk, spread evenly from s0 to s1; `dotted`: І with a dot."""
    shares = [BROAD.get(c.upper(), 1) for c in word]
    k = (s1 - s0) / (sum(shares) + gap * (len(word) - 1))
    small = any(c in SMALL for c in word)
    for c, share in zip(word, shares):
        wide = k * share
        tall = high * (.72 if c in SMALL else 1) if small else high
        for points in SMALL.get(c) or BLOCK.get(c, ()):
            stroke(m, mat, put, out, [(s0 + u * wide, line + v * tall) for u, v in points], bold)
        if dotted and c == 'І':
            s = s0 + wide / 2
            stroke(m, mat, put, out, [(s, line + high * 1.14), (s, line + high * 1.24)], bold * 1.2)
        s0 += wide + gap * k
