"""The gilded figure of the common grave: a man in a long coat and a cloak, his bare head bowed, one knee bent.

From photographs a-shev-26/00, 03, 04: about 2 m high on a gilded plate; the head is bowed and turned to the right
of the viewer, a turned-down collar with two points, a bundle of cloth round the shoulders, a belted coat whose folds
run from the belt to the bent knee and from the knee to the hem, a round helmet held against the thigh, the other hand
on two leafy branches that rise in an open bow from a bundle on the plate; the cloak hangs behind the helmet as a broad
sheet with a turned-up corner, one boot under the hem.
guess: the back (the cloak falls straight to the plate), the depth of everything.
Places are (f ahead, h up, u to the right of who looks at it), in metres.
"""
import math
import random
from functools import lru_cache

from lion_stairs_figure import uvs
from lion_stairs_skin import Clay, ball, gradient, limb, pipe, skin
from park_memorial_cloth import crease, crest, sleeve, smooth, true

GOLD, SHADE = 'metal_painted__cf9f36', 'metal_painted__b98a2c'
HEAD, TURN, BOW, SIZE = (.075, 1.765, -.055), math.radians(24), math.radians(28), 1.16
PLATE, GROW = .2, 1.07


class Cast(Clay):
    """Clay whose two sides differ."""

    def __call__(self, f, h, u):
        out = 9.0
        for seam, body in self.rows:
            far = body(f, h, u)
            if seam > 0:
                gap = max(0.0, 1 - abs(out - far) / seam)
                out = min(out, far) - gap * gap * seam / 4
            else:
                gap = max(0.0, 1 - abs(out + far) / -seam)
                out = max(out, -far) - gap * gap * seam / 4
        return out


COAT = Cast(
    (.1, ball((0, 1.36, -.05), (.145, .25, .215))), (.08, limb((-.02, 1.47, -.25), .09, (-.02, 1.48, .16), .09)),
    (.07, ball((.0, 1.2, -.05), (.135, .14, .185))), (.09, ball((0, 1.0, -.06), (.165, .2, .225))),
    (.12, limb((-.02, .95, -.12), .18, (.05, .06, -.2), .22)),                    # the standing leg under the coat
    (.09, limb((.03, .97, .02), .145, (.31, .69, .18), .085)),                    # the thigh and the bent knee
    (.08, limb((.31, .68, .18), .088, (.24, .32, .19), .095)),
    (.14, limb((.1, .85, -.04), .13, (.2, .3, .0), .13)), (.12, limb((.14, .5, -.06), .14, (.17, .08, -.12), .15)),
    (.03, limb((-.01, 1.5, -.05), .11, (.02, 1.61, -.055), .078)))
CLOAK = Cast(
    (.1, limb((-.11, 1.46, -.25), .09, (-.16, .1, -.38), .13)), (.12, limb((-.14, 1.5, .0), .1, (-.22, .1, 0), .15)),
    (.1, limb((-.11, 1.44, .19), .09, (-.15, .1, .235), .12)),
    (.05, limb((-.03, 1.55, -.28), .045, (-.12, 1.6, -.1), .06)),
    (.05, limb((-.12, 1.6, -.1), .06, (-.05, 1.62, .1), .06)), (.03, limb((-.05, 1.62, .06), .06, (0, 1.58, .2), .05)),
    (.02, limb((.04, 1.55, .06), .03, (.02, 1.63, .15), .035)),
    (.05, ball((.06, -.02, .1), (.24, .12, .24))))                                # the rough ground under the hem
ARMS = (((-.0, 1.45, -.3), .092, (.0, 1.1, -.445), .082), ((.0, 1.1, -.445), .082, (.12, .86, -.425), .066)), \
    (((-.0, 1.45, .2), .09, (.0, 1.15, .3), .082), ((.0, 1.15, .3), .082, (.17, .98, .31), .062))
# Folds of the cloth as they run over the front: (u, h) points, half width, height (below zero: a groove).
SKIRT = (
    (((-.2, 1.12), (-.195, .9), (-.17, .8)), .035, -.018), (((-.2, 1.54), (-.21, 1.2)), .03, -.013),
    (((-.02, 1.08), (-.11, .93), (.02, .84)), .05, .022), (((-.16, .84), (-.02, .8), (.2, .74)), .06, .02),
    (((.2, .72), (.21, .55), (.17, .31)), .055, .032), (((.12, .72), (.12, .52), (.1, .3)), .05, .026),
    (((-.04, .8), (.04, .52), (.01, .24)), .06, .03), (((-.14, .8), (-.05, .5), (-.07, .16)), .06, .03),
    (((-.3, .62), (-.24, .38), (-.17, .12)), .055, .03), (((-.27, .98), (-.33, .72), (-.36, .1)), .055, .03),
    (((-.22, .74), (-.16, .45), (-.13, .2)), .04, -.022), (((.06, .7), (.075, .5), (.05, .28)), .035, -.02),
    (((-.29, 1.36), (-.17, 1.22)), .045, .016), (((-.2, 1.24), (-.05, 1.2), (.1, 1.27)), .045, .016),
    (((.14, 1.42), (.12, 1.24)), .045, .016), (((.13, 1.36), (.02, 1.28)), .04, .012))
CREASES = (
    (((-.52, 1.1), (-.4, 1.18), (-.35, 1.26)), .04, .02), (((-.53, 1.04), (-.42, 1.06), (-.37, 1.12)), .035, .02),
    (((-.51, .96), (-.4, 1.0)), .035, .016), (((-.36, 1.44), (-.42, 1.26), (-.5, 1.16)), .04, .014),
    (((.2, 1.24), (.3, 1.2), (.38, 1.21)), .04, .02), (((.2, 1.12), (.29, 1.13), (.38, 1.15)), .035, .02),
    (((.25, 1.04), (.36, 1.09)), .035, .016), (((.22, 1.45), (.28, 1.3), (.35, 1.22)), .04, .014))
SMALL = Cast(
    (.012, ball((.23, .975, .17), (.13, .128, .128))), (.008, ball((.215, .975, .095), (.134, .132, .022))),
    (.02, limb((.17, 1.0, .37), .042, (.27, .96, .335), .036)),
    *((.008, limb((.27, .985 - .03 * k, .335), .017, (.36, .985 - .034 * k, .25 - .012 * k), .013))
      for k in range(4)),
    (.02, limb((.13, .87, -.41), .045, (.19, .79, -.39), .042)),
    *((.008, limb((.21, .815 - .027 * k, -.42), .016, (.255, .79 - .027 * k, -.34), .013))
      for k in range(4)),
    (.03, limb((.2, .4, .2), .062, (.21, .12, .235), .058)),
    (.03, limb((.2, .055, .24), .06, (.37, .04, .32), .048)),
    (.03, limb((0, 1.54, -.045), .07, (.045, 1.69, -.05), .06)))
FACE = Clay(                                                # from the middle of the head: ahead, up, aside
    (.05, ball((-.012, .04, 0), (.1, .098, .08))), (.05, ball((.032, -.045, 0), (.062, .083, .06))),
    (.02, limb((.076, .043, .0), .017, (.064, .038, .045), .016)),
    (.022, limb((.086, .03, 0), .008, (.103, -.014, 0), .0105)), (.014, ball((.092, -.018, 0), (.014, .009, .016))),
    (.02, ball((.076, -.044, 0), (.02, .022, .026))),
    (-.014, ball((.099, .017, .033), (.02, .014, .02))),
    (.01, ball((.071, .013, .033), (.0135, .0125, .017))),
    (.008, limb((.093, -.043, 0), .007, (.081, -.046, .021), .005)),
    (.008, limb((.091, -.058, 0), .008, (.08, -.057, .018), .005)),
    (.02, ball((.074, -.092, 0), (.024, .02, .026))),
    (.012, ball((-.008, .004, .079), (.016, .028, .009), 14)))
HAIR = ball((-.018, .054, 0), (.104, .1, .086))


def face(f, h, u):
    """The head, bowed and turned: distance to its skin and hair."""
    f, h, u = f - HEAD[0], h - HEAD[1], u - HEAD[2]
    f, u = f * math.cos(TURN) + u * math.sin(TURN), u * math.cos(TURN) - f * math.sin(TURN)
    f, h = (f * math.cos(BOW) - h * math.sin(BOW)) / SIZE, (f * math.sin(BOW) + h * math.cos(BOW)) / SIZE
    u /= SIZE
    edge = .052 - h + .45 * max(f, 0) - 1.1 * max(-f - .01, 0) - .3 * u * (f > 0)
    hair = max(HAIR(f, h, u), edge) + .003 * math.sin(85 * u + 45 * f)
    skin_ = FACE(f, h, u)
    gap = max(0.0, 1 - abs(skin_ - hair) / .018)
    return (min(skin_, hair) - gap * gap * .0045) * SIZE


def sheet(f, h, u):
    """The cloak that hangs from the shoulder on the helmet side: a broad sheet with a turned-up lower corner."""
    edge = .265 + .135 * smooth(1.52, 1.15, h) + .05 * smooth(.95, .6, h) - .015 * smooth(.5, .43, h)
    hem = .56 - .65 * max(0, u - .25)
    ahead = -.03 + .09 * smooth(1.3, .9, h) + .025 * crest(42 * u + 5 * h)
    ahead += .11 * smooth(.66, .46, h) * smooth(.2, .4, u)                      # the corner turns up
    return .8 * max(abs(f - ahead) - .03, u - edge, .08 - u, hem - h, h - 1.52)


def cloth(f, h, u):
    """Coat, cloak and sleeves with their folds."""
    if h > 1.75:
        return 9.0
    coat = COAT(f, h, u)
    if abs(coat) < .1:
        front = smooth(-.02, .06, f)
        turn = math.atan2(u + .06, f + .16)
        coat -= front * crease(SKIRT, u, h) + (1 - front) * .016 * smooth(1.16, .7, h) * crest(11 * turn - 3 * h)
    hem = .3 * smooth(-.04, .14, u) - .015 * crest(24 * u) - h
    coat = max(coat, hem) + .008 * max(0.0, 1 - abs(coat - hem) / .032) ** 2
    cloak = CLOAK(f, h, u)
    if abs(cloak) < .1:
        cloak -= .02 * smooth(1.5, 1.1, h) * smooth(.1, .25, h) * crest(38 * u + 3 * h + 5 * f)
        cloak -= .012 * smooth(1.5, 1.58, h) * crest(60 * u + 45 * h)
    arms = min(sleeve(rows, f, h, u) for rows in ARMS)
    if abs(arms) < .1:
        arms -= crease(CREASES, u, h) * smooth(-.06, .02, f)
    return min(coat, cloak, arms, sheet(f, h, u))


def whole(f, h, u):
    return min(cloth(f, h, u), SMALL(f, h, u), face(f, h, u))


@lru_cache(None)
def front(u, h):
    """How far ahead the cloth reaches at (u, h)."""
    f = .5
    while f > -.2 and cloth(f, h, u) > 0:
        f -= .01
    return f


def patch(corners, lift, cuts=4):
    """A flat piece of cloth that lies on the coat: triangles over the (u, h) corners, with an edge."""
    out = []
    for k in range(1, len(corners) - 1):
        a, b, c = corners[0], corners[k], corners[k + 1]
        at = lambda i, j: tuple(p + (q - p) * i / cuts + (r - p) * j / cuts for p, q, r in zip(a, b, c))
        for i in range(cuts):
            for j in range(cuts - i):
                out.append([at(i, j), at(i + 1, j), at(i, j + 1)])
                if i + j < cuts - 1:
                    out.append([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)])
    place = lambda p, d: (front(*(round(v, 4) for v in p)) + d, p[1], p[0])
    tris = []
    for tri in out:
        pts = [place(p, lift) for p in tri]
        tris.append((pts, (1, .2, 0), [gradient(COAT, (f - lift, h, u), .02) for f, h, u in pts] if cuts > 1 else None))
    middle = [sum(p[k] for p in corners) / len(corners) for k in (0, 1)]
    for a, b in zip(corners, corners[1:] + corners[:1]):
        steps = [tuple(p + (q - p) * k / cuts for p, q in zip(a, b)) for k in range(cuts + 1)]
        away = (0, (a[1] + b[1]) / 2 - middle[1], (a[0] + b[0]) / 2 - middle[0])
        for p, q in zip(steps, steps[1:]):
            tris.append(([place(p, lift), place(q, lift), place(q, -.03), place(p, -.03)], away, None))
    return tris


def trim():
    """The turned-down collar with its two pointed flaps, the buttons, the belt and its buckle."""
    out = patch([(-.2, 1.6), (-.165, 1.5), (-.062, 1.565), (-.09, 1.625)], .016)
    out += patch([(-.058, 1.565), (.03, 1.495), (.065, 1.585), (-.02, 1.625)], .016)
    for h in (1.47, 1.38, 1.29, 1.02, .92):
        ring = [(-.15 + .013 * math.cos(math.pi * k / 3), h + .013 * math.sin(math.pi * k / 3)) for k in range(6)]
        out += patch(ring, .012, 1)
    turns = [-.27 + .055 * k for k in range(9)]
    for a, b in zip(turns, turns[1:]):
        out += patch([(a, 1.14), (b, 1.14), (b, 1.19), (a, 1.19)], .014, 2)
    return out + patch([(-.1, 1.132), (-.035, 1.132), (-.035, 1.198), (-.1, 1.198)], .024, 2)


BRANCHES = (((-.2, .05), (-.115, .18), (-.075, .38), (-.095, .58), (-.19, .73), (-.35, .77)),
            ((-.4, .04), (-.47, .17), (-.495, .34), (-.49, .54), (-.45, .72)))


def garland(full):
    """Two leafy branches from a bundle on the plate to the hand, the brim of the helmet: bars, leaves."""
    dice = random.Random(5)
    stems, leaves = [], []

    def leaf(root, way, aside, spread, long, wide):
        """A flat leaf with a ridge, from `root` along `way`, turned out to one side by `spread`."""
        run = [math.cos(spread) * w + math.sin(spread) * a for w, a in zip(way, aside)]
        across = -run[1], run[0]
        point = lambda t, w, d: (root[0] + d, root[1] + run[1] * long * t + across[1] * w,
                                 root[2] + run[0] * long * t + across[0] * w)
        back, tip = point(0, 0, 0), point(1, 0, .006 + .014 * dice.random())
        ridge, left, right = point(.5, 0, .024), point(.5, wide, .008), point(.5, -wide, .008)
        leaves.extend(([back, left, ridge], [left, tip, ridge], [tip, right, ridge], [right, back, ridge]))

    for line in BRANCHES:
        rows = []
        for a, b in zip(line, line[1:]):
            count = max(1, round(math.dist(a, b) / (.034 if full else .15)))
            rows += [tuple(p + (q - p) * k / count for p, q in zip(a, b)) for k in range(count)]
        rows.append(line[-1])
        ahead = [max(.2, front(round(u, 3), round(h, 3)) + .025) for u, h in rows]
        for _ in range(3):
            ahead = [max(v, (ahead[max(k - 1, 0)] + ahead[min(k + 1, len(rows) - 1)]) / 2) for k, v in enumerate(ahead)]
        line3 = [(f, h, u) for f, (u, h) in zip(ahead, rows)]
        stems += pipe([(p, .02 if full else .06) for p in line3], 5 if full else 4)
        for k in range(len(rows) - 1 if full else 0):
            run = [q - p for p, q in zip(rows[k], rows[k + 1])]
            way = [v / math.hypot(*run) for v in run]
            aside = way[1], -way[0]
            for spread in (.55, -.55, .12 if k % 2 else -.15):
                turn = spread + dice.uniform(-.2, .2)
                leaf((line3[k][0] + (.004 if abs(spread) > .5 else .022), *line3[k][1:]), way, aside, turn,
                     dice.uniform(.1, .135), dice.uniform(.028, .036))
    for k in range(34 if full else 0):                    # the bundle at the foot
        u, h = -.43 + .25 * (k * .618 % 1), .035 + .075 * (k * .382 % 1)
        turn = math.pi * dice.uniform(-.12, 1.12)
        leaf((max(.26, front(round(u, 3), round(h, 3)) + .02) + .05 * dice.random(), h, u),
             (math.cos(turn), max(-.15, math.sin(turn))), (0, 0), 0, dice.uniform(.09, .13), .034)
    brim = [(math.pi * k / 10, .134) for k in range(21 if full else 0)]
    stems += pipe([((.23 + q * math.cos(a), .975 + q * math.sin(a), .095), .012) for a, q in brim], 5)
    return stems, leaves


@lru_cache(2)
def sculpt(full):
    """Triangles of the whole figure: (points, the side they are seen from, normals)."""
    low, high = (-.42, -.03, -.6), (.5, 2, .5)
    ground = lambda f, h, u: h < -.01
    if not full:
        body = lambda *p: whole(*p) - .008
        return true(skin(body, low, high, .082, ground), body, .01)
    out = true(skin(cloth, low, (.5, 1.76, .5), .0275,
                    lambda *p: ground(*p) or face(*p) < -.02 or SMALL(*p) < -.02), cloth)
    head = lambda *p: min(face(*p), SMALL(*p))
    out += true(skin(head, (-.1, 1.44, -.21), (.24, 2, .11), .012, lambda *p: cloth(*p) < -.012), head, .002)
    hidden = lambda *p: cloth(*p) < -.015 or ground(*p)
    for a, b, cell in (((.1, .8, .0), (.4, 1.14, .42), .0155), ((.1, .66, -.48), (.3, .84, -.28), .0145),
                       ((.1, -.03, .1), (.46, .42, .4), .019)):                    # helmet, other hand, boot
        out += true(skin(SMALL, a, b, cell, hidden), SMALL, .002)
    return out


def figure(m, f, s, o, y):
    """The figure and its plate; it looks out of the wall line `f`, y is the top of the pedestal."""
    f.block(m, GOLD, s - .51, s + .51, y - .01, y + PLATE - .03, o - .36, o + .44)
    if m.full:
        f.block(m, SHADE, s - .46, s + .47, y + PLATE - .04, y + PLATE, o - .32, o + .4)
    top = y + PLATE - .005
    place = lambda p: f.p(s + p[2] * GROW, top + p[1] * GROW, o + p[0] * GROW)
    turn = lambda n: (f.n[0] * n[0] + f.d[0] * n[2], n[1], f.n[1] * n[0] + f.d[1] * n[2])
    bar, leaves = garland(m.full)
    rows = [(GOLD, *row) for row in sculpt(m.full) + (trim() if m.full else [])]
    for tri in bar:
        pts, normals = zip(*tri)
        rows.append((SHADE, pts, tuple(map(sum, zip(*normals))), normals))
    for mat, pts, away, normals in rows:
        pts, away = [place(p) for p in pts], turn(away)
        m.face(mat, pts, away, *((uvs([(p, None) for p in pts], away), [turn(n) for n in normals]) if normals else ()))
    for tri in leaves:
        pts = [place(p) for p in tri]
        m.face(GOLD, pts, f.out)
        if tri[0][2] < -.4:                               # the outer branch is seen from behind too
            m.face(GOLD, pts, tuple(-v for v in f.out))
