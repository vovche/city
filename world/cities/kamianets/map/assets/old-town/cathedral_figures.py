"""Statues of the cathedral: robed saints, children on scrolls, flaming vases.

Gestures and the drawing of the folds are simplified from the photographs, faces are left smooth.
"""
from math import cos, pi, sin

from town_kit import ring
from cathedral_parts import FIGURE, GRES_DARK, ball, skin, tube

# Height of a ring, its shift to the side and forward, half widths and depth of the folds; the figure is 2.25 high.
ROBE = ((0, .02, 0, .3, .25, .05), (.12, .02, 0, .31, .25, .055), (.5, .04, .01, .28, .22, .05), (.85, .06, .02, .27, .21, .04),
        (1.1, .06, 0, .27, .19, .03), (1.32, .03, 0, .22, .16, .02), (1.56, 0, .01, .26, .18, .015),
 (1.72, -.01, 0, .3, .155, .008),
        (1.82, 0, 0, .19, .12, 0), (1.88, 0, .01, .085, .085, 0), (1.97, .01, .03, .08, .085, 0))
CLOAK = ((.3, .1, -.12, .3, .15, .05), (.7, .1, -.1, .33, .2, .05), (1.1, .07, -.08, .33, .2, .04),
         (1.45, .02, -.07, .33, .19, .03),
         (1.7, 0, -.05, .34, .17, .015), (1.83, 0, -.03, .2, .12, 0))
RAISED = ((1, (.46, 1.72, .06), (.5, 2.16, .16)), (-1, (-.42, 1.36, .06), (-.2, 1.14, .3)))
READING = ((1, (.42, 1.36, .08), (.08, 1.42, .32)), (-1, (-.42, 1.34, .06), (-.12, 1.28, .32)))
OPEN = ((1, (.52, 1.5, .1), (.82, 1.46, .24)), (-1, (-.54, 1.46, .08), (-.84, 1.52, .22)))
FOLDED = ((1, (.4, 1.24, .2), (.1, 1.42, .33)), (-1, (-.4, 1.2, .2), (-.12, 1.3, .35)))
# Our Lady: the hip swings to one side, the hem is wide, the cloak flies off to the other side.
WINDY = ((0, .08, .02, .36, .27, .06), (.1, .09, .02, .35, .26, .06), (.4, .12, .04, .31, .24, .055),
         (.75, .13, .07, .29, .23, .05), (1, .09, .06, .28, .2, .035), (1.25, .02, .03, .23, .16, .02),
         (1.5, -.02, .02, .26, .18, .012), (1.7, -.02, 0, .29, .155, .006), (1.82, 0, 0, .18, .12, 0),
         (1.88, 0, .01, .085, .085, 0), (1.97, .01, .03, .08, .085, 0))
FLYING = ((.3, -.42, -.12, .1, .07, .03), (.42, -.44, -.12, .2, .1, .05), (.7, -.33, -.12, .25, .11, .05),
          (1, -.2, -.1, .25, .13, .04), (1.35, -.06, -.08, .28, .17, .025), (1.65, 0, -.05, .33, .17, .012),
          (1.82, 0, -.03, .2, .12, 0))
# A canon under a wide cape that falls over both arms.
GOWN = ((0, 0, 0, .37, .27, .06), (.12, 0, 0, .37, .27, .06), (.45, .02, .01, .35, .25, .055), (.8, .03, .03, .34, .25, .045),
        (1.05, .02, .04, .33, .24, .035), (1.3, 0, .03, .33, .23, .025), (1.55, 0, .02, .34, .2, .015),
        (1.7, 0, 0, .33, .17, .008), (1.79, 0, 0, .22, .13, 0), (1.84, 0, .01, .1, .09, 0), (1.93, .01, .03, .085, .085, 0))
CAPE = ((.62, .03, -.1, .5, .17, .07), (.8, .03, -.09, .53, .21, .065), (1.15, .01, -.06, .54, .24, .05),
        (1.48, 0, -.04, .54, .23, .03), (1.68, 0, -.03, .48, .18, .015), (1.79, 0, -.02, .28, .14, 0))


def figure(m, c, y, height, look, mat=FIGURE, arms=READING, cap=False, robe=ROBE, cloak=CLOAK, sink=0.0):
    """A robed figure with a cloak behind it; `arms`: (side, elbow, hand) in the frame of the body.

    `sink`: how much deeper than usual the head sits between the shoulders."""
    k = height / 2.25

    def at(s, h, o):
        return c[0] + k * (s * look[1] + o * look[0]), y + k * h, c[1] + k * (o * look[1] - s * look[0])

    def loft(rows, sides):
        turn = 2 * pi / sides
        skin(m, mat, [[at(s + (a + e * cos(5 * t * turn + h * 2.2)) * cos(t * turn), h,
                          o + (b + e * cos(5 * t * turn + h * 2.2)) * sin(t * turn))
                       for t in range(sides)] for h, s, o, a, b, e in rows])
    if not m.full:
        loft([robe[0], CAPE[1], CAPE[3], robe[9]] if cloak is CAPE else [robe[i] for i in (0, 4, 7, 9)], 4)
        ball(m, mat, at(.01, 2.1 - sink, .03), .14 * k, 4)
        for sign, elbow, hand in arms:
            if hand[1] > 1.45:
                m.beam(mat, at(sign * .25, 1.68, 0), at(*hand), .14 * k)
        return
    loft(robe, 17)
    if cloak:
        loft(cloak, 15)
    face = at
    at = lambda s, h, o: face(s, h - sink * (h > 1.8), o)
    head = [(1.93, .06, .07), (1.99, .095, .105), (2.08, .112, .128), (2.17, .105, .122), (2.24, .06, .07)]
    skin(m, mat, [[at(.01 + a * cos(t * pi / 5), h, .035 + b * sin(t * pi / 5)) for t in range(10)] for h, a, b in head])
    skin(m, mat, [[at(.01 + a * cos(t * pi / 4), h, -.03 + a * sin(t * pi / 4)) for t in range(8)]
                  for h, a in ((1.84, .08), (1.98, .13), (2.12, .135), (2.25, .09))])
    ball(m, mat, at(.01, 1.965, .12), .06 * k, 6)
    if cap:
        skin(m, mat, [[at(.01 + a * cos(t * pi / 2 + pi / 4), h, .02 + a * sin(t * pi / 2 + pi / 4)) for t in range(4)]
                      for h, a in ((2.16, .14), (2.29, .165), (2.35, .03))])
    for sign, elbow, hand in arms:
        tube(m, mat, [(at(sign * .22, 1.7, 0), .1 * k), (at(sign * .3, 1.66, .01), .115 * k), (at(*elbow), .1 * k),
                      (at(*(elbow[i] + (hand[i] - elbow[i]) * .7 for i in range(3))), .085 * k), (at(*hand), .05 * k)])
        tip = tuple(hand[i] + (hand[i] - elbow[i]) * .22 for i in range(3))
        tube(m, mat, [(at(*hand), .045 * k), (at(*tip), .035 * k)], 5)
    for sign in (-1, 1):
        ball(m, mat, at(.03 + sign * .13, .03, .24), .08 * k, 6)


def seat(m, mat, at, turn):
    """A tall ribbed shell: upright in front, falling away to one side, with a scroll at its head."""
    rows = ((0, -.36, .74, .3), (.22, -.35, .7, .3), (.5, -.33, .56, .27), (.76, -.3, .36, .23),
            (.93, -.24, .16, .18), (1, -.15, .05, .1))
    n = 18
    line = []
    for h, near, far, deep in rows:
        mid, half = (near + far) / 2, (far - near) / 2
        wave = lambda t: 1 + .16 * cos(7 * t + 5 * h) * (h < .95)
        line.append([at(turn * (mid + half * cos(t)), h, deep * wave(t) * sin(t)) for t in (2 * pi * k / n for k in range(n))])
    skin(m, mat, line, (False, True))
    for o in (-.15, 0, .15):
        tube(m, mat, [(at(turn * -.32, 0, o), .08), (at(turn * -.32, .66, o), .07)], 5)
    for r, wide in ((.16, .21), (.07, .24)):
        tube(m, mat, [(at(turn * -.33, .76, -wide), r), (at(turn * -.33, .76, wide), r)], 9)


def child(m, c, y, height, look, mat=GRES_DARK, turn=1):
    """A plump curly angel with folded arms high on a ribbed shell, one leg tucked in and one hanging."""
    k = height / 1.95

    def at(s, h, o):
        return c[0] + k * (s * look[1] + o * look[0]), y + k * h, c[1] + k * (o * look[1] - s * look[0])
    way = turn if look[0] > 0 else -turn
    if not m.full:
        skin(m, mat, [[at(way * s, h, o) for s, o in ((a, -.24), (b, -.24), (b, .24), (a, .24))]
                      for h, a, b in ((0, -.4, .72), (.95, -.26, .16), (1.5, -.14, .1))], (False, True))
        ball(m, mat, at(-way * .04, 1.72, 0), .2 * k, 4)
        return
    seat(m, mat, at, way)
    rows = ((.92, .02, .15, .14), (1, 0, .2, .18), (1.12, -.02, .19, .175), (1.28, -.03, .17, .15), (1.42, -.04, .18, .13),
            (1.5, -.04, .12, .1), (1.56, -.04, .085, .085))
    skin(m, mat, [[at(way * s + a * cos(t * pi / 5), h, b * sin(t * pi / 5)) for t in range(10)] for h, s, a, b in rows])
    head = lambda r, h, a: at(-way * .05 + r * cos(a), h, .03 + r * sin(a))
    skin(m, mat, [[head(r, h, t * pi / 5) for t in range(10)]
                  for h, r in ((1.5, .07), (1.57, .15), (1.68, .185), (1.8, .16), (1.88, .06))])
    curls = ((1.6, .13), (1.68, .18), (1.79, .185), (1.89, .13), (1.95, .03))
    lock = lambda i, r, t: r * (1 + .18 * cos(2.5 * t + 2 * i))
    skin(m, mat, [[at(-way * .05 + lock(i, r, t) * cos(t * pi / 5), h, -.03 + lock(i, r, t) * sin(t * pi / 5)) for t in range(10)]
                  for i, (h, r) in enumerate(curls)])
    for sign in (-1, 1):
        tube(m, mat, [(at(sign * .17 - way * .03, 1.42, 0), .08 * k), (at(sign * .28 - way * .03, 1.22, .09), .078 * k),
                      (at(-sign * .06 - way * .03, 1.25 + .05 * sign, .23), .055 * k)], 6)
    for line in (((.1, 1, .06, .12), (-.24, 1.02, .2, .115), (-.3, .98, .24, .09), (.02, .86, .3, .055)),
                 ((.1, .98, .08, .12), (.17, .9, .3, .1), (.12, .6, .33, .055), (.1, .54, .4, .045))):
        tube(m, mat, [(at(way * s, h, o), r * k) for s, h, o, r in line], 6)


def urn(m, c, y, height, mat=FIGURE):
    """Stone vase with a carved flame."""
    k = height / 2
    n = 12 if m.full else 5
    rows = [(.24, 0), (.24, .12), (.13, .2), (.12, .36), (.2, .5), (.17, .62), (.22, .78), (.38, .88), (.4, 1.02), (.2, 1.12),
            (.12, 1.24),
            (.16, 1.32)]
    ring(m, mat, c, [(r * k, y + h * k + i * 1e-4) for i, (r, h) in enumerate(rows if m.full else rows[::3] + rows[-1:])], n)
    turns = [2 * pi * t / n for t in range(n)]
    lick = lambda h, r, t: k * r * (1 + .22 * cos(4 * t + 3 * h))
    skin(m, mat, [[(c[0] + lick(h, r, t) * cos(t), y + h * k, c[1] + lick(h, r, t) * sin(t)) for t in turns]
                  for h, r in ((1.3, .12), (1.5, .19), (1.75, .13), (2, .02))])
