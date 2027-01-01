"""Masonry and iron of Dovha street 21: rough plinths, patched brick, pyramids, rings and scrolls."""
import math

from sight_kit import shade

PLASTER, COPING = 'plaster_worn__9a8d76', 'stone_plinth__8c8270'
CAP, POST = 'stone_plinth__7c725e', 'stone_plinth__9c917b'
PLINTH, RED, IRON = 'stone_rubble__8d8474', 'metal_painted__7c2a24', 'metal_painted__1f1c1c'
BRICK = 'brick_old__bfb0a4'
BRICKS = ('brick_old__c0563d', 'brick_old__b4614a', 'brick_old__cdb78c', 'brick_old__c9c4b8', 'brick_old__a84a36')
STONES = ('stone_plinth__4f545a', 'stone_plinth__8b8069', 'stone_plinth__c0b496', 'stone_plinth__6b6c68')


def chance(*key):
    """A steady number from 0 to 1 for the given key."""
    v = 0.0
    for k in key:
        v = math.sin(v * 91.7 + k * 12.9898 + 4.1) * 43758.5453
        v -= math.floor(v)
    return v


def pyramid(m, f, mat, s, o, half, y, slab, rise, wide=None):
    """A cap of four slopes over an optional slab, `half` metres deep and `wide` metres to each side."""
    wide = wide or half
    if slab:
        f.block(m, mat, s - wide, s + wide, y, y + slab, o - half, o + half)
    ring = [(s - wide, o + half), (s + wide, o + half), (s + wide, o - half), (s - wide, o - half)]
    if not slab:
        m.lid(mat, [f.at(*q) for q in ring], y - .001, (0, -1, 0))
    for (s0, o0), (s1, o1) in zip(ring, ring[1:] + ring[:1]):
        out = (s0 + s1 - 2 * s, o0 + o1 - 2 * o)
        m.face(mat, [f.p(s0, y + slab, o0), f.p(s1, y + slab, o1), f.p(s, y + slab + rise, o)],
               (f.d[0] * out[0] + f.n[0] * out[1], .4, f.d[1] * out[0] + f.n[1] * out[1]))


def rough(m, f, s0, s1, low, top, o0, o1, mat, key, mortar=False):
    """A plinth of rough stones; with `mortar` single dark and pale stones show between smeared joints."""
    f.block(m, mat, s0, s1, low, top - .02, o0, o1)
    if not m.full:
        return
    s, k = s0, 0
    while s < s1 - .05:                                    # the crumbled upper edge
        w = min(.22 + .3 * chance(key, k), s1 - s)
        f.block(m, shade(mat, .75 + .35 * chance(key, k, 1)), s + .008, s + w - .008, top - .16,
                top - .008 + .03 * chance(key, k, 2), o1 - .1, o1 + .015 + .035 * chance(key, k, 3))
        s, k = s + w, k + 1
    many = round((s1 - s0) * (13 if mortar else 7))
    for k in range(many):
        w, t = .08 + .13 * chance(key, k, 5), .035 + .06 * chance(key, k, 6)
        c = s0 + w + (s1 - s0 - 2 * w) * ((k * .618034) % 1)
        y = top - .24 - (1.5 if mortar else 1.2) * chance(key, k, 7)
        tone = STONES[int(4 * chance(key, k, 8))] if mortar else shade(mat, .75 + .45 * chance(key, k, 8))
        f.block(m, tone, c - w, c + w, y - t, y + t, o1 - .03, o1 + .008 + .02 * chance(key, k, 9))


def blocks(m, f, s0, s1, y0, y1, o0, o1, key, holes=()):
    """Old brick smeared with mortar: a body and single red, yellow and white bricks that show through it."""
    f.block(m, BRICK, s0, s1, y0, y1, o0, o1)
    show_bricks(m, f, s0, s1, y0, y1, o1, key, holes)


def show_bricks(m, f, s0, s1, y0, y1, o, key, holes=()):
    rows = int((y1 - y0 - .06) / .083) if m.full else 0
    for j in range(rows):
        y = y0 + .02 + .083 * j
        for k in range(int((s1 - s0) / .262)):
            s = s0 + .262 * k + (.13 if j % 2 else .0)
            pick = chance(key, j, k)
            if pick > .42 or s + .25 > s1 or any(a - .27 < s < b and c - .07 < y < d for a, b, c, d in holes):
                continue
            f.block(m, BRICKS[int(pick / .42 * 5)], s + .006, s + .245, y, y + .068, o - .02,
                    o + .004 + .008 * chance(k, j))


def strip(m, f, pts, wide, o, mat):
    """A flat iron band through the points, seen from both sides."""
    for (a, b), (c, d) in zip(pts, pts[1:]):
        k = wide / 2 / (math.hypot(c - a, d - b) or 1)
        u, v = (b - d) * k, (c - a) * k
        ring = [(a + u, b + v), (c + u, d + v), (c - u, d - v), (a - u, b - v)]
        for sign in (1, -1):
            m.face(mat, [f.p(s, y, o) for s, y in ring], tuple(sign * q for q in f.out))


def rings(m, f, s, y, r, o, mat):
    """Seven circles: one in the middle, six round it."""
    centres = [(s, y)] + [(s + 2 * r * math.cos(math.pi * (k / 3 + .5)), y + 2 * r * math.sin(math.pi * (k / 3 + .5)))
                          for k in range(6)]
    for c, h in centres:
        turn = [math.pi * k / 7 for k in range(15)]
        strip(m, f, [(c + r * math.cos(a), h + r * math.sin(a)) for a in turn], .014, o, mat)


def scroll(m, f, s, y, r, turn, o, mat):
    """A forged spiral."""
    pts = [(s + turn * r * (1 - .055 * k) * math.cos(.6 * k), y + r * (1 - .055 * k) * math.sin(.6 * k))
           for k in range(15)]
    strip(m, f, pts, .018, o, mat)


def sweep(m, f, a, b, sill, high, arch, mid):
    """The smooth cement lining round the doorway."""
    half, spring = (b - a) / 2 - .03, sill + high - arch
    turn = [math.pi * k / 10 for k in range(11)]
    curve = [(half, sill)] + [(half * math.cos(a), spring + arch * math.sin(a)) for a in turn]
    curve.append((-half, sill))
    grow = lambda s, y: (s * (1 + .085 / half), y if y <= spring else spring + (y - spring) * (1 + .085 / arch))
    for p, q in zip(curve, curve[1:]):
        ring = [(mid + s, y) for s, y in (p, grow(*p), grow(*q), q)]
        m.face('plaster_worn__a59b8b', [f.p(s, y, .075) for s, y in ring], f.out)


def window(m, f, s, y, w, h, paint, surround=None, sashes=2, deep=.16, o=0.0):
    """Frame, mullions and sill in an opening that the caller has cut `deep` metres into the wall."""
    a, b = s - w / 2, s + w / 2
    if not m.full:
        return
    inner = o - deep
    for s0, s1, y0, y1 in ((a, a + .07, y, y + h), (b - .07, b, y, y + h), (a, b, y, y + .07),
                           (a, b, y + h - .07, y + h)):
        f.block(m, paint, s0, s1, y0, y1, inner, inner + .07)
    for k in range(1, sashes):
        c = a + w * k / sashes
        f.block(m, paint, c - .045, c + .045, y + .05, y + h - .05, inner, inner + .06)
    f.block(m, shade(paint, .9) if not surround else surround, a - .06, b + .06, y - .06, y, o - .1, o + .07)
    if surround:
        low, high = y - .06, y + h + .16
        for s0, s1, y0, y1 in ((a - .16, a, low, high), (b, b + .16, low, high), (a, b, y + h, high)):
            f.block(m, surround, s0, s1, y0, y1, o - .02, o + .03)


def side(f, d):
    """Metres from the left end of a wall to the metres of its frame."""
    return d - f.length / 2


def curtain(m, f, s0, s1, y0, y1, o):
    """Leaves of a vine that hang from a trellis to the ground, seen from both sides, ragged at the ends."""
    many, size = (620, .13) if m.full else (60, .4)
    for k in range(many):
        up = 1 - chance(k, 1) ** 1.25
        reach = (s1 - s0) / 2 * (.72 + .28 * up + .08 * math.sin(11 * up))
        s = (s0 + s1) / 2 + reach * (2 * chance(k, 2) - 1)
        y, d, r = y0 + (y1 - y0) * up, o + .3 * (chance(k, 3) - .5), size * (.7 + .6 * chance(k, 4))
        tip, lean = .5 * r * (chance(k, 5) - .5), r * (chance(k, 6) - .5)
        ring = [f.p(s, y - r, d + lean), f.p(s + r * .75, y + tip, d), f.p(s, y + r, d - lean),
                f.p(s - r * .75, y - tip, d)]
        for sign in (1, -1):
            m.face(('plain__4f7030', 'plain__5d8033', 'plain__6d9438')[k % 3], ring, tuple(sign * v for v in f.out))
