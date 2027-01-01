"""Small things of the old cemetery: the white obelisk of sergeant Taroev, iron fences, blank stones.

Obelisk, photograph 04: white, chamfered corners, a flared foot, a wider band between two notches, a sheaf in low relief
with rays beside it, a gold star, three gold lines; its block carries a black plate half hidden by a wreath.
"""
import math

from cemetery_graves_green import lilies
from cemetery_graves_letters import plain, stroke
from memory_square_parts import drawn
from sight_kit import UP, leaves, sprout

WHITE, GREY, GOLD = 'plaster_worn__dfe4e2', 'plaster_worn__b4bcbc', 'plain__b98a2c'
PLATE, PALE = 'plain__17191b', 'plain__7d8487'
SHAFT = ((.285, 0), (.25, .025), (.22, .055), (.2, .09), (.185, .14), (.172, .25), (.147, .54), (.121, .78),
         (.106, .795), (.1, .822), (.107, .85), (.132, .862), (.131, .93), (.123, 1.045), (.11, 1.055), (.106, 1.075),
         (.118, 1.1), (.097, 1.34), (.09, 1.36))
RAYS = ((.03, .96, .1, 1.05), (.03, .955, .115, 1.0), (.03, .95, .118, .95), (.03, .945, .115, .905),
        (.03, .94, .1, .87))


def half_at(h):
    """Half the width of the shaft at a height."""
    for (r0, h0), (r1, h1) in zip(SHAFT, SHAFT[1:]):
        if h0 <= h <= h1:
            return r0 + (r1 - r0) * (h - h0) / (h1 - h0)
    return SHAFT[-1][0]


def octagon(f, r, y):
    """The outline of the shaft: a square with its corners cut."""
    c = min(.03, r * .25)
    ring = [(r, r - c), (r - c, r), (c - r, r), (-r, r - c), (-r, c - r), (c - r, -r), (r - c, -r), (r, c - r)]
    return [f.p(s, y, o) for s, o in ring]


def shaft(m, f, y):
    rows = SHAFT if m.full else [SHAFT[k] for k in (0, 3, 5, 7, 9, 11, 13, 15, 16, 17, 18)]
    loops = [octagon(f, r, y + h) for r, h in rows]
    x, z = f.at(0)
    for low, high, (r0, h0), (r1, h1) in zip(loops, loops[1:], rows, rows[1:]):
        for k in range(8):
            four = [low[k], low[k - 1], high[k - 1], high[k]]
            mx, mz = (sum(p[i] for p in four) / 4 - c for i, c in ((0, x), (2, z)))
            slope = (r0 - r1) / max(h1 - h0, 1e-4)
            m.face(WHITE, four, (mx, slope * math.hypot(mx, mz), mz))
    m.face(WHITE, loops[-1], UP)


def star(r):
    return [(r * (.4 if k % 2 else 1) * math.sin(k * math.pi / 5), r * (.4 if k % 2 else 1) * math.cos(k * math.pi / 5))
            for k in range(10)]


def relief(m, put, out):
    """The sheaf of leaves tied like a column, and the rays at its sides."""
    for s in (-.033, .033):
        stroke(m, GREY, put, out, [(s, .4), (s, 1.16)], .007)
    for k in range(7):
        h, lean = .42 + .11 * k, (-1) ** k
        stroke(m, GREY, put, out, [(-.03 * lean, h), (.03 * lean, h + .055)], .008)
        stroke(m, GREY, put, out, [(.004 * lean, h + .05), (.004, h + .1)], .006)
    for sign in (-1, 1):
        for s0, h0, s1, h1 in RAYS:
            stroke(m, GREY, put, out, [(sign * (s0 + .012), h0), (sign * s1 * .97, h1)], .008)
        for h in (.37, 1.19):                             # the buds at both ends
            stroke(m, GREY, put, out, [(0, h - .03), (sign * .035, h), (sign * .02, h + .03), (0, h + .01)], .007)


def wreath(m, f, s, o, y):
    """An arch of fir twigs before the plate."""
    for k in range(46):
        a = math.pi * (.02 + .96 * k / 45)
        x, t = s + .25 * math.cos(a), y + .32 * math.sin(a)
        for j in range(3):
            b = a + 2.1 * j + k
            tip = f.p(x + .06 * math.cos(b), t + .06 * math.sin(b), o + .02 * (j - 1))
            pts = [f.p(x - .012, t, o), f.p(x + .012, t + .008, o), tip]
            for sign in (1, -1):
                m.face(('plain__24402c', 'plain__2f5236')[(k + j) % 2], pts, tuple(v * sign for v in f.out))


def obelisk(m, f, y):
    """Mossy foot, block, plate and shaft on the ground y; f runs through the middle and looks at the reader."""
    f.block(m, 'plaster_worn__6f7460', -.4, .4, y - .8, y + .36, -.4, .4)
    y += .36
    f.block(m, 'plaster_worn__2a2b2c', -.33, .33, y - .8, y + .1, -.33, .33)
    f.block(m, WHITE, -.3, .3, y + .1, y + .54, -.3, .3)
    f.block(m, PLATE, -.29, .29, y + .125, y + .525, .302, .325)
    shaft(m, f, y + .54)
    m.solid(f.at(-.33), f.at(.33), .4, y - .9, y + 1.9)
    if not m.full:
        return
    put = lambda s, h: f.p(s, y + .54 + h, half_at(h) + .012)
    relief(m, put, f.out)
    f.shape(m, GOLD, [(s, y + .54 + 1.285 + t) for s, t in star(.03)], half_at(1.25) + .014)
    plain(m, GOLD, put, f.out, 'Сержант', -.128, .13, .275, .05, .007, gap=.75)
    plain(m, GOLD, put, f.out, 'ТАРОЕВ', -.142, .145, .15, .083, .011, gap=.42)
    plain(m, GOLD, put, f.out, 'Олег', -.165, -.07, .068, .05, .0065, gap=.4)
    plain(m, GOLD, put, f.out, 'Дмитриевич', -.06, .165, .068, .05, .0065, gap=.4)
    on = lambda s, h: f.p(s, y + .525 + h, .34)
    for word, s0, s1, h, high in (('Уроженец', -.225, -.045, -.1, .034), ('г.', -.02, .01, -.1, .034),
                                  ('Петрозаводска', .03, .235, -.1, .034), ('Погиб', -.24, -.13, -.225, .038),
                                  ('за', -.105, -.06, -.225, .038), ('Родину', -.035, .085, -.225, .038),
                                  ('1944', .135, .215, -.225, .038), ('г.', .235, .262, -.225, .038)):
        plain(m, PALE, on, f.out, word, s0, s1, h, high, .0048)
    for a, b in (((-.2, .175), (.2, .175)), ((-.2, -.2), (.2, -.2)), ((-.27, -.1), (-.27, .1)),
                 ((.27, -.1), (.27, .1))):
        stroke(m, PALE, lambda s, h: f.p(s, y + .325 + h, .34), f.out, [a, b], .003)
    for s, h in ((-1, 1), (1, 1), (-1, -1), (1, -1)):     # a scroll in every corner of the plate
        curl = [(.262 - .05 * t / 9 * (1 - .3 * math.cos(t)), .112 + .06 * t / 9 + .012 * math.sin(t))
                for t in range(10)]
        stroke(m, PALE, lambda u, v: f.p(u * s, y + .325 + v * h, .34), f.out, curl, .007)
    wreath(m, f, -.03, .42, y + .05)


def lily_box(m, f, y):
    """The white box before the obelisk, .9 by 2.5 m, its day lilies and four blue flowers of cloth."""
    for s0, s1, o0, o1 in ((-.45, .45, 2.42, 2.5), (-.45, .45, 0, .08), (-.45, -.37, .08, 2.42), (.37, .45, .08, 2.42)):
        f.block(m, WHITE, s0, s1, y - .6, y + .27, o0, o1)
    f.block(m, 'plaster_worn__4b4036', -.37, .37, y - .4, y + .2, .08, 2.42)
    m.solid(f.at(0, 0), f.at(0, 2.5), .45, y - .5, y + .3)
    if not m.full:
        for o in (.5, 1.1, 1.7):
            leaves(m, f.at(0, o), y + .12, .4, .36, 'plain__5a8238')
        return
    for s, o, size in ((-.2, .3, .8), (.2, .36, .85), (-.16, .75, .95), (.2, .85, 1), (-.2, 1.2, 1), (.18, 1.3, 1.05),
                       (0, 1.05, .85), (-.2, 1.65, .95), (.2, 1.75, .95), (-.22, 2.0, .75), (.22, 2.05, .8)):
        lilies(m, f, s, o, y + .2, size)
    for s, o, h in ((-.13, 2.1, .27), (-.01, 2.13, .24), (.1, 2.08, .3), (.07, 2.04, .41)):
        x, z = f.at(s, o)
        m.beam('plain__4c7630', (x, y + .2, z), (x, y + .2 + h, z), .008)
        for big, lift, mat in ((.088, .02, 'plain__5f63c8'), (.045, .03, 'plain__d5c3d6')):
            ring = [(s + r * big * math.sin(k * math.pi / 6 + s), y + .2 + h + r * big * math.cos(k * math.pi / 6 + s))
                    for k in range(12) for r in ((1, .42)[k % 2],)]
            f.shape(m, mat, ring, o + lift, .012)


def rail(m, mat, grade, a, b, style, high=.95):
    """An iron fence from a to b on the ground: 'black' with crossed rods, 'scroll' with upright rods and rings."""
    long = math.dist(a, b)
    at = lambda t: tuple(a[k] + (b[k] - a[k]) * t / long for k in (0, 1))
    p = lambda t, h: (at(t)[0], drawn(grade, *at(t)) + h, at(t)[1])
    bays = max(1, round(long / 1.5))
    for k in range(bays + 1):
        t = long * k / bays
        m.beam(mat, p(t, -.4), p(t, high + .06), .05)
        if m.full:
            m.beam(mat, p(t, high + .06), p(t, high + .13), .075)
    for k in range(bays):
        t0, t1 = long * k / bays, long * (k + 1) / bays
        for h in (.16, high - .22, high - .02) if style == 'scroll' else (.25, high - .05):
            m.beam(mat, p(t0, h), p(t1, h), .028)
        if not m.full:
            continue
        if style == 'black':
            m.beam(mat, p(t0, .25), p((t0 + t1) / 2, high - .05), .018)
            m.beam(mat, p((t0 + t1) / 2, high - .05), p(t1, .25), .018)
            continue
        rods = round((t1 - t0) / .14)
        for j in range(1, rods):
            t = t0 + (t1 - t0) * j / rods
            m.beam(mat, p(t, .1), p(t, high + .05), .012)
            if j % 2:
                ring = [(t + .055 * math.cos(q * 1.0472), .55 + .1 * math.sin(q * 1.0472)) for q in range(7)]
                for u, v in zip(ring, ring[1:]):
                    m.beam(mat, p(*u), p(*v), .01)
    m.solid(a, b, .1, min(grade(*a), grade(*b)) - .4, max(grade(*a), grade(*b)) + high)


def enclosure(m, mat, grade, x0, x1, z0, z1, style, high=.95):
    """Four sides of iron round a private grave."""
    ring = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        rail(m, mat, grade, a, b, style, high)


def blank(m, f, grade, mat, outline, thick, mound=True):
    """A private stone without any writing, and the low kerb of its grave before it."""
    y = grade(*f.c)
    f.block(m, 'plaster_worn__8c8a84', -.5, .5, y - .6, y + .14, -.16, .16)
    f.shape(m, mat, [(s, y + .14 + h) for s, h in outline], thick / 2, thick)
    wide = max(abs(s) for s, _ in outline)
    m.solid(f.at(-wide), f.at(wide), .2, y - .4, y + 1.2)
    if mound and m.full:
        y = max(y, *(grade(*f.at(s, o)) for s in (-.5, .5) for o in (1, 1.9)))
        for s0, s1, o0, o1 in ((-.5, -.4, .18, 1.9), (.4, .5, .18, 1.9), (-.4, .4, 1.8, 1.9)):
            f.block(m, 'plaster_worn__9a9890', s0, s1, y - .6, y + .1, o0, o1)

