"""Parts of the Jesuit college: walls that bend, windows, scars of fallen plaster, buttresses, roof, chimneys."""
import math

from boys_gymnasium_kit import offset, pane, quad, spans
from sight_kit import UP, Frame, Hole, lathe

EAVE, PITCH, HALF = 59.0, .38, 6.3               # height of the gutter; slope of the roof; from a wall to the ridge
WALL, SLATE, FLASH = 'plaster_worn__d6c98c', 'roof_slate__9e9589', 'roof_tin__a7a7a3'
SLATE_DARK, TIN = 'roof_slate__57575b', 'roof_tin__8d949c'
WHITE, BRICK, WOOD = 'plaster_worn__e8e5db', 'brick_old__a99984', 'wood_planks__85552d'
IRON, STONE = 'metal_painted__3a3c3e', 'stone_rubble__98968e'


class Run:
    """A wall of several straight pieces, measured in metres from its left end as seen from outside."""

    def __init__(self, points, low):
        self.low, self.pieces, at = low, [], 0.0
        for a, b in zip(points, points[1:]):
            f = Frame(a, b)
            self.pieces.append((at, f))
            at += f.length
        self.length = at

    def frame(self, s):
        """The piece under `s` and the place on it, from its middle."""
        at, f = [q for q in self.pieces if q[0] <= max(s, 0)][-1]
        return f, s - at - f.length / 2

    def at(self, s, o=0.0):
        f, k = self.frame(s)
        return f.at(k, o)

    def p(self, s, y, o=0.0):
        f, k = self.frame(s)
        return f.p(k, y, o)

    def wall(self, m, mat, holes):
        for at, f in self.pieces:
            own = [h for h in holes if at <= h.run_s < at + f.length]
            f.wall(m, mat, -f.length / 2, f.length / 2, self.low, EAVE - .1, 0, own)

    def plinth(self, m, mat, top, doors=()):
        """Rough stone that shows at the foot."""
        for at, f in self.pieces:
            h = f.length / 2
            for a, b in spans(-h, h, [(max(-h, a - at - h), min(h, b - at - h)) for a, b in doors if a < at + 2 * h and b > at]):
                f.block(m, mat, a, b, self.low, top - .25, -.02, .05)


def mark(hole, s):
    hole.run_s = s
    return hole


def window(m, run, s, top, w, h, framed, bars='plain__51443a', white=False):
    """A sash window; `framed`: in a white plaster surround with a sill and a small crown."""
    f, k = run.frame(s)
    y = top - h
    hole = pane(m, f, k, y, w, h, deep=.24, bars=WHITE if white else bars, transom=.66)
    if framed:
        for a, b, y0, y1, o in ((k - w / 2 - .17, k - w / 2, y, top, .05), (k + w / 2, k + w / 2 + .17, y, top, .05),
                                (k - w / 2 - .17, k + w / 2 + .17, top, top + .17, .05),
                                (k - w / 2 - .22, k + w / 2 + .22, top + .17, top + .25, .1),
                                (k - w / 2 - .24, k + w / 2 + .24, y - .13, y, .11)):
            if m.full:
                f.block(m, WHITE, a, b, y0, y1, 0, o)
        if not m.full:
            quad(m, f, WHITE, k - w / 2 - .17, k + w / 2 + .17, y - .1, top + .2, .02)
    elif m.full:
        f.block(m, 'stone_plinth__b9b5a8', k - w / 2 - .06, k + w / 2 + .06, y - .07, y - .005, 0, .07)
    return mark(hole, s)


def leaf(m, run, s, w, top, h, mat=WOOD, deep=.2):
    """A closed door, or a blind niche of another colour."""
    f, k = run.frame(s)
    y = top - h
    if m.full and mat == WOOD:
        for a, b in ((k - w / 2 + .05, k - .04), (k + .04, k + w / 2 - .05)):
            quad(m, f, 'wood_planks__6d4322', a + .08, b - .08, y + .15, y + h * .5, -deep + .03)
            quad(m, f, 'glass__2c3236', a + .08, b - .08, y + h * .58, y + h - .15, -deep + .03)
    return mark(Hole(k, y, w, h, back=mat, deep=deep), s)


def gate(m, run, s, top):
    """The arched gate of the cellar passage: two leaves with a grille of slats in the arch."""
    f, k = run.frame(s)
    y, w, h, rise = top - 2.5, 2.4, 2.5, 1.2
    if not m.full:                                              # the flat pane of a hole would have a pointed arch
        arch = Hole(k, y, w, h, rise).top(steps=6)
        m.face(WOOD, [f.p(s, y, .04) for s, y in arch], f.out)
        return mark(Hole(k, y, w, h - rise, back=WOOD), s)
    if m.full:
        quad(m, f, 'plain__241a12', k - .03, k + .03, y, top - .05, -.24)
        for n in range(-5, 6):
            if n:
                x = n * .2
                reach = y + h - rise + math.sqrt(max(0, 1.1 ** 2 - x * x))
                quad(m, f, 'plain__2c2015', k + x - .025, k + x + .025, y + 1.25, reach, -.24)
        quad(m, f, 'wood_planks__6d4322', k - 1.18, k + 1.18, y + 1.08, y + 1.2, -.23)
    return mark(Hole(k, y, w, h, rise, back=WOOD, deep=.28), s)


def noise(k):
    """A steady pseudo-random number of 0..1."""
    return math.sin(k * 127.1 + 11.7) * 43758.5453 % 1


def clear(holes, s, y, w, h):
    """Whether a rectangle round (s, y) stays off every opening and its frame."""
    return all(abs(s - q.run_s) > (q.w + w) / 2 + .28 or abs(y - q.y - q.h / 2) > (q.h + h) / 2 + .3 for q in holes)


def blob(m, run, holes, s, y, w, h, mat, seed, points=21):
    """A ragged scar where the paint or the plaster has gone; it gives way to the openings."""
    f, k = run.frame(s)
    while not clear(holes, s, y, w, h) and w > .3:
        w, h = w * .9, h * .9
    k = min(max(k, -f.length / 2 + w * .62), f.length / 2 - w * .62)
    n = points if m.full else 6
    ring = []
    for i in range(n):
        a = 2 * math.pi * i / n
        waves = sum(q * math.sin(j * a + 6.3 * noise(seed + j)) for j, q in ((2, .06), (3, .06), (5, .05)))
        r = .4 + .04 * noise(seed * 31 + i) + waves
        ring.append((k + w * r * math.cos(a), y + h * r * math.sin(a)))
    f.shape(m, mat, ring, .025 if m.full else .05)


def scar(m, run, mat, ring):
    """A big scar drawn point by point [(s, y), ...], so that it runs down between the openings."""
    f, k = run.frame(ring[0][0])
    f.shape(m, mat, [(s - ring[0][0] + k, y) for s, y in ring], .02 if m.full else .05)


def chips(m, run, holes, count, mat, seed, reach=None):
    """Small flakes of paint, in loose swarms over the wall (up to `reach` metres from its left end)."""
    for i in range(count if m.full else 0):
        swarm = i // 16
        s = noise(seed + swarm * 3.3) * (reach or run.length) + (noise(seed + i * 1.7) - .5) * 3
        y = EAVE - 1.4 - noise(seed + swarm * 5.9) * 5.5 + (noise(seed + i * 2.3) - .5) * 1.7
        w, h = .1 + .42 * noise(i + seed * 7) ** 3, .07 + .3 * noise(i * 3 + seed) ** 2
        if not .4 < s < run.length - .4 or not EAVE - 7.8 < y < EAVE - 1.2 or not clear(holes, s, y, w, h):
            continue
        f, k = run.frame(s)
        if abs(k) > f.length / 2 - .4:
            continue
        n = 5 + i % 3
        ring = [(k + w * (.5 + .5 * noise(i * 17 + j)) * math.cos(2 * math.pi * j / n),
                 y + h * (.5 + .5 * noise(i * 13 + j)) * math.sin(2 * math.pi * j / n)) for j in range(n)]
        f.shape(m, mat, ring, .015)


def cable(m, run, points, mat):
    """A wire or a gas pipe along the wall."""
    for (s0, y0), (s1, y1) in zip(points, points[1:]) if m.full else ():
        marks = [s0] + [at for at, _ in run.pieces if s0 < at < s1] + [s1]
        for a, b in zip(marks, marks[1:]):
            high = [y0 + (y1 - y0) * (s - s0) / (s1 - s0) for s in (a, b)]
            m.beam(mat, run.p(a, high[0], .09), run.p(b, high[1], .09), .045)


def buttress(m, run, s, wide):
    """A battered pier of rough grey stone with a sloping head."""
    f, k = run.frame(s)
    top, low, half = EAVE - .74, run.low, wide / 2
    rows = [(low, 1.95), (top - .25, .62), (top, .3)]
    for (y0, o0), (y1, o1) in zip(rows, rows[1:]):
        m.face(STONE, [f.p(k - half, y0, o0), f.p(k + half, y0, o0), f.p(k + half, y1, o1), f.p(k - half, y1, o1)],
               (f.n[0], .3, f.n[1]))
        for t in (-1, 1):
            side = k + t * half
            m.face(STONE, [f.p(side, y0, -.4), f.p(side, y0, o0), f.p(side, y1, o1), f.p(side, y1, -.4)],
                   (f.d[0] * t, 0, f.d[1] * t))
    m.face(STONE, [f.p(k - half, top, -.4), f.p(k + half, top, -.4), f.p(k + half, top, .3), f.p(k - half, top, .3)], UP)
    m.solid(f.at(k - half, .6), f.at(k + half, .6), .75, low, top)


def meet(f, g, d, e=None):
    """Where two walls cross when both are moved inwards by `d` (the second one by `e`)."""
    p, q = f.at(0, -d), g.at(0, -(d if e is None else e))
    det = f.d[0] * g.d[1] - f.d[1] * g.d[0]
    t = ((q[0] - p[0]) * g.d[1] - (q[1] - p[1]) * g.d[0]) / det
    return p[0] + f.d[0] * t, p[1] + f.d[1] * t


def ridge(p):
    """Points under the ridge: north end, the bends, the valley over the inner corner, the ends of the south wing."""
    north, w1, w2, w3 = Frame(p['ne'], p['nw']), Frame(p['nw'], p['wb']), Frame(p['wb'], p['w2']), Frame(p['w2'], p['sw'])
    wing, east, south = Frame(p['s2'], p['s1']), Frame(p['se'], p['s2']), Frame(p['sw'], p['se'])
    return {'n': meet(north, w1, HALF), 'b': meet(w1, w2, HALF), 'c': meet(w2, w3, HALF), 'v': meet(wing, w3, HALF),
            's': meet(w3, south, HALF), 'u0': meet(wing, east, HALF), 'u1': meet(east, south, HALF)}


def roof(m, p):
    """Hipped slopes of one pitch over the bent house and its wider south wing: pale slate to the north and the yard,
    dark to the canyon, grey sheet metal at the south end (gymnasium/12); pale metal on the hips."""
    names, over = ('nw', 'wb', 'w2', 'sw', 'se', 's2', 's1', 'eb', 'ne'), .56
    out = dict(zip(names, offset([p[k] for k in names], over)))
    top = {k: (x, EAVE + .1 + (HALF + over) * PITCH, z) for k, (x, z) in ridge(p).items()}
    eave = {k: (x, EAVE + .1, z) for k, (x, z) in out.items()}
    q = {**eave, **top}
    middle = [tuple((q[a][i] + q[b][i]) / 2 + (.3 if i == 1 else 0) for i in range(3)) for a, b in (('v', 'u0'), ('s', 'u1'))]
    q['m0'], q['m1'] = middle
    q['t'] = tuple(a + (b - a) * .5 for a, b in zip(q['w2'], q['sw']))
    for mat, rows in ((SLATE_DARK, ('nw wb b', 'nw b n', 'wb w2 c', 'wb c b', 'w2 t v', 'w2 v c')),
                      (TIN, ('t sw s', 't s v', 'sw se u1', 'sw u1 s')),
                      (SLATE, ('se s2 u0', 'se u0 u1', 's2 s1 v', 's2 v u0', 's1 eb b', 's1 b c', 's1 c v', 'eb ne n', 'eb n b',
                               'ne nw n', 'v s m1', 'v m1 m0', 'u0 u1 m1', 'u0 m1 m0', 'v u0 m0', 's u1 m1'))):
        for row in rows:
            m.face(mat, [q[k] for k in row.split()], UP)
    ragged(m, q['ne'], q['nw'])
    for row in ('nw n', 'ne n', 'sw s', 'se u1', 's2 u0', 'n b', 'b c', 'c v', 'v s') if m.full else ():
        a, b = row.split()
        m.beam(FLASH, *((x, y + .03, z) for x, y, z in (q[a], q[b])), .26, .06)


def ragged(m, a, b):
    """The wavy edge of the slate over the north cornice, which has no gutter (jesuit/00)."""
    f = Frame((a[0], a[2]), (b[0], b[2]))
    count, y = 74 if m.full else 0, a[1]
    for k in range(count):
        s, w = -f.length / 2 + f.length * k / count, f.length / count
        m.face('roof_slate__7d766c', [f.p(s, y + .03, .02), f.p(s, y - .02, .02), f.p(s + w / 2, y - .08, .02),
                                      f.p(s + w, y - .02, .02), f.p(s + w, y + .03, .02)], f.out)


def stacks(m, p):
    """Chimneys along the ridge as jesuit/00, 02, 03 and gymnasium/12 show them, a few thin aerials."""
    r = ridge(p)
    line = Run([r[k] for k in ('n', 'b', 'c', 's')], 0)
    base = EAVE + .1 + (HALF + .56) * PITCH
    for n, (s, o, half, high) in enumerate(((3.4, 1.9, .42, 1.05), (-1.0, 4.9, .3, -.4), (12.6, .2, .33, 1.3),
                                            (16.8, .1, .33, 1.15), (16.2, -1.4, .27, .7), (38.0, 1.0, .42, 1.0), (43.2, .3, .3, .75),
                                            (45.6, .2, .28, .8), (54.5, -4.5, .32, .85))):
        c, foot = line.at(s, o), base - abs(o) * PITCH - .5
        f, _ = line.frame(s)
        mat = 'brick_old__7f6d5d' if n == 0 else BRICK
        m.box(mat, c, f.d, half, .28, foot, base + high)
        if m.full:
            if n in (2, 3, 7):                                  # the others have lost their caps
                m.box('brick_old__b5a792', c, f.d, half + .05, .33, base + high - .2, base + high + .02, bottom=True)
            m.box('plain__1f1c1a', c, f.d, half - .12, .14, base + high, base + high + .035)
    if not m.full:
        return
    for s, o, high in ((3.0, 1.5, 3.0), (14.4, -2.4, 2.9), (24.0, -1.0, 2.2), (30.5, -1.4, 2.4), (52.0, -3.0, 2.3)):
        x, z = line.at(s, o)
        foot, (dx, dz) = base - abs(o) * PITCH - .2, line.frame(s)[0].d
        m.beam(IRON, (x, foot, z), (x, foot + high, z), .035)
        for k in range(3):
            y, w = foot + high - .15 - .22 * k, .3 + .08 * k
            m.beam(IRON, (x - dx * w, y, z - dz * w), (x + dx * w, y, z + dz * w), .02)
    for s, o in ((39.2, -2.6), (41.5, -2.9)):                    # white stove pipes with a hood (jesuit/01)
        c, y = line.at(s, o), base - abs(o) * PITCH - .2
        lathe(m, 'metal_painted__d9d9d4', c, y, [(.12, 0), (.12, .75), (.2, .8), (.2, .9), (.02, .98)], 7)


def dormer(m, run, s):
    """The roof hatch almost over the yard wall: slatted front, pale cheeks, a lid of corrugated slate (jesuit/00)."""
    f, k = run.frame(s)
    o, half, back = -.3, 1.0, 3.3
    base = EAVE + .1 + (.56 - o) * PITCH
    f.wall(m, 'wood_planks__8b7a68', k - half, k + half, base - .1, base + 1.0, o)
    for t in (-1, 1):
        cheek = [f.p(k + t * half, base - .1, o), f.p(k + t * half, base + 1.0, o),
                 f.p(k + t * half, base + 1.16, o - back), f.p(k + t * half, base - .1 + back * PITCH, o - back)]
        m.face('plaster_worn__b9bab5', cheek, (f.d[0] * t, 0, f.d[1] * t))
    low, high = base + 1.02, base + 1.02 + (back + .25) * .05
    lid = [(k - half - .2, low, o + .25), (k + half + .2, low, o + .25), (k + half + .2, high, o - back),
           (k - half - .2, high, o - back)]
    m.face(SLATE, [f.p(s, y + .06, q) for s, y, q in lid], UP)
    m.face('roof_slate__7d766c', [f.p(*q) for q in lid], (0, -1, 0))
    for a, b, out in ((0, 1, (1, 0, 0)), (1, 2, (0, 0, 1)), (3, 0, (0, 0, -1))):
        side = (f.n[0] * out[0] + f.d[0] * out[2], 0, f.n[1] * out[0] + f.d[1] * out[2])
        m.face(SLATE, [f.p(s, y + dy, q) for (s, y, q), dy in ((lid[a], 0), (lid[b], 0), (lid[b], .06), (lid[a], .06))], side)
    for n in range(8 if m.full else 0):
        quad(m, f, 'plain__4a3d33', k - half + .1, k + half - .1, base + .06 + n * .11, base + .1 + n * .11, o + .02)
