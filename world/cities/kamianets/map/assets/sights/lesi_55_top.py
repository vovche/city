"""Over the eaves of Lesi Ukrainky 55: the slate roof and the three attics that stand on the street front."""
import math

from lesi_55_parts import RED, SLATE, TIN, WHITE, disc, hipped, leaf, sheet
from sight_kit import shade

EAVES, PITCH, OVER = 4.92, .3, .56
NEAR, FAR_SIDE = -.1, -.55
EAVE_LINES = ((-9, .37), (4.07, 12.08), (15.62, 99))        # the eaves stop at the two gables


def roof(m, faces, ring):
    """`faces`: the walls under the roof, the street front first."""
    hipped(m, SLATE, ring, faces[0].y + EAVES, OVER, PITCH, faces[0], EAVE_LINES)
    if not m.full:
        return
    across = min(f.length for f in faces) / 2 + OVER
    for f in faces:                                         # the waves of the sheets, from the eaves to the hips and the ridge
        count = round(f.length / .3)
        for k in range(count + 1):
            s = -OVER + .1 + (f.length + 2 * OVER - .2) * k / count
            reach = min(across, s + OVER, f.length + OVER - s)
            if reach > .3:
                near = OVER + .02 if f is not faces[0] or any(a < s < b for a, b in EAVE_LINES) else .05
                wave(m, f, s, near, OVER - reach)


def wave(m, f, s, near, far):
    """One wave of a sheet: two slopes and the end that shows at the eaves."""
    at = lambda u, o, rise: f.p(s + u, EAVES - o * PITCH + rise, o)
    d, n, mat = f.f.d, f.f.n, shade(SLATE, 1.04)
    for k in (-1, 1):
        m.face(mat, [at(0, near, .045), at(0, far, .045), at(k * .075, far, -.004), at(k * .075, near, -.004)],
               (d[0] * k, 1, d[1] * k))
    m.face(shade(SLATE, .8), [at(-.075, near, -.004), at(.075, near, -.004), at(0, near, .045)], (n[0], 0, n[1]))


def straight(m, f, s0, s1):
    """The red wall with white ends behind a gable, a sheet-metal cap on a white course (photograph 02)."""
    f.block(m, RED, s0, s1, 4.7, 5.52, FAR_SIDE, NEAR)
    for a, b in ((s0 - .02, s0 + .015), (s1 - .015, s1 + .02)):
        f.block(m, WHITE, a, b, 4.68, 5.53, FAR_SIDE - .02, NEAR + .015)
    f.block(m, WHITE, s0 - .07, s1 + .07, 5.52, 5.62, FAR_SIDE - .06, NEAR + .06)
    f.block(m, TIN, s0 - .1, s1 + .1, 5.62, 5.66, FAR_SIDE - .1, NEAR + .1)


def arched(m, f, c):
    """The middle attic: a red body under a flat arch with an oval medallion, white piers beside it (photographs 03, 04)."""
    half, spring, rise = 1.14, 5.72, .6
    n = 12 if m.full else 6
    curve = [(c + half * math.cos(math.pi * k / n), spring + rise * math.sin(math.pi * k / n)) for k in range(n + 1)]
    f.shape(m, RED, [(c - half, 4.7), (c + half, 4.7), *curve], NEAR + .02, .5)
    for (a, u), (b, v) in zip(curve, curve[1:]):
        sheet(m, TIN, [f.p(a, u + .06, NEAR + .12), f.p(b, v + .06, NEAR + .12), f.p(b, v + .06, FAR_SIDE - .06),
                       f.p(a, u + .06, FAR_SIDE - .06)], .055)
    for k in (-1, 1):
        a, b = sorted((c + k * (half + .012), c + k * (half + .58)))
        f.block(m, WHITE, a, b, 4.7, 5.62, FAR_SIDE, NEAR + .07)
        f.block(m, WHITE, a - .05, b + .05, 5.62, 5.7, FAR_SIDE - .05, NEAR + .12)
        f.block(m, TIN, a - .07, b + .07, 5.7, 5.74, FAR_SIDE - .07, NEAR + .15)
    oval = lambda u, v: [(c + u * math.cos(math.pi * k / 10), 5.58 + v * math.sin(math.pi * k / 10)) for k in range(20)]
    f.shape(m, WHITE, oval(.36, .5), NEAR + .07, .06)
    if not m.full:
        return
    f.shape(m, shade(WHITE, .84), oval(.29, .42), NEAR + .08, .02)
    disc(m, f, WHITE, c, 5.6, .11, NEAR + .12, .05)
    for k in range(12):                                     # guess: leaves round a boss, photographs show relief only
        a = math.pi * k / 6
        leaf(m, f, WHITE, c + .18 * math.cos(a), 5.58 + .28 * math.sin(a), math.degrees(a) + 60, .17, .07, NEAR + .08, .03)


def attics(m, f):
    straight(m, f, .6, 4.03)
    arched(m, f, 8.05)
    straight(m, f, 12.3, 15.5)
