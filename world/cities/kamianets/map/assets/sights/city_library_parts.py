"""Parts of the city library: colours, openings, their stucco surrounds, cut joints, the rusticated ground floor."""
from boys_gymnasium_kit import quad, spans
from commercial_bank_parts import slab
from sight_kit import Hole

UPPER, JOINT, GOLD = 'plaster_worn__e6d6a4', 'plaster_worn__bfb084', 'plaster_worn__e3bf7c'
WHITE, ORANGE, BASE = 'plaster_worn__e9e7e0', 'plaster_worn__d99f5c', 'stone_plinth__b3a797'
GLASS, FRAME = 'glass__46535e', 'wood_planks__4a4334'
GREEN, RED = 'wood_planks__1d5548', 'wood_planks__8a3d22'
HALF = .57                                            # half the width of a window
TALL, SHORT = .43, .19                                # the two heights of the plaster blocks upstairs
FIRST, SECOND = (0.0, 2.41), (4.38, 6.51)             # sill and head of the windows upstairs
GROUND = (-4.1, -1.84)
ROW, STRIP = .341, .085                               # pitch of the rustic work, height of its white bands


def sash(m, f, s, w, y0, y1, mat=FRAME, o=-.13):
    """A casement window: border, transom at a third from the top, mullion, small bars over the leaves."""
    if not m.full:
        return
    h, bar, wide = y1 - y0, .07, w > .8
    for k in (-1, 1):
        quad(m, f, mat, s + k * (w - bar) / 2 - bar / 2, s + k * (w - bar) / 2 + bar / 2, y0, y1, o)
    for y, high in ((y0, .08), (y0 + h * .655, .09), (y1 - .07, .07)):
        quad(m, f, mat, s - w / 2, s + w / 2, y, y + high, o + .02)
    if not wide:                                          # the slits of the stairs: one mullion, small panes
        quad(m, f, mat, s - .025, s + .025, y0, y1, o + .01)
        for u in (.22, .44, .83):
            quad(m, f, mat, s - w / 2, s + w / 2, y0 + h * u, y0 + h * u + .035, o + .01)
    else:
        slab(m, f, mat, s - .05, s + .05, y0, y0 + h * .655, o + .045, o)
        quad(m, f, mat, s - .025, s + .025, y0 + h * .655, y1, o + .01)
        quad(m, f, mat, s - w / 2, s + w / 2, y0 + h * .5, y0 + h * .5 + .045, o + .01)
    f.block(m, WHITE, s - w / 2, s + w / 2, y0 - .02, y0 + .025, -.14, .03)


def window(m, f, s, floor, w=2 * HALF, mat=FRAME):
    """An opening with its casement; returns the hole for the wall."""
    y0, y1 = floor
    sash(m, f, s, w, y0, y1, mat)
    return Hole(s, y0, w, y1 - y0, back=GLASS, deep=.17)


def blind(s, floor, back, w=2 * HALF):
    """A window that was walled up from the start: a shallow niche."""
    return Hole(s, floor[0], w, floor[1] - floor[0], back=back, deep=.09)


def balcony_door(m, f, s, foot):
    """The green door upstairs: two glazed leaves under a transom of two panes."""
    y1 = FIRST[1]
    if m.full:
        o, w = -.14, 2 * HALF
        for a, b in ((-w / 2, -w / 2 + .1), (w / 2 - .1, w / 2), (-.07, .07)):
            quad(m, f, GREEN, s + a, s + b, foot, y1, o)
        for y, high in ((foot, .85), (y1 - .72, .14), (y1 - .09, .09), (y1 - 1.13, .06)):
            quad(m, f, GREEN, s - w / 2, s + w / 2, y, y + high, o + .02)
        for k in (-1, 1):
            slab(m, f, GREEN, s + k * .28 - .15, s + k * .28 + .15, foot + .12, foot + .72, o + .045, o)
    return Hole(s, foot, 2 * HALF, y1 - foot, back=GLASS if m.full else GREEN, deep=.18)


def front_door(m, f, s, foot, top, w=1.2):
    """The red-brown door of the library: three tall panes over two boarded panels."""
    if m.full:
        o, sill = -.14, foot + 2.1
        quad(m, f, RED, s - w / 2, s + w / 2, foot, sill, o)
        quad(m, f, RED, s - w / 2, s + w / 2, top - .2, top, o)
        for a, b in ((-w / 2, -w / 2 + .13), (-.2, -.15), (.15, .2), (w / 2 - .13, w / 2)):
            quad(m, f, RED, s + a, s + b, sill, top - .2, o)
        for k in (-1, 1):
            slab(m, f, RED, s + k * .28 - .23, s + k * .28 + .23, foot + .2, sill - .2, o + .03, o)
            for u in (-.12, 0, .12):
                quad(m, f, 'wood_planks__5f2817', s + k * .28 + u - .008, s + k * .28 + u + .008, foot + .24, sill - .24, o + .05)
        f.block(m, 'metal_painted__c9b27a', s - .5, s - .46, foot + 1.0, foot + 1.2, o + .02, o + .08)
    return Hole(s, foot, w, top - foot, back=GLASS if m.full else RED, deep=.18)


def surround(m, f, s, y0, y1, blocks):
    """White mouldings beside and over a window upstairs: an inner frame, an outer strip with small blocks, a keystone."""
    top = y1 + .33
    for k in (-1, 1):
        a, b = sorted((s + k * HALF, s + k * .92))
        slab(m, f, WHITE, a, b, y0, top, .05)
        if m.full:
            for u, v, o in ((.57, .64, .08), (.71, .755, .075), (.875, .92, .075)):
                a, b = sorted((s + k * u, s + k * v))
                slab(m, f, WHITE, a, b, y0, y1 + u - HALF + .02, o, .05)
            for y in blocks:
                a, b = sorted((s + k * .7, s + k * .95))
                slab(m, f, WHITE, a, b, y0 + y, y0 + y + .2, .115)
    slab(m, f, WHITE, s - HALF, s + HALF, y1, top, .05)
    if m.full:
        for v, high, o in ((.0, .07, .08), (.15, .05, .075), (.27, .06, .085)):
            slab(m, f, WHITE, s - HALF - v, s + HALF + v, y1 + v, y1 + v + high, o, .05)
        f.shape(m, WHITE, [(s - .085, y1 + .06), (s + .085, y1 + .06), (s + .15, top + .16), (s - .15, top + .16)], .15, .15)


def pediment(m, f, s, y):
    """The small gable over a window of the first floor."""
    if not m.full:
        f.shape(m, WHITE, [(s - 1.1, y), (s + 1.1, y), (s + 1.1, y + .2), (s, y + .62), (s - 1.1, y + .2)], .15)
        return
    for half, a, b, o in ((.94, 0, .06, .08), (1.0, .06, .13, .14), (1.08, .13, .21, .2)):
        slab(m, f, WHITE, s - half, s + half, y + a, y + b, o)
    low = y + .21
    f.shape(m, UPPER, [(s - .85, low), (s + .85, low), (s, low + .32)], .06)
    for wide, thick, o in ((1.12, .1, .23), (1.0, .19, .17)):
        rise = wide * .37
        inner = wide - thick / .37
        f.shape(m, WHITE, [(s - wide, low), (s - inner, low), (s, low + rise - thick), (s + inner, low), (s + wide, low),
                           (s, low + rise)], o, o - .03)


def cap(m, f, s, y):
    """The straight hood over a window of the second floor."""
    for half, a, b, o in ((.93, 0, .07, .07), (.99, .07, .15, .13), (1.07, .15, .25, .19)) if m.full else ((1.03, 0, .25, .15),):
        slab(m, f, WHITE, s - half, s + half, y + a, y + b, o)


def sill(m, f, s, y):
    """The deep sill of the second floor on two short legs."""
    for half, a, b, o in (((1.08, .11, 0, .2), (1.02, .2, .11, .14), (.95, .38, .2, .08)) if m.full else ((1.03, .38, 0, .14),)):
        slab(m, f, WHITE, s - half, s + half, y - a, y - b, o)
    for k in (-1, 1) if m.full else ():
        slab(m, f, WHITE, s + k * .83 - .12, s + k * .83 + .12, y - .52, y - .38, .08)


def dressed(m, f, s, foot=0.0):
    """Both surrounds of one axis; returns the places [(from, to, low, high), ...] where the wall is covered."""
    surround(m, f, s, foot, FIRST[1], [b - foot for b in (.39, 1.03, 1.67)])
    pediment(m, f, s, FIRST[1] + .43)
    surround(m, f, s, *SECOND, (.4, .98, 1.54, 2.1))
    cap(m, f, s, SECOND[1] + .42)
    sill(m, f, s, SECOND[0])
    return [(s - .9, s + .9, foot, FIRST[1] + .3), (s - .9, s + .9, SECOND[0] - .25, SECOND[1] + .3)]


def blocks(m, f, axes, covered, y0, y1):
    """Smooth plaster blocks 2 cm before the wall, high and low rows in turn, so that the joints read as cut lines."""
    if not m.full:
        return
    end, y, k, gap = f.length, y0, 0, .008
    middles = [(a + b) / 2 for a, b in zip(axes, axes[1:])]
    tall = [*axes, *middles]
    short = [c + u for c in middles for u in (-.52, .52)] + [c + u for c in axes for u in (-.42, .42)]
    while y < y1 - .05:
        high = min(y + (SHORT if k % 2 else TALL), y1)
        cuts = sorted({y, high, *(v for *_, a, b in covered for v in (a, b) if y < v < high)})
        for low, up in zip(cuts, cuts[1:]):
            taken = [(a, b) for a, b, c, d in covered if c < up - 1e-6 and d > low + 1e-6]
            joints = [(c - gap, c + gap) for c in (short if k % 2 else tall)
                      if .3 < c < end - .3 and not any(a - .1 < c < b + .1 for a, b in taken)]
            for a, b in spans(0, end, taken + joints):
                quad(m, f, UPPER, a, b, low + (gap if low == y else 0), up - (gap if up == high else 0), .02)
        y, k = high, k + 1


def rustic(m, f, taken, bare=(), top=-1.71, rows=7):
    """The ground floor: raised white bands and uprights round golden fields, one long field in every second row. `taken`:
    openings; `bare`: axes without one, where the uprights keep the rhythm."""
    piers = spans(0, f.length, taken)
    for a, b in taken:
        slab(m, f, WHITE, a - .012, b + .012, GROUND[1] + .02, top + .01, .05)
    for k in range(rows + 1):
        for a, b in piers:
            slab(m, f, WHITE, a, b, top - ROW * k - STRIP, top - ROW * k, .035)
    for a, b in [*spans(0, f.length, [*taken, *bare]), *bare]:
        for k in range(rows) if m.full else ():
            y1 = top - ROW * k - STRIP
            places = [(a + b) / 2] if k % 2 == 0 else [a + .37, b - .37] if b - a > 1.3 else [(a + b) / 2 - .2]
            if (a, b) in bare and k % 2:
                continue
            for s in places:
                slab(m, f, WHITE, s - .042, s + .042, y1 - ROW + STRIP, y1, .033)
    for a, b in piers:                                    # flat uprights along the openings
        for s in (a, b):
            if .2 < s < f.length - .2:
                k = 1 if s == a else -1
                slab(m, f, WHITE, *sorted((s - k * .012, s + k * .1)), top - ROW * rows - STRIP, top + .01, .05)
