"""The yard side of Dovha street 19: a glazed wooden gallery on a stone foot, a gabled porch, curved stairs, hatches and vines.

Photograph a-dov-19/02 (2016), its camera fitted to the mapped length of 18.44 m. `f` runs from the southern wing to the northern
corner; zero is the floor. Panes: a grid of narrow bars, green in the south and on the porch, teal in the two
bays beside it, light blue in the last three.
"""
import math

from dovha_17_parts import IRON, Wall, chance, disc, leaf, planks, scroll, shade, sheet, strip
from dovha_19_foot import DEEP, foot, plants, undercroft
from sight_kit import DOWN, UP

GREEN, TEAL, BLUE, GLASS = 'wood_planks__2c7a6a', 'wood_planks__2f9a92', 'wood_planks__7cc4d6', 'glass__4a565a'
RED, STEP = 'wood_planks__a9564b', 'stone_plinth__a9a69b'
POSTS = ((0, 2.05, 3.98, 5.9), (8.4, 10.92, 12.87), (12.87, 14.88, 16.79, 18.44))
DOOR = (6.64, 7.94)
SILL, HEAD = .89, 2.5


def gallery(m, f, grade):
    for posts, mat in zip(POSTS, (GREEN, TEAL, BLUE)):
        glazing(m, f, posts, mat)
    undercroft(m, f)
    foot(m, f)
    porch(m, f)
    stairs(m, f, grade)
    m.solid(f.at(-.1, -.2), f.at(DOOR[0], -.2), .2, f.y - .1, f.y + 3)
    m.solid(f.at(DOOR[0], -.3), f.at(DOOR[1], -.3), .1, f.y - 1, f.y + 3)
    m.solid(f.at(DOOR[1], -.2), f.at(f.length, -.2), .2, f.y - 3, f.y + 3)
    if m.full:
        plants(m, f, grade)


def glazing(m, f, posts, mat):
    """Boards up to the sill, then panes between posts under the eaves."""
    s0, s1 = posts[0], posts[-1]
    planks(m, f, mat, s0, s1, 0, SILL, 0, .11, .06)
    f.block(m, shade(mat, .85), s0, s1, -.12, 0, -DEEP, .05)
    f.block(m, shade(mat, 1.1), s0, s1, SILL, SILL + .07, -.12, .06)
    f.block(m, mat, s0, s1, HEAD, HEAD + .35, -.12, -.03)
    m.panel(GLASS, f.at(s0, -.07), f.at(s1, -.07), f.y + SILL, f.y + HEAD)
    for s in posts[mat == BLUE:]:                               # the first blue bay begins at the last teal post
        c = min(max(s, s0 + .06), s1 - .06)
        f.block(m, shade(mat, 1.05), c - .06, c + .06, SILL + .07, HEAD, -.1, .03)
    if not m.full:
        return
    for a, b in zip(posts, posts[1:]):
        n = round((b - a) / .32)
        for k in range(1, n):
            s = a + (b - a) * k / n
            f.block(m, mat, s - .012, s + .012, SILL + .07, HEAD, -.065, -.03)
        for k in range(1, 5):
            y = SILL + .07 + (HEAD - SILL - .07) * k / 5
            f.block(m, mat, a + .06, b - .06, y - .012, y + .012, -.066, -.034)
        for k in range(1 if chance(a, 2) > .4 else 0):   # paper and boards behind some panes
            s = a + .1 + (b - a - .7) * chance(k, a)
            tone = ('plain__c9c6bd', 'wood_planks__a08a6a')[round(a) % 2]
            f.block(m, tone, s, s + .45, SILL + .1, SILL + .35 + .8 * chance(k, b), -.069, -.045)


def arc(s, y, r, a0, a1, n):
    return [(s + r * math.cos(a0 + (a1 - a0) * k / n), y + r * math.sin(a0 + (a1 - a0) * k / n)) for k in range(n + 1)]


def porch(m, f):
    """Glazing like a peacock's tail round a red door, an arched valance, a steep gable with tin slopes."""
    a, b, mid = 5.98, 8.36, 7.27
    m.panel(GLASS, f.at(a, .02), f.at(b, .02), f.y, f.y + 3.35)
    f.block(m, GREEN, a, b, -.12, .02, -1.2, .1)
    planks(m, f, GREEN, a, DOOR[0], 0, .8, .06, .11, .05)
    planks(m, f, GREEN, DOOR[1], b, 0, .8, .06, .11, .05)
    for s in (a, b):
        f.block(m, GREEN, s - .08, s + .08, -.1, 3.3, -.05, .14)
    for s0, s1 in ((DOOR[0] - .09, DOOR[0]), (DOOR[1], DOOR[1] + .09)):
        f.block(m, GREEN, s0, s1, 0, 1.9, 0, .1)
    n = 12 if m.full else 6
    half = (DOOR[1] - DOOR[0]) / 2
    f.shape(m, RED, arc(mid + .02, 1.88, half, 0, math.pi, n), .05, 0)
    f.shape(m, 'glass__c6bd9c', arc(mid + .02, 1.95, half - .12, 0, math.pi, n), .06, 0)
    door(m, f, mid + .02)
    if m.full:
        fan(m, f, mid + .02, half)
    gable(m, f, mid)


def fan(m, f, s, half):
    for r in (half + .04, half + .42, half + .82):
        pts = [p for p in arc(s, 1.88, r, 0, math.pi, 16) if 5.98 < p[0] < 8.36]
        for (p, y), (q, z) in zip(pts, pts[1:]):
            m.beam(GREEN, f.p(p, y, .05), f.p(q, z, .05), .035)
    for k in range(9):
        a = math.pi * k / 8
        c, d = math.cos(a), math.sin(a)
        far = min(1.75, 1.1 / max(abs(c), .01), 1.42 / max(d, .01))
        m.beam(GREEN, f.p(s + c * half, 1.88 + d * half, .05), f.p(s + c * far, 1.88 + d * far, .05), .03)
    for k in range(1, 4):
        a = math.pi * k / 4
        m.beam(RED, f.p(s, 1.9, .07), f.p(s + .56 * math.cos(a), 1.9 + .56 * math.sin(a), .07), .045)
    for s0, s1 in ((5.98, DOOR[0]), (DOOR[1], 8.36)):
        for y in (1.05, 1.3, 1.55, 1.8):
            f.block(m, GREEN, s0, s1, y - .012, y + .012, .02, .05)
        f.block(m, GREEN, (s0 + s1) / 2 - .012, (s0 + s1) / 2 + .012, .8, 1.9, .02, .05)


def door(m, f, s):
    """Two red leaves with carved panels."""
    f.block(m, RED, DOOR[0], DOOR[1], -.02, 1.88, .02, .09)
    if not m.full:
        return
    f.block(m, shade(RED, .8), s - .02, s + .02, 0, 1.84, .09, .12)
    for k in (-1, 1):
        a, b = sorted((s + k * .1, s + k * .56))
        for y0, y1 in ((.08, .62), (.74, 1.02), (1.14, 1.74)):
            f.block(m, shade(RED, .82), a, b, y0, y1, .08, .112)
            f.block(m, shade(RED, 1.1), a + .06, b - .06, y0 + .06, y1 - .06, .1, .135)
        for y, r in ((.88, .12), (1.5, .16), (.35, .16)):
            for q in range(4):
                leaf(m, f, RED, (a + b) / 2, y, 45 * q, r * 1.7, r * .45, .137, .02)
    disc(m, f, 'metal_painted__c2b280', s + .07, 1.0, .03, .15, .06, 6)


def gable(m, f, mid):
    """The gable stands forward on brackets over a curved valance; its ridge runs back into the slates."""
    out, apex, low, half, back = .95, 4.95, 3.0, 1.95, -4.6
    tin = 'roof_tin__9fb0bd'
    for k in (-1, 1):
        a, b = (mid, apex), (mid + k * half, low)
        pts = [f.p(*a, out + .12), f.p(*b, out + .12), f.p(b[0], b[1], -1.4), f.p(*a, back)]
        sheet(m, tin if k > 0 else 'roof_slate__7b797a', pts, .05)
        for q in (0, .16) if m.full else (0,):
            foot_s, foot_y = mid + k * half * (1 - q * .1), low + q * .3
            pair = [(mid, apex - q - .02), (foot_s, foot_y - .02), (foot_s, foot_y - .18), (mid, apex - q - .22)]
            f.shape(m, shade(GREEN, .75 if q else .9), pair, out + .1 - q * .3, .06)
        f.block(m, GREEN, mid + k * 1.12 - .06, mid + k * 1.12 + .06, 2.75, 3.3, 0, out)
        m.beam(GREEN, f.p(mid + k * 1.12, 2.35, .08), f.p(mid + k * 1.12, 2.95, .7), .09)
        if m.full:
            for j in range(9):
                t = (j + .5) / 9
                f.block(m, GREEN, mid + k * half * t * .93 - .04, mid + k * half * t * .93 + .04, apex - 1.95 * t - .42,
                        apex - 1.95 * t - .2, out - .02, out + .02)
    n = 10 if m.full else 4
    top = arc(mid, 3.0, 1.35, 0, math.pi, n)
    top = [(s, 3.0 + (y - 3.0) * .5) for s, y in top]
    f.shape(m, shade(GREEN, .7), [(mid - 1.62, 3.0), *reversed(top), (mid + 1.62, 3.0), (mid, 4.68)], out - .06, .04)
    for (p, y), (q, z) in zip(top, top[1:]):                    # the curved ceiling under the gable
        for way, h in ((DOWN, 0), (UP, .05)):
            ring = [f.p(p, y + h, out - .08), f.p(q, z + h, out - .08), f.p(q, z + h, 0), f.p(p, y + h, 0)]
            m.face(shade(GREEN, .8), ring, way)
        if m.full:
            m.beam(GREEN, f.p(p, y, out), f.p(q, z, out), .09, .11)
    f.shape(m, shade(GREEN, .7), [(mid - 1.5, 3.3), (mid + 1.5, 3.3), (mid, 4.8)], .01)
    f.block(m, 'wood_planks__6b3f2c', mid - .55, mid + .55, 3.85, 4.12, out - .05, out + .02)
    if m.full:                                                  # broken boards of the gable window
        f.block(m, 'wood_planks__7d4a33', mid - .42, mid + .42, 4.02, 4.1, out - .02, out + .05)
        f.block(m, 'plain__8f8c88', mid - .08, mid + .1, 4.12, 4.4, out - .05, out + .03)
        f.block(m, 'wood_planks__6b3f2c', mid - .3, mid - .16, 4.0, 4.38, out - .02, out + .04)


def way(t):
    """Middle line of the stairs: straight out of the door, then bending to the north; (s, o) and the direction."""
    s, o, a = 7.27, .75, .3
    steps = 40
    for _ in range(round(t * steps)):
        s, o, a = s + math.sin(a) * 3.3 / steps, o + math.cos(a) * 3.3 / steps, a + 1.25 / steps
    return (s, o), (math.sin(a), math.cos(a))


def rib(t, side, wide):
    (s, o), (u, v) = way(t)
    return s + v * side * wide, o - u * side * wide


def stairs(m, f, grade):
    """Eleven steps of concrete between curved cheeks with forged rails."""
    top, count = -.12, 11 if m.full else 4
    x, z = f.at(*way(1)[0])
    low = grade(x, z) - f.y + .02
    f.block(m, STEP, 6.1, 8.44, -3.4, top, 0, .8)
    wide = lambda t: 1.12 - .15 * t
    for k in range(count):
        t0, t1 = k / count, (k + 1) / count
        y = top + (low - top) * (k + 1) / (count + 1)
        ring = [rib(t0, -1, wide(t0)), rib(t0, 1, wide(t0)), rib(t1, 1, wide(t1)), rib(t1, -1, wide(t1))]
        pts = [f.at(*q) for q in ring]
        m.lid(STEP, pts, f.y + y, UP)
        prev = y + (top - low) / (count + 1)
        for (p, q), h in (((ring[0], ring[1]), prev), ((ring[3], ring[2]), y)):
            u = way(t0)[1]
            n = (f.f.d[0] * u[0] + f.f.n[0] * u[1], 0, f.f.d[1] * u[0] + f.f.n[1] * u[1])
            m.face(shade(STEP, .85), [f.p(p[0], -3.6, p[1]), f.p(q[0], -3.6, q[1]), f.p(q[0], h, q[1]), f.p(p[0], h, p[1])], n)
    for side in (-1, 1):
        cheek(m, f, side, wide, top, low, count)
    steps = [(*f.at(*way(q / 4)[0]), f.y + top + (low - top) * q / 4) for q in range(5)]
    m.deck(1.0, (*f.at(7.27, .05), f.y + top), *steps)


def cheek(m, f, side, wide, top, low, count):
    n = 10 if m.full else 4
    line = lambda t: top + (low - top) * t + .1
    pts = [(rib(t, side, wide(t)), rib(t, side, wide(t) + .16), line(t)) for t in (k / n for k in range(n + 1))]
    if side < 0:
        pts = [((6.15, .02), (5.99, .02), top + .1), *pts]
    else:
        pts = [((8.39, .02), (8.5, .02), top + .1), *pts]
    mat = 'plaster_worn__a8a69c'
    at = lambda q, y: f.p(q[0], y, q[1])
    for (a, b, y), (c, d, z) in zip(pts, pts[1:]):
        out = [p - q for p, q in zip(f.at(*b), f.at(*a))]
        m.face(mat, [at(a, y), at(b, y), at(d, z), at(c, z)], UP)
        m.face(mat, [at(b, -3.6), at(d, -3.6), at(d, z), at(b, y)], (out[0], 0, out[1]))
        m.face(mat, [at(a, -3.6), at(c, -3.6), at(c, z), at(a, y)], (-out[0], 0, -out[1]))
        rail(m, f, tuple((p + q) / 2 for p, q in zip(a, b)), y, tuple((p + q) / 2 for p, q in zip(c, d)), z)
        m.solid(f.at(*b), f.at(*d), .08, f.y + min(y, z) - 2, f.y + max(y, z) + .9)
    a, b, y = pts[-1]
    u = way(1)[1]
    m.face(mat, [at(a, -3.6), at(b, -3.6), at(b, y), at(a, y)],
           (f.f.d[0] * u[0] + f.f.n[0] * u[1], 0, f.f.d[1] * u[0] + f.f.n[1] * u[1]))


def rail(m, f, a, y, c, z):
    """A stretch of the forged rail: a wooden hand rail, bars and scrolls between them."""
    at = lambda t, h: f.p(a[0] + (c[0] - a[0]) * t, y + (z - y) * t + h, a[1] + (c[1] - a[1]) * t)
    long = math.dist(a, c)
    if long < .05:
        return
    m.beam('wood_planks__6d4c35', at(0, .92), at(1, .92), .05, .045)
    if not m.full:
        m.beam(IRON, at(0, .12), at(1, .12), .03)
        m.beam(IRON, at(.5, 0), at(.5, .9), .03)
        return
    for h in (.1, .78):
        m.beam(IRON, at(0, h), at(1, h), .018)
    n = max(1, round(long / .2))
    g = Wall(f.at(*a), f.at(*c), f.y)
    for k in range(n):
        t = (k + .5) / n
        m.beam(IRON, at(k / n, 0), at(k / n, .9), .014)
        s, base = long * t, y + (z - y) * t
        scroll(m, g, s, base + .6, .07, 1, -1.57, 0, .014, 5, 7)
        scroll(m, g, s, base + .28, .07, -1, 1.57, 0, .014, 5, 7)
        strip(m, g, [(s - .05, base + .3), (s + .05, base + .58)], .014, 0)
