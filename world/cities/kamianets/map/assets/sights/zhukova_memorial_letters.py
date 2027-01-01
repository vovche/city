"""The two sunken plaques of the memorial in Zhukova Street 33: Russian in the east, Yiddish in the west.

East, after photographs c12-zhuk-33/01 and 06: lines 8 and 9 are half hidden by wreaths there, their text is completed
from the tag `inscription` of OpenStreetMap node 4783628117 (© OpenStreetMap contributors, ODbL).
West, after photograph 03, taken straight and cleared of its shadow: fourteen lines in the Yiddish spelling of the
Soviet time. Every sign stands where the photograph shows it, right to left, each with the column of its middle on the
straightened picture. Only the words whose letters are all clear are written: "our" in line 2, "and", "the", "1941". A
dash stands for every other letter: the sense of the lines is that of the Russian plaque, but no word is completed.
"""
import math

import block_letters

BOARD, BRONZE = 'plain__17181a', 'plain__c08a4c'
PLAQUE = (.39, .84, 1.5)                                            # width, foot, top
SUNK, LIFT = .04, .016                                              # depth of the field, letters before its ground
# Russian: left end and length as shares of the width, height of the line, text
LINES = ((.29, .56, .06, 'ВЕЧНАЯ ПАМЯТЬ'), (.22, .49, .149, 'ОТЦАМ-МАТЕРЯМ'),
         (.13, .73, .286, 'БРАТЬЯМ И СЕСТРАМ'),
         (.19, .58, .4, 'ДЕТЯМ И ВНУКАМ'), (.05, .9, .49, 'ВАРВАРСКИ ЗАМУЧЕННЫМ'), (.22, .47, .58, 'ПЯТАГО ДНЯ'),
         (.07, .78, .667, 'МЕСЯЦА ЭЛУЛ,АВГУСТ.'), (.28, .42, .75, '1941 ГОДА'), (.07, .86, .838, 'НЕМЕЦКО-ФАШИСТСКИМИ'),
         (.27, .43, .92, 'ИЗВЕРГАМИ'))
# Yiddish: row of the line on the picture, letters, the columns of their middles
YIDDISH = (
    (210, '▮▮▮' '▮▮▮▮▮▮▮', (1470, 1370, 1235, 1145, 1025, 950, 893, 825, 690, 555)),
    (322, '▮▮▮▮▮▮▮▮▮' 'אונדזערע', (1755, 1660, 1550, 1458, 1395, 1335, 1258, 1140, 1035,
                                   845, 765, 700, 615, 535, 445, 340, 225)),
    (435, '▮▮▮▮▮▮' 'אונ' '▮▮▮▮▮▮', (1745, 1635, 1510, 1385, 1275, 1185, 1040, 953, 895,
                                    765, 660, 555, 425, 325, 225)),
    (542, '▮▮▮▮▮▮' '▮▮▮' '▮▮▮▮▮▮▮▮', (1762, 1666, 1600, 1535, 1440, 1335, 1180, 1075, 1015,
                                      860, 750, 695, 605, 510, 405, 290, 215)),
    (628, 'די' '▮▮▮▮▮▮' '▮▮' 'אונ', (1770, 1670, 1560, 1440, 1347, 1242, 1190, 1100, 938, 805, 620, 522, 455)),
    (722, '▮▮▮▮▮▮' '▮▮▮' '▮▮▮▮▮▮▮', (1750, 1590, 1490, 1385, 1275, 1180, 1060, 993, 930,
                                     775, 685, 635, 565, 485, 370, 255)),
    (824, '▮▮▮▮' '-' '▮▮▮▮▮▮', (1490, 1365, 1240, 1145, 985, 830, 778, 690, 570, 475, 350)),
    (910, '▮▮▮▮▮▮' '▮▮▮▮▮▮▮▮', (1760, 1710, 1660, 1590, 1495, 1405, 1255, 1140, 1040, 935, 840, 715, 640, 490)),
    (988, '▮▮▮▮▮▮▮▮▮' '▮▮▮▮▮▮▮', (1740, 1645, 1565, 1480, 1320, 1225, 1140, 1050, 935,
                                  795, 705, 628, 588, 500, 400, 300)),
    (1075, '▮▮▮▮▮▮' '▮▮▮' '▮▮▮', (1600, 1530, 1475, 1385, 1312, 1258, 1090, 940, 825, 640, 535, 490)),
    (1168, '▮▮▮▮▮▮' '▮▮▮▮', (1557, 1478, 1436, 1372, 1270, 1115, 890, 765, 705, 615)),
    (1265, '▮▮▮' '1941' '▮▮' '▮▮▮', (1600, 1510, 1455, 1050, 1135, 1235, 1315, 845, 715, 590, 490, 355)),
    (1362, '▮▮▮' '▮▮' '▮▮▮▮▮▮' '▮▮', (1720, 1645, 1590, 1470, 1380, 1195, 1110, 1055, 950, 810, 695, 590, 440)),
    (1452, '▮▮▮▮▮▮▮', (1280, 1160, 1035, 925, 840, 705, 600)))
HIGH, PEN = .0245, .0044                                            # height of a letter, width of its strokes
# strokes of the letters as on photograph 03: across from the middle and up from the line, in heights of a letter
HEBREW = {
    '▮': [[(-.42, .5), (.42, .5)]],                                  # a letter that cannot be read
    'א': [[(-.44, 1), (.44, 0)], [(.4, 1), (.34, .7), (.08, .46)], [(-.14, .62), (-.36, .34), (-.38, 0)]],
    'ב': [[(-.36, 1), (.3, 1), (.34, .9), (.34, 0)], [(-.42, 0), (.44, 0)]],
    'ג': [[(-.22, 1), (.16, .92), (.14, .3), (.28, 0)], [(.14, .3), (-.24, 0)]],
    'ד': [[(-.42, 1), (.44, 1)], [(.28, 1), (.28, 0)]],
    'ה': [[(-.42, 1), (.38, 1), (.38, 0)], [(-.28, .6), (-.28, 0)]],
    'ו': [[(-.16, 1), (.1, .9), (.1, 0)]],
    'ז': [[(-.18, .94), (.2, 1)], [(.02, .97), (.02, 0)]],
    'ט': [[(-.24, .86), (-.42, 1), (-.36, .06), (.28, 0), (.42, .3), (.36, .86), (.1, 1)]],
    'י': [[(-.13, 1), (.12, .88), (.06, .56)]],
    'ך': [[(-.4, 1), (.22, 1), (.36, .84), (.36, -.4)]],
    'כ': [[(-.34, 1), (.24, 1), (.38, .8), (.38, .2), (.24, 0), (-.38, 0)]],
    'ל': [[(-.42, 1.34), (-.38, .96), (.38, .9), (.36, .5), (.02, 0)]],
    'ם': [[(-.35, 1), (.35, 1), (.35, 0), (-.35, 0), (-.35, 1)]],
    'מ': [[(-.42, 1), (-.2, .7), (-.42, 0)], [(-.2, .7), (.14, 1), (.38, .8), (.4, 0), (-.06, 0)]],
    'נ': [[(-.16, 1), (.18, .88), (.2, 0), (-.26, 0)]],
    'ע': [[(.42, 1), (.34, .46), (.05, .16), (-.42, -.12)], [(-.36, 1), (.04, .17)]],
    'פ': [[(.04, .52), (-.28, .52), (-.28, 1), (.24, 1), (.38, .8), (.38, .2), (.24, 0), (-.38, 0)]],
    'צ': [[(-.2, 1), (.1, .7), (.1, 0)], [(.4, 1), (.34, .74), (.1, .5)], [(-.3, 0), (.3, 0)]],
    'ק': [[(-.4, 1), (.34, 1), (.38, .7), (.1, .24)], [(-.28, .66), (-.28, -.34)]],
    'ר': [[(-.4, 1), (.2, 1), (.34, .84), (.34, 0)]],
    'ש': [[(-.44, 1), (-.3, .04), (.24, 0), (.44, 1)], [(.02, 1), (-.04, .52), (-.36, .38)]],
    'ת': [[(-.42, 1), (.24, 1), (.38, .84), (.38, 0)], [(-.24, 1), (-.24, .1), (-.44, 0)]],
    '-': [[(-.6, .5), (.6, .5)]]}


def stroke(m, f, points, o):
    """A line of the chisel, its ends drawn on by half a pen so that corners close."""
    for (a, b), (c, d) in zip(points, points[1:]):
        k = PEN / 2 / math.hypot(c - a, d - b)
        x, y = (c - a) * k, (d - b) * k
        m.face(BRONZE, [f.p(s, h, o) for s, h in ((a - x + y, b - y - x), (c + x + y, d + y - x),
                                                  (c + x - y, d + y + x), (a - x - y, b - y + x))], f.out)


def yiddish(m, f, y, o):
    wide, foot, top = PLAQUE
    for row, text, columns in YIDDISH:
        share = .13 + (row - 210) * .815 / 1242
        line = y + top - (top - foot) * share - HIGH / 2
        for sign, column in zip(text, columns, strict=True):
            s = wide * ((column / 2 - 55) * 1.03 / 900 - .505)
            figure = sign.isdigit()
            for points in block_letters.STROKES[sign] if figure else HEBREW[sign]:
                across = .55 if figure else .8
                up = 1.25 if figure else 1.0
                stroke(m, f, [(s + (u - .5 * figure) * across * HIGH, line + v * up * HIGH) for u, v in points], o)


def russian(m, f, y, o):
    wide, foot, top = PLAQUE
    for left, long, level, text in LINES:
        pitch, high = wide * long / len(text), .03
        block_letters.write(m, f, BRONZE, text, wide * (left - .5), y + top - (top - foot) * level - high / 2,
                            pitch * .78, high, pitch, o, bold=.0075)


def plaque_wall(m, f, y, wall, half, low, high, write):
    """A wall of the box with its plaque; near by the plaque is sunk into the wall, its sides black too."""
    wide, foot, top = PLAQUE
    w, foot, top = wide / 2, y + foot, y + top
    if not m.full:
        f.wall(m, wall, -half, half, low, high, half)
        f.shape(m, BOARD, [(-w, foot), (w, foot), (w, top), (-w, top)], half + .03)
        return
    across, up = (-half, -w, w, half), (low, foot, top, high)
    for i in range(3):
        for j in range(3):
            if (i, j) != (1, 1):
                f.wall(m, wall, across[i], across[i + 1], up[j], up[j + 1], half)
    back = half - SUNK
    f.wall(m, BOARD, -w, w, foot, top, back)
    d = (f.d[0], 0, f.d[1])
    for s, sign in ((-w, 1), (w, -1)):
        m.face(BOARD, [f.p(s, h, o) for h, o in ((foot, back), (top, back), (top, half), (foot, half))],
               tuple(sign * k for k in d))
    for h, sign in ((foot, 1), (top, -1)):
        m.face(BOARD, [f.p(s, h, o) for s, o in ((-w, back), (w, back), (w, half), (-w, half))], (0, sign, 0))
    write(m, f, y, back + LIFT)
