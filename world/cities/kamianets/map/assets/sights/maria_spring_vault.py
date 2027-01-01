"""The mouth of the spring of Mary: painted arch stones, the vault behind them, the basin, sill and ledge, side walls.

Heights here are metres over the yard; `s` and `o` as in maria_spring_bank.py.
"""
import math

from grotto_well_parts import chance, rubble
from maria_spring_bank import CROWN, RING, SKIN, SKIRT, SPRING, W, Y, skin
from sight_kit import UP, Frame, shade

YELLOW = tuple(f'stone_rubble__{c}' for c in ('c99c1c', 'bd9120', 'd4a92c', 'b28a2a', 'c5a03a'))
WORN = tuple(f'stone_rubble__{c}' for c in ('8a8273', '938d80', '7d766a', '9a8d5e'))
CHINK = 'stone_rubble__7e6c3a'
SEAM, LIME, CONCRETE = 'plaster_worn__a5adad', 'plaster_worn__cfc8ba', 'plaster_worn__8f897d'
STONES = tuple(f'limestone_slab__{c}' for c in ('8a8578', '7b766a', '979284', '6f6a5e'))
DAMP = tuple(f'limestone_slab__{c}' for c in ('8b8780', '79756c', '9a958a', '6a675d'))
GREY = tuple(f'limestone_slab__{c}' for c in ('8f8e88', '82817c', 'a9a8a1', '97948b'))
PALE = {-1: tuple(f'limestone_slab__{c}' for c in ('a9a48f', 'a2a391', 'b3b0a0', '999a89')),
        1: tuple(f'limestone_slab__{c}' for c in ('b5a98c', 'aca084', 'bcb19a', 'a1967e'))}
PLASTER = tuple(f'plaster_worn__{c}' for c in ('c2b18a', 'b3a37e', 'a29674'))
MOSS = tuple(f'plaster_worn__{c}' for c in ('8b8a5a', '6f7742', '566032'))
BED, WATER = 'stone_rubble__8d877a', 'water__2f4a48'
LEDGE, SILL = -.56, -.72                                 # where the ledge ends and the water begins
BACK, LEVEL = -2.4, .06                                  # back wall, water
FLOOR, TOP = .24, .35                                     # ledge, sill
DEEP = -.9
STATIONS = (.0, -.4, -.8, -1.2, -1.6, -2.0, BACK)
PARTS = 24
EDGE = .6                                                 # back wall: plaster above, bare courses below
SIDES = .95                                               # the stone of the side walls ends, the vault begins
LAYERS = (DEEP, .0, .12, .22, .35, .46, .6, .7, .84, SIDES)


def field(u, v, key):
    """Smooth 0..1 over a plane."""
    i, j = math.floor(u), math.floor(v)
    a, b = ((t * t * (3 - 2 * t)) for t in (u - i, v - j))
    row = lambda q: chance(i, q, key) * (1 - a) + chance(i + 1, q, key) * a
    return row(j) * (1 - b) + row(j + 1) * b


def arch(t, grow=0.0):
    """A point of the mouth, t from 0 (left springing) to 1 (right one)."""
    a = math.pi * (1 - t)
    return (W + grow) * math.cos(a), SPRING + (CROWN - SPRING + grow) * math.sin(a)


def put(f, q, o):
    """The place of (s, height over the yard) `o` metres out of the wall."""
    return f.p(q[0], Y + q[1], o)


def stones(m, f):
    """The ring: thin stones of uneven width set on edge, yellow with pale seams, bare at the feet; lime on both
    rims."""
    strip(m, f, SEAM, 0, RING, .015, feet=BED)
    cuts, k = [0.0], 0
    while cuts[-1] < 1:
        k += 1
        cuts.append(cuts[-1] + ((.018 + .03 * chance(k, 21)) if m.full else .085))
    cuts = [c / cuts[-1] for c in cuts]
    for k, (a, b) in enumerate(zip(cuts, cuts[1:])):
        gap = .0026 if m.full else .004
        foot = min(a, 1 - b)
        mats = YELLOW if foot > .055 else WORN[3:]
        inner, outer = .03 + .02 * chance(k, 23), RING - .03 - .03 * chance(k, 24)
        voussoir(m, f, mats[int(len(mats) * chance(k, 25))], [arch(a + gap, inner), arch(a + gap, outer),
                                                              arch(b - gap, outer), arch(b - gap, inner)], k)
    for side in (-1, 1):
        heights = (.0, .2, .36, .5, .62, .76, SPRING)
        for k, (low, high) in enumerate(zip(heights, heights[1:])):
            near, far = W + .03, W + RING - .03 * chance(k, side)
            quad = [(side * near, low + .01), (side * far, low + .01), (side * far, high - .01),
                    (side * near, high - .01)]
            voussoir(m, f, WORN[(k + side) % 3 if low < .5 else 3], quad, k + 40 * side)
    if m.full:
        strip(m, f, LIME, -.012, .034, .05, True)
        strip(m, f, LIME, RING - .03, RING + .02, .045, True, None)


def strip(m, f, mat, r0, r1, o, ragged=False, feet=0):
    """A band along the mouth, from its feet (their material, None: no feet) over the crown and round the
    edge into the vault."""
    count = 72 if ragged else PARTS if m.full else 12
    rough = lambda k, q: .022 * (chance(k, q, 31) - .5) if ragged else 0
    rows = [((-(W + r0), 0), (-(W + r1), 0))]
    rows += [(arch(k / count, r0 + rough(k, 1)), arch(k / count, r1 + rough(k, 2))) for k in range(count + 1)]
    rows += [((W + r0, 0), (W + r1, 0))]
    whole = mat
    for n, ((a, b), (c, d)) in enumerate(zip(rows, rows[1:])):
        mat = (feet or whole) if n in (0, count + 1) else whole
        if feet is None and mat is whole and n in (0, count + 1):
            continue
        m.face(mat, [put(f, q, o) for q in (a, b, d, c)], f.out)
        for (p, q), sign in (((a, c), -1), ((b, d), 1)):
            mid = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - .8
            out = f.d[0] * mid[0] * sign, mid[1] * sign, f.d[1] * mid[0] * sign
            m.face(mat, [put(f, *q) for q in ((p, o), (q, o), (q, -.12), (p, -.12))], out)


def voussoir(m, f, mat, quad, key):
    """A hewn stone: its face breaks at a point off the middle."""
    o = .032 + .022 * chance(key, 27)
    if not m.full:
        m.face(mat, [put(f, q, .035) for q in quad], f.out)
        return
    u, v = .35 + .3 * chance(key, 28), .3 + .4 * chance(key, 29)
    mix = lambda i: (quad[0][i] * (1 - v) + quad[1][i] * v) * (1 - u) + (quad[3][i] * (1 - v) + quad[2][i] * v) * u
    peak = put(f, (mix(0), mix(1)), o + .022)
    for a, b in zip(quad, quad[1:] + quad[:1]):
        m.face(mat, [put(f, a, o), put(f, b, o), peak], f.out)
        side = (a[0] + b[0]) / 2 - mix(0), (a[1] + b[1]) / 2 - mix(1)
        m.face(BED if key < 0 or mat in WORN else CHINK, [put(f, a, o), put(f, b, o), put(f, b, 0), put(f, a, 0)],
               (f.d[0] * side[0], side[1], f.d[1] * side[0]))


def section(o, i, rough):
    """The room across at `o`: from the left foot over the vault to the right foot. It narrows to the back."""
    t = o / BACK
    low, wide, top = W - .06 - .34 * t, W + .02 - .14 * t, CROWN + .01 - .17 * t
    walls = []
    for side in (-1, 1):
        line, cuts = [], LAYERS if rough else (DEEP, SIDES)
        for n, (a, b) in enumerate(zip(cuts, cuts[1:])):
            s = low + rough * (.1 * (chance(n, side, 41) - .5) + .1 * (chance(n, i, side) - .5))
            sway = [.055 * rough * (chance(q, i, side, 5) - .5) * (0 < q < len(cuts) - 1) for q in (n, n + 1)]
            line += [(side * s, a + sway[0] + .018 * (n > 0)), (side * s, b + sway[1])]
        walls.append(line)
    bump = lambda k: 1 + .05 * rough * (i > 0) * (chance(i, k, 33) - .6)
    vault = [(wide * bump(k) * math.cos(math.pi * k / 16),
              SIDES + .02 + (top - SIDES - .02) * bump(k) * math.sin(math.pi * k / 16)) for k in range(17)]
    return walls[0] + [(-s, y) for s, y in vault] + walls[1][::-1]


def room(m, f):
    """Vault and side walls: rough plaster above, low layers of pale limestone below, closed against the arch."""
    stations = STATIONS if m.full else (STATIONS[0], STATIONS[-1])
    rows = [[(*q, o) for q in section(o, i, int(m.full))] for i, o in enumerate(stations)]
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        for j in range(len(a) - 1):
            quad = [a[j], a[j + 1], b[j + 1], b[j]]
            s, y, o = (sum(q[k] for q in quad) / 4 for k in range(3))
            stone = y < SIDES - .005
            for n, tri in enumerate((quad[:3], [quad[0], quad[2], quad[3]])):
                mat = PALE[1 if s > 0 else -1][int(4 * chance(i // 2, j // 2, s > 0))] if stone else \
                    tone(s * .7 + o, y, chance(i, j, n))
                m.face(shade(mat, (1, 1, .95, .9, .86, .84)[i]), [f.p(p, Y + h, d) for p, h, d in tri],
                       (-f.d[0] * s, 0 if stone else 1.0 - y if y < 1 else -y, -f.d[1] * s))
    for side in (-1, 1):
        line = [q for q in rows[0] if q[0] * side > 0 and q[1] <= SIDES + .01 and abs(q[0]) < W + .015]
        line.sort(key=lambda q: q[1])
        for a, b in zip(line, line[1:]):
            m.face(PALE[side][0], [f.p(a[0], Y + a[1], 0), f.p(side * (W + .06), Y + a[1], 0),
                                   f.p(side * (W + .06), Y + b[1], 0), f.p(b[0], Y + b[1], 0)], f.out)


def tone(s, y, luck, wall=False):
    """Paint of a spot of the plaster: ochre with green streaks."""
    green = field(s * 2.6 + 9, y * 1.1, 35) + .05 * luck + (.16 * (y - 1.5) if wall else -.12)
    return MOSS[min(2, int((green - .66) * 9))] if green > .66 else PLASTER[int(2.99 * field(s * 3, y * 3, 36))]


def back(m, f):
    """The wall behind the water: grey courses, over them the plaster that stands out a little."""
    ring = [q for q in section(BACK, len(STATIONS) - 1, int(m.full)) if q[1] > SIDES + .01]
    f.shape(m, shade(DAMP[1], .7), [(-1.2, Y + DEEP), (1.2, Y + DEEP), (1.2, Y + EDGE), (-1.2, Y + EDGE)], BACK + .01)
    rubble(m, Frame(f.at(-1.3, BACK + .01), f.at(1.3, BACK + .01)), (-1.2, 1.2), (Y - .1, Y + EDGE), 5, (.4, .13),
           [shade(q, .92) for q in GREY], out=(.02, .045), gap=.005)
    left, right, cols, lines = min(ring)[0], max(ring)[0], 34 if m.full else 6, 10 if m.full else 2
    low = 4 if m.full else 1
    top = lambda s: next((a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]) for a, b in zip(ring, ring[1:])
                          if a[0] <= s <= b[0] and b[0] > a[0]), SIDES + .02)

    def spot(i, j):
        s = left + (right - left) * i / cols
        y = EDGE + (SIDES - EDGE) * j / low if j <= low else SIDES + (top(s) - SIDES) * (j - low) / lines
        return s, y, .014 * chance(i, j, 37) * m.full * (0 < i < cols and 0 < j < lines + low)
    for i in range(cols):
        for j in range(lines + low):
            p = [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)]
            for tri in ((p[0], p[1], p[2]), (p[0], p[2], p[3])):
                s, y = (sum(q[k] for q in tri) / 3 for k in (0, 1))
                m.face(shade(tone(s, y, chance(i, j, 38), True), .92), [f.p(q[0], Y + q[1], BACK + .07 + q[2])
                                                                        for q in tri], f.out)
    m.face(PLASTER[2], [f.p(s, Y + EDGE, o) for s, o in ((left, BACK), (right, BACK), (right, BACK + .07),
                                                         (left, BACK + .07))], (0, -1, 0))


def basin(m, f):
    """Dark water behind a concrete sill; before it a ledge of worn slabs, one step over the yard."""
    m.lid(WATER, [f.at(s, o) for s, o in ((-1.42, SILL + .03), (1.42, SILL + .03), (1.3, BACK), (-1.3, BACK))],
          Y + LEVEL)
    f.block(m, 'plaster_worn__9d998e', -1.4, 1.4, Y + DEEP, Y + TOP, SILL, LEDGE)
    f.block(m, BED, -W, W, Y + DEEP, Y + FLOOR - .02, LEDGE, .06)
    f.block(m, BED, -W + .1, .82, Y + DEEP, Y + .1, .06, .3)
    if not m.full:
        return
    for o0, o1, high, cuts in ((LEDGE + .02, -.27, FLOOR, (-1.36, -.82, -.1, .5, 1.36)),
                               (-.25, .09, FLOOR, (-1.36, -.5, .25, .85, 1.36)),
                               (.075, .33, .12, (-1.33, -.75, .1, .85))):
        for k, (a, b) in enumerate(zip(cuts, cuts[1:])):
            q = lambda n: .05 * chance(k, n, high * 9 + o0)
            ring = [(a + .01 + q(1), o1 - q(2)), (b - .01 - q(3), o1 - q(4)), (b - .01 - q(5), o0 + q(6)),
                    (a + .01 + q(7), o0 + q(8))]
            slab(m, f, DAMP[int(4 * chance(k, o0, 39))], ring, Y + high - .1, Y + high + .02 * chance(k, 40, o0))


def slab(m, f, mat, ring, y0, y1):
    """A flat stone with a ring of (s, o)."""
    s, o = (sum(q[k] for q in ring) / len(ring) for k in (0, 1))
    m.face(mat, [f.p(a, y1, b) for a, b in ring], UP)
    for a, b in zip(ring, ring[1:] + ring[:1]):
        u, v = (a[0] + b[0]) / 2 - s, (a[1] + b[1]) / 2 - o
        m.face(mat, [f.p(a[0], y0, a[1]), f.p(b[0], y0, b[1]), f.p(b[0], y1, b[1]), f.p(a[0], y1, a[1])],
               (f.d[0] * u + f.n[0] * v, 0, f.d[1] * u + f.n[1] * v))


def cover(m, f):
    """The smooth concrete: round over the vault, on the left a slope that ends in a rough edge in the earth."""
    half, count = W + RING + SKIN[0], 20 if m.full else 7
    flat = [-SKIRT[1] + (SKIRT[1] - SKIRT[0]) * k / 6 for k in range(6)] if m.full else [-SKIRT[1]]
    first = math.degrees(math.asin(SKIRT[0] / half))
    cuts = flat + [half * math.sin(math.radians(-first + (first + 70) * k / count)) for k in range(count + 1)]
    ends = (.02, -.25, -.5, -.75, -1.0, -1.25, -SKIN[1] - .1) if m.full else (.02, -SKIN[1] - .1)
    at = lambda n, o, less=0: (lambda s: f.p(s, Y + skin(s, o) - less, o))(
        cuts[n] - .2 * (chance(o, 46) - .3) * (n == 0) * m.full)
    lean = [(skin(s + .01) - skin(s - .01)) / .02 for s in cuts]
    normal = [(-f.d[0] * q / math.hypot(q, 1), 1 / math.hypot(q, 1), -f.d[1] * q / math.hypot(q, 1)) for q in lean]
    for n in range(len(cuts) - 1):
        for o0, o1 in zip(ends, ends[1:]):
            m.face(CONCRETE, [at(n, o0), at(n + 1, o0), at(n + 1, o1), at(n, o1)], UP, None,
                   [normal[q] for q in (n, n + 1, n + 1, n)])
        m.face(CONCRETE, [at(n, .02, .11), at(n + 1, .02, .11), at(n + 1, .02), at(n, .02)], f.out)
    for o0, o1 in zip(ends, ends[1:]):
        m.face(CONCRETE, [at(0, o0, .3), at(0, o1, .3), at(0, o1), at(0, o0)], (-f.d[0], 0, -f.d[1]))


def shoulders(m, f):
    """Walls of rubble on both sides of the arch and, on the right, a heap of split slabs before it."""
    for key, side, end, tops in ((3, -1, 2.72, None), (4, 1, 2.95, (1.72, 1.02))):
        high = (lambda s: skin(s) - .06) if side < 0 else (
            lambda s: tops[0] + (tops[1] - tops[0]) * (abs(s) - W - RING) / (end - W - RING))
        rim = [(side * (W + RING - .02), DEEP)] + [q for q in (arch(k / 24, RING - .02) for k in (
            range(7) if side < 0 else range(24, 15, -1))) if side < 0 or q[1] < tops[0] - .03]
        line = [(side * end, DEEP), (side * end, high(side * end)),
                (rim[-1][0], high(rim[-1][0]) if side < 0 else tops[0])]
        f.shape(m, BED, [(s, Y + y) for s, y in rim + line[::-1]], .0, .5)
        span = sorted((side * (W + RING + .03), side * end))
        rubble(m, f, span, (Y - .3, Y + max(high(s) for s in span)), key, (.34, .15), STONES,
               top=lambda s: Y + high(s), out=(.015, .05))
        for k in range(3 if m.full and side > 0 else 0):   # loose flat stones on the shoulder
            s = W + RING + .1 + .3 * k
            slab(m, f, STONES[k], [(s - .17, .06), (s + .17, .04), (s + .15, -.3), (s - .13, -.33)], Y + high(s) - .06,
                 Y + high(s) + .05)
    for j in range(7 if m.full else 2):
        step, a = (.115, 1.72 + .05 * chance(j, 41)) if m.full else (.4, 1.75)
        o = .42 - .045 * j + .05 * chance(j, 42)
        while a < 3.05 - .06 * j:
            b = a + .3 + .5 * chance(j, a, 43)
            y = Y - .15 * (j == 0) + step * j
            ring = [(a, o - .04 * chance(a, 1)), (b - .015, o - .05 * chance(b, 2)), (b - .015, -.02), (a, -.02)]
            slab(m, f, STONES[int(4 * chance(j, a, 44))], ring, y - .02, Y + step * (j + 1) - .012 * chance(a, 45))
            a = b
