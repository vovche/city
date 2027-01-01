"""The wooden board on the south aisle beside the tower and the cable post at the drive of the Sacred Heart church.

07: a reddish board .8 m wide under a small gable roof, three bells on a bracket with a long cord, carved on its slats
ЯКЩО У ТВОЄМУ ЖИТТІ ТРАПИЛОСЯ ЧУДО СПОВІСТИ ЦЕ РАДІСНИМ ДЗВОНОМ! guess: the letters in the shadow of the bells and of
the cord (Я of the first line, У ТВ of the second, С of the sixth, А, Д of the last two). The pilaster of the model
stands .4 m nearer to the tower than the real one, so the board covers a part of it.
01: a white post 1.2 m high with a red plate НЕ КОПАТИ, КАБЕЛЬ! written upwards; the mark of the telephone company is
left out, its blue label stays blank. The three lines of the small blue plate cannot be read: dashes.
"""
from nevsky_parts import bar
from sacred_heart_church_letters import line, text
from sacred_heart_church_parts import Y, at
from sight_kit import Frame, lathe

WOOD, SLAT, DARK = 'wood_planks__8f4a2b', 'wood_planks__9c5433', 'wood_planks__4c2f22'
CARVED, SHADE = 'plain__cf8f5c', 'wood_planks__4c2f22'
BELL, CORD = 'metal_painted__b9c0c4', 'plain__d9cfa0'
ROWS = (('ЯКЩО', 410, 630), ('У ТВОЄМУ', 290, 692), ('ЖИТТІ', 390, 615),
        ('ТРАПИЛОСЯ', 292, 688), ('ЧУДО', 415, 602), ('СПОВІСТИ', 298, 658), ('ЦЕ', 440, 542),
        ('РАДІСНИМ', 303, 682), ('ДЗВОНОМ!', 303, 670))
MIDDLE, K = 4.555, .00113                                       # its axis; metres to a pixel of the enlarged photo
POST, LOOK = (-137.51, -1836.81), (.745, .667)
RED, BLUE, SOFT = 'plain__a3262c', 'plain__2f5288', 'plain__e4e4e0'


def wish_board(m):
    f = Frame(at(MIDDLE + .5, 7.1), at(MIDDLE - .5, 7.1))
    px = lambda x: (x - 420) * K
    py = lambda y: Y + 2.24 - (y - 240) * .001124
    low, high, half = py(1765), py(240), .385
    f.block(m, DARK if m.full else WOOD, -half, half, low, high, -.02, .14)
    f.shape(m, DARK if m.full else WOOD, [(-half, high), (half, high), (0, high + .2)], .14, .16)
    roof(m, f, high, half)
    if not m.full:
        return
    for k in (-1, 1):
        a, b = sorted((k * half, k * (half - .055)))
        f.block(m, WOOD, a, b, low, high, .1, .2)
        f.block(m, WOOD, a + .004, b - .004, high - .3, high, .15, .32)
    f.block(m, WOOD, -half + .05, half - .05, low, low + .065, .1, .19)
    for s in (px(145), px(385), px(648)):
        f.block(m, SHADE, s - .009, s + .009, low + .025, low + .043, .15, .2)
    edges = [675 + 106.4 * k for k in range(11)]
    f.block(m, SLAT, -half + .05, half - .05, py(660), py(545), .1, .158)
    for a, b in zip(edges, edges[1:]):
        f.block(m, SLAT, -half + .05, half - .05, py(b - 5), py(a + 5), .1, .16)
    for (words, x0, x1), y in zip(ROWS, edges):
        foot = py(y + 84)
        text(m, f, SHADE, words, px(x0) + .005, px(x1) + .005, foot - .006, .064, .172, .2)
        text(m, f, CARVED, words, px(x0), px(x1), foot, .064, .184, .2)
    bells(m, f, px, py)


def roof(m, f, high, half):
    """Two thin boards from the wall out over the bells."""
    for k in (-1, 1):
        a, b = (k * (half + .06), high - .03), (0, high + .2)
        pts = [a, b, (0, b[1] + .034), (a[0], a[1] + .034)]
        f.shape(m, 'wood_planks__9c5433', pts, .42, .42)


def bells(m, f, px, py):
    """A bracket with a cross, three small bells, a knotted cord with a tassel before the slats."""
    o, y = .27, py(395)
    m.beam(BELL, f.p(px(130), y, o), f.p(px(390), y, o), .014)
    bar(m, 'metal_painted__5c6166', [f.p(px(x), py(v), o) for x, v in ((135, 385), (165, 350), (215, 342), (262, 322),
                                                                     (310, 342), (355, 350), (385, 385))], .012)
    bar(m, 'metal_painted__5c6166', [f.p(px(262), py(345), .13), f.p(px(262), py(345), o)], .016)
    for a, b in (((262, 325), (262, 268)), ((240, 290), (284, 290))):
        m.beam('metal_painted__5c6166', *(f.p(px(x), py(v), o) for x, v in (a, b)), .01)
    for x in (165, 240, 320):
        lathe(m, BELL, f.at(px(x), o), py(488), [(.04, 0), (.027, .025), (.02, .07), (.008, .1)], 8)
    line_of = [(292, 488), (282, 890), (265, 1140), (258, 1405), (248, 1700)]
    bar(m, CORD, [f.p(px(x), py(v), o) for x, v in line_of], .011)
    for x, v in line_of[1:4]:
        lathe(m, CORD, f.at(px(x), o), py(v) - .016, [(.006, 0), (.017, .016), (.006, .032)], 6)
    lathe(m, CORD, f.at(px(248), o), py(1880), [(.032, 0), (.024, .11), (.01, .15), (.018, .175), (.006, .2)], 7)


class Upright:
    """A wall line seen with its letters running upwards: s goes up the post, y to the left."""

    def __init__(self, f):
        self.f, self.out = f, f.out

    def p(self, s, y, o=0.0):
        return self.f.p(-y, s, o)


def cable_post(m, grade):
    """It turns its plates to the south-east, as the photograph sees it."""
    if not m.full:
        return
    (x, z), (a, b) = POST, LOOK
    f = Frame((x - b / 2, z + a / 2), (x + b / 2, z - a / 2))
    y = grade(x, z)
    py = lambda v: y + 1.18 - (v - 25) * .00076
    f.block(m, 'plain__d6d2c8', -.05, .05, y - .4, py(75), -.05, .05)
    f.block(m, 'plain__e4e4e0', -.054, .054, py(75), y + 1.18, -.054, .054)
    f.block(m, 'plain__d8b93c', -.036, .036, py(56), py(44), .05, .058)
    m.solid((x - .03, z), (x + .03, z), .05, y - .4, y + 1.18)
    plate = lambda mat, s0, s1, v0, v1: f.shape(m, mat, [(s0, py(v1)), (s1, py(v1)), (s1, py(v0)), (s0, py(v0))], .062)
    plate(BLUE, -.024, .012, 88, 342)
    plate(RED, -.039, .039, 437, 860)
    plate(BLUE, -.039, .039, 887, 957)
    up = Upright(f)
    text(m, up, SOFT, 'НЕ КОПАТИ,КАБЕЛЬ!', py(844), py(448), -.024, .049, .074, .085, .76)
    text(m, up, 'plain__3b4148', 'ДИРЕКЦІЯ ПЕРВИННОЇ МЕРЕЖІ', py(335), py(95), .03, .011, .062, .12, .74)
    for words, half, v in (('▮▮▮▮▮▮▮▮▮▮▮', .035, 907), ('▮▮▮▮▮▮▮▮▮', .024, 926), ('▮▮▮▮▮▮▮▮', .022, 945)):
        text(m, f, SOFT, words, -half, half, py(v), .0095, .074, .115, .74)
    line(m, f, SOFT, [(-.037, py(952)), (.037, py(952))], .0015, .074, 0)
