"""The inscriptions of Ohiienka street 59, strokes on walls, boards and doors; the plaque has its own module.

Photograph c12-ohi-59/01 (July 2024), places and sizes from a camera fitted to it, 1.5 to 2 cm before the brick:
- ОПТИКА, white box letters on a green board over the shop in Ohiienka street; a tree hides ОПТИ, completed from the
  shop that OpenStreetMap has in this house (guess). The emblem before the word and the number after it belong to the
  name of the firm: their places on the board stay empty.
- ОГІЄНКА 59, white paint through a stencil in the niche left of the corner door.
- a white and a black tag on the leaves of that door, a small one on the plinth under the stencil: no readable word,
  drawn line by line as they look.
- the street plate at the corner of the cream risalit and three stickers on the door cannot be read: blank.
Not read and not drawn: the chalk over the door, the scratches on the plinth to the right of it.
"""
import math

from block_letters import STROKES
from cemetery_graves_letters import stroke
from ohiienka_59_parts import PLASTIC, quad, slat

GREEN, PAINT, INK = 'metal_painted__1d6a4b', 'plain__c3ccd0', 'plain__1c1a19'
BOARD = -9.32, -2.06, 3.13, 3.6                             # the green board: from the right end of the front, heights
SIGN = -7.76, .61, .53, .36                                 # left end of its word, pitch, width and height of a letter
BOX = STROKES | {'И': [[(0, 0), (0, 1)], [(.04, .1), (.96, .9)], [(1, 0), (1, 1)]],
                 'К': [[(0, 0), (0, 1)], [(1, 1), (.14, .46)], [(.4, .56), (1, 0)]],
                 'А': [[(0, 0), (.42, 1), (.58, 1), (1, 0)], [(.3, .26), (.7, .26)]]}
PLATE = -.78, -.32, -.13, 2.16, 2.3                         # street plate: its two parts, heights
LINES = ('ОГІЄНКА', 1.586, 1.452, .1, .122, .124), ('5 9', 1.745, 1.322, .09, .1, .115)     # the stencil

# tags of the door: points of the enlarged photograph (13 to a pixel), y down
WHITE_TAG = (.016, ((188, 320), (175, 240), (180, 165), (215, 118), (275, 95), (335, 110), (365, 145))), \
    (.03, ((235, 190), (255, 275), (240, 375))), (.016, ((385, 245), (380, 190), (400, 145), (440, 90))), \
    (.02, ((428, 230), (450, 268), (490, 282), (525, 258))), (.022, ((540, 118), (545, 190), (555, 232))), \
    (.02, ((630, 125), (590, 160), (555, 195))), (.03, ((550, 225), (575, 190), (625, 188))), \
    (.016, ((625, 188), (662, 212), (680, 255))), (.022, ((590, 260), (600, 320), (612, 385)))
BLACK_TAG = (.02, ((1045, 168), (985, 180), (952, 222), (952, 262), (985, 285), (1022, 268), (1050, 225))), \
    (.03, ((1052, 138), (1052, 200), (1068, 228), (1100, 232), (1135, 200), (1152, 160))), \
    (.026, ((1150, 165), (1135, 270), (1110, 348), (1070, 375), (1036, 348), (1042, 300), (1085, 278))), \
    (.026, ((1165, 160), (1192, 235), (1215, 322), (1224, 230), (1222, 130), (1248, 150), (1258, 215))), \
    (.022, ((1258, 215), (1282, 150), (1302, 165), (1288, 240), (1268, 300))), \
    (.036, ((1338, 152), (1345, 225), (1356, 300))), \
    (.028, ((1440, 208), (1402, 250), (1396, 310), (1424, 342), (1456, 312), (1466, 252), (1440, 208), (1482, 295)))
PLINTH_TAG = ((200, 392), (268, 362), (310, 300), (350, 268), (470, 260), (560, 280), (650, 300)), \
    ((402, 280), (402, 440)), ((440, 440), (500, 420), (522, 350), (518, 290)), ((552, 290), (590, 400)), \
    ((302, 400), (245, 590)), ((322, 606), (350, 596)), ((552, 560), (550, 680))


def lines(m, f, mat, o, strokes):
    """Strokes of (width, points) on a wall, `o` metres before it."""
    for bold, points in strokes:
        stroke(m, mat, lambda s, y: f.p(s, y, o), f.f.out, points, bold)


def mitred(line, bold):
    """Four-cornered pieces of a thick line; they meet in the bisector of every bend, so that no corner sticks out."""
    ring = line[0] == line[-1]
    turn = [math.atan2(d - b, c - a) for (a, b), (c, d) in zip(line, line[1:])]
    sides = []
    for k, (x, y) in enumerate(line):
        before = turn[k - 1] if k or ring else turn[0]
        after = turn[k] if k < len(turn) else turn[0] if ring else turn[-1]
        half = math.remainder(after - before, 2 * math.pi) / 2
        r, t = bold / 2 / math.cos(half), before + half
        end = bold / 2 * ((k == len(line) - 1) - (k == 0)) * (not ring)         # open ends reach half a width further
        x, y = x + end * math.cos(t), y + end * math.sin(t)
        sides.append(((x - r * math.sin(t), y + r * math.cos(t)), (x + r * math.sin(t), y - r * math.cos(t))))
    return [[b, d, c, a] for (a, b), (c, d) in zip(sides, sides[1:])]


def sign(m, f, end):
    """The green board on the frieze over the shop windows; `end`: right end of the cream risalit."""
    a, b, y0, y1 = BOARD
    if not m.full:
        quad(m, f, GREEN, end + a, end + b, y0, y1, .1)
        return
    f.block(m, GREEN, end + a, end + b, y0, y1, 0, .14)
    s, pitch, wide, high = SIGN
    for k, letter in enumerate('ОПТИКА'):
        left, foot = end + s + pitch * k + .055, (y0 + y1 - high) / 2 + .055
        at = lambda u, v: (left + u * (wide - .11), foot + v * (high - .11))
        for points in BOX[letter]:
            for piece in mitred([at(*p) for p in points], .11):
                f.shape(m, PLASTIC, piece, .19, .05)


def plate(m, f, end):
    """Dark street plate with a pale field and a pale end for the number; what it says cannot be read."""
    a, b, c, y0, y1 = PLATE
    f.block(m, 'plain__2b343d', end + a, end + b, y0, y1, 0, .06)
    quad(m, f, 'plain__8e9bab', end + a + .04, end + b - .03, y0 + .04, y1 - .04, .068)
    f.block(m, PAINT, end + b, end + c, y0, y1, 0, .058)


def niche_words(m, f, top):
    """The stencil on the brick and the small tag on the plinth, whose upper edge lies at `top`."""
    for word, s, y, wide, pitch, high in LINES:
        for k, sign_ in enumerate(word):
            lines(m, f, PAINT, .052, [(.02, [(s + pitch * k + .01 + u * (wide - .02), y + .01 + v * (high - .02))
                                            for u, v in points]) for points in STROKES.get(sign_, ())])
    at = lambda u, v: (1.6 + (u - 200) * .00098, top - .07 - (v - 260) * .0004)
    lines(m, f, INK, .098, [(.03 if k == 1 else .012, [at(*p) for p in points]) for k, points in enumerate(PLINTH_TAG)])


def door_tags(m, f, low):
    """The leaves of the corner door, sunk .25 m; `low`: its threshold."""
    s = f.length / 2
    for mat, tag, u0, shift in ((PAINT, WHITE_TAG, 175, -.63), (INK, BLACK_TAG, 950, .14)):
        at = lambda u, v: (s + shift + (u - u0) * .0009, low + .75 - (v - 95) * .00091)
        lines(m, f, mat, -.232, [(bold, [at(*p) for p in points]) for bold, points in tag])
    for u, y0, y1, mat in ((-.33, 1.43, 1.55, PAINT), (.44, 1.43, 1.55, 'plain__c98a4e'), (.44, 1.05, 1.19, PAINT)):
        quad(m, f, mat, s + u, s + u + .17, low + y0, low + y1, -.245)
