"""The two white notice boards on the southern side of the middle of Haharina street 47, before the southern wing.

Photograph 01 (2016) alone shows them, aslant: notices for applicants of the university, some 1.8 m wide, one under the
string of the upper windows and one under the cornice between the storeys. Their lines are 1 to 4 pixels high there and
cannot be read: every word is a row of grey strokes of its place, length and height, no letter is made up. The pictures:
on the upper board a dome before a dusky pink band and a pale tower, on the lower one a dark tower and a small cap.
"""
import math

WHITE, RIM, CLIP = 'plain__dfe3e4', 'plain__b9bdbf', 'metal_painted__24211f'
INK, GREY, FAINT = 'plain__566072', 'plain__8a93a0', 'plain__b4bac2'
BAND, ROSE, DOME, BLUR, TOWER = 'plain__c79ba4', 'plain__a8707d', 'plain__a3abb0', 'plain__bcc2c9', 'plain__56696f'
# metres from the corner of the house, heights: left, right, foot, top
UPPER, LOWER = (.5, 2.27, 5.36, 6.78), (.53, 2.34, 2.63, 4.12)
# rows of words: height of the row, height of its letters, colour, (from, to) ...; thousandths of the width and height
UPPER_ROWS = (
    (308, 52, INK, (212, 418), (442, 704)), (402, 26, INK, (200, 310), (325, 425), (435, 590), (600, 665)),
    (450, 26, INK, (200, 285), (300, 415), (435, 565)), (400, 12, FAINT, (95, 185), (800, 890)),
    (447, 12, FAINT, (95, 180)),
    (530, 15, INK, (110, 155), (170, 330), (390, 510), (525, 610), (620, 720), (815, 890)),
    (563, 15, INK, (110, 200), (210, 315), (385, 510), (520, 615), (650, 745), (815, 905)),
    (622, 17, GREY, (95, 180), (195, 350), (370, 395)),
    (670, 15, INK, (118, 190), (205, 325), (340, 395), (410, 490), (510, 645), (670, 725)),
    (703, 15, INK, (120, 190), (220, 335), (345, 500), (510, 555), (570, 730), (750, 850)),
    (737, 15, INK, (120, 200), (215, 350), (360, 500), (515, 660), (680, 755)),
    (818, 12, GREY, (105, 260), (265, 330)), (885, 14, GREY, (110, 180), (195, 255)),
    (877, 15, INK, (315, 425), (495, 605)), (900, 15, INK, (755, 885)), (914, 15, INK, (320, 415)),
    (922, 15, INK, (495, 560), (575, 685)), (937, 15, INK, (760, 885)))
LOWER_ROWS = (
    (75, 24, INK, (97, 205)), (87, 18, INK, (215, 385), (395, 525), (545, 665), (680, 715), (740, 785), (800, 900)),
    (163, 24, GREY, (190, 260), (310, 480), (525, 875)), (213, 24, GREY, (300, 510), (520, 645), (665, 880)),
    (246, 4, FAINT, (60, 310)), (283, 4, FAINT, (370, 650)), (303, 4, FAINT, (715, 960)),
    (838, 42, INK, (160, 320), (335, 490), (560, 710), (735, 900)), (842, 8, INK, (508, 538)),
    (897, 16, INK, (100, 205), (215, 355)), (901, 9, INK, (390, 430), (440, 735), (745, 850), (870, 975)),
    (930, 9, INK, (440, 545), (555, 690)), (930, 9, GREY, (815, 935)), (941, 17, INK, (100, 270)),
    (957, 10, GREY, (485, 615)))
# the three columns of the lower board: left end, height of the first row, how many rows are dark, lengths of the rows
COLUMNS = ((100, 285, 4, (205, 160, 135, 120, 190, 190, 215, 80, 145, 215, 220, 175, 165, 215)),
           (417, 323, 3, (243, 168, 138, 188, 163, 208, 213, 203, 83, 173, 138, 233)),
           (758, 345, 5, (212, 157, 212, 87, 132, 197, 162, 147, 212, 157, 212, 77)))


def boards(m, f):
    """Both boards on the wall `f`, counted from the corner of the house; the light model keeps them blank."""
    for box in (UPPER, LOWER):
        a, b, low, high = box
        f.block(m, RIM if m.full else WHITE, a, b, low, high, 0, .022 if m.full else .05)
    if not m.full:
        return
    for box in (UPPER, LOWER):
        a, b, low, high = box
        f.block(m, WHITE, a + .012, b - .012, low + .012, high - .012, .01, .036)
        for share in (.27, .74):
            y = high - share * (high - low)
            f.block(m, CLIP, a - .03, a + .012, y - .022, y + .022, 0, .044)
    upper(m, f)
    lower(m, f)


def figure(m, f, box, mat, points, o):
    """A flat figure on a board, its points in thousandths from the left and from the top."""
    a, b, low, high = box
    f.shape(m, mat, [(a + x * (b - a) / 1000, high - y * (high - low) / 1000) for x, y in points], o)


def rows(m, f, box, lines, o=.052):
    """Words as grey strokes, one for a letter."""
    shape = (box[1] - box[0]) / (box[3] - box[2])
    for y, high, mat, *words in lines:
        for a, b in words:
            count = max(1, round((b - a) * shape / (high * (.62 if high > 40 else .85))))
            step = (b - a) / count
            for k in range(count if high > 9 else 1):
                x0, x1 = (a + step * k, a + step * (k + .76)) if high > 9 else (a, b)
                top, foot = y - high / 2, y + high / 2
                figure(m, f, box, mat, [(x0, foot), (x1, foot), (x1, top), (x0, top)], o)


def upper(m, f):
    """The dome under an arc of letters, the band, the tower; a grey foot."""
    def draw(mat, points, o):
        figure(m, f, UPPER, mat, points, o)
    draw(BAND, [(12, 355), (988, 355), (988, 272), (12, 272)], .052)
    draw(BLUR, [(12, 985), (988, 985), (988, 955), (12, 940)], .052)
    bow = lambda q, rx, ry: (510 - rx * math.cos(q), 268 - ry * math.sin(q))
    turns = [math.pi * k / 16 for k in range(17)]
    draw(DOME, [bow(q, 300, 116) for q in turns], .052)
    draw(BLUR, [(440, 268), (580, 268), (545, 165), (475, 165)], .066)
    for k in range(34):
        if k not in (9, 18, 25):
            p, q = math.pi * (.1 + .8 * k / 34), math.pi * (.1 + .8 * (k + .72) / 34)
            draw(INK, [bow(p, 330, 142), bow(q, 330, 142), bow(q, 352, 166), bow(p, 352, 166)], .052)
    draw(WHITE, [(62, 352), (205, 352), (190, 150), (150, 62), (110, 62), (78, 150)], .066)
    draw(ROSE, [(85, 346), (160, 346), (152, 225), (92, 225)], .08)
    for x0, y0, x1, y1 in ((74, 350, 88, 150), (88, 150, 116, 80), (152, 215, 142, 110), (200, 250, 182, 130),
                           (182, 130, 152, 66)):
        draw(GREY, [(x0, y0), (x0 + 10, y0), (x1 + 10, y1), (x1, y1)], .092)
    rows(m, f, UPPER, UPPER_ROWS[:1], .068)
    rows(m, f, UPPER, UPPER_ROWS[1:])


def lower(m, f):
    """A tower on the left, a cap on the right, a pink mark; the three columns of rows."""
    def draw(mat, points, o=.052):
        figure(m, f, LOWER, mat, points, o)
    draw(TOWER, [(32, 205), (92, 205), (94, 120), (80, 85), (62, 60), (46, 85), (32, 120)])
    draw(DOME, [(52, 190), (74, 190), (72, 120), (62, 100), (54, 120)], .066)
    draw(BAND, [(130, 166), (165, 166), (165, 115), (130, 115)])
    draw(DOME, [(918, 242), (962, 242), (958, 196), (922, 196)])
    draw(TOWER, [(914, 200), (964, 196), (956, 176), (924, 176)], .066)
    rows(m, f, LOWER, LOWER_ROWS)
    for x, y, dark, lengths in COLUMNS:
        rows(m, f, LOWER, [(y + 38.3 * k, 13 if k < dark else 10, INK if k < dark else GREY, (x, x + long))
                           for k, long in enumerate(lengths)])
