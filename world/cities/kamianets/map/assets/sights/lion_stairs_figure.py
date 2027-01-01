"""The lying lion of the stairs, of painted concrete: a dull old bronze, darker in the hollows.

From photograph memory-square/02 (both lions, one in profile, one half from the front): it lies with its forearms flat on the
stone, thick round paws close together under the chin; the hips stand as a hump behind a sunken back; the hind foot shows
before the thigh, the tail lies round it. The head is as high as the rest of the animal is long to the hips: a straight
slope from the heavy brow to a blunt nose, whisker pads, an open dark mouth, a round chin; round ears set in the hair. The
mane sweeps back from the brow and falls in wavy locks to the paws. Both heads are turned towards the steps.
Colours of the photograph, sorted by light: 78,61,37 in the hollows, 120,104,82 in the middle, 151,136,114 where the sky
shines on it; the other lion, in the shade of the trees, 86,69,42.
guess: the size (2.4 m long, 1.2 m high, from the blocks of the pedestal), the turn of the heads (30 degrees), the tail.
"""
import math
from functools import lru_cache

from lion_stairs_skin import PLAIN, Clay, ball, gradient, limb, pipe, skin, split, strand
from swan_lake_parts import noise

BRONZE, HOLLOW, DARK = 'plain__75644a', 'plain__4b3d28', 'plain__271f17'
LOCKS = ('plain__75644a', 'plain__66563b', 'plain__7f6e52')
TURN, NECK, HEAD = math.radians(30), .42, (.16, .75)       # the head turns about f = NECK; its middle: ahead of that, up

BODY = Clay(
    (.1, ball((-.12, .33, 0), (.66, .33, .3))), (.12, ball((.36, .42, 0), (.36, .4, .3))),
    (.12, ball((-.86, .32, 0), (.3, .27, .25))), (.12, limb((-.8, .42, 0), .15, (.3, .6, 0), .19)),
    (.1, limb((-.82, .43, .2), .17, (-.5, .24, .33), .13)), (.08, ball((-.76, .27, .3), (.31, .25, .14), 12)),
    (.05, limb((-.9, .08, .37), .085, (-.45, .075, .4), .075)),
    (.1, ball((.32, .36, .25), (.21, .29, .13), -12)), (.09, limb((.2, .14, .3), .125, (.9, .115, .19), .1)))


def paw(f, s, k, full):
    """A broad paw: the back of the hand and four long thick toes with deep clefts."""
    toes = [(.007, limb((f - .1, .143 * k, s + u * .8), .046 * k, (f + .1 - 9 * u * u, .056 * k, s + u), .05 * k))
            for u in (-.111 * k, -.037 * k, .037 * k, .111 * k)]
    wrist = limb((f - .26, .118 * k, s + .037 * (f > 0)), .1 * k, (f - .08, .11 * k, s), .108 * k)
    blunt = [(.05, ball((f + .06, .06 * k, s), (.1, .07 * k, .145 * k)))]                    # seen from afar
    return Clay((.05, ball((f - .08, .09 * k, s), (.13, .105 * k, .125 * k))), (.06, wrist), *(toes if full else blunt))


FRONT, HIND = (1.05, .17, 1.0), (-.36, .41, .8)            # the paws: ahead, aside, size
WHOLE = [Clay(*BODY.rows, *((.06, paw(*q, full)) for q in (FRONT, HIND))) for full in (False, True)]


def by_paw(q, edge):
    """Is a place in the box of a paw, `edge` smaller than the box all round?"""
    return lambda f, h, s: q[0] - .28 + edge < f < q[0] + .25 and abs(abs(s) - q[1]) < .165 - edge and h < .25 - edge


CUT = ball((.37, -.255, 0), (.22, .055, .117), -7)            # the open mouth
FACE = Clay(                                               # ahead of the middle of the head, up, aside
    (.1, ball((0, .05, 0), (.24, .23, .2))), (.08, ball((.1, .12, 0), (.13, .11, .13))),
    (.08, ball((.08, -.1, .11), (.17, .16, .1))),
    (.07, limb((.16, .07, 0), .1, (.38, -.075, 0), .07)), (.05, ball((.33, -.135, .06), (.13, .085, .08), -8)),
    (.04, ball((.43, -.075, 0), (.055, .04, .07))),
    (.08, limb((.03, -.27, .07), .11, (.23, -.33, .035), .083)), (.05, ball((.27, -.355, 0), (.085, .07, .09))),
    (-.03, CUT), (.035, limb((.17, -.175, .1), .035, (.36, -.185, .075), .04)),               # the mouth, the lips over it
    (.03, limb((.12, -.24, .11), .035, (.215, -.262, .095), .028)),                         # its corners
    (-.05, ball((.225, .035, .115), (.05, .035, .05))),
    (.025, limb((.25, .078, .035), .038, (.16, .1, .165), .033)),
    (-.014, ball((.478, -.095, .034), (.016, .012, .015))), (-.02, limb((.49, -.125, 0), .008, (.46, -.21, 0), .01)))
EYE = Clay((.01, ball((.172, .02, .094), (.036, .036, .036))),
           (.008, limb((.207, .024, .056), .011, (.207, .044, .092), .013)),              # the lids
           (.012, limb((.207, .044, .092), .013, (.162, .03, .14), .012)),
           (.008, limb((.206, .02, .056), .01, (.199, -.002, .093), .01)),
           (.012, limb((.199, -.002, .093), .01, (.162, .014, .14), .01)))
THROAT = ball((.29, -.225, 0), (.16, .065, .088))         # dark besides the cut
SLIT = ball((.2, .02, .098), (.03, .009, .024))            # what is dark of the eye
EAR = Clay((.03, ball((.03, .25, .205), (.05, .085, .075))), (-.02, ball((.085, .255, .21), (.052, .056, .046))))
CROWN = Clay((.1, ball((-.1, .04, 0), (.25, .345, .32))), (.1, ball((-.02, -.2, .13), (.2, .25, .16))))
NAPE = Clay((.1, ball((.2, .64, 0), (.36, .36, .31), 12)), (.15, ball((.52, .42, 0), (.26, .3, .27))))


def to_head(f, h, s):
    """A place of the lion seen from its head."""
    f -= NECK
    c, n = math.cos(TURN), math.sin(TURN)
    return f * c + s * n - HEAD[0], h - HEAD[1], s * c - f * n


def from_head(q, direction=False):
    c, n = math.cos(TURN), math.sin(TURN)
    f, h, s = q if direction else (q[0] + HEAD[0], q[1] + HEAD[1], q[2])
    return f * c - s * n + (0 if direction else NECK), h, f * n + s * c


def mane(f, h, s):
    """What the locks lie on: one soft mass from the crown over the nape to the breast."""
    a, b = CROWN(*to_head(f, h, s)), NAPE(f, h, s)
    gap = max(0.0, 1 - abs(a - b) / .15)
    return min(a, b) - gap * gap * .0375


def under(f, h, s):
    return min(mane(f, h, s), BODY(f, h, s), FACE(*to_head(f, h, s)))


def flow(p, n, t=0.0):
    """Which way the hair lies at a place: away from the face and down."""
    x, y, z = to_head(*p)
    size = math.sqrt((x - .2) ** 2 + (y + .02) ** 2 + z * z)
    away = from_head(((x - .2) / size - .35, (y + .02) / size, z / size), True)
    go = [away[0], away[1] - .55 - .7 * t, away[2]]
    along = sum(a * b for a, b in zip(go, n))
    go = [a - along * b for a, b in zip(go, n)]
    size = math.sqrt(sum(v * v for v in go)) or 1.0
    return [v / size for v in go]


def lock(root, seed, full=True):
    """Rows of one lock from `root`: away from the face, then down with the weight of the hair, in a wave."""
    steps, long, wide = 5, (.3 if full else .37) + .13 * noise(seed, 1), (.044 if full else .055) + .016 * noise(seed, 2)
    long *= min(1, max(.4, (root[1] - .1) / .35))
    wave, swing = 6.28 * noise(seed, 3), .5 + .25 * noise(seed, 4)
    p, rows = root, []
    for k in range(steps + 1):
        t = k / steps
        n = gradient(under, p, .02)
        lift = (-.045, -.008, .006, .01, .004, -.014)[k] + .01 * noise(seed, 5) - under(*p)
        lift += 0 if full else (.008, -.035)[k == steps]
        p = tuple(v + d * lift for v, d in zip(p, n))
        rows.append((p, wide * (.2, .7, 1.05, 1.08, .85, .3)[k]))
        go = flow(p, n, t)
        side = (go[1] * n[2] - go[2] * n[1], go[2] * n[0] - go[0] * n[2], go[0] * n[1] - go[1] * n[0])
        turn = swing * math.sin(wave + 4.6 * t)
        p = tuple(v + (a + b * turn) * long / steps for v, a, b in zip(p, go, side))
    return rows


def comb(core, apart, full):
    """Locks over the whole mane: first round the face, then wherever the core is still bare; as rows for `strand`."""
    out = []
    for k in range(-8, 9):                                 # the fringe: it starts on the brow and the cheeks
        a = k * .3
        out.append((.17 - .01 * math.cos(a) + .02 * (k % 2), .01 + .23 * math.cos(a), .2 * math.sin(a)))
    out += [(.05, .3, s) for s in (-.12, -.04, .04, .12)] + [(-.03, .34, s) for s in (-.08, 0, .08)]            # the crown
    out += [(.13, .25, .045), (.12, .26, -.03)]
    out += [(f, h, s * side) for side in (-1, 1) for f, h, s in (                         # behind the cheeks and the jaw
        (.13, .16, .2), (.08, .17, .23), (.07, .04, .23), (.1, -.03, .22), (.07, -.1, .23), (.12, -.15, .19), (.08, -.17, .22),
        (.15, -.21, .16), (.09, -.24, .2), (.14, -.28, .14), (.1, -.31, .17), (.11, -.37, .1), (.17, -.37, .05),
        (.0, -.14, .27), (.02, -.25, .25), (.03, -.34, .2))]
    out = [from_head(q) for q in out] + [(f, h, s * side) for side in (-1, 1) for f, h, s in (          # over the shoulders
        (.02, .64, .25), (.14, .56, .32), (.27, .6, .36), (.33, .48, .38), (.44, .55, .37), (.5, .42, .36))]
    out = [lock(settle(q), k, full) for k, q in enumerate(out[::1 if full else 2])]
    for tri in sorted(core, key=lambda t: noise(*t[0][0])):
        p = tri[0][0]
        x, y, z = to_head(*p)
        if math.dist((x, y, abs(z)), (.06, .27, .2)) < .09:         # room for the ears
            continue
        if p[1] > .26 and FACE(x, y, z) > .012 and BODY(*p) > -.03 and all(
                math.dist(p, q) > apart for rows in out for q, _ in rows[1:5]):
            go = flow(p, gradient(under, p, .02))
            out.append(lock(settle(tuple(v - .08 * d for v, d in zip(p, go))), len(out), full))
    return out


def settle(p):
    """The nearest place on the surface."""
    for _ in range(3):
        far = under(*p)
        p = tuple(v - d * far for v, d in zip(p, gradient(under, p)))
    return p


def tail(full):
    """Out of the rump, down against it, round the thigh on the stone; a tuft of four strands."""
    line = [(-1.0, .32, 0), (-1.13, .24, .03), (-1.17, .13, .1), (-1.14, .05, .22), (-1.06, .04, .35), (-.94, .04, .45),
            (-.81, .04, .505), (-.7, .04, .53)]
    rows = []
    for k in range((len(line) - 1) * 2 + 1 if full else len(line)):
        t = k / 2 if full else k
        a, b, c, d = (line[min(len(line) - 1, max(0, int(t) + n))] for n in (-1, 0, 1, 2))
        t -= int(t)
        p = tuple(q + t * (r - o + t * (2 * o - 5 * q + 4 * r - s + t * (3 * (q - r) + s - o))) / 2
                  for o, q, r, s in zip(a, b, c, d))
        far = BODY(*p) - .02
        if 0 < k and far > 0:
            p = tuple(v - n * far for v, n in zip(p, gradient(BODY, p)))
        rows.append(((p[0], max(p[1], .036), p[2]), .05 - .014 * k / len(line) / (2 if full else 1)))
    out, end = pipe(rows, 10 if full else 4), rows[-1][0]
    for k, (aside, up) in enumerate(((-.03, .0), (.035, .005), (0, .028), (.01, -.012)) if full else ((0, .01),)):
        hair = [((end[0] + f - .04, end[1] + up * u, end[2] + aside * u + .02 * math.sin(9 * f + k)), r * (1 if full else 1.4))
                for f, u, r in ((0, .2, .02), (.06, 1, .034), (.13, 1.2, .034), (.2, .8, .022), (.25 + .02 * k, .3, .002))]
        out += pipe(hair, 6 if full else 4)
    return out


def mirrored(tris):
    return [[((p[0], p[1], -p[2]), (n[0], n[1], -n[2])) for p, n in tri] for tri in tris]


@lru_cache(2)
def sculpt(full):
    """Rows of (material, triangles) of the lion whose head is turned to its right."""
    grow = 1 if full else 2.4
    box = ((-1.24, -.1, -.6), (1.2, 1.0, .6))
    ground = lambda f, h, s: h < -.012
    inner = [by_paw(q, .03 if full else .1) for q in (FRONT, HIND)]
    out = [(BRONZE, skin(WHOLE[full], *box, .067 * grow, lambda *p: ground(*p) or mane(*p) < -.03 or any(q(*p) for q in inner))),
           (BRONZE, tail(full))]
    for (f, s, k), cell in ((FRONT, .0265), (HIND, .0305)):
        near = by_paw((f, s, k), 0)
        tris = skin(WHOLE[full], (f - .3, -.05, s - .19), (f + .2, .27, s + .19), cell * (1 if full else 3.2),
                    lambda *p: ground(*p) or p[2] < 0 or not near(*p))
        out += [(BRONZE, tris), (BRONZE, mirrored(tris))]
    turned = lambda tris: [[(from_head(p), from_head(n, True)) for p, n in tri] for tri in tris]
    face = skin(FACE, (-.06, -.47, -.27), (.53, .33, .27), .0222 if full else .068,
                lambda *p: CROWN(*p) < -.03 or mane(*from_head(p)) < -.03)
    dark, light = split(face, lambda *p: min(CUT(*p) - .004, THROAT(*p)))
    out += [(BRONZE, turned(light)), (DARK, turned(dark))]
    thick = (lambda *p: mane(*p)) if full else (lambda *p: mane(*p) - .015)
    core = skin(thick, (-.3, .0, -.55), (.95, 1.3, .6), .083 if full else .128,
                lambda *p: BODY(*p) < -.04 or FACE(*to_head(*p)) < -.03)
    dark, hair = split(core, lambda *p: min(CUT(*to_head(*p)) - (.015 if full else .05), THROAT(*to_head(*p))))
    out += [(DARK, dark), (HOLLOW if full else LOCKS[1], hair)]
    if full:
        ear = skin(EAR, (-.05, .12, .06), (.14, .42, .34), .024, lambda *p: CROWN(*p) < -.02)
        eye = skin(EYE, (.12, -.03, .03), (.23, .07, .165), .0115, lambda *p: FACE(*p) < -.008)
        slit, lids = split(eye, SLIT)
        out += [(BRONZE, turned(lids + mirrored(lids))), (DARK, turned(slit + mirrored(slit))),
                (BRONZE, turned(ear + mirrored(ear)))]
    for k, rows in enumerate(comb(core, .0565 if full else .15, full)):
        out.append((LOCKS[k % 3], strand(rows, under, .035)) if full else
                   (LOCKS[k % 2], strand(rows[::2] + rows[-1:], under, .05, PLAIN)))
    return out


def lion(m, p, side):
    """The lion in the pose `p`, its head turned to its right (side 1) or left (-1)."""
    for mat, tris in sculpt(m.full):
        for tri in tris:
            pts = [p(q[0], q[1], q[2] * side) for q, _ in tri]
            normals = []
            for _, n in tri:
                f, s = n[0], n[2] * side
                normals.append((p.d[0] * f - p.d[1] * s, n[1], p.d[1] * f + p.d[0] * s))
            out = tuple(sum(n[k] for n in normals) for k in range(3))
            m.face(mat, pts, out, uvs(tri, out), normals)


def uvs(tri, out):
    """Metres across the side that the triangle mostly faces, so that neighbours share them."""
    big = max(range(3), key=lambda k: abs(out[k]))
    a, b = [(2, 1), (0, 2), (0, 1)][big]
    return [(q[a], -q[b]) for q, _ in tri]
