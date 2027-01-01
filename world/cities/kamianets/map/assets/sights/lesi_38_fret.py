"""The fretted boards of the veranda at Lesi Ukrainky 38, drawn after photographs a-lesi-38/03 (2014) and 00 (2020).

A panel is two figures of eight side by side, each of two C-scrolls. The jagged opening between them and the crescents
within the scrolls are cut through; the thin saw cuts (dashes round the scrolls, three-leaved flowers, horns, drops) are
dark lines on the outer face. Wide panels have a double S-spiral at each end, the slim ones between paired posts one.
"""
import math

from castle_kit import area2, triangulate
from sight_kit import shade

FRET, DARK = 'wood_planks__6f5738', 'plain__2a1f15'
INNER = shade(FRET, .62)                                    # the unlit side towards the veranda
FACE, THICK, LINE = -.05, .03, -.044                        # metres out from the wall line: board, its thickness, saw cuts
HALF, HIGH = .43, .35                                       # half a panel of eights as measured
RING, AT = (.168, .137), (.22, .152)                        # radii and middle of a scroll
GAP = [(0, .305), (.02, .302), (.03, .28), (.017, .258), (.036, .238), (.034, .2), (.043, AT[1]), (.05, .11), (.068, .06),
       (.095, .022), (.112, 0)]                             # right-hand edge of the opening in the middle, from the top down
TIP, BULGE = (AT[0] + .02, .086), .042


def crescent():
    """Upper halves of the two edges of a crescent, from its waist to its tip: the outer one, the inner one."""
    outer = [(AT[0] - .1 * math.cos(a), AT[1] + TIP[1] * math.sin(a)) for a in (0, .45, .9, 1.35)] + [(TIP[0], AT[1] + TIP[1])]
    inner = [(TIP[0] - BULGE * math.cos(a), AT[1] + TIP[1] * math.sin(a)) for a in (0, .5, 1.05)] + [(TIP[0], AT[1] + TIP[1])]
    return outer, inner


def eights(m, f, c, h, half, high):
    """The two figures of eight round (c, h), a panel of twice `half` by twice `high`."""
    wide, tall = half / HALF, high / HIGH
    outer, inner = crescent()
    flip = lambda line: [(u, 2 * AT[1] - v) for u, v in line]
    upper = [(0, HIGH), (HALF, HIGH), (HALF, AT[1]), *inner, *reversed(outer[:-1]), *reversed(GAP[:7])]
    lower = [(HALF, AT[1]), (HALF, 0), *reversed(GAP[6:]), *flip(outer), *reversed(flip(inner[:-1]))]
    hole = outer + inner[-2::-1] + flip(inner)[1:] + flip(outer)[-2:0:-1]
    for k in (-1, 1):
        for q in (-1, 1):
            put = lambda line: [(c + k * u * wide, h + q * v * tall) for u, v in line]
            for part in (upper, lower):
                board(m, f, put(part))
            rim(m, f, put(hole), True)
            scroll_cuts(m, f, lambda u, v: (c + k * u * wide, h + q * v * tall))
        for u, long in ((.155, .05), (.2, .022), (.252, .055)):
            blade(m, f, (c + k * (u - long / 2) * wide, h), (c + k * (u + long / 2) * wide, h), .03)
    whole = [(k * u, q * v) for k, q in ((1, 1), (1, -1), (-1, -1), (-1, 1)) for u, v in (GAP if k * q > 0 else GAP[::-1])]
    rim(m, f, [(c + u * wide, h + v * tall) for i, (u, v) in enumerate(whole) if (u, v) != whole[i - 1]], True)


def board(m, f, outline):
    """Both faces of a piece of board."""
    n = f.f.out
    for tri in triangulate(outline):
        for mat, o, sign in ((FRET, FACE, 1), (INNER, FACE - THICK, -1)):
            m.face(mat, [f.p(s, y, o) for s, y in tri], tuple(sign * v for v in n))


def rim(m, f, hole, closed):
    """The sawn edges round an opening, turned into it."""
    sign = 1 if area2(hole) > 0 else -1
    for (a, b), (d, e) in zip(hole, hole[1:] + hole[:1] if closed else hole[1:]):
        u, v = -(e - b) * sign, (d - a) * sign
        m.face(shade(FRET, .8), [f.p(a, b, FACE), f.p(d, e, FACE), f.p(d, e, FACE - THICK), f.p(a, b, FACE - THICK)],
               (f.f.d[0] * u, v, f.f.d[1] * u))


# --- saw cuts ---
def blade(m, f, a, b, wide):
    """A pointed cut from a to b."""
    long = math.dist(a, b)
    u, v, c = -(b[1] - a[1]) / long * wide / 2, (b[0] - a[0]) / long * wide / 2, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    m.face(DARK, [f.p(s, y, LINE) for s, y in (a, (c[0] - u, c[1] - v), b, (c[0] + u, c[1] + v))], f.f.out)


def cut(m, f, line, wide=.026):
    """A ribbon along a line, its ends narrowed."""
    last = len(line) - 1
    sides = []
    for k, (s, y) in enumerate(line):
        (a, b), (d, e) = line[max(k - 1, 0)], line[min(k + 1, last)]
        half = wide * (.22 if k in (0, last) else .5) / math.dist((a, b), (d, e))
        sides.append(((s + (e - b) * half, y - (d - a) * half), (s - (e - b) * half, y + (d - a) * half)))
    for p, q in zip(sides, sides[1:]):
        m.face(DARK, [f.p(s, y, LINE) for s, y in (p[0], q[0], q[1], p[1])], f.f.out)


def scroll_cuts(m, f, put):
    """Round one scroll: dashes, two horns, the flower of three leaves inside."""
    on = lambda a, r=1.0: put(AT[0] + RING[0] * r * math.cos(math.radians(a)), AT[1] + RING[1] * r * math.sin(math.radians(a)))
    for a, b in ((128, 94), (82, 50), (30, -30), (-50, -82), (-94, -124)):
        cut(m, f, [on(a + (b - a) * k / 3) for k in range(4)])
    for a, b, r in ((44, 38, 1.42), (-38, -28, 1.24)):
        blade(m, f, on(a, .97), on(b, r), .032)
    x, y = AT[0] + .05, AT[1]
    for a, long in ((0, .085), (110, .08), (-110, .08)):
        c, d = math.cos(math.radians(a)), math.sin(math.radians(a))
        blade(m, f, put(x + .006 * c, y + .006 * d), put(x + long * c, y + long * d), .042)


def double_spiral(m, f, s0, s1, h, high, k):
    """An S of two spirals over the whole height, the larger one below; k = -1 mirrors it."""
    c, half = (s0 + s1) / 2, (s1 - s0) / 2 - .025
    board(m, f, [(s0, h - high), (s1, h - high), (s1, h + high), (s0, h + high)])
    low, top = min(.155, half), min(.12, half * .8)
    put = lambda u, v: (c + k * u, h + v * high / HIGH)
    for x, y, r, start, sign in ((0, -.15, low, 1.0, -1), (-.1 * half, .19, top, 4.1, -1)):
        line = [put(x + r * (1 - q / 21) * math.cos(start + sign * q * .62), y + max(r, .11) * (1 - q / 21)
                    * math.sin(start + sign * q * .62)) for q in range(19)]
        for a in (0, 5, 9, 13):
            cut(m, f, line[a:a + (6 if a == 13 else 4)], .024)
    cut(m, f, [put(-.85 * half, .13), put(-.62 * half, .07), put(-.1 * half, .035), put(.45 * half, 0), put(.8 * half, -.05)])
    cut(m, f, [put(-.35 * half, .005), put(-.75 * half, .03), put(-.95 * half, -.005), put(-.7 * half, -.035)], .022)
    for u, v in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
        blade(m, f, put(.62 * half * u, .285 * v if v > 0 else -.275), put(half * u, .335 * v), .032)


def fret(m, f, s0, s1, y0, y1):
    """What fills the frieze between two uprights."""
    wide, h, high = s1 - s0, (y0 + y1) / 2, (y1 - y0) / 2
    if wide < .5:
        double_spiral(m, f, s0, s1, h, high, 1)
        return
    edge = 0 if wide < 1 else (wide - (.92 if wide > 1.4 else .68)) / 2
    if edge:
        double_spiral(m, f, s0, s0 + edge, h, high, 1)
        double_spiral(m, f, s1 - edge, s1, h, high, -1)
    eights(m, f, (s0 + s1) / 2, h, wide / 2 - edge, high)
