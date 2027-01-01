"""The memorial plaque by the door in the pink part of Ohiienka street 59, photograph c12-ohi-59/03 (May 2016).

A grey polished slab of 1.08 by .76 m with the portrait, three small pictures and nine lines, transcribed from the
enlarged original; every line has its measured place. All figures are in units of half a millimetre from the upper left
corner of the slab, straightened out of the photograph. The person honoured is General Yermakov, first head of the
military engineering school of the town. Not drawn: the emblem of the school in the upper right corner.
"""
import math

from block_letters import STROKES
from cemetery_graves_letters import stroke
from ohiienka_59_parts import IRON, quad
from vasylieva_memorial_letters import SMALL

SIGNS = SMALL | {'-': [[(0, .5), (1, .5)]], ',': [[(.5, .1), (.5, 0), (.1, -.3)]]}
UNIT, WIDE, HIGH, TOP = .0005, 2160, 1520, 1.86             # its upper edge lies level with a groove of the brick
FACE, RIM, MID = 'plain__84939a', 'plain__a3b1b9', 'plain__5d6b71'
PALE, DARK = 'plain__cfd2cf', IRON
TEXT = (('У цьому будинку жив', 1028, 1760, 198, 50, 36, 7), ('генерал-майор', 1118, 1638, 268, 50, 36, 7),
        ('Єрмаков', 1080, 1708, 418, 108, 80, 21), ('Василь Іванович', 892, 1893, 555, 104, 80, 19),
        ('учасник Великої Вітчизняної війни,', 882, 1893, 655, 46, 34, 7),
        ('перший начальник', 1118, 1655, 717, 46, 34, 7),
        ('Кам’янець-Подільського', 1040, 1740, 780, 46, 34, 7),
        ('вищого військово-інженерного', 945, 1835, 843, 46, 34, 7),
        ('командного училища', 1085, 1692, 910, 46, 34, 7))      # from, to, base line, capitals, small ones, pen
SHARE = {'ж': 1.45, 'ш': 1.4, 'щ': 1.45, 'м': 1.2, 'і': .25, 'ї': .5, 'г': .8, 'І': .25, 'К': 1.15, 'П': 1.2, 'В': 1.2,
         'Є': 1.25, 'У': 1.15, ' ': .55, ',': .3, '’': .3, '-': .6}
FIGURE = (                                                  # the portrait: layer, colour, outline
    (1, DARK, (120, 590), (270, 520), (400, 500), (560, 520), (715, 600), (725, 800), (660, 925), (540, 1000),
     (400, 1015),
     (290, 1000), (170, 920), (112, 780)),
    (2, RIM, (118, 572), (315, 455), (270, 540), (150, 578)), (2, RIM, (700, 562), (500, 448), (545, 535), (672, 570)),
    (2, PALE, (330, 455), (490, 455), (410, 680)),
    (3, MID, (322, 458), (254, 588), (305, 606), (345, 520)), (3, MID, (492, 452), (552, 590), (510, 606), (462, 530)),
    (3, DARK, (405, 522), (432, 565), (430, 680), (382, 680), (380, 590)),
    (3, RIM, (275, 285), (310, 282), (310, 375), (288, 370)), (3, RIM, (512, 285), (542, 288), (528, 372), (512, 370)),
    (4, RIM, (300, 190), (525, 190), (526, 310), (497, 440), (450, 492), (385, 492), (332, 445), (303, 320)),
    (5, DARK, (292, 262), (290, 180), (330, 110), (400, 85), (470, 92), (525, 140), (542, 200), (524, 285), (512, 262),
     (505, 190), (420, 200), (325, 196), (310, 262)),
    (5, MID, (440, 300), (462, 345), (440, 376), (395, 372), (408, 345)),
    (2, PALE, (425, 892), (520, 730), (572, 742), (465, 905)))
FEATURES = ((8, (343, 288), (372, 284), (405, 296)), (8, (425, 297), (455, 284), (490, 290)),
            (6, (352, 306), (400, 310)),
            (6, (430, 310), (482, 306)), (7, (365, 412), (405, 408), (450, 412)), (5, (380, 430), (438, 430)))
MEDALS = (207, 718, 20), (605, 722, 24), (262, 745, 19), (297, 830, 23), (352, 888, 20), (222, 800, 17), \
    (600, 800, 20), (570, 860, 18)
OVALS = (450, 1245, 325, 183), (1163, 1240, 246, 188), (1782, 1248, 300, 190)
SCENES = (                                                  # a tank before trees; two men by a burst; the school
    (1, RIM, (190, 1120), (290, 1085), (610, 1085), (710, 1120), (755, 1190), (145, 1190)),
    (1, MID, (135, 1222), (765, 1222), (765, 1330), (180, 1250)), (2, DARK, (170, 1185), (235, 1118), (300, 1185)),
    (2, DARK, (330, 1185), (390, 1112), (450, 1185)), (2, DARK, (440, 1185), (495, 1115), (560, 1185)),
    (2, DARK, (610, 1190), (650, 1150), (700, 1190)),
    (3, DARK, (300, 1235), (340, 1215), (350, 1180), (440, 1168), (495, 1185), (505, 1212), (575, 1225), (580, 1265),
     (540, 1290), (330, 1278), (300, 1262)), (3, DARK, (490, 1180), (600, 1142), (602, 1150), (495, 1196)),
    (1, MID, (935, 1170), (1020, 1090), (1310, 1090), (1390, 1170), (1400, 1262), (925, 1262)),
    (1, RIM, (980, 1290), (1100, 1278), (1390, 1290), (1340, 1365), (990, 1330)),
    (2, DARK, (1180, 1250), (1060, 1190), (1120, 1180), (1070, 1110), (1160, 1140), (1170, 1075), (1215, 1130),
     (1280, 1085), (1275, 1145), (1345, 1140), (1290, 1190), (1340, 1220), (1230, 1250)),
    (3, DARK, (1005, 1385), (1020, 1300), (1055, 1255), (1085, 1262), (1120, 1250), (1150, 1300), (1165, 1390)),
    (1, RIM, (1545, 1130), (2020, 1130), (2020, 1285), (1545, 1285)),
    (1, RIM, (1560, 1310), (1710, 1300), (1660, 1350), (1530, 1350)),
    (1, RIM, (1850, 1300), (2030, 1310), (2040, 1350), (1900, 1350)),
    (3, DARK, (1660, 1350), (1725, 1295), (1830, 1295), (1885, 1335)), (3, DARK, (1715, 1300), (1748, 1185),
     (1782, 1300)),
    (3, DARK, (1795, 1300), (1832, 1178), (1870, 1300)), (3, DARK, (1965, 1300), (1992, 1180), (2020, 1300)),
    *((2, MID, (1560, y), (2005, y), (2005, y + 9), (1560, y + 9)) for y in (1160, 1195, 1230)))


def letters(words, s0, s1, base, capital, small, pen):
    """(pen, point, point ...) of a line that runs exactly from s0 to s1."""
    shares = [SHARE.get(c, 1) for c in words]
    k = (s1 - s0) / (sum(shares) + .36 * (len(words) - 1))
    for c, share in zip(words, shares):
        wide, high = share * k, small if c in SIGNS else capital
        for points in SIGNS.get(c) or STROKES.get(c, ()):
            yield pen, *[(s0 + pen / 2 + u * max(wide - pen, .1), base - pen / 2 - v * (high - pen)) for u, v in points]
        s0 += wide + .36 * k


def oval(x, y, a, b):
    """A rectangle with very round corners."""
    bent = lambda v: math.copysign(abs(v) ** .6, v)
    turn = [math.pi * (k + .5) / 10 for k in range(20)]
    return [(x + a * bent(math.cos(t)), y + b * bent(math.sin(t))) for t in turn]


def plaque(m, f, s, o):
    """The slab with its left edge at `s`, its face `o` metres before the wall, clear of the brick pier behind it."""
    at = lambda u, v: (s + u * UNIT, TOP - v * UNIT)
    a, b, low = s, s + WIDE * UNIT, TOP - HIGH * UNIT
    if not m.full:
        quad(m, f, FACE, a, b, low, TOP, o)
        return
    f.block(m, RIM, a, b, low, TOP, o - .2, o)
    quad(m, f, DARK, a + .016, b - .008, low + .012, TOP - .008, o + .003)
    quad(m, f, FACE, a + .02, b - .012, low + .016, TOP - .012, o + .006)
    draw = lambda mat, points, lift: f.shape(m, mat, [at(*p) for p in points], o + lift)
    for x, y, r in ((68, 52, 20), (2102, 52, 20), (68, 1455, 20), (2110, 1465, 20)):
        draw(PALE, disc(x, y, r), .012)
    for x, y, wide, high in OVALS:
        draw(RIM, oval(x, y, wide + 10, high + 10), .009)
        draw(MID if x != 1163 else DARK, oval(x, y, wide, high), .012)
    for layer, mat, *points in SCENES:
        draw(mat, points, .012 + .003 * layer)
    for layer, mat, *points in FIGURE:
        draw(mat, points, .006 + .003 * layer)
    for x, y, r in MEDALS:
        draw(PALE, disc(x, y, r), .012)
    strokes = [*FEATURES, *(line for words in TEXT for line in letters(*words))]
    for pen, *points in strokes:
        lift = .014 if points[0][0] > 800 else .022
        stroke(m, DARK, lambda u, y: f.p(u, y, o + lift), f.f.out, [at(*p) for p in points], pen * UNIT)


def disc(x, y, r):
    return [(x + r * math.cos(math.pi * k / 4), y + r * math.sin(math.pi * k / 4)) for k in range(8)]
