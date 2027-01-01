"""Two old schools of Kamianets-Podilskyi.

'boys-gymnasium': the former men's gymnasium, Tatarska 14, three storeys over the canyon. Photographs gymnasium/NN and
jesuit/NN: 04 shows the north end and the yard side with their two risalits, blind niches, arched first floor, the
annex and the stone stair; 00, 12 and jesuit/02, 03 the same side repainted (peach walls, white trims, slate roof with a
white fire wall); jesuit/00 the grey plinth. Heights come from a camera fitted to 04 on the mapped outline: string
course 4.4 m, eaves 13.9 m over the yard. The street side is only on the old postcard 13: 17 axes, twin round-headed
lights, door in the middle where the mapped path ends; its colours and its ground floor are guesses, the dome of the
postcard is gone on the photographs. guess: the south end repeats the north one.
'lesi-ukrainky-71': see lesi_ukrainky_71.py.
Outlines © OpenStreetMap contributors, ODbL.
"""
import math

import old_roofs
from boys_gymnasium_annex import annex, stair
from boys_gymnasium_kit import GLASS, arc, archivolt, band, guard, offset, pane, pipe, quad, slopes, spans
from lesi_ukrainky_71 import PINK_WAY, pink_school
from sight_kit import Frame, Hole, Sight, walls

WAY, ANNEX = 218450225, 800123177
WALL, WHITE, GREY = 'plaster_worn__d6b08c', 'plaster_worn__e6e3dc', 'plaster_worn__7d7c78'
SLATE, METAL, FLASH = 'roof_slate__56554f', 'metal_painted__9a9ea0', 'roof_tin__c4c5c2'
DOOR = 'wood_planks__5a2a22'
Y = 50.4                                         # the yard at the north-west corner
STRING, SILL, SPRING, TOP3, EAVE = Y + 4.35, Y + 5.2, Y + 7.45, Y + 9.65, Y + 13.85
NECK = 2.2                                       # the narrower first metres of a risalit, with a window of their own
PITCH = .36
NW, NE, SE, SW = (-169.28, -176.33), (-148.98, -170.42), (-167.97, -106.17), (-189.33, -112.4)


def gymnasium(m, grade):
    ring = plan()
    yard_side(m, grade, ring)
    for a, b in ((NE, NW), (SW, SE)):
        end_wall(m, grade, Frame(a, b), a == NE)
    street_side(m, grade, Frame(SE, NE))
    crown(m, ring)
    roofs(m)
    low = min(grade(*p) for p in ring)
    guard(m, ring, low - 1, EAVE)
    stair(m, grade, Frame(NE, NW), Y)
    annex(m, grade, Frame(NE, NW))


def risalits():
    """[(joint, outer corner, outer corner, joint)] as mapped, north one first, each seen from the yard."""
    p = walls(WAY)
    find = lambda x, z: min(p, key=lambda q: math.dist(q, (x, z)))
    return [[find(*q) for q in row] for row in (((-172.1, -166.9), (-179.6, -169.1), (-181.8, -161.7), (-174.9, -159.7)),
                                                ((-183.9, -129.4), (-190.5, -131.3), (-192.5, -124.6), (-186.3, -122.8)))]


def neck(j0, a, b, j1, inset=.35):
    """The eight points of a risalit: the neck is narrower than the body in front of it."""
    f, g = Frame(j0, a), Frame(b, j1)
    left, right = -f.length / 2, g.length / 2
    return [f.at(left, -inset), f.at(left + NECK, -inset), f.at(left + NECK), a, b, g.at(right - NECK),
            g.at(right - NECK, -inset), g.at(right, -inset)]


def plan():
    """The outline seen from outside left to right: north-east, north-west, down the yard side, south, east."""
    out = [NE, NW]
    for row in risalits():
        out += neck(*row)
    return out + [SW, SE]


def side(m, grade, a, b, axes=(), lift=0.0):
    """One wall. `axes`: [(metres from the left, kinds of the second, first and ground floor)]: w window, b blind, d door,
    - nothing."""
    f = Frame(a, b)
    h = f.length / 2
    ground = [grade(*f.at(s, 0)) for s in (-h, 0, h)]
    low, plinth = min(ground) - 1.2, max(Y + .75, max(ground) + .35)
    holes, arches, doors = [], [], []
    for s, kinds in axes:
        s -= h
        two, one, base = kinds
        if two != '-':
            holes.append(opening(m, f, two, s, TOP3, 1.1, 1.95))
        if one != '-':
            holes.append(opening(m, f, one, s, SILL, 1.16, 2.83, .58))
            arches.append(s)
        if base in 'wb':
            holes.append(opening(m, f, base, s, Y + 1.45 + lift, 1.1, 1.75 - lift * .5))
        if base == 'd':
            holes.append(Hole(s, Y + 1.35, 1.15, 2.2, back=DOOR, deep=.25))
            doors.append((s - .6, s + .6))
    f.wall(m, WALL, -h, h, low, EAVE - .5, 0, holes)
    for a, b in spans(-h - .05, h + .05, doors if plinth > Y + 1.3 else []):
        f.wall(m, GREY, a, b, low, plinth, .05)
        m.face(GREY, [f.p(a, plinth, .05), f.p(b, plinth, .05), f.p(b, plinth, 0), f.p(a, plinth, 0)], (0, 1, 0))
    arcade(m, f, h, arches)
    return f


def opening(m, f, kind, s, y, w, h, arch=0.0):
    if m.full and not arch:
        f.block(m, WHITE, s - w / 2 - .08, s + w / 2 + .08, y - .1, y - .01, 0, .09)
    if kind == 'w':
        return pane(m, f, s, y, w, h, arch)
    return Hole(s, y, w, h, arch, back=WHITE, deep=.12)


def arcade(m, f, h, arches):
    """The first floor: string course, balusters under the sills, imposts and round bands with keystones."""
    f.block(m, WHITE, -h, h, STRING, STRING + .16, -.02, .1)
    for a, b in spans(-h, h, [(s - .79, s + .79) for s in arches]):
        f.block(m, WHITE, a, b, SPRING - .3, SPRING - .02, -.02, .08)
    if m.full:
        f.block(m, WHITE, -h, h, SILL - .14, SILL - .02, -.02, .06)
    for s in arches:
        archivolt(m, f, WHITE, s, SPRING, .58, .78, .08)
        if not m.full:
            continue
        for k in (-1, 1):
            f.block(m, WHITE, s + k * .69 - .09, s + k * .69 + .09, SPRING - .3, SPRING, -.02, .1)
        f.block(m, WHITE, s - .09, s + .09, SPRING + .6, SPRING + 1.02, -.02, .13)
        quad(m, f, WHITE, s - .62, s + .62, STRING + .16, SILL - .14, .02)
        for k in range(4):
            f.block(m, WHITE, s - .5 + k * .333 - .07, s - .5 + k * .333 + .07, STRING + .16, SILL - .14, 0, .08)


def yard_side(m, grade, ring):
    """West: four windows, a risalit, ten windows, a risalit, four windows (the last ones unseen)."""
    (a0, a1, a2, a3), (b0, b1, b2, b3) = risalits()
    north = side(m, grade, NW, neck(a0, a1, a2, a3)[0], [(1.5 + 2.3 * k, 'www') for k in range(4)])
    middle = side(m, grade, neck(a0, a1, a2, a3)[-1], neck(b0, b1, b2, b3)[0], [(2.5 + 2.95 * k, 'www') for k in range(10)])
    south = side(m, grade, neck(b0, b1, b2, b3)[-1], SW, [(1.7 + 2.45 * k, 'www') for k in range(4)], .45)
    for row, ground in (((a0, a1, a2, a3), 'w'), ((b0, b1, b2, b3), 'd')):
        p = neck(*row)
        side(m, grade, p[0], p[1], [(1.15, 'wb' + ground if ground == 'w' else 'www')])
        side(m, grade, p[1], p[2])
        depth = math.dist(p[2], p[3])
        side(m, grade, p[2], p[3], [(depth / 2, '-b-')])
        front = side(m, grade, p[3], p[4], [(math.dist(p[3], p[4]) / 2, 'bb-')])
        side(m, grade, p[4], p[5], [(math.dist(p[4], p[5]) / 2, '-b-')])
        side(m, grade, p[5], p[6])
        side(m, grade, p[6], p[7], [(1.05, 'wbw')])
        for s in (-front.length / 2 + .12, front.length / 2 - .12):
            pipe(m, front, s, grade(*front.at(s, .2)), EAVE)
    for f, marks in ((north, (.15,)), (middle, (6.9, 18.7)), (south, (10.6,))):
        for s in marks:
            pipe(m, f, s - f.length / 2, grade(*f.at(s - f.length / 2, .2)), EAVE)


def end_wall(m, grade, f, north):
    """Seven axes, every other one blind; behind the annex the ground floor stays plain."""
    kinds = ('bb-', 'wb-', 'bb-', 'ww-', 'bb-', 'wwd', 'bbb') if north else ('bbb', 'wbw', 'bbb', 'www', 'bbb', 'wbw', 'bbb')
    step = 2.85 * f.length / 21.1
    side(m, grade, f.a, f.b, [(2 + step * k, kind) for k, kind in enumerate(kinds)], 0 if north else .78)
    pipe(m, f, 11.6 - f.length / 2, Y + (4 if north else 1.5), EAVE)


def street_side(m, grade, f):
    """Seventeen axes after the postcard: twin round-headed lights in white frames, the middle three closer."""
    h = f.length / 2
    low = min(grade(*f.at(s, 0)) for s in (-h, 0, h)) - 1.2
    marks = [47, 87, 127, 167, 206, 246, 286, 331, 361, 391, 436, 475, 514, 553, 592, 631, 670]
    axes = [(k - 361) * f.length / 690 for k in marks]
    holes = [Hole(0, Y + 1.55, 1.9, 2.75, back=DOOR, deep=.35)]
    for s in axes:
        holes += [twin(m, f, s, TOP3 - .15, 2.15), twin(m, f, s, SILL, 2.3)]
        if abs(s) > .1:
            holes.append(opening(m, f, 'w', s, Y + 2.2, 1.2, 1.4))
        hood(m, f, s)
    f.wall(m, WALL, -h, h, low, EAVE - .5, 0, holes)
    for a, b in ((-h - .05, -.97), (.97, h + .05)):
        f.block(m, GREY, a, b, low, Y + 1.95, -.02, .05)
    f.block(m, WHITE, -h, h, STRING + .12, STRING + .28, -.02, .1)
    if m.full:
        f.block(m, WHITE, -h, h, SILL - .16, SILL - .02, -.02, .07)
        for s in (-1.15, 1.15):
            f.block(m, WHITE, s - .17, s + .17, Y + 1.95, Y + 4.3, -.02, .12)
        quad(m, f, WHITE, -.03, .03, Y + 1.6, Y + 3.5, -.3)
        quad(m, f, GLASS, -.85, .85, Y + 3.6, Y + 4.2, -.3)
    ground = grade(*f.at(0, 1))
    f.block(m, 'stone_plinth__a19c90', -1.5, 1.5, ground - .8, Y + 1.53, -.3, 1.1)
    m.deck(1.4, (*f.at(-.7, .5), Y + 1.53), (*f.at(.7, .5), Y + 1.53))
    for s in (-h + .15, (150 - 361) * f.length / 690, (267 - 361) * f.length / 690, (457 - 361) * f.length / 690,
              (570 - 361) * f.length / 690, h - .15):
        pipe(m, f, s, grade(*f.at(s, .2)), EAVE)


def twin(m, f, s, y, h):
    """Two narrow round-headed lights in one white frame."""
    for c in (s - .42, s + .42) if m.full else ():
        head = [(c - .33, y + .06), (c + .33, y + .06)] + arc(c, y + h - .42, .33, 6)
        f.shape(m, GLASS, head, -.1)
        quad(m, f, WHITE, c - .025, c + .025, y + .06, y + h - .1, -.085)
        quad(m, f, WHITE, c - .33, c + .33, y + h * .6, y + h * .6 + .06, -.08)
    return Hole(s, y, 1.66, h, back=WHITE if m.full else GLASS, deep=.13)


def hood(m, f, s):
    """The crown over a window of the first floor and the plain ledge over the next one."""
    y = SILL + 2.42
    f.shape(m, WHITE, [(s - 1.1, y), (s + 1.1, y), (s + 1, y + .22), (s + .5, y + .28), (s, y + .62), (s - .5, y + .28),
                       (s - 1, y + .22)], .1, .1 if m.full else 0)
    if m.full:
        f.block(m, WHITE, s - 1, s + 1, TOP3 + 2.08, TOP3 + 2.2, -.02, .1)
        for k in (-1, 1):
            f.block(m, WHITE, s + k * .92 - .07, s + k * .92 + .07, SILL, y, -.02, .06)


def crown(m, ring):
    """The cornice on its brackets, with a sheet metal gutter."""
    e = EAVE
    band(m, WHITE, ring, [(0, e - 1.02), (.07, e - 1.0), (.07, e - .86), (0, e - .84)] if m.full else
         [(0, e - 1.02), (.05, e - 1), (.05, e - .5)])
    band(m, WHITE, ring, [(-.05, e - .55), (.42, e - .55), (.42, e - .26), (.6, e - .06)])
    band(m, METAL, ring, [(.6, e - .06), (.7, e - .04), (.7, e + .08), (.5, e + .1), (0, e + .36)])
    for a, b in zip(ring, ring[1:] + ring[:1]) if m.full else ():
        f = Frame(a, b)
        count = round(f.length / .72)
        for k in range(count):
            s = (k + .5) * f.length / count - f.length / 2
            f.block(m, WHITE, s - .13, s + .13, e - .84, e - .54, -.02, .34)


def roofs(m):
    """A hipped roof over the long body, small ones over the risalits, the white fire wall, one dormer; no chimneys (00, 12)."""
    y, body = EAVE + .4, [NE, NW, SW, SE]
    over = .68
    main = old_roofs.Roof(body, [(0, 0), (30, 30 * PITCH)], over)
    slopes(m, SLATE, main, y)
    half = min(Frame(NE, NW).length, Frame(SW, SE).length) / 2 - .02
    hips(m, main.ring, half, y)
    for _, a, b, _ in risalits():
        f = Frame(a, b)
        ring = [a, b, f.at(f.length / 2, -13), f.at(-f.length / 2, -13)]
        slopes(m, SLATE, old_roofs.Roof(ring, [(0, 0), (30, 30 * PITCH)], over), y - .02)
        hips(m, ring, f.length / 2 - .02, y - .02, 2)
    f = Frame(NW, SW)
    cut = Frame(f.at(18.7 + 17.4 - f.length / 2, .55), f.at(18.7 + 17.4 - f.length / 2, -21.9))
    w, top = cut.length / 2, y + 10.6 * PITCH
    cut.shape(m, WHITE, [(-w, y - .3), (0, top - .2), (w, y - .3), (w, y + .2), (0, top + .45), (-w, y + .2)], .17, .34)
    for k in (-1, 1) if m.full else ():
        m.beam(FLASH, cut.p(k * w, y + .24, 0), cut.p(0, top + .49, 0), .5, .06)
    dormer(m, f, f.length / 2 - 16.5, y)


def hips(m, ring, half, y, count=4):
    """Pale sheet metal over the hips and the ridge."""
    outer, inner = offset(ring, .6), offset(ring, -half)
    for k in range(count) if m.full else ():
        m.beam(FLASH, (outer[k][0], y - .6 * PITCH + .03, outer[k][1]), (inner[k][0], y + half * PITCH + .03,
                                                                         inner[k][1]), .3, .07)
    if m.full and count == 4:
        i = 1 if math.dist(inner[1], inner[2]) > 5 else 0
        m.beam(FLASH, *((inner[k][0], y + half * PITCH + .03, inner[k][1]) for k in (i, i + 1)), .3, .07)


def dormer(m, f, s, y):
    """The low skylight near the south end."""
    base, o = y + 3.6 * PITCH, -3.6
    f.wall(m, 'plain__2a2c2e', s - 1.1, s + 1.1, base - .2, base + .75, o)
    m.face(SLATE, [f.p(s - 1.3, base + .75, o + .2), f.p(s + 1.3, base + .75, o + .2), f.p(s + 1.3, base + 1.05, o - 2.6),
                   f.p(s - 1.3, base + 1.05, o - 2.6)], (0, 1, 0))
    for k in (-1, 1):
        f.shape(m, FLASH, [(s + k * 1.1 - .12, base - .1), (s + k * 1.1 + .12, base - .1), (s + k * 1.1 + .12, base + .75),
                           (s + k * 1.1 - .12, base + .75)], o + .05, .1)
        p = [f.p(s + k * 1.1, base - .2, o), f.p(s + k * 1.1, base + .75, o), f.p(s + k * 1.1, base + 1.02, o - 2.4)]
        m.face(FLASH, p, (f.d[0] * k, 0, f.d[1] * k))


SIGHTS = {
    'boys-gymnasium': Sight('Колишня чоловіча гімназія', WAY, gymnasium, replaces=(WAY, ANNEX), reach=40),
    'lesi-ukrainky-71': Sight('Школа на Лесі Українки, 71', PINK_WAY, pink_school, replaces=(PINK_WAY,), reach=40),
}
