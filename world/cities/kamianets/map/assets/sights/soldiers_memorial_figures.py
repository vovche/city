"""The gilded group of the common grave: a soldier who throws a grenade behind one who kneels with a submachine gun.

Measured on photograph c12-hrush-74/02 (its only view): the thrower stands upright in a belted greatcoat with two
turned-down lapels, shoulder straps and a helmet; his right arm is bent up at the elbow and holds a stick grenade, the
left fist lies at the waist, a knot of cloth hangs at the belt. The other kneels before him, bent forward over his gun
with a drum and a slotted jacket, a bag on his hip, the boot behind him; both look to the right of the viewer. From the
plate to the helmet 2.1 m, to the grenade 2.35 m;
the numbers here are 1.08 times smaller (SIZE in soldiers_memorial).
guess: everything that faces away from the camera (plain backs of the coats with a fold, boots under the hem).
Places are (f towards the viewer, h up, u to the right of the viewer), in metres from the middle of the black plate.
"""
import math
from functools import lru_cache

from lion_stairs_figure import uvs
from lion_stairs_skin import ball, limb, skin
from park_memorial_cloth import crease, crest, smooth, true
from park_memorial_figure import FACE, Cast
from sight_kit import shade
from soldiers_memorial_gear import gear

GOLD = 'metal_painted__c8962f'


class Head:
    """A face under a steel helmet: `c` its middle, turned by `yaw` from the viewer to the right, bowed by `bow`."""

    def __init__(self, c, yaw, bow, size):
        self.c, self.size = c, size
        self.y, self.b = (math.cos(math.radians(yaw)), math.sin(math.radians(yaw))), \
            (math.cos(math.radians(bow)), math.sin(math.radians(bow)))
        self.strap = [limb((.012, .03, s * .088), .0075, (.052, -.104, s * .024), .0075) for s in (1, -1)]
        self.neck = limb((-.03, -.06, 0), .058, (-.045, -.2, 0), .07)

    def inner(self, f, h, u):
        f, h, u = (p - q for p, q in zip((f, h, u), self.c))
        f, u = f * self.y[0] + u * self.y[1], u * self.y[0] - f * self.y[1]
        f, h = f * self.b[0] - h * self.b[1], f * self.b[1] + h * self.b[0]
        return f / self.size, h / self.size, u / self.size

    def outer(self, f, h, u):
        f, h, u = f * self.size, h * self.size, u * self.size
        f, h = f * self.b[0] + h * self.b[1], h * self.b[0] - f * self.b[1]
        return f * self.y[0] - u * self.y[1] + self.c[0], h + self.c[1], u * self.y[0] + f * self.y[1] + self.c[2]

    def __call__(self, f, h, u):
        p = self.inner(f, h, u)
        return min(FACE(*p), self.neck(*p), *(strap(*p) for strap in self.strap)) * self.size


def joined(a, b, seam):
    """Two bodies that melt into one another."""
    gap = max(0.0, 1 - abs(a - b) / seam)
    return min(a, b) - gap * gap * seam / 4


def cuff(a, ra, b, rb):
    """The wide turned-back end of a sleeve, cut off flat at b."""
    bar, d = limb(a, ra, b, rb), [q - p for p, q in zip(a, b)]
    long = math.sqrt(sum(v * v for v in d))
    return lambda *p: -joined(-bar(*p), -sum((v - w) * e for v, w, e in zip(p, b, d)) / long, .03)


def fist(c, along, out, r=.05):
    """A closed hand round something that runs `along`; the knuckles look `out`."""
    at = lambda a, o: tuple(p + q * a + w * o for p, q, w in zip(c, along, out))
    rows = [(.03, ball(c, (r, r * 1.02, r)))]
    for k in range(4):
        a = (k - 1.5) * r * .52
        rows.append((.006, limb(at(a, r * .62), r * .31, at(a + .002, r * .98), r * .27)))
    return rows


THROWER = Cast(
    (.1, ball((-.15, 1.43, .2), (.15, .25, .235))), (.07, limb((-.17, 1.575, .0), .075, (-.17, 1.575, .4), .075)),
    (.06, limb((-.15, 1.6, .18), .07, (-.13, 1.68, .185), .072)),
    (.09, ball((-.15, 1.27, .2), (.135, .15, .17))), (.1, limb((-.16, 1.13, .2), .165, (-.17, .75, .21), .2)),
    (.12, limb((-.17, 1.0, .12), .14, (-.24, .05, .08), .17)), (.12, limb((-.16, 1.0, .3), .15, (-.14, .05, .52),
                                                                          .155)))
THROW_ARMS = (
    limb((-.16, 1.56, -.02), .098, (-.13, 1.51, -.31), .094), limb((-.13, 1.51, -.31), .094, (-.1, 1.74, -.43), .074),
    cuff((-.11, 1.66, -.39), .08, (-.088, 1.845, -.47), .104),
    limb((-.16, 1.555, .42), .1, (-.13, 1.29, .665), .092), limb((-.13, 1.29, .665), .092, (-.04, 1.237, .63), .08),
    cuff((-.1, 1.27, .65), .086, (.015, 1.203, .602), .108))
KNEELER = Cast(
    (.1, limb((.06, .48, -.1), .2, (.17, .73, .19), .195)), (.08, limb((.17, .7, .2), .17, (.17, .68, .35), .13)),
    (.08, limb((.2, .82, .02), .1, (.12, .81, .42), .1)),
    (.05, limb((.17, .82, .24), .08, (.19, .94, .28), .075)),
    (.12, limb((.02, .42, -.14), .2, (.1, .1, -.13), .17)), (.1, limb((.0, .1, -.1), .14, (-.02, .09, -.25), .11)),
    (.1, limb((.02, .36, .0), .16, (.24, .42, .3), .1)), (.05, limb((.24, .42, .3), .1, (.2, .1, .37), .07)),
    (.08, limb((.2, .32, -.12), .09, (.29, .03, .0), .05)))
KNEEL_ARMS = (limb((.23, .81, .0), .112, (.27, .58, -.2), .108), limb((.27, .58, -.2), .108, (.32, .47, -.12), .078),
              cuff((.3, .52, -.155), .088, (.35, .405, -.07), .1),
              limb((.08, .81, .44), .105, (.14, .55, .54), .1), limb((.14, .55, .54), .1, (.27, .35, .47), .07))
BOOTS = Cast(
    (.02, limb((-.02, .09, -.2), .075, (-.05, .13, -.38), .062)), (.03, limb((-.05, .15, -.37), .058,
                                                                             (-.05, .04, -.42), .05)),
    (.02, limb((.22, .2, .37), .066, (.22, .06, .36), .06)), (.03, limb((.22, .045, .36), .05, (.33, .035, .43), .04)),
    (.02, limb((-.24, .3, .08), .07, (-.24, .06, .08), .065)), (.02, limb((-.14, .3, .54), .07, (-.14, .06, .55),
                                                                          .065)))
SMALL = Cast(
    (.02, limb((-.09, 1.8, -.462), .05, (-.085, 1.88, -.462), .045)),
    *fist((-.085, 1.925, -.462), (0, 1, 0), (.75, 0, .66), .05),
    (.02, limb((.02, 1.2, .6), .055, (.06, 1.19, .54), .05)), *fist((.07, 1.2, .525), (0, 1, 0), (.9, 0, -.44), .055),
    (.02, limb((.34, .42, -.09), .055, (.37, .38, -.02), .05)),
    *fist((.375, .385, .01), (0, 1, 0), (.6, .2, .77), .052),
    (.02, limb((.27, .35, .47), .055, (.34, .33, .46), .05)),
    *fist((.395, .315, .455), (0, -.15, .99), (.9, .4, 0), .056))
POUCHES = Cast((.02, ball((-.06, 1.235, .0), (.06, .062, .05))), (.01, ball((-.02, 1.2, .03), (.045, .07, .035))),
               (.01, ball((-.28, 1.2, .3), (.06, .08, .07))))
HEADS = Head((-.125, 1.8, .215), 42, -3, 1.06), Head((.235, 1.005, .37), 52, 4, 1.12)
# Folds as they run over the front: (u, h) points, half width, height (below zero: a groove).
ON_THROWER = (
    (((.17, 1.62), (.2, 1.5), (.15, 1.38), (.14, 1.28)), .016, -.016),
    (((.0, 1.5), (.06, 1.38), (.1, 1.29)), .04, .016),
    (((-.05, 1.44), (.03, 1.34)), .035, .014), (((.4, 1.44), (.35, 1.36), (.34, 1.28)), .035, -.014),
    (((.1, 1.23), (.06, 1.05), (.0, .8)), .035, .022), (((.16, 1.23), (.15, 1.05), (.14, .8)), .035, -.016),
    (((.24, 1.22), (.25, 1.0)), .035, .018), (((.34, 1.23), (.4, .95), (.5, .6), (.56, .2)), .04, .024),
    (((.42, 1.05), (.55, .7), (.63, .3)), .035, -.018),
    (((-.1, 1.62), (-.14, 1.53), (-.12, 1.45)), .025, .012), (((-.2, 1.59), (-.24, 1.5), (-.22, 1.43)), .03, .014),
    (((-.28, 1.63), (-.36, 1.6), (-.41, 1.53)), .028, .014), (((-.33, 1.68), (-.42, 1.66)), .025, .01),
    (((.52, 1.5), (.56, 1.38), (.52, 1.28)), .03, .014), (((.73, 1.34), (.63, 1.33), (.56, 1.27)), .026, .016),
    (((.75, 1.27), (.66, 1.26), (.6, 1.22)), .024, .014))
ON_KNEELER = (
    (((-.06, .98), (-.14, .86), (-.16, .74)), .035, .016), (((-.28, .72), (-.18, .7), (-.08, .74)), .03, .022),
    (((-.3, .64), (-.2, .62), (-.1, .66)), .028, .02), (((-.28, .54), (-.18, .54), (-.1, .6)), .028, .018),
    (((-.2, .46), (-.1, .48)), .025, .014), (((.02, .82), (.02, .68), (-.04, .56)), .035, -.018),
    (((.22, .9), (.16, .74), (.06, .6)), .016, -.014), (((.38, .88), (.34, .74), (.24, .62)), .035, .016),
    (((.48, .84), (.53, .7)), .03, .013), (((.44, .72), (.54, .64), (.62, .64)), .028, .016),
    (((-.14, .34), (-.2, .18), (-.27, .03)), .04, .026), (((-.02, .34), (-.05, .2), (-.14, .03)), .04, .028),
    (((.08, .32), (.03, .16), (.0, .03)), .035, .024), (((-.08, .32), (-.13, .16), (-.2, .03)), .03, -.018))


def sleeves(arms, f, h, u):
    return min(arm(f, h, u) for arm in arms)


def thrower(f, h, u):
    """The standing coat: folds, the belt, the hem above the boots."""
    if u < -.58 or u > .8 or f > .3:
        return 9.0
    body = THROWER(f, h, u)
    if abs(body) < .1:
        body += .016 * smooth(1.34, 1.29, h) * smooth(1.18, 1.23, h)
        turn = math.atan2(u - .24, -f - .1)
        body -= (1 - smooth(-.16, -.06, f)) * .018 * smooth(1.2, .7, h) * crest(9 * turn)
    hem = .17 - .15 * smooth(.3, .5, u) * smooth(-.16, -.06, f) - h
    out = joined(max(body, hem), sleeves(THROW_ARMS, f, h, u), .045)
    return out - crease(ON_THROWER, u, h) * smooth(-.16, -.06, f) if abs(out) < .1 else out


def kneeler(f, h, u):
    """The kneeling coat, spread over the plate behind the knee."""
    if h > 1.15 or u < -.5:
        return 9.0
    body = KNEELER(f, h, u)
    if abs(body) < .1:
        body -= (1 - smooth(.02, .14, f)) * .016 * crest(34 * u + 6 * h)
    out = joined(body, sleeves(KNEEL_ARMS, f, h, u), .04)
    return out - crease(ON_KNEELER, u, h + .05 * smooth(.5, .7, h)) * smooth(.02, .14, f) if abs(out) < .1 else out


def cloth(f, h, u):
    return min(thrower(f, h, u), kneeler(f, h, u))


def whole(f, h, u):
    return min(cloth(f, h, u), SMALL(f, h, u), BOOTS(f, h, u), POUCHES(f, h, u), *(head(f, h, u) for head in HEADS))


@lru_cache(None)
def front(u, h, body=cloth):
    """How far towards the viewer the cloth reaches at (u, h)."""
    f = .6
    while f > -.18 and body(f, h, u) > 0:
        f -= .008
    return f


@lru_cache(2)
def sculpt(full):
    """Triangles of the group: (points, the side they are seen from, normals)."""
    low, high = (-.48, -.03, -.58), (.56, 2.05, .8)
    under = lambda f, h, u: h < -.01
    if not full:
        body = lambda *p: whole(*p) - .006
        return true(skin(body, low, high, .078, under), body, .01)
    heads = lambda *p: min(head(*p) for head in HEADS)
    out = true(skin(cloth, low, high, .0325, lambda *p: under(*p) or heads(*p) < -.02 or SMALL(*p) < -.02), cloth)
    hidden = lambda *p: cloth(*p) < -.01 or under(*p)
    for head in HEADS:
        c, r = head.c, .172 * head.size
        out += true(skin(head, [v - r for v in c], [v + r for v in c], .0145, hidden), head, .002)
    for a, b in (((-.17, 1.76, -.54), (.0, 2.0, -.38)), ((-.0, 1.12, .44), (.16, 1.28, .68)),
                 ((.28, .3, -.15), (.46, .48, .09)), ((.25, .23, .37), (.48, .41, .55))):
        out += true(skin(SMALL, a, b, .0155, hidden), SMALL, .002)
    out += true(skin(BOOTS, (-.34, -.03, -.5), (.4, .32, .64), .024, hidden), BOOTS)
    return out + true(skin(POUCHES, (-.36, 1.1, -.08), (.06, 1.32, .39), .018, hidden), POUCHES)


def group(m, place, turn):
    """`place(f, h, u)` gives the point on the map, `turn` a direction there."""
    rows = [(GOLD, *row) for row in sculpt(m.full)]
    rows += gear(m.full, front, (thrower, kneeler, THROWER, KNEELER), HEADS, GOLD, shade(GOLD, .8))
    for mat, pts, away, normals in rows:
        pts, away = [place(*p) for p in pts], turn(away)
        m.face(mat, pts, away, *((uvs([(p, None) for p in pts], away), [turn(n) for n in normals]) if normals else ()))
