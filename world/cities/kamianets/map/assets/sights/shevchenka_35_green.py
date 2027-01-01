"""Number 35, the green house with the corner turret, measured on a-shev-35/00 (2012) and a-shev-37/01 (2015) with fitted cameras.

It stands on the southern 28.5 m of way 345897313, which the map gives to number 33; both are built by shevchenka_33.py. The gate
of the photographs joins its southern wall to number 37, and that gap of the map lies between the ways 345897313 and 345897311.
Its northern end touches the wing of number 33, which is higher: only the 3.2 m that stand out behind the wing are drawn.

Turret: 3.35 m wide, 4.1 m deep, a dark door, a window of three lights over five plaster rings, a panelled parapet, a pyramid of
slates up to 16 m with a vane. Main front: windows with toothed white frames, joints below, a railing with posts on the roof edge.
Its southern gable is a bare green wall. guess: the front beyond the third axis, the back, the northern end.
"""
import math

from shevchenka_17_kit import panel, ribbon, run, wire
from shevchenka_35_parts import IRON, TIN, WHITE, ZINC, Wall, arc, cap, course, line, pipe, rail, window
from sight_kit import UP, lathe, outline, shade

GREEN, BASE, FRAME = 'plaster_worn__b4c98a', 'stone_plinth__8d8a94', 'wood_planks__85492b'
SLATE, DOOR = 'roof_slate__8c9197', 'wood_planks__35211f'
LONG, WIDE, DEEP, BACK = 28.5, 3.35, 4.1, .15               # the house, the turret, how far the main front lies back
RIDGE, EAVES = 12.2, 8.75
FREE = 3.2                                                  # of the northern end, not hidden by number 33
AXES = (4.48, 7.23, 10.4, 13.0, 15.6, 18.2, 21.3, 24.0, 26.7)
LOWER = [(0, 3.26), (.02, 3.27), (.02, 3.52), (.1, 3.56), (.1, 3.6), (.05, 3.62), (.07, 3.74), (.24, 3.84), (.32, 3.96),
         (.34, 4.03)]
UPPER = [(0, 7.82), (.05, 7.83), (.05, 7.98), (.02, 8.0), (.02, 8.14), (.08, 8.16), (.1, 8.24), (.2, 8.3), (.24, 8.4), (.42, 8.5),
         (.46, 8.68)]


def green_house(m, y):
    """`y`: the zero of the heights, the plinth top of number 37."""
    ring = outline(345897313)
    corner = lambda x, z: min(ring, key=lambda p: math.dist(p, (x, z)))
    south, north, east = corner(506.8, 53.4), corner(513.1, -23), corner(521.5, 54.6)
    k = LONG / math.dist(south, north)
    a = tuple(p + (q - p) * k for p, q in zip(south, north))
    f = Wall(a, south, y, -2.2)
    deep = math.dist(south, east)
    t = lambda s, o=0.0: f.at(LONG - s, o)                   # metres from the southern corner
    side = Wall(south, t(0, -deep), y, f.foot)
    back, far = Wall(t(0, -deep), t(LONG, -deep), y, f.foot), Wall(t(LONG, -deep), t(LONG, -BACK), y, f.foot)
    turret(m, f, side)
    main_front(m, f)
    gable(m, side, deep)
    holes = [window(m, back, float(s), 1.1, 0, low, low + 2.15, .13, FRAME, lines=(low + 1.45, low + 1.42, low + .1))
             for s in range(2, 28, 3) for low in (1.12, 4.95)]
    for w, end, more in ((back, back.length, holes), (far, FREE, ())):
        panel(m, w, GREEN, 0, end, w.foot, EAVES, more)
        run(m, w, BASE, 0, end, [(.05, w.foot), (.05, .24), (0, .28)])
    far.shape(m, GREEN, [(0, EAVES), (FREE, EAVES), (FREE, EAVES + (RIDGE - EAVES) * FREE / (deep / 2))], 0)
    roof(m, f, deep)
    pyramid(m, f)
    for w in (side, back, far):
        w.solid(m, 0, w.length, 9)
    f.solid(m, 0, LONG, 9)


def turret(m, f, side):
    left, right = LONG - WIDE, LONG
    at = lambda t: LONG - t
    door = f.hole(at(1.73), -.6, 1.49, 2.86, back=DOOR, deep=.28)
    high = window(m, f, at(1.79), 1.43, 0, 4.95, 7.14, .16, FRAME, lines=(6.45, 6.42, 5.05), posts=(-.27, .27))
    panel(m, f, GREEN, left, right, f.foot, 8.75, [door, high])
    inner = Wall(f.at(left, -BACK), f.at(left), f.y, f.foot)
    panel(m, inner, GREEN, 0, BACK, f.foot, 8.75)
    for a, b in ((left - .05, at(2.52)), (at(.94), right + .05)):
        run(m, f, BASE, a, b, [(.05, f.foot), (.05, .24), (0, .28)])
    f.block(m, BASE, at(2.52), at(.94), f.foot, -.6, -.02, .05, sunk=False)
    slim = (lambda p: p) if m.full else (lambda p: [p[0], p[-1]])
    # both cornices turn round the corner and stop on the bare southern wall
    for profile, back in ((LOWER, .32), (UPPER, .8)):
        path = [f.at(left, -BACK), f.at(left), f.at(right), side.at(back)]
        course(m, WHITE, path, f.y, slim(profile))
        out, top = profile[-1]
        course(m, TIN, path, f.y, [(out, top), (out + .04, top), (out + .04, top + .04), (0, top + .1)])
    parapet(m, f, side)
    if not m.full:
        return
    panels(m, f, at(1.73))
    f.block(m, WHITE, at(.57), at(.1), .28, 3.12, -.02, .035, sunk=False)
    run(m, f, WHITE, at(.6), at(.07), [(.035, 3.1), (.07, 3.13), (.07, 3.17), (.1, 3.2), (.1, 3.26), (0, 3.27)])
    for a, b in ((3.33, 2.8), (.68, .13)):
        for y0, y1 in ((4.1, 4.47), (4.5, 4.88)):
            f.block(m, WHITE, at(a), at(b), y0, y1, -.02, .035, sunk=False)
    run(m, f, WHITE, at(2.74), at(.78), [(0, 4.68), (.05, 4.7), (.06, 4.78), (.12, 4.82), (.12, 4.9), (0, 4.91)])
    rings(m, f, at(1.77), 0)
    pipe(m, f, left - .12, .5, -.65, -BACK, top=8.62)


def rings(m, f, s, o):
    """Five plaster rings under a window, the middle one larger with a second ring inside."""
    for k in range(-2, 3):
        for r in ((.2, .07) if k == 0 else (.15,)):
            c = s + .385 * k
            ribbon(m, f, WHITE, arc(c, 4.36, r - .05, r - .05, 0, 360, 14), arc(c, 4.36, r + .03, r + .03, 0, 360, 14),
                   o + .04, .05)


def panels(m, f, s):
    """The dark double door: small squares, a tall field with a turned rod, a wheel at the foot of each leaf."""
    bar = lambda a, b, c, d, o, mat=DOOR: rail(m, f, mat, s + a, s + b, c, d, -.28, -.27 + o)
    pale, dark = shade(DOOR, 1.35), shade(DOOR, .7)
    for a, b in ((-.74, -.66), (.66, .74), (-.03, .03)):
        bar(a, b, -.58, 2.24, .08)
    for side in (-1, 1):
        a, b = sorted((side * .06, side * .64))
        for y0, y1 in ((1.8, 2.06), (.05, .3)):
            for c, d in ((a, a + .25), (b - .25, b)):
                bar(c + .02, d - .02, y0, y1, .05, pale)
                bar(c + .07, d - .07, y0 + .05, y1 - .05, .07, dark)
        bar(a + .02, b - .02, .4, 1.68, .04, pale)
        bar(a + .08, b - .08, .46, 1.62, .06, dark)
        c = s + (a + b) / 2
        rows = [(.02, .48), (.045, .56), (.02, .62), (.035, .9), (.05, .95), (.02, 1.0), (.03, 1.45), (.02, 1.6)]
        lathe(m, pale, f.at(c, -.2), f.y, rows, 6)
        wire(m, f, pale, arc(c, -.27, .2, .2, 0, 360, 14), -.2, .045)
        for k in (45, 135, 225, 315):
            z = math.radians(k)
            wire(m, f, pale, [(c + .05 * math.cos(z), -.27 + .05 * math.sin(z)), (c + .3 * math.cos(z),
                                                                                  -.27 + .3 * math.sin(z))], -.19, .06)
    f.block(m, DOOR, s - .85, s + .85, -.72, -.58, -.05, .12, sunk=False)


def main_front(m, f):
    end = LONG - WIDE
    holes = []
    for t in AXES:
        s = LONG - t
        holes.append(window(m, f, s, 1.05, -BACK, 1.12, 3.26, .13, FRAME, lines=(2.55, 2.52, 1.2)))
        holes.append(window(m, f, s, 1.05, -BACK, 4.95, 7.18, .15, FRAME, lines=(6.4, 6.37, 5.05)))
        if m.full:
            frame(m, f, s, t)
    panel(m, f, GREEN, 0, end, f.foot, 8.75, holes, -BACK)
    run(m, f, BASE, 0, end, [(.05, f.foot), (.05, .24), (0, .28)], -BACK)
    for profile in ([(0, 3.7), (.05, 3.72), (.07, 3.78), (.24, 3.88), (.3, 4.0)], UPPER):
        run(m, f, WHITE, 0, end, profile if m.full else [profile[0], profile[-1]], -BACK)
        out, top = profile[-1]
        run(m, f, TIN, 0, end, [(out, top), (out + .04, top), (out + .04, top + .04), (0, top + .1)], -BACK)
    posts = [4.3 + 2.9 * k for k in range(9)]
    for t in posts:
        s = LONG - t
        f.block(m, GREEN, s - .3, s + .3, 8.7, 9.3, -.75, -.25, sunk=False)
        cap(m, f, s - .3, s + .3, -.75, -.25, 9.5)
    for a, b in zip([WIDE - .3, *posts], posts):
        for y in (8.95, 9.35):
            wire(m, f, IRON, [(LONG - a - .35, y), (LONG - b + .35, y)], -.5, .03)
        count = round((b - a - .7) / .28) if m.full else 0
        for k in range(count):
            s = LONG - b + .35 + (b - a - .7) * (k + .5) / count
            wire(m, f, IRON, [(s - .1, 8.95), (s + .1, 9.35)], -.5, .018)
            wire(m, f, IRON, [(s + .1, 8.95), (s - .1, 9.35)], -.5, .018)
    if m.full:
        for t in (8.85, 19.75):
            pipe(m, f, LONG - t, .5, -.65, -BACK, top=8.62)
        for t in (9.2, 19.4):
            f.block(m, WHITE, LONG - t - .15, LONG - t + .15, .28, 3.7, -BACK - .02, -BACK + .035, sunk=False)
            f.block(m, WHITE, LONG - t - .15, LONG - t + .15, 4.12, 7.8, -BACK - .02, -BACK + .035, sunk=False)


def frame(m, f, s, t):
    """White frames: below with teeth and wedge stones, above with a pediment-like hood; joints and rings between them."""
    o = -BACK
    lath = lambda a, b, c, d, deep=.04: f.block(m, WHITE, s + a, s + b, c, d, o - .01, o + deep, sunk=False)
    for side in (-1, 1):
        lath(*sorted((side * .54, side * .74)), 1.02, 3.42)
        lath(*sorted((side * .54, side * .72)), 4.92, 7.36)
        for k in range(6):
            lath(*sorted((side * .73, side * .93)), 1.02 + .42 * k, 1.23 + .42 * k)
            lath(*sorted((side * .98, side * 1.16)), 4.95 + .5 * k, 5.2 + .5 * k)
        lath(*sorted((side * 1.15, side * 1.24)), 4.92, 7.8, .03)
    inner = arc(s, 2.2, 1.9, 1.24, 67, 46, 8)
    ribbon(m, f, WHITE, inner, [(a, b + .3) for a, b in inner], o + .04, .05, ends=True)
    hood = [(s - .84, 7.36), (s - .5, 7.42), (s, 7.6), (s + .5, 7.42), (s + .84, 7.36)]
    ribbon(m, f, WHITE, [(a, b - .02) for a, b in hood], [(a, b + .14) for a, b in hood], o + .1, .11, ends=True)
    for y in (.93, 4.72):
        run(m, f, WHITE, s - .82, s + .82, [(0, y), (.05, y + .02), (.1, y + .1), (.1, y + .16), (0, y + .17)], o)
    rings(m, f, s, o)
    for k in range(15):
        y = .5 + .2 * k
        for side in (-1, 1):
            start = .95 if y > .95 else 0
            line(m, f, shade(GREEN, .84), (s + side * start, y), (s + side * 1.3, y), o + .02, .015)


def parapet(m, f, side):
    """The panelled wall over the turret's cornice, on the street side and along the bare wall."""
    left, right = LONG - WIDE, LONG
    low, top = 8.8, 9.9
    f.block(m, WHITE, left + .02, right - .02, low - .1, top, -.4, 0, sunk=False)
    f.block(m, GREEN, left + .28, right - .1, low + .28, top - .2, -.1, .03, sunk=False)
    run(m, f, WHITE, left - .04, right + .04, [(0, top - .12), (.06, top - .06), (.1, top)])
    run(m, f, TIN, left - .08, right + .08, [(.1, top), (.16, top), (.16, top + .04), (-.4, top + .1)])
    side.block(m, GREEN, .02, DEEP, low - .1, top - .12, -.3, .03, sunk=False)
    side.block(m, WHITE, -.02, DEEP, top - .12, top + .03, -.32, .06, sunk=False)
    side.block(m, WHITE, -.02, .14, low + .05, top - .12, -.26, .055, sunk=False)


def gable(m, w, deep):
    """The bare southern wall: a joint behind the turret, its top rises to the ridge under a sheet of tin."""
    run(m, w, BASE, 0, deep, [(.05, w.foot), (.05, .24), (0, .28)])
    panel(m, w, GREEN, 0, deep, w.foot, 8.75)
    peak = deep / 2
    start = EAVES + .35 + (RIDGE - EAVES) * DEEP / peak
    w.shape(m, GREEN, [(DEEP, 8.75), (deep, 8.75), (deep, EAVES + .35), (peak, RIDGE + .35), (DEEP, start)], 0, .3)
    w.shape(m, GREEN, [(0, 8.75), (DEEP, 8.75), (DEEP, 9.7), (0, 9.7)], 0)
    for a, b in (((DEEP, start), (peak, RIDGE + .35)), ((peak, RIDGE + .35), (deep + .1, EAVES + .3))):
        m.beam(TIN, w.p(*a, -.15), w.p(*b, -.15), .42, .07)
    if m.full:
        line(m, w, shade(GREEN, .7), (DEEP + .05, .3), (DEEP + .05, 8.7), .02, .03)


def roof(m, f, deep):
    y0, half = EAVES + .02, deep / 2
    slope = (RIDGE - EAVES) / half
    at = lambda s, o: f.p(s, y0 + slope * min(-o, deep + o), o)
    end = LONG - .25
    m.face(TIN, [at(0, -BACK), at(LONG - WIDE, -BACK), at(LONG - WIDE, -half), at(0, -half)], UP)
    m.face(TIN, [f.p(0, 8.76, -BACK), f.p(LONG - WIDE, 8.76, -BACK), at(LONG - WIDE, -BACK), at(0, -BACK)], f.f.out)
    m.face(TIN, [at(LONG - WIDE, -DEEP), at(end, -DEEP), at(end, -half), at(LONG - WIDE, -half)], UP)
    m.face(TIN, [at(0, -half), at(end, -half), at(end, -deep), at(0, -deep)], UP)
    low = f.p(0, EAVES - .1, -deep - .35), f.p(LONG, EAVES - .1, -deep - .35)
    m.face(TIN, [at(0, -deep), at(LONG, -deep), low[1], low[0]], UP)
    m.face(ZINC, [low[0], low[1], f.p(LONG, EAVES - .15, -deep), f.p(0, EAVES - .15, -deep)], (0, -1, 0))


def pyramid(m, f):
    """Four steep slopes of slates laid diagonally, a flared neck, a ball and the vane with a pointer. The year cut in the
    vane is left out."""
    s, o, half, low, top = LONG - 1.68, -2.35, 1.6, 9.75, 15.5
    neck = .27
    f.block(m, TIN, LONG - WIDE + .05, LONG - .1, 9.5, 9.75, -DEEP + .02, -.3, sunk=False)
    f.block(m, GREEN, LONG - WIDE, LONG - .05, 8.6, 9.55, -DEEP, -.35, sunk=False)
    dirs = ((1, 0), (0, 1), (-1, 0), (0, -1))
    for u, v in dirs:
        wide = lambda h: half + (neck - half) * h
        at = lambda a, h: f.p(s + (u - v * a) * wide(h), low + (top - low) * h, o + (v + u * a) * wide(h))
        out = (f.f.d[0] * u + f.f.out[0] * v, .25, f.f.d[1] * u + f.f.out[2] * v)
        m.face(SLATE, [at(-1, 0), at(1, 0), at(1, 1), at(-1, 1)], out)
        for k in range(-7, 8) if m.full else ():           # joints of the slates, metres along the foot
            for lean in (-1, 1):
                points = []
                for h in [j / 40 for j in range(41)]:
                    a = (k * .52 + lean * h * (top - low) * .62) / wide(h)
                    if abs(a) <= 1:
                        points.append(at(a, h))
                if len(points) > 1:
                    m.beam(shade(SLATE, .72), points[0], points[-1], .018)
        for y0, y1, r0, r1, mat in ((top, top + .38, neck + .06, .2, TIN), (top + .38, top + .46, .27, .27, shade(TIN, .5))):
            q = lambda a, r, y: f.p(s + (u - v * a) * r, y, o + (v + u * a) * r)
            m.face(mat, [q(-1, r0, y0), q(1, r0, y0), q(1, r1, y1), q(-1, r1, y1)], out)
    ring = [f.p(s + a * .27, top + .46, o + b * .27) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    m.face(shade(TIN, .5), ring, UP)
    vane(m, f, s, o, top + .46)


def vane(m, f, s, o, y):
    dark = 'metal_painted__2c2624'
    rows = [(.16, 0), (.17, .1), (.09, .2), (.03, .26), (.03, .4), (.07, .45), (.07, .5), (.03, .55), (.03, .75), (.05, .78),
            (.03, .82), (.03, 1.2), (.07, 1.27), (.03, 1.33), (.06, 1.38), (.02, 1.42), (.018, 2.9), (.002, 3.1)]
    lathe(m, dark, f.at(s, o), f.y + y, rows if m.full else [(.12, 0), (.03, .3), (.01, 3)], 8 if m.full else 3)
    plate = [(-.62, 1.6), (-.04, 1.72), (-.04, 1.95), (-.62, 1.83), (-.55, 1.72)]
    for order, sign in ((plate, 1), (plate[::-1], -1)):
        m.face(dark, [f.p(s + a, y + b, o) for a, b in order], tuple(sign * v for v in f.f.out))
    if m.full:
        m.beam(dark, f.p(s, y + 1.86, o), f.p(s + .68, y + 2.05, o), .02)
        wire(m, f, dark, [(a + s, b + y) for a, b in arc(.13, 1.82, .1, .1, 0, 360, 10)], o, .02)
        for side in (-1, 1):
            wire(m, f, dark, [(s, y + 2.3), (s + side * .08, y + 2.36), (s + side * .15, y + 2.32), (s + side * .1,
                                                                                                     y + 2.27)], o, .02)
