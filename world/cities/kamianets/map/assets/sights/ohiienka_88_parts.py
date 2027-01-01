"""Parts of the house at Ohiienka street 88: raised blocks of plaster, windows, the door, corrugated slate, chimneys."""
import math

from ohiienka_49_kit import Segment
from sight_kit import lathe
from town_kit import Hole

CREAM, HIGH = 'plaster_worn__d6cab0', 'plaster_worn__cfbf9f'
BLOCK, JOINT, TRIM = 'plaster_worn__d2c6aa', 'plaster_worn__a3967c', 'plaster_worn__d9cfb8'
PLINTH, CUT, CUT_PALE = 'stone_plinth__948e7d', 'stone_plinth__c3bda8', 'stone_plinth__cfcab9'
RUBBLE, BRICK = 'limestone_slab__aca693', 'brick_old__a4674c'
BOARD, SOFFIT = 'wood_planks__4a4034', 'wood_planks__5d5142'
GLASS, PVC = 'glass__2a3034', 'plain__e9eaea'
BROWN, DOOR, DOOR_DARK = 'plain__b06a4c', 'plain__a05a45', 'plain__7c4434'
SHEET, WHITE = 'roof_tin__5d4a3c', 'plain__e9eaea'
FRAME = {'plastic': PVC, 'wood': BROWN, 'old': 'plain__5c3434', 'round': 'plain__6e4534', 'cellar': 'plain__6b5f50'}


def slab(m, f, mat, outline, o0, o1):
    """A convex figure [(s, y), ...] raised from o0 to o1, without its hidden back."""
    m.face(mat, [f.p(s, y, o1) for s, y in outline], f.out)
    if not m.full:
        return
    c = [sum(p[k] for p in outline) / len(outline) for k in (0, 1)]
    for p, q in zip(outline, outline[1:] + outline[:1]):
        side = (q[1] - p[1], p[0] - q[0])
        if side[0] * ((p[0] + q[0]) / 2 - c[0]) + side[1] * ((p[1] + q[1]) / 2 - c[1]) < 0:
            side = (-side[0], -side[1])
        m.face(mat, [f.p(*p, o0), f.p(*q, o0), f.p(*q, o1), f.p(*p, o1)], (f.d[0] * side[0], side[1], f.d[1] * side[0]))


def plate(m, f, mat, s0, s1, y0, y1, o0, o1):
    slab(m, f, mat, [(s0, y0), (s1, y0), (s1, y1), (s0, y1)], o0, o1)


def courses(m, f, s0, s1, top, grade):
    """The plinth: nine or more low courses of pale cut stone, half a metre long."""
    high, long = .145, .52
    for row in range(16 if m.full else 0):
        y1 = top - row * high - .012
        s = s0 - (row % 2) * long / 2
        while s < s1 - .03:
            a, b = max(s, s0) + .008, min(s + long, s1) - .008
            if b - a > .04 and y1 > min(grade(*f.at(a)), grade(*f.at(b))) - .1:
                seed = (row * 31 + round(s * 17) * 7 + round(f.length)) % 41
                mat = BRICK if seed == 4 else CUT_PALE if seed % 3 == 0 else CUT
                plate(m, f, mat, a, b, y1 - high + .016, y1, 0, .03)
            s += long


def quoin(m, f, s0, s1, y0, y1, count):
    """A corner of plaster blocks, whole and halved in turn."""
    plate(m, f, JOINT if m.full else BLOCK, s0, s1, y0, y1, 0, .02)
    step = (y1 - y0) / count
    for k in range(count if m.full else 0):
        cuts = [s0, (s0 + s1) / 2, s1] if k % 2 else [s0, s1]
        for a, b in zip(cuts, cuts[1:]):
            plate(m, f, BLOCK, a + .008, b - .008, y0 + k * step + .012, y0 + (k + 1) * step - .012, .02, .05)


def jambs(m, f, s, y, half, high):
    """Small raised blocks on both sides of a window."""
    count = round(high / .135)
    for side in (-1, 1):
        a, b = sorted((s + side * (half + .02), s + side * (half + .2)))
        plate(m, f, JOINT, a, b, y, y + high, 0, .02)
        for k in range(count):
            low = y + high * k / count
            plate(m, f, BLOCK, a + .004, b - .004, low + .008, low + high / count - .008, .02, .045)


def flat_arch(m, f, s, y, wide, high, sill='metal_painted__8a8378'):
    """Blocks round a straight window: jambs, a fan of wedges with a keystone, a thin sill."""
    if not m.full:
        return
    half, top = wide / 2, y + high
    jambs(m, f, s, y, half, high)
    n, out, lean = 9, half + .2, .1
    for k in range(n):
        u, v = (-1 + 2 * k / n) + .02, (-1 + 2 * (k + 1) / n) - .02
        rise = .31 if k == n // 2 else .2
        wider = out + lean * rise / .2
        slab(m, f, BLOCK, [(s + u * out, top + .02), (s + v * out, top + .02), (s + v * wider, top + rise),
                           (s + u * wider, top + rise)], 0, .05 if rise > .2 else .035)
    plate(m, f, TRIM, s - half - .2, s + half + .2, y - .13, y - .07, 0, .07)
    plate(m, f, sill, s - half, s + half, y - .05, y - .005, 0, .07)


def arched(m, f, s, y, wide, high, arch):
    """Blocks round a round-headed window."""
    if not m.full:
        return
    half, spring = wide / 2, y + high - arch
    jambs(m, f, s, y, half, high - arch)
    n = 9
    for k in range(n):
        a, b = math.pi * (k + .05) / n, math.pi * (k + .95) / n
        ray = lambda t, r: (s + r * math.cos(t), spring + r * math.sin(t))
        slab(m, f, BLOCK, [ray(a, half + .02), ray(a, half + .2), ray(b, half + .2), ray(b, half + .02)], 0, .045)


def cornice(m, f, s0, s1, y0, y1, left=0, right=0):
    """Two thin strings, a bare frieze, a moulding under the eave. `left`, `right`: 1 where it turns a corner."""
    plate(m, f, TRIM, s0 - .1 * left, s1 + .1 * right, y1 - .17, y1, 0, .1)
    if m.full:
        for a, b, o in ((y0, y0 + .05, .05), (y0 + .06, y0 + .1, .08), (y1 - .21, y1 - .17, .05)):
            plate(m, f, TRIM, s0 - o * left, s1 + o * right, a, b, 0, o)


class Round(Hole):
    """A round head that stays round from afar."""

    def top(self, grow=0.0, steps=6):
        return super().top(grow, max(steps, 6))


def window(m, f, s, y, wide, high, kind, arch=0.0):
    """The hole with its frame set 0.16 m deep."""
    hole = (Round if kind == 'round' else Segment if arch else Hole)(s, y, wide, high, arch, GLASS, .2)
    if not m.full:
        return hole
    mat, half, top = FRAME[kind], wide / 2, y + high
    spring, bar, o = top - arch, .065, (-.19, -.1)
    post = lambda c, w, y0, y1, out=0: plate(m, f, mat, c - w / 2, c + w / 2, y0, y1, o[0], o[1] + out)
    for side in (-1, 1):
        post(s + side * (half - bar / 2), bar, y, spring)
    post(s, wide, y, y + bar)
    curve = hole.top() if arch else [(s + half, top), (s - half, top)]
    for p, q in zip(curve, curve[1:]):
        centre = (s, spring if kind == 'round' else y)
        pull = lambda c: [c[k] + (centre[k] - c[k]) * bar / math.dist(c, centre) for k in (0, 1)]
        slab(m, f, mat, [p, q, pull(q), pull(p)] if arch else [p, q, (q[0], top - bar), (p[0], top - bar)], *o)
    if kind == 'cellar':
        post(s, .05, y, top)
    elif kind == 'plastic':
        post(s, wide, y + high * .64, y + high * .64 + .09, .01)
        for lo, hi in ((y + bar, y + high * .64), (y + high * .64 + .09, top - bar)):
            for side in (-1, 1):
                post(s + side * (half - bar - .02), .04, lo, hi, -.015)
    else:
        cross = spring - .07 if kind == 'round' else y + high * .655
        post(s, wide, cross - .035, cross + .035, .02)
        post(s, .07, y, top - .02 if kind == 'round' else cross, .01)
        for part in (.21, .8):                       # a low pane, a tall one, a low one
            post(s, wide, y + (cross - y) * part - .015, y + (cross - y) * part + .015, -.02)
    return hole


def door(m, f, y):
    """Two panelled leaves under a light in two parts between turned posts; boxed jambs stand out of the rubble."""
    wide, high, arch = 1.2, 2.78, .12
    hole = Segment(0, y, wide, high, arch, DOOR, .3)
    if not m.full:
        return hole
    half, cross = wide / 2, y + 2.08
    for side in (-1, 1):
        a, b = sorted((side * (half - .01), side * (half + .15)))
        plate(m, f, BROWN, a, b, y, y + high, 0, .14)
        plate(m, f, DOOR, a + .04, b - .04, y + .1, y + high - .06, .14, .16)
        leaf(m, f, side, y + .02, cross - .03, half)
    plate(m, f, BROWN, -half, half, cross - .03, cross + .07, -.29, -.17)
    plate(m, f, BROWN, -half, half, cross + .07, cross + .1, -.29, -.14)
    for side in (-1, 1):
        a, b = sorted((side * .07, side * (half - .1)))
        outline = [(a, cross + .14), (b, cross + .14), (b, y + high - (.2 if side > 0 else .15)),
                   (a, y + high - (.15 if side > 0 else .2))]
        slab(m, f, GLASS, outline, -.29, -.265)
        for p, q in zip(outline, outline[1:] + outline[:1]):
            m.beam(BROWN, f.p(*p, -.255), f.p(*q, -.255), .035)
    turned = [(.04, 0), (.04, .07), (.022, .1), (.042, .17), (.03, .24), (.024, .27), (.036, .3), (.026, .44),
              (.04, .47), (.04, .5)]
    for s in (-half + .05, 0, half - .05):
        plate(m, f, DOOR, s - .05, s + .05, cross + .1, y + high - .12, -.29, -.25)
        lathe(m, BROWN, f.at(s, -.21), cross + .1, turned, 8)
    curve = [(half, y + high - arch - .05)] + [(a, b - .05) for a, b in hole.top()] + [(-half, y + high - arch - .05)]
    for p, q in zip(curve[1:-1], curve[2:-1]):
        m.beam(BROWN, f.p(*p, -.2), f.p(*q, -.2), .1, .08)
    return hole


def leaf(m, f, side, y0, y1, half):
    """One leaf: a tall panel of three boards, two short ones, a plain board below."""
    a, b = sorted((side * .012, side * (half - .02)))
    plate(m, f, DOOR, a, b, y0, y1, -.28, -.25)
    for lo, hi in ((y0 + .47, y0 + .68), (y0 + .76, y0 + 1.0), (y0 + 1.06, y1 - .08)):
        for p0, p1, q0, q1 in ((a + .05, b - .05, lo, lo + .03), (a + .05, b - .05, hi - .03, hi),
                               (a + .05, a + .08, lo + .03, hi - .03), (b - .08, b - .05, lo + .03, hi - .03)):
            plate(m, f, DOOR_DARK, p0, p1, q0, q1, -.25, -.23)
    for c in (a + (b - a) * .37, a + (b - a) * .63):
        plate(m, f, DOOR_DARK, c - .008, c + .008, y0 + 1.09, y1 - .11, -.25, -.24)
    plate(m, f, DOOR, a + .02, b - .02, y0 + .02, y0 + .44, -.25, -.235)
    if side > 0:
        plate(m, f, DOOR_DARK, -.02, .05, y0, y1, -.25, -.22)
        plate(m, f, 'metal_painted__3a3634', .07, .1, y0 + .98, y0 + 1.12, -.25, -.19)


def chimney(m, c, along, y0, y1, look):
    """A square stack: bare brick on a wider foot, cement render, flaking render under a thin slab."""
    mat = {'brick': 'brick_old__84503b', 'grey': 'plaster_old__b3b1a8', 'old': 'plaster_old__a39b8c'}[look]
    half = .195 if look == 'brick' else .18
    m.box(mat, c, along, half, half, y0, y1)
    if not m.full:
        return
    if look == 'brick':
        m.box(mat, c, along, half + .03, half + .03, y0, y1 - .95)
        m.box(mat, c, along, half + .015, half + .015, y1 - .22, y1 - .04, bottom=True)
    else:
        m.box(mat, c, along, half + .015, half + .015, y1 - .09, y1 - .03, bottom=True)
    m.box('plain__1d1a18', c, along, half * .6, half * .6, y1, y1 + .02)
