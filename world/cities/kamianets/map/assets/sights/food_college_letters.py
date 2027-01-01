"""Inscriptions of the college of food industry, transcribed from enlarged originals of the photographs.

- 02 (May 2016) the panel of the porch roof: raised red letters 18 cm high with flared stems. The photograph cuts the
  panel: it shows "...ЕДЖ" over "...ОМИСЛОВОСТІ". Every visible letter stands where the camera of 02 puts it. Completed:
  КОЛЕДЖ and ПРОМИСЛОВОСТІ as words, ХАРЧОВОЇ from the name of the school on the board inside
  (06) and in OpenStreetMap (way 274499177); with them both lines
  have one middle, so the panel holds no more. No photograph shows a longer name, so none is written.
- 03 the plate ПВ of the fire water on the south-western corner; its small line cannot be read and stays a grey stroke.
- 07 the letters С and О by hand on a concrete post of the frame.
- 02 a pale board over the side door: of its two red lines only the ends show and cannot be read, the board is blank.
- 07 a violet plate without any visible text on the railing of the terrace.
Left out: the texts inside the house (06), the unreadable graffiti of the annex and of the shed (05). What looks like a
board before the shed (05) is the backboard of a basketball stand and carries no text.
"""
import math

from block_letters import bars
from sight_kit import triangulate

RED, BOARD, VIOLET = 'plain__b0161c', 'plain__c9cdd2', 'metal_painted__43357f'
WHITE, ORANGE, GREY, STRIPE, INK = 'plain__e9eeee', 'plain__d9952c', 'plain__8f9596', 'plain__dcc043', 'plain__26242a'
HIGH, RELIEF = .182, .02                                 # height of the capitals of the panel, thickness of the letters
# the lower line: letter, its left edge in metres from the middle of the porch; ХАРЧОВОЇ ПРО lies outside the photograph
TRADE = (('Х', -1.37), ('А', -1.225), ('Р', -1.075), ('Ч', -.965), ('О', -.845), ('В', -.67), ('О', -.575),
         ('Ї', -.405), ('П', -.24), ('Р', -.105), ('О', .005), ('М', .168), ('И', .352), ('С', .48), ('Л', .607),
         ('О', .735), ('В', .91), ('О', 1.018), ('С', 1.19), ('Т', 1.325), ('І', 1.455))
SCHOOL = (('К', -.385), ('О', -.265), ('Л', -.115), ('Е', .005), ('Д', .105), ('Ж', .22))
NARROW = .88                                             # of the width drawn below, for all but the round letters


def stem(x, wide=.24, y0=0.0, y1=1.0, lean=0.0, flare=.035):
    """An upright that spreads at both ends; `lean`: how far its top stands to the right of its foot."""
    at = lambda t, side: (x + lean * t + (wide if side > 0 else 0) + side * flare * (abs(2 * t - 1) > .9),
                          y0 + (y1 - y0) * t)
    return [at(0, -1), at(0, 1), at(.16, 1), at(.84, 1), at(1, 1), at(1, -1), at(.84, -1), at(.16, -1)]


def bar(x0, x1, y, thick=.15, tip=.03):
    """A level stroke, its right end a little higher and lower than its neck."""
    return [(x0, y), (x1 - .1, y), (x1, y - tip), (x1, y + thick + tip), (x1 - .1, y + thick), (x0, y + thick)]


def bow(x, y, outer, inner, start=0, end=360, count=20):
    """Pieces of a band between two ovals round (x, y), thick at the sides and thin above and below."""
    at = lambda r, t: (x + r[0] * math.cos(t), y + r[1] * math.sin(t))
    turn = [math.radians(start + (end - start) * k / count) for k in range(count + 1)]
    return [[at(outer, a), at(outer, b), at(inner, b), at(inner, a)] for a, b in zip(turn, turn[1:])]


def bowl(x, y, wide, high, count=9):
    """The round part of В and Р, open to the stem on its left."""
    return bow(x, y, (wide, high), (wide - .21, high - .13), -90, 90, count)


RING = bow(.42, .5, (.42, .53), (.2, .4))
CLAW = [(.0, -.02), (.12, .0), (.27, .1), (.34, .34), (.36, .88), (.2, .88), (.18, .4), (.12, .16), (.0, .12)]
GLYPHS = {
    'А': [[(-.04, 0), (.12, 0), (.42, .8), (.38, 1)], [(.52, 0), (.84, 0), (.48, 1), (.34, 1)],
          [(.16, .24), (.6, .24), (.56, .36), (.2, .36)]],
    'В': [stem(0), *bowl(.2, .74, .32, .26), *bowl(.2, .28, .38, .28)],
    'Д': [[(.1, .1), (.24, .1), (.3, .5), (.3, 1), (.17, 1), (.17, .5)], stem(.38, .22, .1, 1, flare=.02),
          [(.12, .87), (.5, .87), (.5, 1), (.08, 1)],
          [(-.04, -.16), (.05, -.16), (.1, 0), (.66, 0), (.66, .13), (0, .13)],
          [(.6, 0), (.61, -.16), (.7, -.16), (.68, .13), (.6, .13)]],
    'Е': [stem(0), bar(.1, .54, 0), bar(.1, .48, .43), bar(.1, .54, .85)],
    'Ж': [stem(.34, .22), [(-.04, 0), (.13, 0), (.42, .5), (.34, .56)], [(0, 1), (.17, 1), (.42, .5), (.34, .44)],
          [(.48, .5), (.72, 0), (.96, 0), (.56, .62)], [(.48, .5), (.74, 1), (.9, 1), (.58, .42)]],
    'И': [stem(0, .22), stem(.48, .22),
          [(.16, .1), (.24, .1), (.54, .9), (.46, .9)], [(.1, 0), (.22, 0), (.54, .66), (.54, .9)]],
    'І': [stem(0, .23)],
    'Ї': [stem(.06, .23, 0, .8), [(-.05, .87), (.12, .87), (.12, 1.04), (-.05, 1.04)],
          [(.23, .87), (.4, .87), (.4, 1.04), (.23, 1.04)]],
    'К': [stem(0), [(.2, .44), (.28, .4), (.66, 1), (.5, 1)], [(.26, .5), (.5, 0), (.76, 0), (.38, .6)]],
    'Л': [stem(.46, .23), CLAW, [(.12, .87), (.6, .87), (.6, 1), (.08, 1)]],
    'М': [[(-.03, 0), (.12, 0), (.25, .8), (.25, 1), (.12, 1)], [(.12, 1), (.28, 1), (.56, .3), (.48, .06), (.44, .06)],
          [(.46, .06), (.52, .06), (.82, 1), (.72, 1), (.46, .3)], stem(.72, .23, flare=.03)],
    'О': RING,
    'П': [stem(0, .23), stem(.47, .23), [(.1, .86), (.6, .86), (.6, 1), (.1, 1)]],
    'Р': [stem(0), *bowl(.2, .7, .38, .3)],
    'С': [*bow(.42, .5, (.42, .53), (.2, .4), 52, 308, 15), [(.55, .84), (.68, .76), (.7, .96), (.6, .95)],
          [(.55, .16), (.6, .05), (.72, .07), (.69, .26)]],
    'Т': [stem(.2, .23), [(0, .78), (.06, .87), (.57, .87), (.63, .78), (.65, 1), (-.02, 1)]],
    'Х': [[(0, 1), (.26, 1), (.78, 0), (.52, 0)], [(-.02, 0), (.13, 0), (.74, 1), (.6, 1)]],
    'Ч': [stem(.44, .23), stem(0, .2, .56, 1, flare=.02),
          [(0, .6), (.1, .42), (.3, .36), (.5, .42), (.5, .54), (.3, .5), (.2, .6)]]}


def raised(m, w, mat, line, o):
    """One piece of a letter: its face and its edges down to the panel."""
    for tri in triangulate(line):
        m.face(mat, [w.p(s, y, o) for s, y in tri], w.out)
    pairs = list(zip(line, line[1:] + line[:1]))
    turn = 1 if sum(a[0] * b[1] - b[0] * a[1] for a, b in pairs) > 0 else -1
    for (s0, y0), (s1, y1) in pairs:
        side = (y1 - y0) * turn, (s0 - s1) * turn
        m.face(mat, [w.p(s0, y0, o), w.p(s1, y1, o), w.p(s1, y1, o - RELIEF), w.p(s0, y0, o - RELIEF)],
               (w.d[0] * side[0], side[1], w.d[1] * side[0]))


def panel(m, w, middle, o):
    """The name on the front of the porch roof, `o` metres before the wall."""
    for words, y, high in ((SCHOOL, 7.665, .158), (TRADE, 7.345, HIGH)) if m.full else ():
        for sign, s in words:
            wide = high * (1 if sign in 'ОС' else NARROW)
            for piece in GLYPHS[sign]:
                raised(m, w, RED, [(middle + s + u * wide, y + v * high) for u, v in piece], o + RELIEF)


def side_board(m, w, door):
    """The pale board between the side door and its hood."""
    if m.full:
        w.block(m, BOARD, door - .64, door + .64, 6.52, 6.96, -.01, .035)


def fire_plate(m, w):
    """ПВ on the corner. The dark foot is lower there than on the photograph, so the plate hangs 0.45 m lower."""
    if not m.full:
        return
    s0, s1, y0, o = w.length - .86, w.length - .59, 3.46, .26
    w.block(m, WHITE, s0, s1, y0, y0 + .37, o - .01, o + .02)
    w.shape(m, STRIPE, [(s0, y0), (s1, y0), (s1, y0 + .025), (s0, y0 + .025)], o + .027)
    for line in bars('ПВ', s0 + .06, y0 + .255, .065, .07, .085, .017):
        w.shape(m, ORANGE, line, o + .03)
    for a, b, c, d in ((.09, .2, .212, .22), (.14, .18, .17, .182), (.098, .104, .06, .212), (.05, .085, .095, .105)):
        w.shape(m, GREY, [(s0 + a, y0 + c), (s0 + b, y0 + c), (s0 + b, y0 + d), (s0 + a, y0 + d)], o + .03)


def post_letters(m, w):
    """С and О on the western face of a post; `w` runs along that face."""
    for sign, s, low, wide, high in (('С', .04, 6.03, .15, .19), ('О', .15, 5.36, .12, .14)) if m.full else ():
        for line in bars(sign, s, low, wide, high, 0, .018):
            w.shape(m, INK, line, .018)


def railing_plate(m, w, s, y, o):
    """The violet plate under the upper bar, near the stairs."""
    if m.full:
        w.block(m, VIOLET, s + .12, s + .54, y + .63, y + .91, o + .035, o + .05)
