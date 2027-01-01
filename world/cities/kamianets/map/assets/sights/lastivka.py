"""The shop "Lastivka" on the Oryninske road in Pidzamche, after a photograph of May 2021
on Google Maps that serves the eye only and is not in the repository.

Seen there: a low pink shop with a brown fascia, "Продукти" on both sides of a white board with a swallow, a row of solar panels
on a steel frame over it, a kiosk under a round dark-blue roof with a yellow edge, a shed under a blue band, a homemade cart
that asks drivers to slow down.
guess: that these outlines of the map are the shop, the kiosk and the shed (they stand in this order where the photograph was
taken), all measures, the walls behind. The posters of the kiosk are plain colours here.
"""
import math

import old_houses
from old_roofs import edges, outward
from shevchenka_17_kit import floor
from sight_kit import DOWN, UP, Frame, Hole, Sight, lathe, leaves, outline, triangulate

SHOP, KIOSK, SHED, BACK = 795714851, 795714557, 795716295, 795715282
PINK, BROWN, WHITE = 'plaster_worn__c99aa0', 'metal_painted__4a3438', 'metal_painted__e4e5e0'
NAVY, YELLOW, BLUE = 'metal_painted__1f3f5c', 'metal_painted__d8b52c', 'metal_painted__24479a'
ASPHALT = 'floor_stone_plinth__6f6d69'
STEEL, PANEL, RIM = 'metal_painted__4a4e52', 'plain__25324a', 'metal_painted__b9bdc0'
INK, GOLD, BLACK, RED = 'plain__23262b', 'plain__d6cf6a', 'plain__1d1e20', 'plain__b3262c'
WOOD, CONCRETE = 'wood_planks__3d3a35', 'stone_plinth__9c988e'
# Strokes of the letters on a field 4 wide and 6 high.
LETTERS = {
    'Л': [[(0, 0), (.8, .6), (1.6, 6), (4, 6), (4, 0)]], 'А': [[(0, 0), (2, 6), (4, 0)], [(.8, 2), (3.2, 2)]],
    'С': [[(4, 5), (3, 6), (1, 6), (0, 5), (0, 1), (1, 0), (3, 0), (4, 1)]], 'Т': [[(0, 6), (4, 6)], [(2, 6), (2, 0)]],
    'І': [[(2, 0), (2, 6)]], 'В': [[(0, 0), (0, 6), (3, 6), (3.6, 5.2), (3.6, 3.9), (3, 3.2), (0, 3.2)],
                                  [(3, 3.2), (4, 2.4), (4, .8), (3, 0), (0, 0)]],
    'К': [[(0, 0), (0, 6)], [(4, 6), (.2, 3), (4, 0)]], 'П': [[(0, 0), (0, 6), (4, 6), (4, 0)]],
    'Р': [[(0, 0), (0, 6), (3, 6), (4, 5.2), (4, 3.6), (3, 2.8), (0, 2.8)]],
    'О': [[(1, 0), (0, 1), (0, 5), (1, 6), (3, 6), (4, 5), (4, 1), (3, 0), (1, 0)]],
    'Д': [[(0, -.8), (0, 0), (4, 0), (4, -.8)], [(.6, 0), (1.4, 6), (3.4, 6), (3.4, 0)]],
    'У': [[(0, 6), (2, 2.6)], [(4, 6), (1.4, 0), (.4, 0)]], 'И': [[(0, 6), (0, 0), (4, 6), (4, 0)]],
    'З': [[(0, 5.2), (1, 6), (3, 6), (4, 5), (3, 3.2), (1.4, 3.2)], [(3, 3.2), (4, 1.6), (3, 0), (1, 0), (0, .8)]],
    'М': [[(0, 0), (0, 6), (2, 2.6), (4, 6), (4, 0)]], 'Е': [[(4, 6), (0, 6), (0, 0), (4, 0)], [(0, 3.1), (3.2, 3.1)]],
    'Н': [[(0, 0), (0, 6)], [(4, 0), (4, 6)], [(0, 3), (4, 3)]], 'Ш': [[(0, 6), (0, 0), (4, 0), (4, 6)], [(2, 0), (2, 6)]],
    'Ь': [[(0, 6), (0, 0), (3, 0), (4, 1), (4, 2.4), (3, 3.3), (0, 3.3)]],
    '3': [[(0, 5.2), (1, 6), (3, 6), (4, 5), (3, 3.2), (1.4, 3.2)], [(3, 3.2), (4, 1.6), (3, 0), (1, 0), (0, .8)]],
    '0': [[(1, 0), (0, 1), (0, 5), (1, 6), (3, 6), (4, 5), (4, 1), (3, 0), (1, 0)]], ' ': []}


def write(m, f, text, s, y, high, o, ink, bold=.13):
    """Text whose middle is `s`, on a wall, `o` metres out."""
    if not m.full:
        return
    u, w = high / 6, high * bold / 2
    step = 5.6 * u
    left = s - step * len(text) / 2 + .8 * u
    for k, letter in enumerate(text):
        for line in LETTERS[letter]:
            for (a, b), (c, d) in zip(line, line[1:]):
                n = math.hypot(c - a, d - b)
                p, q = (c - a) / n * w, (d - b) / n * w
                at = lambda x, h, i, j: f.p(left + k * step + x * u + i, y + h * u + j, o)
                m.face(ink, [at(a, b, -p - q, -q + p), at(a, b, -p + q, -q - p), at(c, d, p + q, q - p), at(c, d, p - q, q + p)], f.out)


def swallow(m, f, s, y, size, o, ink):
    """A flying swallow: long wings, a forked tail."""
    bird = [(-1.05, .1), (-.82, .24), (-.6, .26), (-.42, .2), (-.2, .62), (.2, .92), (.75, 1.0), (.3, .62), (.12, .2), (.45, .1), (1.1, .22),
            (.68, .0), (1.1, -.3), (.4, -.12), (.1, -.16), (.2, -.55), (.62, -.95), (.05, -.72), (-.32, -.2), (-.7, .0)]
    for tri in triangulate([(s + a * size, y + b * size) for a, b in bird]):
        m.face(ink, [f.p(a, h, o) for a, h in tri], f.out)


def disc(m, f, s, y, r, o, mat):
    m.face(mat, [f.p(s + math.cos(t) * r, y + math.sin(t) * r, o) for t in (math.pi * k / 8 for k in range(16))], f.out)


def build(m, grade):
    ring = outward(outline(SHOP))
    f = Frame((-2137.0, -344.1), (-2144.3, -348.1))          # the front, seen from the road; s grows to the west
    y = max(grade(*p) for p in ring) + .1
    floor(m, f, grade, ASPHALT, -9.5, 11.6, .05, 6.9, .05, 1.8 if m.full else 7)      # broken asphalt up to the road
    shop(m, f, ring, y, grade)
    annex(m, f, y, grade)
    poles(m, f, grade)
    panels(m, f, y, grade)
    kiosk(m, grade)
    shed(m, f, grade)
    behind(m, grade)
    cart(m, f, grade)


def shop(m, f, ring, y, grade):
    low, top = min(grade(*p) for p in ring) - .5, y + 3.35
    e = f.length / 2
    for a, b, length, _, _ in edges(ring):
        front = math.dist(a, f.a) < .4 and math.dist(b, f.b) < .4
        holes = [Hole(2.5, y + .95, 1.4, 1.35, back='window_glass', deep=.15), Hole(.65, y + .02, 1.1, 2.15, back='door_oak__5a3a2c', deep=.15),
                 Hole(-2.6, y + .95, 1.3, 1.3, back='window_glass', deep=.15)] if front else ()
        m.panel(PINK, a, b, low, top, holes)
        m.solid(a, b, .26, low, top)
    m.lid('roof_felt__555356', ring, top)
    f.block(m, BROWN, -e - .05, e + .05, y + 2.45, y + 3.5, .02, .22)
    f.block(m, WHITE, -.55, 2.75, y + 2.5, y + 3.45, .22, .28)
    disc(m, f, -.12, y + 2.98, .3, .29, GOLD)
    swallow(m, f, -.12, y + 2.98, .33, .3, INK)
    write(m, f, 'ЛАСТІВКА', 1.5, y + 2.81, .33, .29, INK, .22)
    for s in (-1.75, 3.52):
        write(m, f, 'ПРОДУКТИ', s, y + 2.62, .2, .23, WHITE, .16)
        f.shape(m, GOLD, [(s - .16, y + 3.05), (s + .1, y + 3.02), (s + .2, y + 3.26), (s - .06, y + 3.3)], .235)
    f.block(m, CONCRETE, -.15, 1.45, y - .5, y + .02, 0, 1.0)
    m.deck(.8, (*f.at(.65, 0), y + .02), (*f.at(.65, 1.0), y + .02))


def annex(m, f, y, grade):
    """The dark lean-to between the shop and the shed."""
    s0, s1, o = 4.2, 5.95, -.5
    low = min(grade(*f.at(s, o)) for s in (s0, s1)) - .4
    f.block(m, 'metal_painted__33373b', s0, s1, low, y + 2.6, o - 2.4, o)
    m.solid(f.at(s0, o), f.at(s1, o), .26, low, y + 2.6)


def poles(m, f, grade):
    """The two posts of the line along the road, left and right of the shop."""
    tops = []
    for s in (-9.0, 11.9):
        c = f.at(s, 4.6)
        y = grade(*c)
        lathe(m, 'stone_plinth__a3a19a', c, y - .4, [(.16, 0), (.1, 8.4)], 8)
        m.beam(STEEL, f.p(s, y + 7.6, 4.1), f.p(s, y + 7.6, 5.1), .06)
        m.round_solid(c, .26, y - .4, y + 4)
        tops.append((s, y + 7.68))
    if m.full:
        for o in (4.15, 5.05):
            at = lambda t: f.p(tops[0][0] + (tops[1][0] - tops[0][0]) * t, tops[0][1] + (tops[1][1] - tops[0][1]) * t - 1.6 * t * (1 - t), o)
            for k in range(6):
                m.beam(BLACK, at(k / 6), at((k + 1) / 6), .02)


def panels(m, f, y, grade):
    """Thirteen columns of three panels on a frame: high over the road, falling to the south; from the road one sees their backs."""
    s0, wide, count = -3.6, 1.05, 13
    s1 = s0 + wide * count
    near, far, high, low = 1.0, -4.3, y + 7.1, y + 4.0
    at = lambda s, t, d=0.0: f.p(s, high + (low - high) * t + d, near + (far - near) * t)
    for k in range(count):
        a, b = s0 + wide * k + .03, s0 + wide * (k + 1) - .03
        for j in range(3) if m.full else (None,):
            t0, t1 = (j / 3 + .006, (j + 1) / 3 - .006) if j is not None else (0, 1)
            m.face(PANEL, [at(a, t0, .04), at(b, t0, .04), at(b, t1, .04), at(a, t1, .04)], UP)
            m.face(RIM, [at(a, t0), at(b, t0), at(b, t1), at(a, t1)], DOWN)
    for t in (.08, .36, .64, .94) if m.full else (.5,):
        m.beam(STEEL, at(s0 - .15, t, -.07), at(s1 + .15, t, -.07), .08)
    marks = [s0 + (s1 - s0) * k / 6 for k in range(7)]
    for k, s in enumerate(marks):
        if not m.full and k % 3:
            continue
        for t in (.08, .94):
            p = at(s, t, -.1)
            foot = grade(p[0], p[2]) - .3 if k in (0, 5, 6) else y + 3.35
            m.beam(STEEL, (p[0], foot, p[2]), p, .09)
            if foot < y:
                m.round_solid((p[0], p[2]), .26, foot, foot + 3)
        if m.full:
            m.beam(STEEL, at(s, .08, -.1), at(s, .94, -.1), .07)
            p = at(s, .94, -.15)
            m.beam(STEEL, (p[0], p[1], p[2]), at(s, .4, -.1), .05)
    for t, d in ((.08, -2.2), (.94, -.45)):                    # the long rails between the posts
        m.beam(STEEL, at(s0, t, d), at(s1, t, d), .07)
        if m.full:
            for a, b in zip(marks, marks[1:]):
                m.beam(STEEL, at(a, t, d), at(b, t, d + .4), .035)


def kiosk(m, grade):
    """An open stall under a barrel roof: its round end looks at the road, posters hang on the boards below."""
    ring = outward(outline(KIOSK))
    f = max((Frame(a, b) for a, b, length, _, _ in edges(ring)), key=lambda q: q.out[0] * .484 - q.out[2] * .875 + (q.length > 3))
    long = sum(math.dist(a, b) for a, b in zip(ring, ring[1:] + ring[:1])) / 2 - f.length
    e, base = f.length / 2 + .5, max(grade(*p) for p in ring) + .05
    eave, rise, n = base + 2.35, 1.05, 10 if m.full else 5
    arc = [(e * math.cos(math.pi * k / n), eave + rise * math.sin(math.pi * k / n) if 0 < k < n else eave) for k in range(n + 1)]
    front, back = .7, -long - .3
    for (s0, h0), (s1, h1) in zip(arc, arc[1:]):
        for way in (1, -1):
            m.face('metal_painted__3f6f96' if way > 0 else NAVY, [f.p(s0, h0, front), f.p(s1, h1, front), f.p(s1, h1, back), f.p(s0, h0, back)],
                   (f.d[0] * (s0 + s1) * way * .5, way, f.d[1] * (s0 + s1) * way * .5))
    for o in (front, back):
        m.face(NAVY, [f.p(s, h, o) for s, h in arc], tuple(k * (1 if o > 0 else -1) for k in f.out))
    disc(m, f, 0, eave + .52, .3, front + .02, YELLOW)
    swallow(m, f, 0, eave + .52, .27, front + .03, INK)
    for s in (-e, e):                                         # the yellow edge along the sides
        m.beam(YELLOW, f.p(s, eave - .05, front), f.p(s, eave - .05, back), .16)
    m.beam(YELLOW, f.p(-e, eave - .06, front), f.p(e, eave - .06, front), .12)
    e -= .5
    low = min(grade(*p) for p in ring) - .4
    for s in (-e, e):
        for o in (0, -long):
            m.beam(WOOD, f.p(s, low, o), f.p(s, eave, o), .12)
    walls = [(f.at(-e), f.at(e), 1.25), (f.at(e, -long), f.at(-e, -long), 2.3), (f.at(-e, -long), f.at(-e), 1.25), (f.at(e, 0), f.at(e, -long * .45), 1.25)]
    for a, b, high in walls:
        w = Frame(a, b)
        w.block(m, WOOD, -w.length / 2, w.length / 2, low, base + high, -.06, .02)
        m.solid(a, b, .26, low, base + high)
    for s0, s1, mat in ((-e + .15, -.15, 'plain__cfa04a'), (.1, e - .15, 'plain__8b3a68')):
        f.block(m, mat, s0, s1, base + .2, base + 1.2, .02, .04)
    f.block(m, 'plain__2f7fc0', e + .02, e + .06, base + .2, base + 1.35, -.9, 0)
    if m.full:
        m.lid('floor_stone_plinth__8f8a80', [f.at(s, o) for s, o in ((-e, 0), (e, 0), (e, -long), (-e, -long))], base)
        for k in range(6):                                    # crates and bottles before the counter
            c = f.at(e + .45 + .3 * (k % 2), -.4 - .45 * (k // 2))
            m.box(('plain__9fb7c4', 'plain__c9b03a', 'plain__3f7a55')[k % 3], c, f.d, .13, .2, grade(*c) - .1, grade(*c) + .45 + .2 * (k % 2))


def shed(m, f, grade):
    """The dark shed on the right: a blue band over a closed mesh front, a small gable behind the band."""
    s0, s1, back, front = 5.0, 10.9, -3.0, 1.1
    y = max(grade(*f.at(s, o)) for s in (s0, s1) for o in (back, front))
    low, top = y - .8, y + 2.75
    corner = [f.at(s0, front), f.at(s1, front), f.at(s1, back), f.at(s0, back)]
    for a, b in ((f.at(s1, back), f.at(s0, back)), (f.at(s0, back), f.at(s0, front)), (f.at(s1, front), f.at(s1, back)), (f.at(s0, front), f.at(s1, front))):
        m.panel('metal_painted__3b4046', a, b, low, top)
        m.solid(a, b, .26, low, top)
    m.lid('roof_slate__7d7e78', corner, top)
    f.block(m, BLUE, s0 - .15, s1 + .15, top - .5, top + .15, front, front + .16)
    mid = 6.9
    m.face('roof_slate__a7a59d', [f.p(mid - 1.6, top + .15, front - .1), f.p(mid + 1.6, top + .15, front - .1), f.p(mid, top + .95, front - .1)], f.out)
    for u in (-1, 1):
        m.face('roof_slate__8f8f89', [f.p(mid + u * 1.7, top + .1, front), f.p(mid, top + 1.0, front), f.p(mid, top + 1.0, back),
                                      f.p(mid + u * 1.7, top + .1, back)], (0, 1, 0))
    if m.full:
        for k in range(24):
            s = s0 + .1 + (s1 - s0 - .2) * k / 23
            m.beam('metal_painted__2b2f33', f.p(s, y + .05, front + .03), f.p(s, top - .5, front + .03), .025)
        for s in (s0, s1):
            m.beam(RIM, f.p(s, low, front + .06), f.p(s, top - .4, front + .06), .09)


def behind(m, grade):
    """The house behind the shop, of which the photograph shows a roof and a chimney only."""
    ring = outward(outline(BACK))
    foot, _, eave, _ = old_houses.house(
        m, ring, {'floors': [2.8], 'wall': 'plaster_worn__cbbfa6', 'trim': None, 'roof': 'roof_slate__7d7e78', 'step': 3.0, 'window': [1.2, 1.3],
                  'cornice': 0, 'pitch': 28, 'kind': 'gable', 'overhang': .4, 'socle': .4, 'socleMat': CONCRETE, 'chimneys': 1},
        grade, lambda a, b: 0, lambda a, b: False, Hole)
    for a, b, length, _, _ in edges(ring):
        if length > .6:
            m.solid(a, b, .26, foot, eave)


def cart(m, f, grade):
    """The homemade cart with a board that asks to slow down and a sign 30."""
    c = f.at(-6.2, 7.2)
    y = grade(*c)
    d = (-.93, -.36)
    a, b = ((c[0] - d[0] * u, c[1] - d[1] * u) for u in (1.0, -1.0))
    w = Frame(a, b)
    if w.out[0] * .484 - w.out[2] * .875 < 0:
        w = Frame(b, a)
    w.block(m, WOOD, -.95, .95, y + .42, y + .52, -.75, -.05)
    for s in (-.7, .7) if m.full else ():
        for o in (-.7, -.1):
            m.beam(BLACK, w.p(s, y + .17, o - .05), w.p(s, y + .17, o + .05), .3)
            m.beam(STEEL, w.p(s, y + .15, o), w.p(s, y + .45, o), .05)
    w.block(m, WHITE, -1.05, 1.05, y + .5, y + 1.2, -.02, .03)
    write(m, w, 'ЗМЕНШИ ШВИДКІСТЬ', .02, y + 1.0, .13, .04, INK, .2)
    disc(m, w, -.72, y + .74, .19, .036, RED)
    disc(m, w, -.72, y + .74, .145, .042, WHITE)
    write(m, w, '30', -.72, y + .67, .14, .05, INK, .16)
    for k, s in enumerate((-.5, -.1, .3)) if m.full else ():
        leaves(m, w.at(s, -.4), y + .5, .24, .42, ('plain__b08a4a', 'plain__a57a3e')[k % 2])
    m.solid(w.at(-1), w.at(1), .4, y - .2, y + 1.2)


SIGHTS = {'lastivka': Sight('Магазин «Ластівка»', SHOP, build, (SHOP, KIOSK, SHED, BACK), 40.0)}
