"""The corner block of number 33: four storeys, piers, the balconies of the north, the cornice with its breaks, the roof posts.

Sides: north, west, south (over the wing), east (over the neighbour Petliury 2, in the photograph three storeys high).
"""
from shevchenka_33_parts import (BROWN, DARK, FIELD, GLASS, LEDGE, ORANGE, PIER, PLINTH, RED, ROUGH, SLAB, SOFFIT, STRING, TIN,
                                 TRIM, WHITE, WINE, balcony, eaves_lid, face, frame, joints, panel, pipe, posts, rough,
                                 wide_window, window)
from shevchenka_35_parts import course

P, TOP = .1, 15.95                                          # how far the piers stand out; the eaves
FLOORS = ((4.81, 6.62), (8.4, 10.19), (12.02, 13.79))
SILLS = (3.96, 7.83, 11.5)                                  # thresholds of the balcony doors
AXES = (.234, .492, .757)                                   # shares of the width
WIDE, SHOP = 1.36, 2.2                                      # windows of the upper storeys, of the ground floor in the north
PIERS = ((0, .146), (.319, .392), (.6, .674), (.843, 1))
BAND = [(0, 14.36), (.03, 14.38), (.03, 14.45), (.07, 14.47), (.09, 14.58), (.12, 14.61), (0, 14.63)]
SPLIT = 7                                                   # the row of the cornice where its paler upper board begins
BREAK = .2                                                  # the cornice stands out farther over the piers
CORNICE = [(-BREAK, 15.1), (.02, 15.12), (.02, 15.2), (.07, 15.25), (.08, 15.3), (.11, 15.32), (.18, 15.46), (.3, 15.68),
           (.32, 15.7), (.32, 15.82), (.35, 15.88)]
EDGE = [(.35, 15.88), (.39, 15.88), (.39, 15.95)]


def tower(m, sides):
    north, west, south, east = sides
    front(m, north, True)
    front(m, west, False)
    panel(m, east, FIELD, 0, east.length, east.foot, 15.6)
    panel(m, south, FIELD, 0, south.length, 9, 15.6)
    panel(m, east, PLINTH, -.04, east.length + .04, east.foot, 0, (), .04)
    east.block(m, PIER, east.length - 1.7, east.length, .02, 3.9, -.05, P, sunk=True)
    for w, low in ((east, .02), (south, 11.5)):
        w.block(m, PIER, .05, 1.7, low, 15.2, -.05, P)
        w.block(m, PIER, w.length - 1.7, w.length + P, max(low, 3.9), 15.2, -.05, P)
    crown(m, sides)
    pipe(m, north, .14, TOP, 3.98, reach=.5, o=P)
    for w in (north, west, east):
        w.solid(m, 0, w.length, 15)


def front(m, f, north):
    """`north`: the front of the photograph; the western one has windows for balcony doors."""
    wide = f.length
    at = [wide * k for k in AXES]
    holes = []
    for row, (low, top) in enumerate(FLOORS):
        for k, s in enumerate(at):
            door = north and k == 1
            paint = BROWN if (row, k) in ((0, 2), (1, 1)) else WINE
            trim = WHITE if door and row < 2 else TRIM
            holes.append(window(m, f, s, SILLS[row] if door else low, top, WIDE, paint=paint, trim=trim, door=door))
            if door:
                balcony(m, f, s + .1, SILLS[row], 2.5)
            elif row:
                rough(m, f, s - .82, s + .82, low - 1.08, low - .64)
    panel(m, f, FIELD, 0, wide, 3.6, 14.4, holes)
    panel(m, f, PIER, 0, wide, 14.4, 15.6)
    for k, (a, b) in enumerate(PIERS):
        left, right = .05 if k == 0 else a * wide, wide + P if k == 3 else b * wide
        f.block(m, PIER, left, right, 3.9, 15.2, -.05, P)
    ground_floor(m, f, north)


def ground_floor(m, f, north):
    wide = f.length
    low, top, w = .08, 2.41, SHOP if north else 1.9
    left, middle, right = wide * .237, wide * .5, wide * .758
    holes = [wide_window(m, f, left, low, top, w, BROWN, DARK), wide_window(m, f, right, low, top, w * .94, BROWN, GLASS)]
    gaps = [(left - w / 2, left + w / 2, 0, top), (right - w * .47, right + w * .47, 0, top)]
    if north:
        s0, s1 = wide * .398, wide * .606
        frame(m, f, WHITE, s0, s1, 2.3, 3.1, .15, .06, sill=True) if m.full else face(m, f, WHITE, s0, s1, 2.3, 3.1, .02)
        if not m.full:
            face(m, f, ORANGE, s0 + .15, s1 - .15, 2.45, 2.95, .04)
        f.block(m, 'metal_painted__8a7353', middle - .6, middle + .62, 1.52, 2.03, -.05, .05)
        gaps += [(s0, s1, 2.3, 3.1), (middle - .6, middle + .62, 1.5, 2.05)]
        cabinet(m, f, wide - .72)
    else:
        holes.append(wide_window(m, f, middle, low, top, w * .94, BROWN, GLASS))
        gaps.append((middle - w * .47, middle + w * .47, 0, top))
    panel(m, f, ORANGE, 0, wide, 0, 3.12, holes)
    panel(m, f, RED, 0, wide, 3.12, 3.6)
    panel(m, f, PLINTH, -.04, wide + .04, f.foot, 0, (), .04)
    m.face(PLINTH, [f.p(-.04, 0, 0), f.p(wide + .04, 0, 0), f.p(wide + .04, 0, .04), f.p(-.04, 0, .04)], (0, 1, 0))
    joints(m, f, 0, wide, gaps)


def cabinet(m, f, s):
    """The worn grey box of the meters beside the corner."""
    f.block(m, 'plaster_worn__a39c90', s - .34, s + .34, -1.05, .42, -.05, .3)
    if m.full:
        f.block(m, 'plaster_worn__8b857a', s - .37, s + .37, .42, .47, -.05, .34)


def jogs(f, spans, deep):
    """The line of the wall with breaks `deep` metres over the piers, up to the pier at its right corner."""
    w, out = f.length, [f.at(-deep, deep)]
    for (_, b), (a, _) in zip(spans, spans[1:]):
        out += [f.at(b * w, deep), f.at(b * w), f.at(a * w), f.at(a * w, deep)]
    return out


def crown(m, sides):
    """Band, frieze and cornice right round the block, the tin edge, a flat roof behind the posts."""
    y = sides[0].y
    bare = ((0, .145), (.855, 1))
    ring = lambda deep: ([p for f, spans in zip(sides, (PIERS, PIERS, bare, bare)) for p in jogs(f, spans, deep)] if m.full
                         else [f.at(-deep, deep) for f in sides])
    course(m, SOFFIT, ring(P), y, BAND if m.full else [(0, 14.36), (.1, 14.6), (0, 14.63)], True)
    if m.full:
        course(m, SOFFIT, ring(BREAK), y, CORNICE[:SPLIT + 1], True)
        course(m, TRIM, ring(BREAK), y, CORNICE[SPLIT:], True)
    else:
        course(m, SOFFIT, ring(BREAK), y, [CORNICE[0], CORNICE[1], CORNICE[-1]], True)
    around = [f.at(-BREAK, BREAK) for f in sides]
    course(m, TIN, around, y, EDGE, True)
    if m.full:                                              # under the straight tin edge, over the hollows between the breaks
        course(m, SOFFIT, around, y, [(.1, 15.885), (.36, 15.885)], True)
    out = BREAK + .39
    eaves_lid(m, [f.at(-out, out) for f in sides], y + 15.95, y + 17.1)
    for f, spans in zip(sides, (PIERS, PIERS, bare, bare)):
        w, last = f.length, len(spans) - 1
        rows = [(a * w + (.0 if k else -.05), b * w - (.62 if k == last else 0)) for k, (a, b) in enumerate(spans)]
        if f is sides[2]:
            rows = rows[:1]
        posts(m, f, rows, 15.9)
    for f in sides[:2]:
        w = f.length
        if m.full:
            for s in (.25, .5, .76):
                f.block(m, TIN, w * s - .02, w * s + .02, 15.86, 15.97, .54, .62, sunk=False)


def string(m, path, y):
    """The moulding over the ground floor and the slab on it, dark with damp."""
    course(m, WHITE, path, y, STRING if m.full else [STRING[0], STRING[-2], STRING[-1]])
    course(m, LEDGE, path, y, SLAB if m.full else [SLAB[1], SLAB[3], SLAB[4]])
