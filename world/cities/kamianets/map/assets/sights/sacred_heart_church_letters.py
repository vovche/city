"""The inscriptions of the Sacred Heart church, letter for letter from the enlarged originals of the photographs.

- 03 (and 01) the name board over the main door, pale serif capitals on brown stone in a thin ornamental border;
  the scroll in the hands of the left angel, GLORIA IN EXCELSIS DEO; the white dove on its disc; the number 38 on the
  high pillar south of the wicket (faint, 38 fits the map: the house behind in the same yard is 38 too).
- 00 and 07 the sign of the grotto, orange letters on dark granite.
- 06 a sheet with five pictures on the open leaf of the porch door; its lines cannot be read and stay grey strokes.
The wooden board and the cable post are in sacred_heart_church_board.
"""
import math

from block_letters import STROKES
from sacred_heart_church_parts import Y
from sight_kit import Frame

PALE, CREAM, THREAD = 'plain__e4e4e0', 'plain__d9cfa0', 'plain__a08f74'
ORANGE, GRANITE = 'plain__bb6114', 'stone_plinth__55565a'
PAPER, INK = 'plain__e4e4e0', 'plain__3b4148'
PLATE, NUMBER = 'metal_painted__33363c', 'plain__868b91'


def bow(x, y, rx, ry, a0, a1, n=8):
    """Points of an arc, angles in degrees."""
    return [(x + rx * math.cos(math.radians(a0 + (a1 - a0) * k / n)),
             y + ry * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]


O = [bow(.5, .5, .5, .5, 90, 450, 16)]
GLYPHS = STROKES | {
    'О': O, 'O': O,
    'С': [bow(.58, .5, .58, .5, 48, 312, 12)], 'C': [bow(.58, .5, .58, .5, 48, 312, 12)],
    'G': [[*bow(.55, .5, .55, .5, 48, 340, 12), (1, .46), (.6, .46)]],
    'Р': [[(0, 0), (0, 1), (.5, 1), *bow(.52, .71, .48, .29, 80, -80, 7), (.5, .42), (0, .42)]],
    'Б': [[(.92, 1), (0, 1), (0, 0), (.5, 0), *bow(.52, .3, .48, .3, -80, 80, 7), (.5, .6), (0, .6)]],
    'У': [[(0, 1), (.52, .34)], [(1, 1), (.58, .24), (.44, .06), (.3, 0), (.1, .02)]],
    'I': STROKES['І'], 'E': STROKES['Е'], 'A': STROKES['А'], 'X': STROKES['Х'],
    'L': [[(0, 1), (0, 0), (1, 0)]], 'N': [[(0, 0), (0, 1), (1, 0), (1, 1)]],
    'R': [[(0, 0), (0, 1), (.8, 1), (1, .86), (1, .6), (.8, .46), (0, .46)], [(.5, .46), (1, 0)]],
    'D': [[(0, 0), (0, 1), (.5, 1), *bow(.45, .5, .55, .5, 80, -80, 8), (.5, 0), (0, 0)]],
    'S': [[*bow(.5, .75, .5, .25, 30, 250, 7), *bow(.5, .25, .5, .25, 70, -150, 7)]]}


def runs(points):
    """A line cut at its sharp corners, where a mitre would shoot far out."""
    part = [points[0]]
    for a, b, c in zip(points, points[1:], points[2:]):
        part.append(b)
        if (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < -1e-9:
            yield part
            part = [b]
    yield [*part, points[-1]]


def line(m, f, mat, points, bold, o, cap=None, low=-1e9, top=1e9):
    """A line of even width on the wall with mitred corners; its ends run on by `cap`, its edges stop at low and top."""
    cap = bold / 2 if cap is None else cap
    for run in runs([p for k, p in enumerate(points) if k == 0 or math.dist(p, points[k - 1]) > 1e-6]):
        ways = [((b[0] - a[0]) / math.dist(a, b), (b[1] - a[1]) / math.dist(a, b)) for a, b in zip(run, run[1:])]
        run[0] = (run[0][0] - ways[0][0] * cap, run[0][1] - ways[0][1] * cap)
        run[-1] = (run[-1][0] + ways[-1][0] * cap, run[-1][1] + ways[-1][1] * cap)
        rims = []
        for p, d, e in zip(run, ways[:1] + ways, ways + ways[-1:]):
            n = (-d[1] - e[1], d[0] + e[0])
            k = bold / 2 / (.5 * (n[0] ** 2 + n[1] ** 2))
            rims.append([(p[0] + sign * k * n[0], min(top, max(low, p[1] + sign * k * n[1]))) for sign in (-1, 1)])
        for (a, b), (c, d) in zip(rims, rims[1:]):
            m.face(mat, [f.p(*q, o) for q in (a, c, d, b)], f.out)


def sign(m, f, mat, glyph, box, bold, o):
    """One letter in its box (s0, s1, y0, y1)."""
    s0, s1, y0, y1 = box
    for stroke in GLYPHS.get(glyph, ()):
        pts = [(s0 + bold / 2 + u * (s1 - s0 - bold), y0 + bold / 2 + v * (y1 - y0 - bold)) for u, v in stroke]
        line(m, f, mat, pts, bold, o, low=y0 if min(v for _, v in stroke) >= 0 else -1e9)


def text(m, f, mat, words, s0, s1, y, high, o, bold=.17, fill=.8):
    """A row of capitals from s0 to s1; `words` go on even steps, a narrow letter takes half of one."""
    steps = [.5 if c in 'ІI!,’' else 1.25 if c in 'МШЩЖ' else .7 if c == ' ' else 1 for c in words]
    step, s = (s1 - s0) / (sum(steps) - 1 + fill), s0
    for c, k in zip(words, steps):
        wide = step * (k - 1 + fill)
        sign(m, f, mat, c, (s, s + wide, y, y + high), high * bold, o)
        s += step * k


def roman(m, f, mat, word, s0, s1, y, high, o):
    """Serif capitals: stems thick, cross strokes thin, feet under the free ends of the stems."""
    step, thick, thin = (s1 - s0) / (len(word) - .14), high * .16, high * .085
    for k, c in enumerate(word):
        s, wide = s0 + step * k, step * (.34 if c == 'І' else .8 if c != 'Ц' else .74)
        s += step * .2 if c == 'І' else 0
        for stroke in GLYPHS[c]:
            pts = [(s + thick / 2 + u * (wide - thick), y + thin / 2 + v * (high - thin)) for u, v in stroke]
            for a, b in zip(pts, pts[1:]):
                steep = abs(b[1] - a[1]) > .9 * abs(b[0] - a[0])
                rising = c in 'АЛУХ' and b[0] > a[0] and steep and len(stroke) < 5
                line(m, f, mat, [a, b], thin * 1.1 if not steep or (rising and c != 'Х') else thick, o, thin / 2,
                     y if min(a[1], b[1]) >= y else -1e9, y + high)
            for (u, v), p, q in ((stroke[0], pts[0], pts[1]), (stroke[-1], pts[-1], pts[-2])):
                if v in (0, 1) and abs(p[1] - q[1]) > high * .4:
                    line(m, f, mat, [(p[0] - thick * .85, p[1]), (p[0] + thick * .85, p[1])], thin, o, 0)
        for t in (s + thin / 2, s + wide - thin / 2) if c == 'Т' else ():
            line(m, f, mat, [(t, y + high), (t, y + high * .74)], thin, o, 0)


def name_board(m, f):
    """The stone over the main door, 1.36 by .78 m; its face lies .138 before the wall `f`."""
    if not m.full:
        return
    for word, s0, s1, y, mat in (('КОСТЕЛ', -.255, .262, 4.178, PALE), ('ПРЕСВЯТОГО', -.6, .165, 4.008, CREAM),
                                 ('СЕРЦЯ', .215, .578, 4.008, CREAM), ('ІСУСА', -.52, -.13, 3.838, CREAM),
                                 ('ХРИСТА', -.045, .425, 3.838, CREAM)):
        roman(m, f, mat, word, s0, s1, Y + y, .12, .158)
    w, low, high, r = .645, 3.72, 4.425, .075
    for k in (-1, 1):
        for y, t in ((low, 1), (high, -1)):
            pts = bow(k * w, y, -k * r, t * r, 0, 90, 5)
            line(m, f, THREAD, [(s, Y + q) for s, q in pts], .008, .156)
            wave = [(k * (.42 - .07 * j), Y + y + t * (.028 if j % 2 else 0)) for j in range(6)]
            line(m, f, THREAD, [(k * (w - r), Y + y), *wave, (0, Y + y)], .009, .156)
        line(m, f, THREAD, [(k * w, Y + low + r), (k * w, Y + high - r)], .008, .156)
    for a in (0, 60, 120):
        d = (.016 * math.cos(math.radians(a + 30)), .016 * math.sin(math.radians(a + 30)))
        line(m, f, CREAM, [(-d[0], Y + 4.36 - d[1]), (d[0], Y + 4.36 + d[1])], .008, .156)


SCROLL = ((-2.655, 8.37), (-2.43, 8.56), (-2.2, 8.645), (-1.95, 8.665), (-1.56, 8.76), (-1.3, 8.785))


def along(s):
    """The middle line of the scroll: height and slope over s."""
    for (a, y0), (b, y1) in zip(SCROLL, SCROLL[1:]):
        if s <= b or b == SCROLL[-1][0]:
            return y0 + (y1 - y0) * (s - a) / (b - a), (y1 - y0) / (b - a)


def scroll(m, f):
    """A pale ribbon between the raised hands of the left angel, its letters set along the bend."""
    skin, sleeve = 'plain__b99572', 'plain__93392f'
    for mat, pts in ((sleeve, [(-2.25, 7.8), (-2.2, 7.98), (-2.58, 8.3), (-2.66, 8.2)]),
                     (skin, [(-2.66, 8.2), (-2.56, 8.28), (-2.6, 8.42), (-2.67, 8.4)]),
                     (skin, [(-1.49, 8.42), (-1.4, 8.42), (-1.45, 8.74), (-1.42, 8.9), (-1.52, 8.93), (-1.53, 8.72)])):
        f.shape(m, mat, [(s, Y + y) for s, y in pts], .079)
    line(m, f, 'plain__868b91', [(s, Y + y) for s, y in SCROLL], .136, .106, 0)
    line(m, f, 'plain__e4e4e0', [(s, Y + y) for s, y in SCROLL], .116, .114, 0)
    for word, s0, s1 in (('GLORIA', -2.5, -2.13), ('IN', -2.085, -2.0), ('EXCELSIS', -1.94, -1.565),
                         ('DEO', -1.47, -1.315)):
        step = (s1 - s0) / len(word)
        for k, c in enumerate(word):
            s = s0 + step * (k + .5)
            y, slope = along(s)
            long = math.hypot(1, slope)
            d = (f.d[0], f.d[1])
            tilted = Tilt(f, s, Y + y, (1 / long, slope / long), d)
            sign(m, tilted, INK, c, (-step * .36, step * .36, -.036, .036), .0115, .126)


class Tilt:
    """A wall line turned in its own plane round the point (s, y), for letters on a bend."""

    def __init__(self, f, s, y, way, d):
        self.f, self.s, self.y, self.way, self.d, self.out = f, s, y, way, d, f.out

    def p(self, u, v, o=0.0):
        a, b = self.way
        return self.f.p(self.s + u * a - v * b, self.y + u * b + v * a, o)


def dove(m, f):
    """Wings spread, seen from below, on the disc at the lap of the blue figure; grey edges under white."""
    c = Y + 9.95
    left = [(-.37, .17), (-.24, .115), (-.13, .05), (-.05, .03), (0, -.02), (0, -.26), (-.055, -.22), (-.06, -.17),
            (-.1, -.165), (-.12, -.1), (-.165, -.08), (-.175, -.02), (-.235, .015), (-.25, .07)]
    for mat, grow, o in (('plain__868b91', 1.07, .12), ('plain__eeeeea', .93, .13)):
        for k in (-1, 1):
            pts = [(-k * s * grow, c + (y + .04) * grow - .04) for s, y in left]
            f.shape(m, mat, pts, o)
        f.shape(m, mat, [(s * grow, c + .035 + y * grow) for s, y in bow(0, 0, .052, .075, 0, 330, 11)], o + .003)
    for k in (-1, 1):
        for s0, y0, s1, y1 in ((.25, .1, .17, .0), (.19, .07, .12, -.06), (.13, .03, .07, -.13)):
            line(m, f, 'plain__a9adb0', [(k * s0, c + y0), (k * s1, c + y1)], .009, .137)


def house_number(m, f, top):
    """A dark plate in a white rim under the cap of the pillar, `top` the height of its upper edge."""
    f.block(m, 'plaster_worn__eceef1', -.19, .19, top - .235, top + .015, -.02, .02)
    f.block(m, PLATE, -.165, .165, top - .215, top, -.02, .028)
    for c, s in (('3', -.105), ('8', .015)):
        sign(m, f, NUMBER, c, (s, s + .09, top - .18, top - .035), .019, .042)


def grotto_sign(m, f, base):
    """A slab of dark granite over the door, ГРІБ ІСУСА in two rows, held by two pins."""
    f.block(m, GRANITE, -.52, .52, base + 1.925, base + 2.435, -.1, .17)
    if not m.full:
        return
    k, mid, foot = .000696, 862, 825
    for y0, y1, row in ((140, 415, (('Г', 483, 645), ('Р', 680, 877), ('І', 918, 980), ('Б', 1040, 1248))),
                        (490, 765, (('І', 343, 405), ('С', 448, 668), ('У', 680, 912), ('С', 925, 1142),
                                    ('А', 1150, 1412)))):
        for c, x0, x1 in row:
            box = ((x0 - mid) * k, (x1 - mid) * k, base + 1.925 + (foot - y1) * k, base + 1.925 + (foot - y0) * k)
            sign(m, f, ORANGE, c, box, .0418, .19)
    for x, y in ((190, 463), (1532, 450)):
        f.shape(m, PALE, bow((x - mid) * k, base + 1.925 + (foot - y) * k, .011, .011, 0, 315, 7), .19)


def notice(m, f):
    """A sheet on the inner face of the open leaf of the porch: five dark pictures, lines too small to read."""
    g = Frame(f.at(-.71, -.05), f.at(-.71, -.75))
    g = g if g.out[0] * f.d[0] + g.out[2] * f.d[1] > 0 else Frame(g.b, g.a)
    s0, y0, wide, high = -.06, Y + 1.24, .28, .4
    g.block(m, PAPER, s0 - wide / 2, s0 + wide / 2, y0, y0 + high, 0, .012)
    at = lambda x, y: (s0 + ((x - 375) / 175) * wide, y0 + (632 - y) / 345 * high)
    for x0, x1, a, b in ((303, 350, 350, 400), (303, 360, 520, 572), (385, 430, 522, 575)):
        (p, q), (r, t) = at(x0, b), at(x1, a)
        g.shape(m, INK, [(p, q), (r, q), (r, t), (p, t)], .024)
    g.shape(m, INK, [at(*p) for p in ((305, 505), (355, 505), (335, 465), (322, 482), (308, 455))], .024)
    g.shape(m, INK, [at(*p) for p in ((370, 440), (412, 460), (412, 412))], .024)
    for x0, x1, y in ((312, 430, 315), (360, 440, 365), (360, 440, 385), (375, 430, 485), (375, 430, 500),
                      (305, 440, 600), (305, 440, 612)):
        line(m, g, 'plain__a9adb0', [at(x0, y), at(x1, y)], .005, .024)
