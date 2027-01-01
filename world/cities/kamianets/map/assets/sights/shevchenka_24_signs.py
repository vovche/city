"""The inscriptions, plates and the flag of the school at Shevchenka street 24, painted as thin faces.

Each plate is drawn from the enlarged original, its marks in shares of the plate (from the left, from below):
s8/02 (16 May 2014) for the corner, the gate pillars and the stone with two soldiers; s8/01 (8 March 2018) for the
pale blue board, the ramp sign by the door and the flag. Heights follow the mouldings of the model.
Rows of strokes, as their letters cannot be read: the stone with the soldiers, the pale blue board, the small lines of
both pillars but for the street and its number.
Blank: the board of an advertiser under the street plate, a small plate near the southern corner that cannot be read;
on the pale blue board three more small lines and a short word.
"""
import math

from block_letters import STROKES

from shevchenka_24_front import LONG, NORTH, SOUTH, STEP
from shevchenka_24_kit import Wall
from shevchenka_24_porch import SLAB
from shevchenka_24_yard import GATE_X, PILLARS, SIDE

LIFT = .015                                                 # of every layer of paint over the one below it
INK, WHITE, RED = 'plain__23262b', 'plain__eef0ee', 'plain__c8201f'
ENAMEL, ENAMEL_BLUE = 'metal_painted__dbe1e0', 'metal_painted__24308f'
NAVY, GOLD, PALE = 'metal_painted__26387f', 'plain__ddc84f', 'plain__9fa9a0'
SKY, SKY_INK = 'metal_painted__5c8fd0', 'plain__1f2a45'
FLAG_BLUE, FLAG_GOLD = 'plain__2f6fc4', 'plain__f0c526'
IVORY, VIOLET, FAINT = 'metal_painted__dedfd9', 'plain__45404f', 'plain__aaaaa6'
STONE, SLATE, FACE = 'stone_plinth__8f8880', 'plain__35322f', 'plain__a59e94'
SIGNS = STROKES | {
    'б': [[(.95, 1.35), (.3, 1.2), (0, .8), (0, .2), (.22, 0), (.78, 0), (1, .2), (1, .55), (.78, .75), (0, .75)]],
    'р': [[(0, -.4), (0, 1), (.78, 1), (1, .8), (1, .2), (.78, 0), (0, 0)]],
    'Ї': [[(.5, 0), (.5, .64)], [(-.05, .97), (0, .97)], [(1, .97), (1.05, .97)]],
    'у': [[(0, 1), (.52, 0)], [(1, 1), (.4, -.4), (.05, -.4)]]}
WIDE = {'М': 1.2, 'Ш': 1.3, 'Ж': 1.3, 'І': .2, 'Ї': .8, '.': .3, ',': .3, '’': .3, '-': .6, '№': 1.5, '1': .6}
RAMP = ([(.27, .74), (.35, .6), (.53, .64), (.64, .5), (.73, .53)], [(.33, .7), (.47, .7)],
        [(.27, .6), (.245, .49), (.31, .4), (.43, .37), (.53, .42), (.55, .5)], [(.31, .175), (.82, .54)],
        [(.65, .18), (.84, .18)], [(.75, .265), (.85, .18), (.75, .095)])
TRIDENT = ([(.2, .85), (.2, .3), (.8, .3), (.8, .85)], [(.5, .9), (.5, .12)], [(.2, .55), (.5, .3), (.8, .55)])
SOLDIERS = (                                                # on the sunk panel of the stone: paint and outline
    (FACE, [(.02, .36), (.24, .53), (.38, .46), (.55, .55), (.72, .5), (.84, .55), (.98, .44), (.98, .3), (.02, .28)]),
    (FACE, [(.1, .74), (.12, .87), (.22, .96), (.35, .97), (.48, .92), (.55, .84), (.32, .82), (.16, .72)]),
    (FACE, [(.17, .7), (.33, .79), (.54, .82), (.55, .66), (.48, .59), (.37, .56), (.25, .62)]),
    (FACE, [(.61, .79), (.87, .81), (.88, .64), (.8, .57), (.69, .57), (.62, .65)]))
FEATURES = ([(.3, .74), (.38, .75)], [(.45, .76), (.52, .76)], [(.43, .74), (.46, .67), (.42, .67)],
            [(.38, .62), (.48, .63)], [(.66, .75), (.72, .75)],
            [(.78, .76), (.84, .76)], [(.75, .74), (.77, .67)], [(.71, .62), (.8, .62)],
            [(.24, .5), (.34, .34), (.44, .47)], [(.34, .34), (.36, .29)], [(.6, .5), (.72, .4), (.84, .5)])
CAP = (.57, .87), (.62, .93), (.75, .95), (.88, .92), (.97, .84), (.93, .76)
CREST = ([(.0, 0), (.12, .45), (.24, .85), (.4, .45), (.3, .2)], [(1, 0), (.88, .45), (.76, .85), (.6, .45), (.7, .2)],
         [(.36, .95), (.5, .8), (.64, .95)], [(.5, .8), (.5, .3)], [(.4, .45), (.5, .3), (.6, .45)])


def joint(s, y, way, other, end, half):
    """How a stroke ends at (s, y): half its edge, and the point itself. `other`: the next stroke there, if any; blunt
    corners are mitred, at sharp ones only an upright or level stroke goes on to the outer edge."""
    across = -way[1], way[0]
    bend = other and way[0] * other[0] + way[1] * other[1]
    if other and bend > -.2:
        x, h = across[0] - other[1], across[1] + other[0]
        reach = half / (1 + bend)
        return x * reach, h * reach, s, y
    far = half * end if not other or min(abs(way[0]), abs(way[1])) < .05 else 0
    return across[0] * half, across[1] * half, s + way[0] * far, y + way[1] * far


class Plate:
    """A board on a wall; marks on it are given in shares of its width and height."""

    def __init__(self, m, w, mat, s, y, wide, high, out, back=.0, outline=None):
        self.m, self.w, self.s, self.y, self.wide, self.high, self.out = m, w, s - wide / 2, y, wide, high, out
        if outline:
            w.shape(m, mat, [self.at(*p) for p in outline], out, out - back if m.full else 0)
        else:
            w.slab(m, mat, self.s, self.s + wide, y, y + high, out, back)

    def at(self, u, v):
        return self.s + u * self.wide, self.y + v * self.high

    def fill(self, mat, points, layer=1):
        self.m.face(mat, [self.w.p(*self.at(*p), self.out + LIFT * layer) for p in points], self.w.f.out)

    def line(self, mat, points, pen, layer=1):
        """A stroke `pen` metres wide with mitred corners; open ends reach half a pen further."""
        points = [self.at(*p) for p in points]
        closed = len(points) > 3 and math.dist(points[0], points[-1]) < 1e-6
        ways = [((c - a) / math.dist((a, b), (c, d)), (d - b) / math.dist((a, b), (c, d)))
                for (a, b), (c, d) in zip(points, points[1:])]
        last = len(ways) - 1
        for k, way in enumerate(ways):
            before = ways[k - 1] if k or closed else None
            after = ways[(k + 1) % len(ways)] if k < last or closed else None
            ring = []
            for spot, other, end in ((points[k], before, -1), (points[k + 1], after, 1)):
                u, v, x, y = joint(*spot, way, other, end, pen / 2)
                ring += [(x + side * u, y + side * v) for side in (-end, end)]
            self.m.face(mat, [self.w.p(*p, self.out + LIFT * layer) for p in ring], self.w.f.out)

    def text(self, mat, word, u0, u1, v0, v1, bold=.17):
        """One word that fills the box: every letter as wide as its kind asks for."""
        high, gap = (v1 - v0) * self.high, .3
        unit = (u1 - u0) / (sum(WIDE.get(c, 1) for c in word) + gap * (len(word) - 1))
        pen = min(high * bold, unit * self.wide * (.4 if bold > .23 else .3))
        pu, pv = pen / self.wide, pen / self.high
        for c in word:
            wide = unit * WIDE.get(c, 1)
            span = max(wide - pu, pu * .2)
            for stroke in SIGNS[c]:
                self.line(mat, [(u0 + (wide - span) / 2 + span * u, v0 + pv / 2 + (v1 - v0 - pv) * v)
                                for u, v in stroke], pen * (.6 if c == '№' else 1))
            u0 += wide + unit * gap

    def unread(self, mat, u0, u1, v0, v1):
        """A word that cannot be read: a row of strokes of its place, length and height."""
        count = max(1, round((u1 - u0) * self.wide / ((v1 - v0) * self.high) / .85))
        for k in range(count):
            a, b = (u0 + (u1 - u0) * (k + t) / count for t in (0, .72))
            self.fill(mat, [(a, v0), (b, v0), (b, v1), (a, v1)])


def arms(p, u, v0, v1, half, blue, gold, shield, charge, wave):
    """The small coat of arms between two flags, as on boards of schools."""
    p.fill(shield, [(u - half, v1), (u - half, v0 + .03), (u, v0), (u + half, v0 + .03), (u + half, v1)])
    for line in TRIDENT:
        p.line(charge, [(u - half + 2 * half * a, v0 + (v1 - v0) * b) for a, b in line], .0045, 2)
    for side in (-1, 1):
        at = lambda a, b: (u + side * (half * 1.35 + a * wave), v0 + (v1 - v0) * b)
        p.fill(blue, [at(.1, .86), at(.75, .7), at(1, .48), at(.95, .33), at(.55, .5), at(0, .62)])
        p.fill(gold, [at(0, .62), at(.55, .5), at(.95, .33), at(.85, .08), at(.45, .3), at(-.06, .42)])


def street_corner(m, w):
    """Street plate, the blank board of an advertiser, the house number and no-entry sign by the northern corner."""
    p = Plate(m, w, ENAMEL, NORTH - .8, 4.56, 1.34, .27, .085, .05)
    Plate(m, w, ENAMEL, NORTH - .82, 3.71, 1.34, .245, .11, .045)
    number = Plate(m, w, ENAMEL, NORTH - .7, 3.06, .16, .155, .115, .045)
    disc = [(.5 + .5 * math.cos(k * math.pi / 12), .5 + .5 * math.sin(k * math.pi / 12)) for k in range(24)]
    stop = Plate(m, w, WHITE, NORTH - .33, 2.89, .4, .4, .11, .045, disc)
    stop.fill(RED, [(.5 + (u - .5) * .92, .5 + (v - .5) * .92) for u, v in disc])
    if not m.full:
        return
    a, b, c, d, r, q = .02, .98, .11, .89, .015, .075
    frame = (a + r, c), (b - r, c), (b, c + q), (b, d - q), (b - r, d), (a + r, d), (a, d - q), (a, c + q), (a + r, c)
    p.line(INK, frame, .007)
    p.text(INK, 'ВУЛ.', .045, .205, .29, .71)
    p.text(INK, 'ШЕВЧЕНКА,', .28, .775, .3, .8)
    p.text(INK, '24', .815, .95, .29, .82, .26)
    number.text(INK, '24', .13, .86, .2, .8, .14)
    stop.fill(WHITE, [(.1, .39), (.9, .39), (.9, .61), (.1, .61)], 2)


def ramp(m, w, s, y):
    """The blue sign of the way for wheelchairs: a figure on a slope, an arrow to the right."""
    on_pier = .07 if s < 1 else 0
    p = Plate(m, w, WHITE, s, y, .27, .26, .03 + on_pier, on_pier * .6)
    p.fill(ENAMEL_BLUE, [(.05, .05), (.95, .05), (.95, .95), (.05, .95)])
    if m.full:
        turn = [k * math.pi / 4 for k in range(8)]
        p.fill(WHITE, [(.25 + .05 * math.cos(t), .8 + .05 * math.sin(t)) for t in turn], 2)
        for line in RAMP:
            p.line(WHITE, line, .011, 2)


def pale_board(m, w):
    """The pale blue board on the pier north of the entrance (2018)."""
    p = Plate(m, w, SKY, SOUTH - 15.18, 2.27, .72, .48, .11, .045)
    if not m.full:
        return
    arms(p, .5, .73, .95, .05, WHITE, FLAG_GOLD, SKY_INK, FAINT, .13)
    for u0, u1 in ((.05, .34), (.4, .55), (.58, .6), (.625, .745), (.79, .95)):
        p.unread(SKY_INK, u0, u1, .643, .683)
    for u0, u1, v0, v1 in ((.2, .975, .311, .4), (.2, .63, .155, .25), (.715, .835, .155, .25)):
        p.unread(SKY_INK, u0, u1, v0, v1)


def soldiers(m, w):
    """The stone for the staff of the defence of the town in 1944: two heads on a sunk panel, six lines, a twig."""
    p = Plate(m, w, STONE if m.full else SLAB, SOUTH - 10.27, 1.95, .8, .62, .15, .045)
    if not m.full:
        return
    p.fill(SLATE, [(.055, .13), (.455, .13), (.455, .88), (.055, .88)])
    at = lambda u, v: (.055 + .4 * u, .13 + .75 * v)
    for mat, outline in SOLDIERS:
        p.fill(mat, [at(*q) for q in outline], 2)
    for line in FEATURES:
        p.line(SLATE, [at(*q) for q in line], .007, 3)
    p.line(FACE, [at(*q) for q in CAP], .006, 2)
    for v0, v1, words in (
            (.767, .817, ((295, 345), (420, 715), (790, 1185))),
            (.692, .742, ((295, 345), (430, 735), (795, 1185))),
            (.621, .67, ((305, 860), (930, 1185))),
            (.549, .589, ((305, 345), (380, 475), (510, 760), (805, 880), (925, 965), (1000, 1185))),
            (.465, .532, ((305, 490), (515, 585), (625, 1185))),
            (.365, .436, ((310, 530), (585, 925), (985, 1185)))):
        for x0, x1 in words:
            p.unread(SLATE, .5 + (x0 - 295) / 2023, .5 + (x1 - 295) / 2023, v0, v1)
    p.line(SLATE, [(.545, .24), (.6, .25), (.72, .235), (.84, .25), (.895, .24)], .004)
    for k in range(6):
        u = .6 + .048 * k
        lean = .02 if k < 3 else -.02
        p.fill(SLATE, [(u - .022, .243 + lean), (u, .262), (u + .022, .243 - lean), (u, .226)])


def gate_boards(m, y):
    """An ivory plate with an arched top on the pillar by the house, a blue board on the other one."""
    (z0, h0), (z1, h1) = PILLARS
    x = GATE_X + SIDE
    left, right = Wall((x, z0 + h0), (x, z0 - h0), y), Wall((x, z1 + h1), (x, z1 - h1), y)
    arch = [(0, 0), (1, 0), (1, .84), (.9, .86), (.72, .95), (.6, .99), (.5, 1), (.4, .99), (.28, .95), (.1, .86),
            (0, .84)]
    p = Plate(m, left, IVORY if m.full else ENAMEL, h0, 1.46, .5, .46, .03, -.02, arch)
    q = Plate(m, right, GOLD, h1, 1.47, .69, .43, .025, -.02)
    q.fill(NAVY, [(.022, .035), (.978, .035), (.978, .965), (.022, .965)])
    if not m.full:
        return
    for line in CREST:
        p.line(FAINT, [(.36 + .3 * u, .8 + .095 * v) for u, v in line], .006)
    p.unread(VIOLET, .41, .61, .7, .752)
    for u0, u1 in ((.06, .36), (.375, .71), (.74, .95)):
        p.unread(VIOLET, u0, u1, .542, .588)
    p.text(VIOLET, 'МАРІІНСЬКОЇ', .075, .94, .348, .463, .13)
    p.text(VIOLET, 'ГІМНАЗІЇ', .22, .8, .128, .244, .13)
    q.out += LIFT
    arms(q, .489, .735, .945, .058, 'plain__5f9fc8', GOLD, 'plain__86b3b8', GOLD, .12)
    for u0, u1 in ((.13, .39), (.415, .54), (.56, .58), (.6, .69), (.715, .855)):
        q.unread(PALE, u0, u1, .636, .668)
    q.text(GOLD, 'НАВЧАЛЬНО-ВИХОВНИЙ', .085, .92, .4, .487, .24)
    q.text(GOLD, 'КОМПЛЕКС', .255, .615, .255, .342, .24)
    q.text(GOLD, '№8', .65, .752, .255, .342, .24)
    for u0, u1 in ((.05, .075), (.088, .582)):
        q.unread(PALE, u0, u1, .067, .105)
    for word, u0, u1 in (('ШЕВЧЕНКА,', .685, .895), ('24', .917, .95)):
        q.text(PALE, word, u0, u1, .067, .105)
    q.text(PALE, 'ВуЛ.', .605, .66, .067, .09)


def flag(m, w, s):
    """The flag of Ukraine on a staff that leans out of the window over the stone; the cloth hangs in folds."""
    foot, tip = (s - .13, 6.2, .05), (s - .04, 7.62, .92)   # the foot stands in the frame of the window
    m.beam('wood_planks__8a8074', w.p(*foot), w.p(*tip), .028)
    rows, cols = (4, 5) if m.full else (2, 1)

    def cloth(h, u):
        """`h`: from the blue edge to the yellow one; `u`: from the staff to the free end, which hangs low."""
        at = [a + (b - a) * (.98 - .53 * h) for a, b in zip(foot, tip)]
        free = tip[0] - .34 + .28 * h, tip[1] - .93 - .2 * h, .78 - .12 * h
        x, y, o = [a + (b - a) * u for a, b in zip(at, free)]
        return w.p(x + .13 * h * math.sin(math.pi * u), y, o + .04 * math.sin(u * 3 + h * 9) * u)
    for j in range(rows):
        mat = FLAG_BLUE if j < rows / 2 else FLAG_GOLD
        for k in range(cols):
            ring = [cloth(j / rows, k / cols), cloth((j + 1) / rows, k / cols), cloth((j + 1) / rows, (k + 1) / cols),
                    cloth(j / rows, (k + 1) / cols)]
            for three in (ring[:3], [ring[0], *ring[2:]]):
                for turn in (1, -1):
                    m.face(mat, three, tuple(turn * (a + b) for a, b in zip(w.f.out, (w.f.d[0], 0, w.f.d[1]))))


def signs(m, line, side, y):
    """`line`(t, o): along the street front from its northern corner; `side`: the wall towards the gate."""
    middle = Wall(line(SOUTH, STEP), line(NORTH, STEP), y)
    south = Wall(line(LONG), line(SOUTH), y)
    street_corner(m, Wall(line(NORTH), line(0), y))
    pale_board(m, middle)
    soldiers(m, middle)
    ramp(m, middle, SOUTH - 18.67, 2.2)
    ramp(m, side, .69, 3.12)
    Plate(m, south, ENAMEL, LONG - 38.4, 1.9, .4, .13, .11, .045)
    gate_boards(m, y)
    flag(m, middle, SOUTH - 12.68 - .5)
