"""Troitska 1 and 2: both street fronts measured on photographs and brought to the lengths of the outlines."""
import math

from front_kit import UMBER, WALNUT, course, downpipe, hooded, patch, shifted, steps, storey
from rows_troitska import clear_wall, frames, stain
from town_kit import DOWN, GLASS, IRON, WHITE, Frame

LIME, STRIP = 'plaster_worn__d2bfa6', 'plaster_worn__ddd3c2'
PEACH, RUST = 'plaster_worn__e6c09f', 'plaster_worn__cc9478'
CREAM, PINK = 'plaster_worn__e4c79c', 'plaster_worn__eac0b7'
AWNING, TILE = 'roof_metal_tile__a34a40', 'roof_metal_tile__983d30'
BURGUNDY, OAK = 'wood_planks__4a2126', 'wood_planks__452a20'
YELLOW, RED, FLAG = 'plaster_worn__e6d7b5', 'plaster_worn__b25961', 'stone_rubble__c0b59f'
ROOF, BRICK = 'roof_slate__8f8f8a', 'brick_red__9d4439'

EAST = [-17.9, -15.6, -11.8, -9.4, -6, -3.7, 0, 3.7, 6, 9.4, 11.8, 15.6, 17.9]
SOUTH = [-15.85, -12.6, -10.1, -7.2, -4.95, -2.95, 0, 2.95, 4.95, 7.2, 10.1, 12.6, 15.85]
STAINS = (  # (metres from the middle, above the floor, half width, half height, colour), clear of the windows
    ((-14, 7.15, 1.6, .5, LIME), (-5.5, 7.1, 1.7, .45, RUST), (2.6, 7.15, 1.4, .5, LIME),
     (8.4, 7.2, 1.3, .5, PEACH), (14, 3.1, 1.6, .25, LIME), (14.2, 5.5, .55, .9, RUST), (17.6, 7, 1, .6, PEACH)),
    ((-16.8, 7.1, 1.5, .45, RUST), (-12.4, 3.15, 1.2, .25, LIME), (-7.9, 5.5, .6, .8, LIME), (-4.4, 7.15, 1.7, .5, PEACH),
     (4.6, 7.1, 1.7, .5, LIME), (7.8, 9, .55, .9, PEACH), (8.7, 3.1, 1.5, .28, PEACH), (10.6, 7.2, 1, .5, 'plaster_worn__cd8e6e'),
     (15.2, 3.1, 1.8, .25, LIME), (16.5, 7.05, 1.8, .55, 'plaster_worn__d09370')))


def blend(wall, tone, part=.3):
    """The colour of old paint on a wall: `part` of the way from the wall to the tone."""
    a, b = [[int(c.rsplit('__', 1)[1][k:k + 2], 16) for k in (0, 2, 4)] for c in (wall, tone)]
    return 'plaster_worn__' + ''.join(f'{round(p + (q - p) * part):02x}' for p, q in zip(a, b))


def troitska_two(m, ring, foot, floor, eave, top, grade):
    """Thirteen bays to each street, paired between pale strips and downpipes (t_000, t_011, cbell_025).

    Guess: the door under the dark canopy, the eastern half of the south front, which repeats the western one, the yard."""
    south, east, end = frames(ring)[:3]
    stain(m)
    for f, bays, mat, stains in ((south, SOUTH, 'plaster_worn__e2b29d', STAINS[0]),
                                 (east, EAST, 'plaster_worn__dda98a', STAINS[1])):
        clear_wall(m, f, floor, eave)
        h = f.length / 2
        for y0, y1, y in ((4, 7.7, 4.4), (7.7, eave - floor, 8.1)):
            storey(m, f, mat, (-h, h), floor + y0, floor + y1, (bays, 1.02, floor + y, 1.9, .16))
        for s, y, a, b, tone in stains:
            patch(m, f, blend(mat, tone), s, floor + y, a, b)
    h = south.length / 2
    for a, b, tone in ((-h, -9.3, 'plaster_worn__cb978a'), (-9.3, -1.15, PINK), (-1.15, h, 'plaster_worn__cb978a')):
        ground_floor(m, south, SOUTH, (a, b), tone, foot, floor, grade)
    ground_floor(m, east, EAST, (-east.length / 2, east.length / 2), 'plaster_worn__cf8a72', foot, floor, grade)
    for s, half in ((-13.6, .21), (-1.87, .21), (1.87, .21), (7.82, .115), (13.6, .21)):
        east.block(m, STRIP, s - half, s + half, floor + 4.02, eave - .96, -.03, .06)
    h = east.length / 2
    east.block(m, WHITE, h - .86, h + .06, floor + 4.02, eave - .97, -.03, .06)
    north_end(m, end, foot, floor, eave)
    course(m, WHITE, ring[:4], (floor + 3.62, floor + 3.8, .07), (floor + 3.8, floor + 4, .15),
           (eave - .96, eave - .74, .08), (eave - .74, eave - .5, .2), (eave - .5, eave - .13, .34))
    for f, places in ((south, (-9.3, -1.15, 9.3)), (east, (-19.2, -7.6, 7.6, 19.2))):
        for s in places:
            downpipe(m, f, s, grade(*f.at(s, .4)), eave)
    awning(m, south, floor + 3.5, -8.95, -1.45)
    canopy(m, east, floor + 2.95, -14.3, -2.7)


def ground_floor(m, f, bays, span, mat, foot, floor, grade):
    """Wide barred windows over a brick-red foot; the fifth bay of the front is a door."""
    a, b, door = *span, bays[4]
    sill = min(floor, grade(*f.at(door, .8)) + .35)
    storey(m, f, mat, span, foot, floor + 4, ([s for s in bays if s != door], 1.22, floor + .82, 1.75, .18), rows=(.34,),
           extra=[(door, sill, 1.25, floor + 2.6 - sill, WALNUT)])
    inside, h = a < door < b, f.length / 2
    a, b = a + .03 * (a == -h), b + .06 * (b == h)      # feet of two fronts meet at a corner without a common plane
    for l, r in ((a, door - .66), (door + .66, b)) if inside else ((a, b),):
        f.block(m, 'plaster_worn__97604e', l, r, foot, floor - .05, -.03, .06)
    if not inside:
        return
    steps(m, f, door, .95, sill, foot, sill - .35)
    if m.full:
        f.block(m, UMBER, door - .025, door + .025, sill, floor + 2.05, -.2, -.13)
        f.block(m, UMBER, door - .62, door + .62, floor + 2.05, floor + 2.15, -.2, -.12)
        for u in (-.31, .31):
            for y in (sill + .2, floor + 1.1):
                f.block(m, UMBER, door + u - .2, door + u + .2, y, max(floor + .85, y + .75), -.2, -.14)


def north_end(m, f, foot, floor, eave):
    """The cream end by the hotel: three bays with hooded windows between flat white pilasters;
    the left one goes round the corner to the street."""
    clear_wall(m, f, floor, eave)
    h = f.length / 2
    m.panel(CREAM, f.a, f.b, foot, floor + 4)
    f.block(m, 'plaster_worn__a98a6a', .03 - h, h - .02, foot, floor - .05, -.03, .06)
    for y0, y1, y in ((floor + 4, floor + 7.7, floor + 4.45), (floor + 7.7, eave, floor + 8.1)):
        storey(m, f, CREAM, (-h, h), y0, y1, ((-3.1, 0, 3.1), 1.22, y, 1.8, .2), edge=WHITE)
        for s in (-3.1, 0, 3.1):
            hooded(m, f, s, y, 1.22, 1.8)
    for a, b in ((.03 - h, -h + .95), (h - .6, h - .02)):
        f.block(m, WHITE, a, b, floor + 4.02, eave - .97, -.03, .06)


def awning(m, f, y, a, b):
    """Red tiled lean-to over the pink part of the south front."""
    for mat, drop, up in ((AWNING, 0, 1), (WHITE, .07, -1)):
        m.face(mat, [f.p(a, y - drop, .03), f.p(b, y - drop, .03), f.p(b, y - .42 - drop, .95), f.p(a, y - .42 - drop, .95)],
               (f.n[0] * up, 2 * up, f.n[1] * up))
    m.panel(AWNING, f.at(a, .95), f.at(b, .95), y - .49, y - .42)
    for s in (a + .05, (a + b) / 2, b - .05):
        m.beam(IRON, f.p(s, y - .11, .05), f.p(s, y - .52, .9), .07)
        m.beam(IRON, f.p(s, y - .95, .05), f.p(s, y - .5, .8), .05)
    for k in range(38) if m.full else ():
        s = a + .1 + (b - a - .2) * k / 37
        m.beam(AWNING, f.p(s, y + .02, .06), f.p(s, y - .42, 1), .1, .06)


def canopy(m, f, y, a, b):
    """The long flat canopy of the east front on raking struts."""
    f.block(m, 'metal_painted__33302f', a, b, y, y + .12, .02, 1.7)
    f.block(m, 'metal_painted__4a4643', a - .04, b + .04, y - .06, y + .17, 1.7, 1.75)
    for s in (a + .3, -10.6, -7.7, b - .4):
        m.beam(IRON, f.p(s, y - .75, .03), f.p(s, y, 1.35), .06)


SIDE = [-14, -11.9, -9.9, -7, -4.4, -1.7, .4, 2.3, 4.2, 11.8, 14]
OVER, GATE = 6.85, 7.85      # the wide window stands left of the axis of the entrance
CAP = 3.67                   # springing of the arch above the floor


def troitska_one(m, ring, foot, floor, eave, top, grade):
    """Red below and yellow above a tiled belt, a broad entrance under a flat arch, flagstones at the foot (t_008).

    Guess: the right half of the entrance, all to the right of it, the side and yard walls,
    the lean-to roof in the corner of the yard."""
    stain(m)
    f = frames(ring)[3]
    clear_wall(m, f, floor, eave)
    h, sill = f.length / 2, min(floor - .2, grade(*f.at(GATE, .8)) + .35)
    storey(m, f, YELLOW, (-h, 5.6), floor + 4, eave, (SIDE, 1.25, floor + 5.02, 2.35, .24), edge=WHITE, frame=BURGUNDY)
    storey(m, f, YELLOW, (5.6, 8.2), floor + 4, eave, ([OVER], 1.42, floor + 5.02, 2.35, .24), edge=WHITE, frame=BURGUNDY)
    storey(m, f, YELLOW, (8.2, h), floor + 4, eave, ([9.6, *SIDE], 1.25, floor + 5.02, 2.35, .24), edge=WHITE, frame=BURGUNDY)
    storey(m, f, RED, (-h, h), foot, floor + 4, (SIDE, 1.25, floor + .8, 2.16, .24), edge=WHITE, frame=BURGUNDY,
           extra=[(GATE, sill, 3, floor + 2.75 - sill, OAK)])
    for s in SIDE:
        for a, b, y0, y1 in ((-.71, -.625, .8, 2.96), (.625, .71, .8, 2.96), (-.71, .71, 2.96, 3.04)):
            f.block(m, WHITE, s + a, s + b, floor + y0, floor + y1, 0, .03)
    for a, b in ((-h - .1, GATE - 1.7), (GATE + 1.7, h + .1)):
        f.block(m, FLAG, a, b, foot, floor - .02, -.03, .1)
    left, right = f.at(GATE - 2.12), f.at(GATE + 2.12)
    for line in ([ring[2], ring[3], left], [right, ring[4], ring[5]]):
        course(m, WHITE, line, (floor + 3.65, floor + 3.77, .06), (floor + 3.77, floor + 3.98, .13))
        course(m, TILE, line, (floor + 3.98, floor + 4.05, .27), (floor + 4.05, floor + 4.17, .15))
    course(m, WHITE, ring[2:6], (eave - .87, eave - .73, .06), (eave - .73, eave - .56, .13), (eave - .56, eave - .12, .3))
    if m.full:
        belt_tiles(m, f, floor + 4.12, h)
        for s in (SIDE[0], SIDE[4]):
            cooler(m, f, s, floor + 2.5)
        for s, y, a, b in ((-15.45, .35, .4, .3), (-15.5, 4.6, .4, .3), (-1.5, 4.78, .7, .13), (10.6, 4.78, .5, .13)):
            patch(m, f, 'plaster_worn__b9aa94', s, floor + y, a, b)
    entrance(m, f, foot, floor, sill)
    downpipe(m, f, -h + .3, grade(*f.at(-h, .4)), eave)
    for mat in (BRICK, 'stone_plinth__bdb6a4'):             # the generator's two stand elsewhere and have pale caps
        m.groups.pop(mat, None)
    for s in (-6.8, -1.4):
        red_stack(m, f, s, 5, eave + 1.65)
    corner_roof(m, ring, floor + 7.55, eave)


def red_stack(m, f, s, deep, y):
    """A chimney red to the top: a thin band low down and a head of two courses that step out (t_008)."""
    for grow, low, high in ((0, -4, .84), (.05, .3, .37), (.07, .8, .92), (.13, .92, 1.08)):
        f.block(m, BRICK, s - .64 - grow, s + .64 + grow, y + low, y + high, -deep - .39 - grow, -deep + .39 + grow)


def corner_roof(m, ring, low, eave):
    """Two shallow slopes over the block in the corner of the yard, tucked under the eaves of both wings."""
    corner, north, south = ring[0], ring[1], ring[7]
    inner = tuple(north[k] + south[k] - corner[k] for k in (0, 1))
    walls = Frame(south, corner), Frame(corner, north)
    lower_wall(m, walls, eave, low)
    for a, b in ((inner, north), (south, inner)):
        m.panel(YELLOW, a, b, low - .3, eave)
    out = shifted([south, corner, north], .32)
    peak = (inner[0], low + .62, inner[1])
    for f, a, b in zip(walls, out, out[1:]):
        m.face(ROOF, [(a[0], low, a[1]), (b[0], low, b[1]), peak], (f.n[0], 9, f.n[1]))
        m.panel(ROOF, a, b, low - .1, low)
    m.lid(WHITE, [south, corner, north, *out[::-1]], low - .1, DOWN)


def lower_wall(m, walls, eave, low):
    """Bring the upper edge of generator walls down from the eave."""
    def drop(v):
        (x, y, z), n, uv = v
        return ((x, low, z), n, (uv[0], -low)) if abs(y - eave) < .001 else v

    def on(f, p):
        off = (p[0] - f.c[0]) * f.n[0] + (p[2] - f.c[1]) * f.n[1]
        return abs(off) < .001 and math.dist(p[::2], f.c) < f.length / 2 + .001
    for tris in m.groups.values():
        for i, tri in enumerate(tris):
            if any(all(on(f, p) for p, _, _ in tri) for f in walls):
                tris[i] = tuple(drop(v) for v in tri)


def belt_tiles(m, f, y, h):
    """Rounded ends of the tiles along the belt."""
    count = round(2 * h / .21)
    for k in range(count):
        s = -h + .21 * (k + .5)
        if abs(s - GATE) > 2.25:
            m.beam(TILE, f.p(s, y + .13, 0), f.p(s, y - .05, .31), .15, .07)


def cooler(m, f, s, y):
    """An old cooler set into the upper light of a window."""
    f.block(m, 'metal_painted__c9c3b2', s - .52, s + .22, y, y + .42, -.2, .12)
    for k in range(5):
        f.block(m, UMBER, s - .47, s + .02, y + .06 + .07 * k, y + .09 + .07 * k, .1, .135)


def arc(s, y, half, rise, n=12):
    """A flat arch, part of a circle, from the right springing to the left one."""
    r = (half * half + rise * rise) / (2 * rise)
    turn = math.asin(half / r)
    return [(s + r * math.sin(turn * (1 - 2 * k / n)), y + rise - r + r * math.cos(turn * (1 - 2 * k / n))) for k in range(n + 1)]


def entrance(m, f, foot, floor, sill):
    """White pilasters carry a flat arch: two mouldings, a row of drops and a cap of tiles over a low fanlight."""
    y, n = floor + CAP, 20 if m.full else 6
    f.shape(m, RED, [(GATE - 1.65, y - .1), (GATE + 1.65, y - .1)] + arc(GATE, y, 1.65, .52, n), .02)
    f.shape(m, GLASS, arc(GATE, y + .04, 1.32, .36, n), .045)
    rims = [arc(GATE, y + up, half, rise, n)
            for half, up, rise in ((1.65, 0, .52), (1.95, .2, .53), (2.15, .33, .54), (2.22, .5, .55))]
    for mat, inner, outer, o in ((WHITE, *rims[:2], .22), (WHITE, *rims[1:3], .31), (TILE, *rims[2:], .34)):
        for k in range(n):
            f.shape(m, mat, [inner[k], outer[k], outer[k + 1], inner[k + 1]], o, o + .03)
    for u in (-1, 1):
        a = GATE + 1.9 * u
        f.shape(m, WHITE, [(GATE + 1.65 * u, y), (GATE + 2.15 * u, y), (GATE + 2.15 * u, y + .33)], .2, .23)
        f.block(m, WHITE, a - .25, a + .25, floor - .02, y, -.03, .2)
        f.block(m, WHITE, a - .3, a + .3, y - .16, y - .02, -.02, .27)
        f.block(m, FLAG, a - .3, a + .3, foot, floor - .02, -.03, .26)
    steps(m, f, GATE, 1.45, sill, foot, sill - .35)
    if m.full:
        crown(m, f, y)
        gate_leaves(m, f, sill, floor + 2.75)
        f.block(m, 'metal_painted__33302f', GATE - 2.1, GATE - 1.7, floor + 1.3, floor + 1.84, .2, .23)


def crown(m, f, y):
    """Tile ends and drops along the arch, glazing bars of the fanlight."""
    low, high, drops = (arc(GATE, y + up, half, rise, 21)
                        for half, up, rise in ((2.12, .36, .54), (2.17, .53, .55), (2.08, .28, .54)))
    for (s, a), (t, b) in zip(low, high):
        m.beam(TILE, f.p(t, b, .02), f.p(s, a + .06, .48), .15, .09)
    for (s, a), (t, b) in zip(drops, drops[1:]):
        f.block(m, WHITE, (s + t) / 2 - .035, (s + t) / 2 + .035, (a + b) / 2 - .06, (a + b) / 2 + .02, .3, .36)
    rim = arc(GATE, y + .04, 1.32, .36, 12)
    for (s, a), (t, b) in [*zip(rim, rim[1:]), (rim[0], rim[-1])]:
        m.beam(BURGUNDY, f.p(s, a, .05), f.p(t, b, .05), .05)
    for k in (3, 6, 9):
        m.beam(BURGUNDY, f.p(rim[k][0], y + .04, .05), f.p(*rim[k], .05), .045)


def gate_leaves(m, f, low, high):
    """Two wide leaves between two narrow ones; the panels have shouldered heads."""
    f.block(m, FLAG, GATE - 1.5, GATE + 1.5, high - .07, high, -.23, -.02)
    for s in (-.87, 0, .87):
        f.block(m, BURGUNDY, GATE + s - .03, GATE + s + .03, low, high - .07, -.23, -.15)
    for a, b, left, right in ((-1.42, -.98, 0, 1), (-.76, -.11, 1, 1), (.11, .76, 1, 1), (.98, 1.42, 1, 0)):
        for y0, y1 in ((.18, .78), (.92, 2.3)):
            f.shape(m, 'wood_planks__5a3a2b', head_of(GATE + a, GATE + b, low + y0, low + y1, left, right), -.18, .05)
        f.block(m, 'wood_planks__5a3a2b', GATE + a, GATE + b, low + 2.46, high - .17, -.23, -.18)
    for s in (-.07, .07):
        f.block(m, IRON, GATE + s - .02, GATE + s + .02, low + 1.02, low + 1.28, -.2, -.1)


def head_of(a, b, y0, y1, left, right):
    """A panel whose upper corners are cut by a small quarter round."""
    bite = lambda s, sign: [(s + sign * .16 * (1 - math.cos(t)), y1 - .16 * (1 - math.sin(t))) for t in (0, .52, 1.05, 1.57)]
    return [(a, y0), (b, y0), *(bite(b, -1) if right else [(b, y1)]), *(bite(a, 1)[::-1] if left else [(a, y1)])]
