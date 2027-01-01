"""The yard notch between the wings of the school at Shevchenka street 24 and the long yard wall of its south wing.

From photograph s8/03 (25 May 2015), metres along the wall measured with the camera fitted to it. South wing, from its
inner corner: upstairs three plain windows, a door to the fire stair at 11.7 m, four windows, all without frames;
below two arched windows with white frames, nothing behind the stair, three plain windows, the porch. String course,
band and rubble plinth end at the downpipe or just beyond it; the rest is plain down to a grey skirt.
The end wall of the notch shows its southern half: one window above and one below, bare masonry round the upper one.
guess: the northern half of that wall, the wall of the north wing towards the notch, everything west of the second
downpipe (22.65 m), the west end of the south wing.
"""
from sight_kit import Hole, shade

from shevchenka_24_kit import CORNICE, GUTTER, TIN, TOP, sash
from shevchenka_24_west import (BRICK, DARK, LIME, OLIVE, RUBBLE, SHEET, WHITE, YARD, bare, crown, opening, plinth,
                                returns, tablet)

UPPER, STAIR_DOOR = (1.5, 4.46, 7.19, 13.68, 16.13, 18.51, 20.8), 11.7
GUESSED = 23.75, 26.2, 28.6, 31.0
ARCHED, PLAIN, PORCH_DOOR = (1.55, 4.6), (13.72, 16.12, 18.41), 20.77
LEDGE_END, STRIP_END = 10.37, 9.4                           # the plinth, the string course and the band
PIPES = STRIP_END, 22.65
END_AXES = 2.3, 5.78
SKIRT, CREAM = 'plaster_worn__918f88', 'plaster_worn__cfcc9d'


def foot_of(w, grade):
    return min(grade(*w.at(w.length * k / 12, .3)) for k in range(13)) - w.y - .9


def north_of_notch(m, w, grade):
    """guess: the wall of the north wing towards the notch, in the manner of the wall at its end."""
    axes = [w.length * (k + .5) / 6 for k in range(6)]
    holes = [opening(m, w, c, .57, 6.3, 8.45, k=k) for k, c in enumerate(axes)]
    holes += [opening(m, w, c, .62, 1.6, 3.65, .15, 'arch', DARK, k) for k, c in enumerate(axes)]
    w.plane(m, OLIVE, 0, w.length, -.4, TOP, 0, holes if m.full else (), edge=WHITE)
    plinth(m, w, foot_of(w, grade), (1, -1))
    crown(m, w, (1, -1))


def notch_end(m, w, grade):
    """The wall between the wings: bare masonry with a brick lintel round the upper window, a patch over the lower."""
    holes = [opening(m, w, c, .58, 6.2, 8.42, k=1) for c in END_AXES]
    holes += [opening(m, w, c, .56, 1.38, 3.6, .14, 'arch', DARK, k) for k, c in enumerate(END_AXES)]
    w.plane(m, OLIVE, 0, w.length, -.4, TOP, 0, holes if m.full else (), edge=WHITE)
    plinth(m, w, foot_of(w, grade), (-1, -1))
    crown(m, w, (-1, -1))
    c, end = END_AXES[1], w.length - .02
    a, b = c - .58, c + .58
    if not m.full:
        w.quad(m, RUBBLE, 4.3, end, 8.5, 9.86, .03)
        return
    bare(m, w, [(a, 8.44), (b, 8.44), (b, 5.74), (end, 5.74), (end, 9.85), (3.5, 9.85), (3.75, 8.9), (4.4, 8.35),
                (4.75, 8.0), (a, 8.0)], 2)
    for k in range(13):                                     # bricks on edge over the window
        s = a - .1 + (b - a + .2) * k / 13
        w.quad(m, (BRICK, RUBBLE)[k % 3 == 1], s, s + .085, 8.46, 8.92, .068)
    bare(m, w, [(5.35, 3.86), (6.4, 3.86), (6.45, 4.2), (6.1, 4.45), (5.9, 4.8), (5.5, 4.7)], 3, LIME)
    w.quad(m, SHEET, 4.9, 6.1, 10.03, 10.06, .19)


def south_wing(m, w, grade):
    """`w`: the yard wall of the south wing, from its inner corner to the west."""
    end, foot, holes = w.length, foot_of(w, grade), []
    for k, c in enumerate((*UPPER, *GUESSED)):
        holes.append(opening(m, w, c, .57, 6.3, 8.45, mat=DARK, k=k))
    for k, c in enumerate(ARCHED):
        holes.append(opening(m, w, c, .57, 1.38, 3.6, .14, 'arch', DARK if k == 0 else 'plain__e4e5e2', k))
    for k, c in enumerate((*PLAIN, *GUESSED)):
        holes.append(opening(m, w, c, .57, 1.33, 3.58, mat=DARK, k=k + 1))
    holes += [door(m, w, STAIR_DOOR, .47, 5.2, 7.4, 'wood_planks__625d50'),
              door(m, w, PORCH_DOOR, .67, .86, 3.5, 'wood_planks__35564a', light=True)]
    w.plane(m, OLIVE, 0, end, foot, TOP, 0, holes if m.full else (), edge=WHITE)
    plinth(m, w, foot, (-1, 0), stop=LEDGE_END)
    skirt(m, w, foot)
    for mat, profile in ((YARD.cornice, CORNICE), (TIN, GUTTER)):
        w.moulding(m, mat, profile, 0, end, (-1, 1))
    crown(m, w, (-1, 0), only=STRIP_END)
    if m.full:
        grille(m, w, PLAIN[2])
        bare(m, w, [(.55, 8.55), (1.2, 8.75), (2.2, 9.1), (2.75, 9.84), (1.5, 9.84), (.9, 9.3)], 4)
        bare(m, w, [(1.9, 10.2), (2.95, 10.2), (3.15, 10.5), (2.2, 10.5)], 5)
        bare(m, w, [(1.05, 3.9), (1.95, 3.9), (1.9, 4.5), (1.7, 4.8), (1.2, 4.75)], 6, LIME)
        crack(m, w)
        w.tube(m, 'metal_painted__26282a', [(12.7, 5.0, .03), (17, 4.72, .04), (22.6, 4.62, .03)], .025)


def crack(m, w):
    """The cornice and the band have fallen off over a metre near the corner: masonry stands before what is left."""
    w.slab(m, RUBBLE, 2.25, 3.05, 10.5, TOP - .02, .575)
    w.slab(m, RUBBLE, 1.75, 2.75, 9.86, 10.2, .205)


def door(m, w, c, half, y0, y1, mat, light=False):
    """A plain door sunk into the wall; `light`: panes in its upper part and over it."""
    hole = Hole(c, w.y + y0, 2 * half, y1 - y0, back=mat, deep=.22)
    if not m.full:
        w.quad(m, mat, c - half, c + half, y0, y1, .045)
        return hole
    o = -.22
    w.slab(m, shade(mat, .85), c - .03, c + .03, y0 + .03, y1 - .5 * light, o + .04, o)
    for a, b, u, v in ((c - half, c + half, y1 - .08, y1), (c - half, c - half + .08, y0, y1 - .08),
                       (c + half - .08, c + half, y0, y1 - .08)):
        w.slab(m, shade(mat, .85), a, b, u, v, o + .06, o)
    if light:
        w.slab(m, shade(mat, .85), c - half + .08, c + half - .08, y1 - .56, y1 - .48, o + .06, o)
        for a, b, u, v in ((c - half + .1, c - .05, 2.0, y1 - .6), (c + .05, c + half - .1, 2.0, y1 - .6),
                           (c - half + .1, c + half - .1, y1 - .44, y1 - .1)):
            w.quad(m, 'glass__39424a', a, b, u, v, o + .025)
    w.slab(m, 'metal_painted__7d7a76', c + .08, c + .2, y0 + 1.02, y0 + 1.06, o + .09, o)
    return hole


def skirt(m, w, foot):
    """The grey skirt of the plain stretch, a dark opening of the cellar beside the porch."""
    w.slab(m, SKIRT, LEDGE_END, 13.2, foot, -.05, .05)
    w.slab(m, SKIRT, 13.83, w.length, foot, -.05, .05)
    w.slab(m, SKIRT, 13.2, 13.83, foot, -.46, .05)
    w.quad(m, 'plain__241d1a', 13.2, 13.83, -.46, -.05, .015)
    # Paler paint over the floor of the porch, higher beside its door.
    for s0, s1, top in ((16.9, 17.82, 1.47), (17.82, 19.0, 1.31), (19.0, 20.08, 1.85), (21.46, 22.25, 1.85)):
        w.quad(m, CREAM, s0, s1, .87, top, .024)


def grille(m, w, c):
    for y in (1.5, 1.68, 1.86, 2.04, 2.22):
        w.tube(m, 'metal_painted__26282a', [(c - .55, y, -.03), (c + .55, y, -.03)], .022)


def west_end_south(m, w, grade):
    """guess: the end of the south wing as plain as its yard wall, with windows in the plinth where the ground falls."""
    axes, foot, holes = [w.length * (k + .5) / 5 for k in range(5)], foot_of(w, grade), []
    for k, c in enumerate(axes):
        holes.append(opening(m, w, c, .57, 6.3, 8.45, mat=DARK, k=k))
        holes.append(opening(m, w, c, .57, 1.33, 3.58, mat=DARK, k=k + 1))
    w.plane(m, OLIVE, 0, w.length, -.4, TOP, 0, holes if m.full else (), edge=WHITE)
    deep = [c for c in axes if max(grade(*w.at(c + k, .3)) for k in (-.7, .7)) - w.y < -3.0]
    plinth(m, w, foot, (0, 1), (0, w.length - .04), cellar=deep)
    returns(m, w, w.length - .04, w.length, (0, 1))
    for mat, profile in ((YARD.cornice, CORNICE), (TIN, GUTTER)):
        w.moulding(m, mat, profile, 0, w.length, (1, 1))
    crown(m, w, (0, 1), only=w.length)
