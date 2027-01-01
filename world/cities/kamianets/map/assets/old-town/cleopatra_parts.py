"""Small parts of the Cleopatra hotel: cornices, window timber, balconies, grilles, chimneys, columns."""
import math

from town_kit import DOWN, IRON, LAMP, UP, WHITE, Frame, balustrade, lathe, ring

SHEET, WOOD = 'roof_seam__403836', 'wood_planks__482c21'


def cornice(m, f, s0, s1, y, modillions=True):
    """Architrave, dentil row, frieze and the blocks that carry the soffit; y is its top."""
    f.block(m, WHITE, s0, s1, y - .34, y - .02, -.05, .3)
    f.block(m, WHITE, s0, s1, y - .95, y - .72, -.05, .1)
    if not m.full:
        return
    f.block(m, WHITE, s0, s1, y - .5, y - .34, -.05, .17)
    count = round((s1 - s0) / .36)
    for k in range(count):
        s = s0 + (k + .5) * (s1 - s0) / count
        f.wall(m, WHITE, s - .07, s + .07, y - .66, y - .5, .1)
    count = round((s1 - s0) / 1.2) if modillions else 0
    for k in range(count):
        s = s0 + (k + .5) * (s1 - s0) / count
        f.block(m, WHITE, s - .13, s + .13, y - .19, y - .03, .3, .64)


def sash(m, f, h, lights=2, o=-.13):
    """Dark timber: a transom over two or three casements."""
    s, w, t = h.s, h.w / 2, h.y + h.h
    bar = t - min(.56, h.h * .34)
    f.wall(m, WOOD, s - w, s + w, bar - .05, bar + .05, o)
    for k in range(1, lights):
        x = s - w + 2 * w * k / lights
        f.wall(m, WOOD, x - .045, x + .045, h.y, bar - .05, o)
    for x in (s - w + .035, s + w - .035):
        f.wall(m, WOOD, x - .035, x + .035, h.y, t, o - .02)


def stack(m, f, s0, s1, o0, o1, y0, y1):
    """A chimney boxed in dark sheet with a flat hood."""
    f.block(m, SHEET, s0, s1, y0, y1 - .32, o0, o1)
    f.block(m, SHEET, s0 - .1, s1 + .1, y1 - .22, y1, o0 - .1, o1 + .1)
    for s in (s0 + .12, s1 - .12):
        f.block(m, SHEET, s - .06, s + .06, y1 - .34, y1 - .2, (o0 + o1) / 2 - .06, (o0 + o1) / 2 + .06)


def grille(m, f, s, y):
    """Bowed forged basket under a ground window of Tatarska Street, with a cellar vent below."""
    for k in range(-3, 4):
        x = s + .22 * k
        pts = [f.p(x, y + h, o) for h, o in ((0, .16), (.14, .37), (.8, .16), (1.35, .13))]
        for a, b in zip(pts, pts[1:]):
            m.beam(IRON, a, b, .03)
    for h, o in ((.1, .38), (.8, .19), (1.33, .16)):
        f.block(m, IRON, s - .74, s + .74, y + h, y + h + .04, o - .04, o)
    f.wall(m, 'plain__15130f', s - .55, s + .55, y - 1.3, y - .92, .03)


def bracket(m, f, s, y):
    """Small dark lantern on the wall."""
    f.block(m, IRON, s - .1, s + .1, y + .34, y + .42, 0, .3)
    f.block(m, LAMP, s - .07, s + .07, y + .08, y + .34, .12, .26)


def slab(m, f, s, y, wide, narrow, deep):
    """Balcony plate with cut corners, tapering downwards."""
    rim = lambda k: [(s + a * k, o * k) for a, o in ((-wide, .02), (-narrow, deep), (narrow, deep), (wide, .02))]
    plate(m, f, s, y, rim(.72), rim(1), .42)


def plate(m, f, s, y, low, high, deep):
    """A slab between two outlines [(s, o), ...]; the lower one lies `deep` metres down."""
    for (p, q), (r, t) in zip(zip(low, low[1:]), zip(high, high[1:])):
        mid = ((p[0] + q[0]) / 2 - s, (p[1] + q[1]) / 2)
        out = (f.d[0] * mid[0] + f.n[0] * mid[1], -.3, f.d[1] * mid[0] + f.n[1] * mid[1])
        m.face(WHITE, [f.p(p[0], y - deep, p[1]), f.p(q[0], y - deep, q[1]),
                       f.p(t[0], y - .12, t[1]), f.p(r[0], y - .12, r[1])], out)
        m.face(WHITE, [f.p(r[0], y - .12, r[1]), f.p(t[0], y - .12, t[1]), f.p(t[0], y, t[1]), f.p(r[0], y, r[1])], out)
    m.face(WHITE, [f.p(a, y, o) for a, o in high], UP)
    m.face(WHITE, [f.p(a, y - deep, o) for a, o in low], DOWN)


def corner_balcony(m, west, south, y):
    """White balcony that points out of the corner of two walls; its underside narrows to the wall a metre lower."""
    c, k = west.b, math.sqrt(.5)
    n = ((west.n[0] + south.n[0]) * k, (west.n[1] + south.n[1]) * k)
    f = Frame(c, (c[0] + n[1], c[1] - n[0]))
    f.c = c
    high = [(-1.12, -1.08), (-.42, 1.0), (.42, 1.0), (1.12, -1.08)]
    plate(m, f, 0, y, [(-.3, -.26), (-.1, .06), (.1, .06), (.3, -.26)], high, 1.05)
    for (a, b), last in zip(zip(high, high[1:]), (False, True, False)):
        balustrade(m, WHITE, f.at(a[0] * .92, a[1] - .1), f.at(b[0] * .92, b[1] - .1), y, .95, 9, last)
    for s in (-.12, .12) if m.full else ():               # the short front is too narrow for the balusters of balustrade()
        ring(m, WHITE, f.at(s, .9), [(.045, y + .14), (.085, y + .34), (.045, y + .62), (.06, y + .79)], 5)


def iron_rail(m, f, line, y):
    """Forged railing along [(s, o), ...]: two rails, bars and a row of scrolled rings."""
    for (a, o), (b, q) in zip(line, line[1:]):
        for h in (.12, .95) if m.full else (.95,):
            m.beam(IRON, f.p(a, y + h, o), f.p(b, y + h, q), .05)
        n = round(math.dist((a, o), (b, q)) / .2) if m.full else 0
        at = lambda t, h: f.p(a + (b - a) * t, y + h, o + (q - o) * t)
        for k in range(n):
            m.beam(IRON, at(k / n, .03), at(k / n, .95), .028)
            if k % 2 == 0 and k + 2 <= n:
                loop = [at((k + 1 + math.cos(i * math.pi / 3) * .8) / n, .55 + math.sin(i * math.pi / 3) * .22) for i in range(6)]
                for p, r in zip(loop, loop[1:] + loop[:1]):
                    m.beam(IRON, p, r, .022)


def iron_balcony(m, f, s, y, half=1.35, deep=.95):
    """Balcony with a forged railing."""
    f.block(m, WHITE, s - half, s + half, y - .2, y, -.05, deep)
    f.block(m, WHITE, s - half + .15, s + half - .15, y - .34, y - .2, -.05, deep - .2)
    f.block(m, SHEET, s - half - .04, s + half + .04, y, y + .03, -.05, deep + .04)
    iron_rail(m, f, [(s - half + .05, .05), (s - half + .05, deep - .05), (s + half - .05, deep - .05), (s + half - .05, .05)], y)


def pilaster(m, f, s, y0, y1, w=.2):
    """Fluted pilaster with a base and an Ionic capital."""
    f.block(m, WHITE, s - w, s + w, y0, y1, -.05, .12)
    if not m.full:
        return
    f.block(m, WHITE, s - w - .07, s + w + .07, y0, y0 + .22, -.05, .19)
    f.block(m, WHITE, s - w - .09, s + w + .09, y1 - .12, y1, -.05, .22)
    for u in (-w, w):
        f.block(m, WHITE, s + u - .1, s + u + .1, y1 - .3, y1 - .12, -.05, .2)
    for k in range(4):
        u = s - w + .05 + (2 * w - .1) * k / 3
        f.block(m, WHITE, u - .028, u + .028, y0 + .22, y1 - .3, .1, .15)


def column(m, f, s, o, y, top, r=.15, base=0.0, foot=None, flutes=0):
    """White column with an Ionic cushion, smooth or with flutes."""
    if foot is not None:
        m.solid(f.at(s - r, o), f.at(s + r, o), r, foot, y + top)
    if not m.full:
        f.block(m, WHITE, s - r, s + r, y + base, y + top, o - r, o + r)
        return
    lathe(m, WHITE, f.at(s, o), y, [(r * 1.5, base), (r * 1.5, base + .12), (r * 1.1, base + .2), (r, base + .32),
                                    (r * .86, top - .24), (r * 1.25, top - .16)], 8)
    for k in range(flutes):
        a = 2 * math.pi * k / flutes
        rib = lambda h, w: f.p(s + math.cos(a) * w, y + h, o + math.sin(a) * w)
        m.beam(WHITE, rib(base + .32, r), rib(top - .26, r * .88), .045)
    f.block(m, WHITE, s - r * 1.7, s + r * 1.7, y + top - .16, y + top, o - r * 1.4, o + r * 1.4)


def entablature(m, f, s0, s1, y0, y1, o0, o1):
    """White beam with a dentil row under its shelf."""
    f.block(m, WHITE, s0, s1, y0, y1 - .16, o0, o1)
    f.block(m, WHITE, s0 - .1, s1 + .1, y1 - .16, y1, o0, o1 + .14)
    for k in range(round((s1 - s0) / .27) if m.full else 0):
        s = s0 + .12 + .27 * k
        if s < s1 - .05:
            f.block(m, WHITE, s - .06, s + .06, y1 - .3, y1 - .16, o1, o1 + .09)
