"""Dress of the former City Duma: sills, jambs, arches with masks, square frames, reliefs, Ionic columns."""
import math

from city_duma_kit import JOINT, PINK, PL, WHITE, YELLOW, disc, face, plate, ribbon, slab, strip


def joints(f, m, s0, s1, h0, h1, o, step=.52):
    """Grooves of the rusticated ground floor: dark thin lines."""
    if not m.full:
        return
    n = max(1, round((h1 - h0) / step))
    for k in range(1, n):
        h = h0 + (h1 - h0) * k / n
        strip(f, m, JOINT, s0, s1, h - .02, h + .02, o + .022)


def sill(f, m, w, o=0.0, blocks=True):
    """A white sill of an upper window on two small blocks."""
    slab(f, m, WHITE, w.s - w.w / 2 - .22, w.s + w.w / 2 + .22, w.h - .16, w.h, o + .16, o)
    for k in (-1, 1) if m.full and blocks else ():
        slab(f, m, WHITE, w.s + k * (w.w / 2 - .06) - .11, w.s + k * (w.w / 2 - .06) + .11, w.h - .42, w.h - .16, o + .11, o)


def jambs(f, m, w, grow=.2, o=.06, o0=0.0, top=False):
    """White strips beside an opening, over it as well with `top`."""
    if top:
        ribbon(f, m, WHITE, w.curve(), w.curve(grow, low=w.h), o, o0)
        return
    for k in (-1, 1):
        a, b = sorted((w.s + k * w.w / 2, w.s + k * (w.w / 2 + grow)))
        slab(f, m, WHITE, a, b, w.h, w.top, o, o0)


def shelf(f, m, w, panel=YELLOW, o=0.0):
    """Sill of an arched window on fluted brackets, a panel with an oval below."""
    half = w.w / 2
    slab(f, m, WHITE, w.s - half - .16, w.s + half + .16, w.h - .2, w.h, o + .3, o)
    if not m.full:
        return
    for k in (-1, 1):
        for d in (-.07, .07):
            slab(f, m, WHITE, w.s + k * (half - .02) + d - .05, w.s + k * (half - .02) + d + .05, w.h - .85, w.h - .2, o + .22, o)
    a, b, h = w.s - half + .22, w.s + half - .22, w.h
    plate(f, m, panel, [(a, h - .95), (b, h - .95), (b, h - .48), (w.s, h - .34), (a, h - .48)], o + .04, o)
    disc(f, m, WHITE, w.s, h - .66, .19, o + .09, o + .03, 10, .62)


def arched(f, m, w, o=0.0, grow=.27):
    """Dress of an arched window: jambs, imposts, a round band and the mask with its garland over it."""
    if not m.full:
        ribbon(f, m, WHITE, w.curve(0, 3), w.curve(grow, 3), o + .06)
        return
    spring = w.top - w.arch
    bow, wide, mid = w.curve()[1:-1], w.curve(grow)[1:-1], w.curve(grow * .55)[1:-1]
    ribbon(f, m, WHITE, bow, wide, o + .08, o)
    ribbon(f, m, WHITE, mid, wide, o + .13, o + .07)
    for k in (-1, 1):
        a, b = sorted((w.s + k * w.w / 2, w.s + k * (w.w / 2 + .14)))
        slab(f, m, WHITE, a, b, w.h, spring - .14, o + .06, o)
        a, b = sorted((w.s + k * w.w / 2, w.s + k * (w.w / 2 + grow + .05)))
        slab(f, m, WHITE, a, b, spring - .14, spring + .03, o + .15, o)
    mask(f, m, w.s, w.top, o, grow)


def mask(f, m, s, h, o, grow=.27):
    """A scroll on the arch, a shell on top, small garlands to both sides."""
    q = h + grow
    plate(f, m, WHITE, [(s - .1, h - .06), (s + .1, h - .06), (s + .16, q + .06), (s - .16, q + .06)], o + .25, o)
    slab(f, m, WHITE, s - .2, s + .2, q + .06, q + .13, o + .28, o)
    fan = [(s + .24 * math.cos(math.pi * k / 6), q + .13 + .22 * math.sin(math.pi * k / 6)) for k in range(7)]
    plate(f, m, WHITE, fan, o + .2, o)
    for k in (-1, 1):
        for d, r in ((.28, .085), (.41, .07), (.52, .055)):
            disc(f, m, WHITE, s + k * d, q + .06 - (d - .28) * .35, r, o + .12, o, 6)


def framed(f, m, w, apron=True, panel=PINK):
    """Dress of a square window of the middle floor: a shelf on brackets, a small relief over it, an apron below."""
    jambs(f, m, w, .2, .07, top=True)
    half, h = w.w / 2, w.top
    slab(f, m, WHITE, w.s - half - .38, w.s + half + .38, h + .42, h + .6, .32)
    if not m.full:
        return
    slab(f, m, WHITE, w.s - half - .26, w.s + half + .26, h + .2, h + .42, .12)
    for k in (-1, 1):
        a = w.s + k * (half + .19)
        plate(f, m, WHITE, [(a - .08, h - .5), (a + .08, h - .5), (a + .1, h + .42), (a - .1, h + .42)], .24)
    relief(f, m, w.s, h + .92, .84, .56)
    slab(f, m, WHITE, w.s - half - .32, w.s + half + .32, w.h - .16, w.h, .24)
    if apron:
        for k in (-1, 1):
            a = w.s + k * (half + .08)
            plate(f, m, WHITE, [(a - .1, w.h - .82), (a + .1, w.h - .82), (a + .12, w.h - .16), (a - .12, w.h - .16)], .18)
        slab(f, m, WHITE, w.s - half, w.s + half, w.h - .8, w.h - .16, .05)
        plate(f, m, panel, [(w.s - .32, w.h - .7), (w.s + .32, w.h - .7), (w.s + .32, w.h - .4), (w.s, w.h - .26),
                            (w.s - .32, w.h - .4)], .07, .04)
        disc(f, m, WHITE, w.s, w.h - .52, .1, .1, .06, 6)


def relief(f, m, s, h, wide, high, o=0.0):
    """A white panel with rosettes in a frame, middle (s, h)."""
    a, b, c, d = s - wide / 2, s + wide / 2, h - high / 2, h + high / 2
    slab(f, m, WHITE, a, b, c, d, o + .05, o)
    if not m.full:
        return
    ribbon(f, m, WHITE, [(a + .07, c + .07), (a + .07, d - .07), (b - .07, d - .07), (b - .07, c + .07), (a + .07, c + .07)],
           [(a, c), (a, d), (b, d), (b, c), (a, c)], o + .09, o + .05)
    n = max(1, round((wide - .2) / .32))
    for k in range(n):
        u = a + .1 + (wide - .2) * (k + .5) / n
        disc(f, m, WHITE, u, h, min(.13, high * .3), o + .1, o + .04, 6)
        disc(f, m, WHITE, u, h, .05, o + .14, o + .09, 6)


def turned(f, m, mat, s, o, rows, sides=16):
    """A column: rows of (radius, h) round the point (s, o), smooth."""
    c, sides = f.spot(s, o), sides if m.full else 6
    turn = [2 * math.pi * k / sides for k in range(sides + 1)]
    for (r0, h0), (r1, h1) in zip(rows, rows[1:]):
        for a, b in zip(turn, turn[1:]):
            corners, rise = ((r0, h0, a), (r0, h0, b), (r1, h1, b), (r1, h1, a)), h1 - h0 or 1e-6
            pts = [(c[0] + r * math.cos(t), PL + h, c[1] + r * math.sin(t)) for r, h, t in corners]
            tilt = [(math.cos(t) * rise, r0 - r1, math.sin(t) * rise) for _, _, t in corners]
            unit = [tuple(k / math.dist((0, 0, 0), v) for k in v) for v in tilt]
            m.face(mat, pts, unit[0], [(t * .42, -h) for _, h, t in corners], unit)


def column(f, m, s, low, high, o, r=.45):
    """A smooth Ionic column with a round base and scrolls."""
    base = [(r + .1, low), (r + .12, low + .07), (r + .1, low + .15), (r + .02, low + .19)] if m.full else []
    head = [(r * .9, high - .43), (r * .79, high - .38), (r * .92, high - .26)] if m.full else []
    shaft = [(r, low + (.2 if m.full else 0)), (r * .97, low + (high - low) * .35), (r * .79, high - .48)]
    turned(f, m, WHITE, s, o, base + shaft + head)
    slab(f, m, WHITE, s - r * .95, s + r * .95, high - .27, high - .1, o + r * .9, o - r * .9)
    slab(f, m, WHITE, s - r * 1.12, s + r * 1.12, high - .1, high + .01, o + r * 1.02, o - r)
    for k in (-1, 1) if m.full else ():
        disc(f, m, WHITE, s + k * r * .98, high - .26, .17, o + r * .98, o - r * .9, 10)
        disc(f, m, WHITE, s + k * r * .98, high - .26, .07, o + r * 1.06, o + r * .97, 6)
