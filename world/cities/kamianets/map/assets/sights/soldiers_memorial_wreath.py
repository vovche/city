"""Flowers of the two soldiers, and the tall wreath that leans on the shaded side of the rock (c12-hrush-74/02).

The wreath, about 1.15 x .6 m: a fringe of fir, a wavy orange frill, red anthuriums down the left side and along the
foot, a fat garland of black tinsel bent like a J with gold bands, bunches of pink, orange and violet flowers, two red
gerberas, white blossom at the right, a cream ribbon with dark edges. Its first word reads ВОЇНАМ; the rest is turned
away from the camera and is left out, like the small print on the gold bands.
"""
import math

from park_memorial_wreaths import ORANGE, WHITE, Wreath
from sight_kit import shade
from soldiers_memorial_parts import GREEN, both

RED, FRILL, PINK, VIOLET = 'plain__c0262a', 'plain__d2621f', 'plain__e87f86', 'plain__a564c0'
TINSEL, FIR, BAND = 'plain__17191a', 'plain__24483c', 'metal_painted__b08b4e'
LILY, RIBBON, EDGE = 'plain__5d8f35', 'plain__d9d4ae', 'plain__2b2420'
GARLAND = ((-.02, .74), (-.14, .45), (-.2, .1), (-.2, -.22), (-.08, -.5), (.16, -.66), (.45, -.6), (.6, -.3), (.5, .05))
# The word on the ribbon: strokes of letters, x to the right and y up in a field of 1 x 1.
WORD = ((((0, 0), (0, 1), (.7, .9), (.7, .6), (0, .52), (.8, .4), (.8, .08), (0, 0)),),
        (((.1, .1), (.1, .9), (.8, .9), (.8, .1), (.1, .1)),), (((.4, 0), (.4, .8)), ((.2, 1), (.3, 1)),
                                                               ((.5, 1), (.6, 1))),
        (((.1, 0), (.1, 1)), ((.1, .5), (.8, .5)), ((.8, 0), (.8, 1))),
        (((0, 0), (.45, 1), (.9, 0)), ((.18, .36), (.72, .36))),
        (((0, 0), (.1, 1), (.45, .3), (.8, 1), (.9, 0)),))


def frill(w):
    """The orange frill round the edge: a band that waves towards the viewer and back."""
    count = 60 if w.m.full else 14
    rim = []
    for k in range(count):
        a = math.tau * k / count
        wave = (.022 * math.sin(a * 15), .05 + .045 * math.cos(a * 15)) if w.m.full else (0, .03)
        rim.append([w.at(r * math.cos(a), r * math.sin(a), o) for r, o in ((.74, .02), (1.0 + wave[0], wave[1]))])
    for k, (p, q) in enumerate(zip(rim, rim[1:] + rim[:1])):
        w.both(shade(FRILL, (1, .8)[k // 2 % 2]), [p[0], q[0], q[1], p[1]])


def anthurium(w, x, y, size, turn):
    """A broad red leaf shaped like a heart, with its yellow spike; `turn` is where its tip points."""
    edge = ((.0, .1), (.35, .62), (.8, .62), (1.25, .3), (1.5, 0), (1.25, -.3), (.8, -.62), (.35, -.62), (.0, -.1))
    rs, ry = w.half
    c, s = math.cos(turn), math.sin(turn)
    spot = lambda p, q, o: w.at(x + size * (p * c - q * s) / rs, y + size * (p * s + q * c) / ry, .1 + o * size)
    rib = [spot(p, 0, o) for p, o in ((.12, .0), (.8, .12), (1.5, -.05))]
    for k, (p, q) in enumerate(zip(edge, edge[1:])):
        heart = rib[1]
        w.both(shade(RED, (1, .86)[k % 2]), [heart, spot(*p, .3 * abs(p[1])), spot(*q, .3 * abs(q[1]))])
    w.m.beam(shade(ORANGE, 1.0), spot(.15, 0, .16), spot(.6, 0, .4), .008)


def garland(w):
    """Black tinsel: a tube with needles all round; five gold bands."""
    path = []
    for p, q in zip(GARLAND, GARLAND[1:]):
        path += [tuple(a + (b - a) * k / 3 for a, b in zip(p, q)) for k in range(3)]
    path.append(GARLAND[-1])
    rs, ry = w.half
    for k, (p, q) in enumerate(zip(path, path[1:])):
        dx, dy = (q[0] - p[0]) * rs, (q[1] - p[1]) * ry
        long = math.hypot(dx, dy)
        side = (-dy / long, dx / long)

        def at(t, turn, r, p=p, q=q, side=side):
            c, s = r * math.cos(turn), r * math.sin(turn)
            return w.at(p[0] + (q[0] - p[0]) * t + side[0] * c / rs, p[1] + (q[1] - p[1]) * t + side[1] * c / ry,
                        .09 + s)
        gold = k in (2, 6, 11, 17, 22)
        turns = [math.pi * (j / 5 * 1.3 - .15) for j in range(6)]
        for a, b in zip(turns, turns[1:]):
            r = .056 if gold else .04
            w.m.face(BAND if gold else TINSEL, [at(0, a, r), at(1, a, r), at(1, b, r), at(0, b, r)], w.f.out)
        for j in range(0 if gold else 26):
            t, turn = (j * .618034) % 1, math.pi * (-.1 + 1.2 * ((j * .7548777 + k * .37) % 1))
            w.both(shade(TINSEL, (1, 1.7, 3.2)[j % 3]), [at(t, turn - .1, .036), at(t + .16, turn + .1, .036),
                                                        at(t + .05, turn, .068)])


def ribbon(w):
    """The cream ribbon with dark edges, its first word, and the other tail at the right."""
    path = [(.12, .34), (.12, -.14), (.02, -.4), (-.5, -.78), (-.52, -1.06)]
    other = [(.3, .46), (.72, .1), (.9, -.4), (.86, -1.0)]
    rs, ry = w.half
    for line, out in ((path, .175), (other, .13)):
        for p, q in zip(line, line[1:]):
            dx, dy = (q[0] - p[0]) * rs, (q[1] - p[1]) * ry
            long = math.hypot(dx, dy)
            side = (dy / long, -dx / long)
            spot = lambda t, s, o=0.0: w.at(p[0] + (q[0] - p[0]) * t + side[0] * s / rs,
                                           p[1] + (q[1] - p[1]) * t + side[1] * s / ry, out + o)
            for mat, s0, s1 in ((EDGE, -.028, -.021), (RIBBON, -.021, .021), (EDGE, .021, .028)):
                w.both(mat, [spot(-.03, s0), spot(1.03, s0), spot(1.03, s1), spot(-.03, s1)])
            if (p, q) != (path[2], path[3]):
                continue
            for k, letter in enumerate(WORD):             # it climbs the ribbon from its lower end
                place = lambda e: (.93 - (k + e[0] * .8) * .025 / long, .013 - .027 * e[1])
                for stroke in letter:
                    for a, b in zip(stroke, stroke[1:]):
                        (t0, s0), (t1, s1) = place(a), place(b)
                        d = math.hypot((t1 - t0) * long, s1 - s0)
                        n = (.0024 * (s1 - s0) / d / long, -.0024 * (t1 - t0) * long / d)
                        w.both(EDGE, [spot(t0 + n[0], -s0 - n[1], .012), spot(t1 + n[0], -s1 - n[1], .012),
                                      spot(t1 - n[0], -s1 + n[1], .012), spot(t0 - n[0], -s0 + n[1], .012)])


def tribute(m, f, s, o, y):
    """The wreath on its place; from afar a dark oval with its frill and spots of colour."""
    w = Wreath(m, f, s, o, y, (.28, .5), .04, .28, .45)
    if m.full:
        w.twigs(FIR, 150, .8, 1.06, .09, .012)
    w.sheet(TINSEL, .86, .0)
    frill(w)
    reds = ((-.5, .62, 2.3), (-.62, .32, 2.7), (-.68, .04, 3.0), (-.68, -.24, 3.3), (-.6, -.52, 3.7),
            (-.25, -.76, 4.3), (.18, -.84, 4.8), (.72, -.1, .3), (.7, -.62, 5.4))
    for x, h, turn in reds:
        if m.full:
            anthurium(w, x + .1, h, .115, turn)
        else:
            w.spot(RED, (x, h, .03), .09)
    for x, h, mat, size in ((.3, .56, PINK, .075), (.55, .5, PINK, .075), (.48, .68, PINK, .06),
                            (-.16, .02, ORANGE, .08), (.08, .1, ORANGE, .07), (-.02, -.07, ORANGE, .065),
                            (.34, .2, VIOLET, .06), (.55, .24, VIOLET, .055), (.48, .1, VIOLET, .06),
                            (.24, -.08, RED, .07), (.3, -.38, RED, .075)):
        w.lily(mat, (x, h, .155), size, ORANGE, x * 9)
    for k in range(13 if m.full else 2):
        x, h = .5 + .75 * (k * .618 % 1), -.18 - .36 * (k * .755 % 1)
        w.petals(GREEN, (x, h, .15), .07, 3, .01, k, .4)
        w.petals(WHITE, (x + .04, h + .03, .18), .036, 4, .012, k, .6)
    if m.full:
        garland(w)
        ribbon(w)


def offerings(m, place):
    """Flowers and green trails with violet bells on the gun, flowers on the plate; `place` as in the group."""
    ahead = tuple(p - q for p, q in zip(place(1, 0, 0), place(0, 0, 0)))
    gun = (('plain__b5286f', .44, .46, .035, .085), (ORANGE, .45, .48, .155, .08), (RED, .47, .53, .35, .075),
           (RED, .485, .47, .31, .075), (RED, .495, .41, .36, .07), (VIOLET, .48, .43, .44, .05),
           (RED, .5, .1, .28, .05), (RED, .505, .04, .29, .05), (WHITE, .46, .07, .2, .045),
           (VIOLET, .47, .1, .23, .03),
           (VIOLET, .51, .35, .58, .03), (VIOLET, .5, .1, .6, .035), (VIOLET, .5, .2, .48, .03),
           (VIOLET, .5, .24, .31, .03))
    for seed, (mat, f, h, u, size) in enumerate(gun):
        for r, lift, count in ((1, 0, 9), (.72, .3, 7), (.4, .55, 5)) if size > .045 else ((1, 0, 5),):
            for k in range(count):
                a = math.tau * k / count + seed + lift
                petal = [place(f + o * size, h + q * r * size * math.sin(a + e), u + q * r * size * math.cos(a + e))
                         for q, e, o in ((.1, 0, lift), (.8, -.36, .25 + lift), (1, 0, .3 + lift),
                                         (.8, .36, .25 + lift))]
                both(m, shade(mat, 1 - lift * .5), petal, ahead)
    trails = (((.47, .5, .4), (.49, .44, .5), (.5, .36, .57), (.49, .22, .54), (.48, .08, .59)),
              ((.47, .3, .24), (.49, .24, .3), (.48, .17, .38), (.48, .2, .48)))
    for trail in trails:
        for p, q in zip(trail, trail[1:]):
            m.beam(GREEN, place(*p), place(*q), .006)
            for k in range(5):
                c = tuple(v + (w - v) * k / 5 for v, w in zip(p, q))
                a = 2.4 * k + 9 * p[2]
                tips = [(c[0] + .02, c[1] + r * math.sin(a + e), c[2] + r * math.cos(a + e)) for r,
                        e in ((.04, -.5), (.068, 0), (.04, .5))]
                both(m, LILY, [place(*e) for e in (c, *tips)], ahead)
