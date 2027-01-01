"""Facades of the pink school: tall strips of windows, bossed piers, cornice, balconies, attic. Heights count from `y`,
the level of the yard."""
from dataclasses import dataclass

from boys_gymnasium_kit import GLASS, archivolt, band, pane, quad, spans
from sight_kit import Frame, Hole

PINK, DEEP, WHITE = 'plaster_worn__cb7371', 'plaster_worn__c0625f', 'plaster_worn__e9e2dc'
RAIL, PIPE, IRON = 'plaster_worn__c56a55', 'metal_painted__5a2a30', 'metal_painted__1d1e20'
DOOR, WHITE_DOOR = 'wood_planks__4a1c1c', 'metal_painted__e6e7e6'
SHADE = 'plaster_worn__c3bbb3'
LOW, HIGH, SPRING = 4.5, 9.45, 11.65                       # sills of the upper floors, springing of the arches


@dataclass
class Axis:
    """One axis: `high`, `low`, `ground` are w window, b blind, d door, - nothing; `frame`: strip (white, round
    both floors), split (each window for itself) or none; `drop`: metres the upper floors sit lower, under a small square."""
    s: float
    high: str = 'w'
    low: str = 'w'
    ground: str = 'w'
    width: float = 1.12
    frame: str = 'strip'
    drop: float = 0


def facade(m, f, start, axes, bossed, low, y, smooth=False):
    """One flat piece of wall that begins `start` metres from the left end of its side; `smooth`: its first pier has no
    joints on the upper floors."""
    h = f.length / 2
    holes, taken, below = [], [], []
    for a in axes:
        s, w, up = a.s - start - h, a.width, y - a.drop
        holes.append(hole(m, f, a.high, s, up + HIGH, w, SPRING - HIGH + w / 2, w / 2))
        if a.low != '-':
            holes.append(hole(m, f, a.low, s, up + LOW, w, 2.4))
        if a.ground in 'wb':
            holes.append(hole(m, f, a.ground, s, y + .5, w, 1.85))
        if a.ground == 'd':
            holes.append(Hole(s, y + .02, w + .1, 2.3, back=WHITE_DOOR, deep=.15))
            leaves(m, f, s, y + .02, w + .1)
        if a.ground != '-':
            below.append((s - w / 2 - .14, s + w / 2 + .14))
        if a.frame:
            (strip if a.frame == 'strip' else split)(m, f, s, up, a)
            taken.append((s - w / 2 - .26, s + w / 2 + .26))
        else:
            taken.append((s - w / 2 - .12, s + w / 2 + .12))
            quad(m, f, WHITE, s - w / 2 - .1, s + w / 2 + .1, y + HIGH - .14, y + HIGH, .04)
    f.wall(m, PINK, -h, h, low, y + 14.3, 0, holes)
    if m.full:
        joints(m, f, -h, h, y, below)
        piers(m, f, h, taken + ([(-h, taken[0][0])] if smooth else []), bossed, y)
        for s0, s1 in below:
            quad(m, f, WHITE, s0, s0 + .14, y + .4, y + 2.4, .03)
            quad(m, f, WHITE, s1 - .14, s1, y + .4, y + 2.4, .03)
            f.shape(m, PINK, [((s0 + s1) / 2 - .1, y + 2.6), ((s0 + s1) / 2 + .1, y + 2.6), ((s0 + s1) / 2 + .15, y + 2.92),
                              ((s0 + s1) / 2 - .15, y + 2.92)], .1)
    tops = [t for a, t in zip(axes, taken) if a.frame and not a.drop]
    for a in axes if m.full else ():
        if a.drop:
            square(m, f, a.s - start - h, y)
    if any(a.frame == 'split' for a in axes):
        for s0, s1 in spans(tops[0][1] - .02, taken[-1][0] + .02, [(tops[1][0] + .02, tops[1][1] - .02)]):
            f.block(m, WHITE, s0, s1, y + HIGH - .3, y + HIGH - .08, -.02, .06)
    if tops and bossed or len(tops) > 1:
        capitals(m, f, h, tops, y)


def hole(m, f, kind, s, y, w, h, arch=0.0):
    if kind == 'w':
        return pane(m, f, s, y, w, h, arch, .22, WHITE, .68)
    return Hole(s, y, w, h, arch, back=DEEP, deep=.14)


def leaves(m, f, s, y, w):
    """A white door of two leaves, each with a dark pane in its upper half."""
    if not m.full:
        return
    quad(m, f, 'plain__55585a', s - .012, s + .012, y + .03, y + 2.27, -.12)
    for k in (-1, 1):
        c = s + k * w / 4
        quad(m, f, GLASS, c - .17, c + .17, y + 1.05, y + 2.08, -.12)
        quad(m, f, 'metal_painted__c4c7c8', c - .17, c + .17, y + .2, y + .85, -.12)
        quad(m, f, WHITE_DOOR, c - .13, c + .13, y + .24, y + .81, -.1)


def split(m, f, s, y, a):
    """The axis over the yard door: white jambs beside each of its two windows, an archivolt over the upper one."""
    w = a.width / 2
    archivolt(m, f, WHITE, s, y + SPRING, w, w + .24, .07)
    if m.full:
        archivolt(m, f, WHITE, s, y + SPRING, w + .24, w + .42, .13)
    for y0, y1 in ((y + HIGH - .06, y + SPRING), (y + 4.25, y + 7.3)):
        for x in (s - w - .13, s + w + .13):
            f.block(m, WHITE, x - .115, x + .115, y0, y1, -.02, .07)


def square(m, f, s, y):
    """The small framed square over a lowered window."""
    quad(m, f, WHITE, s - .42, s + .42, y + 11.5, y + 12.45, .04)
    quad(m, f, PINK, s - .24, s + .24, y + 11.68, y + 12.27, .06)


def strip(m, f, s, y, a):
    """White jambs over two floors, the archivolt, a framed panel between the windows."""
    w = a.width / 2
    archivolt(m, f, WHITE, s, y + SPRING, w, w + .24, .07)
    foot = y + (4.25 if a.low != '-' else 4.2)
    for k in (-1, 1):
        x = s + k * (w + .13)
        if m.full:
            f.block(m, WHITE, x - .115, x + .115, foot, y + SPRING, -.02, .07)
        else:
            quad(m, f, WHITE, x - .12, x + .12, foot, y + SPRING, .05)
    if m.full:
        archivolt(m, f, WHITE, s, y + SPRING, *((w + .12, w + .24, .11) if a.drop else (w + .24, w + .42, .13)))
        if a.low != '-':
            quad(m, f, WHITE, s - w, s + w, y + 7.35, y + HIGH - .06, .03)
            quad(m, f, PINK, s - w + .24, s + w - .24, y + 7.75, y + 9.05, .05)
            f.block(m, WHITE, s - w - .02, s + w + .02, y + 7.25, y + 7.42, -.02, .13)
            quad(m, f, WHITE, s - w + .34, s + w - .34, y + 7.86, y + 8.94, .07)
            quad(m, f, PINK, s - w + .4, s + w - .4, y + 7.92, y + 8.88, .09)
        else:
            f.block(m, WHITE, s - w, s + w, y + 8.4, y + 8.55, -.02, .07)
        f.block(m, IRON if a.high == 'w' else WHITE, s - w - .02, s + w + .02, y + HIGH - .06, y + HIGH - .02, -.02, .1)


def joints(m, f, s0, s1, y, taken=()):
    """The white joints of the ground floor."""
    for k in range(5 if m.full else 0):
        for a, b in spans(s0, s1, taken):
            quad(m, f, WHITE, a, b, y + .42 + k * .42, y + .51 + k * .42, .02)


def piers(m, f, h, taken, high, y):
    """White joints `high` metres high on the piers of the ends and the front; the yard side has none (0)."""
    for k in range(18 if high else 0):
        for s0, s1 in spans(-h, h, taken):
            quad(m, f, WHITE, s0, s1, y + 4.5 + k * .4, y + 4.5 + k * .4 + high, .02)


def capitals(m, f, h, tops, y):
    """Imposts between the archivolts and the white triangles over them."""
    marks = spans(max(-h, tops[0][0] - .3), min(h, tops[-1][1] + .3), tops)
    for s0, s1 in marks:
        f.block(m, WHITE, s0, s1, y + SPRING - .16, y + SPRING + .06, -.02, .13)
        if m.full:
            c, w = (s0 + s1) / 2, min(.42, (s1 - s0) / 2 + .16)
            f.shape(m, WHITE, [(c, y + 12.32), (c + w, y + 12.86), (c - w, y + 12.86)], .035)


def mouldings(m, ring, cut, gaps, y):
    """Frieze and belt over the ground floor, base of the piers (on the ring `cut`, open at its `gaps`), architrave, corona."""
    band(m, WHITE, cut, [(0, y + 2.6), (.05, y + 2.62), (.05, y + 2.92), (.12, y + 2.98), (.12, y + 3.05), (0, y + 3.07)], gaps)
    band(m, WHITE, cut, [(0, y + 3.28), (.12, y + 3.36), (.28, y + 3.5), (.28, y + 3.6), (0, y + 3.78)], gaps)
    band(m, WHITE, cut, [(0, y + 3.92), (.08, y + 3.95), (.08, y + 4.12), (0, y + 4.2)], gaps)
    band(m, WHITE, ring, [(0, y + 12.96), (.08, y + 12.98), (.08, y + 13.2), (.18, y + 13.3), (.18, y + 13.44), (0, y + 13.48)])
    band(m, WHITE, ring, [(-.05, y + 14.22), (.62, y + 14.22), (.62, y + 14.5), (.82, y + 14.78), (.82, y + 14.92)])


def brackets(m, fronts, y):
    """Scroll brackets under the corona; the plain walls of the yard side have none."""
    for f in fronts if m.full else ():
        count = round((f.length - .3) / .72)
        for k in range(count):
            s = (k + .5) * f.length / count - f.length / 2
            f.block(m, WHITE, s - .13, s + .13, y + 13.98, y + 14.23, -.02, .5)
            f.block(m, WHITE, s - .1, s + .1, y + 13.68, y + 13.98, -.02, .24)


def front_centre(m, f, s, o, y, grade):
    """The street door between white pilasters, the pediment and the curved parapet with its pedestal."""
    low = grade(*f.at(s, 1))
    f.block(m, DOOR, s - .85, s + .85, low - .5, y + 2.45, o - .1, o + .1)
    for k in (-1, 1):
        f.block(m, WHITE, s + k * 1.1 - .22, s + k * 1.1 + .22, low - .5, y + 2.6, o - .05, o + .18)
        if m.full:
            for y0, y1 in ((-.2, .45), (.6, 1.5), (1.65, 2.3)):
                f.block(m, 'wood_planks__5a2424', s + k * .42 - .3, s + k * .42 + .3, y + y0, y + y1, o + .08, o + .13)
    base = y + 14.95
    pediment(m, f, s, base, o)
    curve = [(s - 4.6, base), (s + 4.6, base), (s + 4.6, base + 1.9), (s + 3, base + 2.05), (s + 1.9, base + 2.4),
             (s + 1.3, base + 2.9),
             (s - 1.3, base + 2.9), (s - 1.9, base + 2.4), (s - 3, base + 2.05), (s - 4.6, base + 1.9)]
    f.shape(m, PINK, curve, o - .33, .4)
    pedestal(m, f, s, base + 2.88, 1.3, o - .9, o - .1)


def pediment(m, f, s, base, o):
    """A tympanum in the shade of two raked cornices, which lean .9 m out and carry scroll brackets."""
    rise, slope, foot = 2.15, .43, base - .02

    def rake(low, high, mat, out, deep):
        """Both slopes of one moulding between two heights over the rake, cut off on the cornice."""
        a, b = (rise + low) / slope, (rise + high) / slope
        ends = [(s + 5, foot), (s + 5, base + high)] if b > 5 else [(s + b, foot)]
        f.shape(m, mat, [(s, base + rise + low), (s + a, foot), *ends, (s, base + rise + high),
                         *((2 * s - x, y) for x, y in reversed(ends)), (s - a, foot)], out, deep)

    f.shape(m, SHADE, [(s - 4.5, foot), (s + 4.5, foot), (s, base + rise - .2)], o + .02)
    rake(-.12, .16, WHITE, o + .8, 1.1)
    rake(-.34, -.12, WHITE, o + .64, .94)
    for k in (-1, 1):
        m.beam('roof_tin__6b4a45', f.p(s + k * 5.02, base + .18, o + .27), f.p(s, base + rise + .19, o + .27), 1.16, .05)
    if not m.full:
        return
    rake(-.92, -.8, WHITE, o + .08, .1)
    for k in (-2.05, -1.25, -.42, .42, 1.25, 2.05):
        top = base + rise - .34 - abs(k) * slope
        f.block(m, WHITE, s + k - .13, s + k + .13, top - .2, top + .04, o, o + .52)
        f.block(m, WHITE, s + k - .1, s + k + .1, top - .42, top - .2, o, o + .3)


def pedestal(m, f, s, y, w, o0, o1):
    """A white block with a moulded top and a low round crown."""
    f.block(m, WHITE, s - w, s + w, y, y + .55, o0, o1)
    f.block(m, WHITE, s - w - .16, s + w + .16, y + .55, y + .78, o0 - .12, o1 + .16)
    f.shape(m, WHITE, [(s - w * .7, y + .78), (s + w * .7, y + .78), (s + w * .45, y + 1.08), (s, y + 1.2),
                       (s - w * .45, y + 1.08)],
            o1, o1 - o0)


def terrace(m, f, s, o, y):
    """A balcony with a lattice railing between white posts."""
    w, deep = 1.35, o + 1.15
    f.block(m, RAIL, s - w, s + w, y - .42, y, o - .05, deep)
    posts = [(s - w + .12, deep - .12), (s, deep - .12), (s + w - .12, deep - .12)]
    for x, z in posts:
        f.block(m, WHITE, x - .12, x + .12, y, y + .98, z - .12, z + .12)
    rails = [(f.p(p[0], 0, p[1]), f.p(q[0], 0, q[1])) for p, q in zip(posts, posts[1:])]
    rails += [(f.p(x, 0, o), f.p(x, 0, deep - .12)) for x in (posts[0][0], posts[2][0])]
    for p, q in rails:
        at = lambda t, h: (p[0] + (q[0] - p[0]) * t, y + h, p[2] + (q[2] - p[2]) * t)
        m.beam(RAIL, at(0, .86), at(1, .86), .14, .1)
        for t0, h0, t1, h1 in ((0, .06, .5, .8), (.5, .8, 1, .06), (0, .8, .5, .06), (.5, .06, 1, .8)) if m.full else ():
            m.beam(RAIL, at(t0, h0), at(t1, h1), .07, .08)


def iron_guard(m, f, s, y):
    """A flat iron railing before a tall window."""
    for k in range(9 if m.full else 0):
        m.beam(IRON, f.p(s - .6 + k * .15, y, .1), f.p(s - .6 + k * .15, y + .95, .1), .025)
    for h in (.03, .95) if m.full else ():
        m.beam(IRON, f.p(s - .64, y + h, .1), f.p(s + .64, y + h, .1), .045)


def loggia(m, f, y):
    """The attic of the north end: a tall crowned block over the bay and a row of small gables."""
    h = f.length / 2
    c = 8.85 - h
    f.block(m, PINK, c - 2.7, c + 2.7, y + 14.95, y + 17.4, -.9, .2)
    f.block(m, WHITE, c - 1.9, c + 1.9, y + 17.4, y + 17.7, -.95, .3)
    f.block(m, WHITE, c - 2.1, c + 2.1, y + 17.7, y + 17.9, -1, .46)
    f.shape(m, WHITE, [(c - 1.0, y + 17.9), (c + 1.0, y + 17.9), (c + .7, y + 18.35), (c, y + 18.55), (c - .7,
                                                                                                       y + 18.35)], .1, .8)
    f.wall(m, 'glass__3a444c', c - .5, c + .5, y + 15.6, y + 16.4, .22)
    for s in (1.75, 3.2, 4.7, 12.6, 14.2, 15.8, 17.3):
        s -= h
        f.block(m, WHITE, s - .16, s + .16, y + 14.95, y + 16.8, -.5, .02)
        f.shape(m, WHITE, [(s - .72, y + 16.8), (s + .72, y + 16.8),
                           (s + .6, y + 17.0), (s + .12, y + 17.4), (s - .12, y + 17.4), (s - .6, y + 17.0)], .06, .5)


def attic(m, lines, ring, y):
    """The low top storey behind the cornice, its windows between white posts, crowned blocks over the bays."""
    for a, b in zip(ring, ring[1:] + ring[:1]):
        m.panel(PINK, a, b, y + 14.8, y + 16.84)
    west, _, east, _ = lines
    h = west.length / 2
    for s in (3.2, 5.25, 7.3, 19.2, 21.2, 23.2):
        west.wall(m, 'glass__3a444c', s - h - .68, s - h + .68, y + 15.7, y + 16.5, -.08)
        for k in (-1.02, 1.02):
            west.block(m, WHITE, s - h + k - .16, s - h + k + .16, y + 14.95, y + 16.86, -.2, .02)
        if m.full:
            quad(m, west, WHITE, s - h - .03, s - h + .03, y + 15.7, y + 16.5, -.05)
    west.block(m, WHITE, .5 - h, 1.9 - h, y + 14.95, y + 17.0, -.9, .02)
    west.shape(m, WHITE, [(.4 - h, y + 17.0), (2.0 - h, y + 17.0), (1.2 - h, y + 17.45)], .08, 1)
    west.block(m, WHITE, 25.4 - h, 28 - h, y + 14.95, y + 17.1, -.9, .06)
    pedestal(m, west, 26.7 - h, y + 17.1, .8, -.85, 0)
    e = 16.0 - east.length / 2
    east.block(m, PINK, e - 2.6, e + 2.6, y + 14.95, y + 17.1, -1.7, .35)
    for k in (-1, 1):
        east.block(m, WHITE, e + k * 2.24 - .4, e + k * 2.24 + .4, y + 14.95, y + 17.14, -.45, .42)
    east.block(m, WHITE, e - 2.8, e + 2.8, y + 17.1, y + 17.32, -1.8, .55)
    east.shape(m, WHITE, [(e - 2.8, y + 17.32), (e + 2.8, y + 17.32), (e, y + 18.05)], .5, 2.2)
