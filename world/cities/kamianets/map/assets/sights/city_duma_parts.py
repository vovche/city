"""Fronts of the former City Duma: the round corner and its like, wings, the risalit with a balcony, the portico."""
from city_duma_kit import (BROWN, CREAM, DARK, GLASS, JOINT, ORANGE, PINK, TIN, WHITE, YELLOW, Win, disc, face, plate, run, slab,
                           strip, wall)
from city_duma_trim import arched, column, framed, jambs, joints, relief, shelf, sill

EAVE = 10.5                                              # lower edge of the architrave
SILL, PLINTH = -2.95, -3.75
BELT = [(0, -.14), (.7, -.12), (.72, 0), (.86, .1), (.86, .24), (.8, .3), (.8, .72), (0, .78)]
PIER_BELT, BAND = BELT[1:5], [(-.35, .235), *BELT[5:7], (-.35, .78)]
CONSOLE = [(.2, -1.35), (.7, -1.35), (.76, -1.29), (.76, -.98), (.72, -.92), (.75, -.76), (.83, -.6), (.96, -.46), (1.13, -.36),
           (1.33, -.3), (1.42, -.25), (1.44, -.15), (.2, -.15)]
WING_BELT = [(0, 0), (.08, .02), (.1, .24), (.18, .3), (.2, .5), (.1, .56), (.1, .72), (0, .78)]


def tall(s, frame=BROWN, w=1.4):
    return Win(s, 2.07, w, 3.33, w / 2, frame)


def high_window(s, w=1.32):
    return Win(s, 8.4, w, 1.98)


def ground_window(s, w=1.35):
    return Win(s, -3.0, w, 2.2)


def ground_floor(f, m, s0, s1, low, wins, o=0.0):
    """Striped orange plaster, white reveals and sills."""
    wall(f, m, ORANGE, s0, s1, low, 0, wins, o, .3, WHITE)
    for w in (w for w in wins if w.back == GLASS):
        slab(f, m, WHITE, w.s - w.w / 2 - .14, w.s + w.w / 2 + .14, w.h - .13, w.h, o + .13, o)
    edges = [s0, *(w.s + k * w.w / 2 for w in sorted(wins, key=lambda w: w.s) for k in (-1, 1)), s1]
    for a, b in zip(edges[::2], edges[1::2]):
        joints(f, m, a, b, -3.12, 0, o)


def colonnade(f, m, cols, ends, low, plain, body, frames=()):
    """Columns on tall pedestals before arched windows; below them rusticated piers. `ends`: where the body starts and
    stops, `plain`: width of a pilaster at its ends (0: columns stand there), `body`: material of the wall."""
    s0, s1 = ends
    mids = [(a + b) / 2 for a, b in zip(cols, cols[1:])]
    below = [Win(s, SILL, 1.42, 2.2) for s in mids]
    wall(f, m, ORANGE, s0, s1, PLINTH, 0, below, 0, .2)
    slab(f, m, ORANGE, s0, s1, low, PLINTH, .62, -.35)
    for w in below:
        slab(f, m, WHITE, w.s - .8, w.s + .8, SILL - .14, SILL, .12)
        if m.full:
            for k in (-1, 1):
                strip(f, m, JOINT, w.s + k * .16 - .015, w.s + k * .16 + .015, -.74, -.16, .022)
    piers = [(s0, cols[0] + .67), *((c - .67, c + .67) for c in cols[1:-1]), (cols[-1] - .67, s1)]
    for k, (a, b) in enumerate(piers):
        slab(f, m, ORANGE, a, b, PLINTH, 0, .62, -.35 if k in (0, len(piers) - 1) else 0)
        joints(f, m, a, b, PLINTH, 0, .62)
    pier_belt(f, m, s0, s1, piers)
    for c in cols:
        slab(f, m, WHITE, c - .7, c + .7, .72, .98, .8)
        slab(f, m, WHITE, c - .64, c + .64, .98, 2.5, .75)
        column(f, m, c, 2.5, EAVE, .3)
    wins = [tall(s, frames[k] if frames else BROWN, 1.46) for k, s in enumerate(mids)]
    upper = [Win(s, 8.4, 1.46, 2.08) for s in mids]
    wall(f, m, WHITE, s0, s1, 0, 2.0)
    marks = cols if plain else [s0, *cols[1:-1], s1]
    for a, b, w, up, mat in zip(marks, marks[1:], wins, upper, body):
        wall(f, m, mat, a, b, 2.0, 5.42, [w], edge=WHITE)
        wall(f, m, mat, a, b, 5.42, EAVE + .1, [up], edge=WHITE)
        for s, e in ((a, w.s - w.w / 2), (w.s + w.w / 2, b)) if m.full and YELLOW in body and mat != YELLOW else ():
            strip(f, m, YELLOW, s, e, 2.0, w.top - w.arch - .06, .02)
        shelf(f, m, w, YELLOW if YELLOW in body else CREAM)
        arched(f, m, w)
        jambs(f, m, up, .2, .07)
        sill(f, m, up)
    if plain:
        for a, b in ((s0 + plain - .1, cols[0]), (cols[-1], s1 - plain + .1)):
            strip(f, m, YELLOW, a, b, 2.0, EAVE + .1)
        for a, b in ((s0, s0 + plain), (s1 - plain, s1)):
            end_pier(f, m, a, b)
    else:
        for a, b in ((s0, s0 + .3), (s1 - .3, s1)):
            slab(f, m, WHITE, a, b, .76, EAVE, .06, -.35)


def pier_belt(f, m, s0, s1, piers):
    """The belt over rusticated piers: a plain band all along, its lower moulding steps back between the piers."""
    if not m.full:
        run(f, m, WHITE, s0 - .02, s1 + .02, [(-.35, -.14), *BELT[1:-1], (-.35, .78)])
        return
    run(f, m, WHITE, s0, s1, BAND)
    for a, b in piers:
        run(f, m, WHITE, a - .02, b + .02, [(-.3, -.14), *PIER_BELT, (-.3, .25)])
    for (_, a), (b, _) in zip(piers, piers[1:]):
        run(f, m, WHITE, a, b, [(-.3, -.14), *((o - .5, h) for o, h in PIER_BELT), (-.3, .25)])


def end_pier(f, m, a, b):
    """The pilaster that closes the round corner: it stands 0.1 m before the piers from the plinth to the architrave."""
    slab(f, m, ORANGE, a, b, PLINTH, 0, .72, -.35)
    joints(f, m, a, b, PLINTH, 0, .72)
    run(f, m, WHITE, a - .02, b + .02, [(-.35, -.15), *((o + .1, h) for o, h in BELT[1:-1]), (-.35, .79)])
    slab(f, m, WHITE, a - .04, b + .01, .76, .98, .88, -.35)
    slab(f, m, WHITE, a, b, .98, 2.5, .83, -.35)
    slab(f, m, WHITE, a, b, 2.5, 9.62, .4, -.35)
    slab(f, m, WHITE, a - .02, b + .01, 9.62, EAVE + .03, .62, -.35)


def wing(f, m, s0, s1, low, places, strips=(), square=False, apron=True, below=None):
    """A piece of a long wing: ground floor, belt, arched or square windows, small windows under the architrave."""
    ground_floor(f, m, s0, s1, low, [ground_window(s) for s in places] if below is None else below)
    run(f, m, WHITE, s0, s1, WING_BELT)
    middle = [Win(s, 1.85, 1.15, 2.7) if square else tall(s) for s in places]
    upper = [high_window(s) for s in places]
    wall(f, m, PINK, s0, s1, 0, 6.8, middle, edge=WHITE)
    wall(f, m, PINK, s0, s1, 6.8, EAVE + .004, upper, edge=WHITE)
    for w in middle:
        if square:
            framed(f, m, w, apron)
        else:
            shelf(f, m, w, PINK)
            arched(f, m, w)
    top_row(f, m, s0, s1, upper, strips)
    if not square:
        edges = [s0, *(w.s + k * (w.w / 2 + .33) for w in middle for k in (-1, 1)), s1]
        for a, b in zip(edges[::2], edges[1::2]):
            slab(f, m, WHITE, a, b, 4.55, 4.74, .06)
    for a, b in strips:
        slab(f, m, WHITE, a, b, .76, EAVE, .12)


def top_row(f, m, s0, s1, wins, strips=()):
    """Jambs and sills of the upper windows and the reliefs that fill the wall between them."""
    taken = sorted([(w.s - w.w / 2 - .2, w.s + w.w / 2 + .2) for w in wins] + list(strips))
    for w in wins:
        jambs(f, m, w, .2, .06)
        sill(f, m, w)
    at = s0 + .15
    for a, b in taken + [(s1 - .15, s1)]:
        wide = min(a - at - .1, 1.7)
        if wide > .5:
            relief(f, m, (a + at) / 2, 10.02, wide, .72)
        at = max(at, b)


def capital(f, m, s, w, o):
    """Head of a pilaster: three mouldings and a leaf."""
    slab(f, m, WHITE, s - w / 2 - .05, s + w / 2 + .05, 9.55, 9.65, o + .05)
    slab(f, m, WHITE, s - w / 2 - .06, s + w / 2 + .06, 10.12, 10.26, o + .08)
    slab(f, m, WHITE, s - w / 2 - .12, s + w / 2 + .12, 10.26, EAVE, o + .16)
    if m.full:
        plate(f, m, WHITE, [(s - .14, 9.7), (s + .14, 9.7), (s + .24, 10.05), (s, 10.12), (s - .24, 10.05)], o + .08, o)


def risalit(f, m, low, pils, mids):
    """Four pilasters and three arched doors to a long balcony on brackets."""
    s1 = f.length
    below = [Win(s, -3.15, 1.5, 2.6) for s in mids]
    ground_floor(f, m, 0, s1, low, below)
    for s in pils:
        slab(f, m, ORANGE, max(0, s - .62), min(s1, s + .62), low, 0, .22)
        joints(f, m, max(0, s - .62), min(s1, s + .62), -3.12, 0, .22)
    doors, upper = [Win(s, .95, 1.36, 4.45, .68) for s in mids], [high_window(s) for s in mids]
    wall(f, m, PINK, 0, s1, 0, 6.8, doors, edge=WHITE)
    wall(f, m, PINK, 0, s1, 6.8, EAVE + .004, upper, edge=WHITE)
    for w in doors:
        arched(f, m, w)
    top_row(f, m, 0, s1, upper, [(s - .58, s + .58) for s in pils])
    for s in pils:
        slab(f, m, WHITE, s - .56, s + .56, .76, 9.6, .16)
        slab(f, m, WHITE, s - .56, s + .56, 9.6, 10.2, .14)
        capital(f, m, s, 1.12, .14)
    balcony(f, m, pils)


def balcony(f, m, pils):
    """Three steps of mouldings under a plain parapet, 1.7 m high together, on four curved brackets."""
    s0, s1, out, top = pils[0] - .62, pils[-1] + .62, 1.6, 1.54
    steps = ((-.16, .1, -.16), (.1, .36, -.06), (.36, .7, .04), (.7, .8, .14)) if m.full else ((-.16, .8, 0),)
    for h0, h1, o in steps:
        slab(f, m, WHITE, s0 - o, s1 + o, h0, h1, out + o, 0)
    slab(f, m, WHITE, s0, s1, .8, top, out, out - .14, back=True)
    for a, b in ((s0, s0 + .14), (s1 - .14, s1)):
        slab(f, m, WHITE, a, b, .8, top, out - .13, 0, back=False)
    for s in pils:
        if m.full:
            run(f, m, WHITE, s - .24, s + .24, CONSOLE)
        else:
            slab(f, m, WHITE, s - .24, s + .24, -1.2, -.15, 1.0, .2)


def portico(f, m, low, s0, s1, pairs, pitch, out=.85):
    """Four pairs of columns on rusticated pedestals; windows between them, a pediment stands on top (see the roofs)."""
    gaps = [(a + b) / 2 for a, b in zip(pairs, pairs[1:])]
    small = [Win(s, .98, .8, 1.1) for s in gaps]
    wall(f, m, ORANGE, s0, s1, low, 0)
    wall(f, m, ORANGE, s0, s1, 0, 2.62, small, edge=WHITE)
    middle, upper = [Win(s, 3.0, 1.2, 2.6, .6) for s in gaps], [high_window(s, 1.2) for s in gaps]
    wall(f, m, PINK, s0, s1, 2.62, 6.8, middle, edge=WHITE)
    wall(f, m, PINK, s0, s1, 6.8, EAVE + .004, upper, edge=WHITE)
    for w in small:
        jambs(f, m, w, .13, .07, top=True)
        slab(f, m, WHITE, w.s - .66, w.s + .66, w.top + .13, w.top + .25, .16)
    for w, up in zip(middle, upper):
        arched(f, m, w)
        slab(f, m, WHITE, w.s - .8, w.s + .8, w.h - .16, w.h, .16)
        jambs(f, m, up, .18, .06)
        sill(f, m, up)
    for c in pairs:
        a, b = c - 1.72, c + 1.72
        slab(f, m, ORANGE, a, b, low, 0, out + .1)
        slab(f, m, ORANGE, a, b, .72, 2.6, out + .06)
        joints(f, m, a, b, .76, 2.6, out + .06)
        run(f, m, WHITE, a - .04, b + .04, [(0, -.02), *((o + out + .06, h) for o, h in WING_BELT[1:-1]), (0, .78)])
        for k in (-1, 1):
            column(f, m, c + k * pitch, 2.6, EAVE, .44, .52)


def door(f, m, s, ground):
    """Brown leaves under a white frame, a step and a tin canopy on forged scrolls."""
    top, foot = -.86, ground + .12
    w = Win(s, foot, 1.5, top - foot, 0, back=BROWN)
    if not m.full:
        return w
    jambs(f, m, w, .34, .1, top=True)
    for k in (-1, 1):
        for h0, h1 in ((.15, .9), (1.05, 2.2)):
            a, b = sorted((s + k * .1, s + k * .66))
            slab(f, m, 'wood_raw__50301f' if h0 < 1 else GLASS, a, b, foot + h0, foot + h1, -.26, -.3)
    slab(f, m, 'stone_plinth__9a958a', s - 1.1, s + 1.1, foot - .9, foot, .55)
    a, b, h = s - 1.75, s + 1.75, .1
    face(f, m, TIN, [(a, h + .45, .1), (b, h + .45, .1), (b, h, 1.5), (a, h, 1.5)], (f.out[0], 2.5, f.out[2]))
    face(f, m, TIN, [(a, h + .42, .1), (b, h + .42, .1), (b, h - .03, 1.5), (a, h - .03, 1.5)], (0, -1, 0))
    for u in (a + .08, b - .08):
        for p, q in (((u, h + .3, 0), (u, h - .06, 1.45)), ((u, h - .75, .05), (u, h - .1, 1.1)),
                     ((u, h - .75, .05), (u, h + .3, .05))):
            m.beam('metal_painted__26282a', f.p(*p), f.p(*q), .05)
        disc(f, m, 'metal_painted__26282a', u, h - .2, .16, .4, .37, 8)
    return w


FRAMES = (DARK, DARK, DARK, BROWN)
