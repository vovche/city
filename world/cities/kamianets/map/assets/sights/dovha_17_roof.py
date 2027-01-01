"""The mansard of Dovha street 17: a steep skirt of old tin sheets, a carved cornice round its head and a low roof of clay tiles.

Photograph a-dov-17/03 shows the front, 01 the southern slope with a dormer between louvres and a brick chimney; the corner of
the tiles was found from both: 1.9 m in from the southern wall, 2.15 m from the street, 11.2 m high. guess: the eastern slope;
the north ends in a rough fire wall (03).
"""
from dovha_17_parts import GLASS, TILE, WHITE, Wall, chance, leaf, shade, sheet, tiles
from sight_kit import DOWN, UP

RUST, ZINC = 'roof_tin__7b4034', 'roof_tin__87807d'
EAVES, HEAD, INSET, OVER = 8.33, 10.84, 2.4, .62


def mansard(m, f, deep):
    """`f` is the street front; the roof ends on the north at s = .12, behind the fire wall."""
    end = f.length
    low = [(.0, OVER), (end + OVER, OVER), (end + OVER, -deep - .45), (.0, -deep - .45)]
    top = [(.0, -INSET), (end - INSET + .2, -INSET), (end - INSET + .2, -deep + INSET), (.0, -deep + INSET)]
    p = lambda q, y: f.p(q[0], y, q[1])
    out = [(0, .5, 1), (1, .5, 0), (0, .5, -1)]
    for k, mat in enumerate((RUST, ZINC, RUST)):
        a, b, c, d = p(low[k], EAVES), p(low[k + 1], EAVES), p(top[k + 1], HEAD), p(top[k], HEAD)
        n = [f.f.d[i] * out[k][0] + f.f.n[i] * out[k][2] for i in (0, 1)]
        m.face(mat, [a, b, c, d], (n[0], .5, n[1]))
        seams(m, mat, a, b, c, d)
    m.lid(shade(WHITE, .8), [f.at(*q) for q in low], f.y + EAVES - .02, DOWN)
    crown(m, f, top)
    fire_wall(m, f, deep)
    dormer(m, f)
    chimney(m, f, 8.3, -5.6, 10.6, 12.55)


def seams(m, mat, a, b, c, d):
    """Standing joints of the sheets, a pale strip where the paint is gone, a darker sheet here and there."""
    if not m.full:
        return
    mix = lambda p, q, t: tuple(u + (v - u) * t for u, v in zip(p, q))
    lift = lambda p, h: (p[0], p[1] + h, p[2])
    n = round(sum((u - v) ** 2 for u, v in zip(a, b)) ** .5 / .95)
    for k in range(n + 1):
        t = k / n
        low, high = mix(a, b, t), mix(d, c, t)
        if k:                                                  # the first joint belongs to the slope before
            m.beam(shade(mat, .85), low, high, .035, .05)
        if k < n:
            r = (k + 1) / n
            q = .72 + .16 * chance(k, 3)
            quad = [mix(low, high, q), mix(mix(a, b, r), mix(d, c, r), q + .08 * (chance(k, 5) - .5)), mix(d, c, r), high]
            m.face('roof_tin__a59b94', [lift(v, .035) for v in quad], UP)
            if chance(k, 8) > .5:
                quad = [mix(low, high, .04), mix(mix(a, b, r), mix(d, c, r), .04), mix(mix(a, b, r), mix(d, c, r), .5),
                        mix(low, high, .5)]
                m.face(shade(mat, .84 if k % 2 else 1.14), [lift(v, .02) for v in quad], UP)


def crown(m, f, top):
    """The carved cornice and the tiled hip roof over it."""
    s1, o0, o1 = top[1][0], top[0][1], top[2][1]
    f.block(m, shade(WHITE, .84), 0, s1 + .04, HEAD - .05, HEAD + .26, o1 - .04, o0 + .04)
    f.block(m, WHITE, 0, s1 + .13, HEAD + .23, HEAD + .29, o1 - .13, o0 + .13)
    f.block(m, WHITE, 0, s1 + .07, HEAD - .08, HEAD + .03, o1 - .07, o0 + .07)
    if m.full:
        front = Wall(f.at(0, o0), f.at(s1, o0), f.y)
        side = Wall(f.at(s1, o0), f.at(s1, o1), f.y)
        carved_band(m, front)
        carved_band(m, side)
    y, r = HEAD + .34, .22
    ring = [f.p(s, y, o) for s, o in ((0, o0 + r), (s1 + r, o0 + r), (s1 + r, o1 - r), (0, o1 - r))]
    mid, rise = (o0 + o1) / 2, 1.35
    ridge = [f.p(0, y + rise, mid), f.p(s1 - 3.6, y + rise, mid)]
    tiles(m, ring[0], ring[1], ridge[1], ridge[0])
    tiles(m, ring[1], ring[2], ridge[1], ridge[1])
    tiles(m, ring[2], ring[3], ridge[0], ridge[1])
    if m.full:
        for a, b in ((ridge[0], ridge[1]), (ring[1], ridge[1]), (ring[2], ridge[1])):
            m.beam(shade(TILE, .9), a, b, .18, .14)


def carved_band(m, f):
    """Small brackets over the whole height of the cornice, a knot of leaves between each two (03)."""
    n = round(f.length / .33)
    for k in range(n):
        s, w = f.length * (k + .5) / n, f.length / n
        f.block(m, WHITE, s - .055, s + .055, HEAD + .1, HEAD + .24, .02, .12)
        f.block(m, WHITE, s - .04, s + .04, HEAD + .02, HEAD + .1, .02, .085)
        for sign in (-1, 1):
            leaf(m, f, WHITE, s + w / 2 + sign * .045, HEAD + .13, 90 - sign * 35, .2, .08, .045, .05)


def fire_wall(m, f, deep):
    """Rough grey masonry over the roof on the north side (a-dov-17/03, left edge)."""
    peak = HEAD + 1.85
    line = [(.3, 8.0), (.3, 8.6), (-INSET - .1, HEAD + .55), (-deep / 2, peak), (-deep + INSET + .1, HEAD + .55),
            (-deep - .2, 8.75), (-deep - .2, 8.0)]
    mat = 'plaster_worn__8f8b82'
    for (a, b), (c, d) in zip(line[1:-1], line[2:-1]):
        for s, sign in ((-.02, -1), (.26, 1)):
            m.face(mat, [f.p(s, 8.0, a), f.p(s, 8.0, c), f.p(s, d, c), f.p(s, b, a)], (f.f.d[0] * sign, 0, f.f.d[1] * sign))
        m.face(shade(mat, .85), [f.p(-.02, b, a), f.p(-.02, d, c), f.p(.26, d, c), f.p(.26, b, a)], UP)
    for o, y, sign in ((.3, 8.6, 1), (-deep - .2, 8.75, -1)):
        m.face(mat, [f.p(-.02, 8.0, o), f.p(.26, 8.0, o), f.p(.26, y, o), f.p(-.02, y, o)], (f.f.n[0] * sign, 0, f.f.n[1] * sign))
    m.face(mat, [f.p(-.02, 8.0, .3), f.p(.26, 8.0, .3), f.p(.26, 8.0, 0), f.p(-.02, 8.0, 0)], DOWN)


def dormer(m, f):
    """A small hipped dormer with louvres on both sides of its window, on the southern slope."""
    face, o0, o1, y0, y1, back = f.length - .35, -2.95, -4.55, 9.05, 10.05, f.length - 2.6
    wood = 'wood_planks__8a5a3c'
    ring = [f.at(back, o0), f.at(face, o0), f.at(face, o1), f.at(back, o1)]
    for a, b in zip(ring, ring[1:]):
        m.panel(shade(wood, .8), a, b, f.y + y0 - .3, f.y + y1)
    def quad(mat, a, b, c, d, out):
        s = face + out
        m.face(mat, [f.p(s, c, a), f.p(s, c, b), f.p(s, d, b), f.p(s, d, a)], (f.f.d[0], 0, f.f.d[1]))
    quad(GLASS, -3.4, -4.1, y0 + .1, y1 - .08, .03)
    if m.full:
        for a, b in ((-3.4, -3.46), (-4.04, -4.1), (-3.72, -3.78)):
            f.block(m, wood, face, face + .07, y0 + .1, y1 - .08, b, a)
        for a, b in ((-3.0, -3.36), (-4.14, -4.5)):
            for k in range(9):
                f.block(m, wood, face, face + .05, y0 + .1 + .092 * k, y0 + .16 + .092 * k, b, a)
        f.block(m, wood, face - .02, face + .09, y0 + .02, y0 + .1, o1, o0)
    mid, e = (o0 + o1) / 2, .3
    p = [f.p(face + e, y1, o0 + e), f.p(face + e, y1, o1 - e), f.p(back, y1, o1 - e), f.p(back, y1, o0 + e)]
    a, b = f.p(face - .75, y1 + .62, mid), f.p(back - .3, y1 + .62, mid)
    dark = 'roof_tin__4d4a49'
    for pts, out in (([p[0], p[1], a], f.f.d), ([p[1], p[2], b, a], (-f.f.n[0], -f.f.n[1])), ([p[3], p[0], a, b], f.f.n)):
        m.face(dark, pts, (out[0], 1, out[1]))
        m.face(shade(dark, .8), [(x, y - .04, z) for x, y, z in pts], DOWN)


def chimney(m, f, s, o, y0, y1, mat='brick_red__9a5a48', half=.42):
    f.block(m, mat, s - half, s + half, y0, y1, o - .3, o + .3)
    f.block(m, shade(mat, .85), s - half - .07, s + half + .07, y1 - .3, y1 - .14, o - .37, o + .37)
    f.block(m, 'plain__1b1918', s - half + .1, s + half - .1, y1 - .05, y1 + .01, o - .2, o + .2)
