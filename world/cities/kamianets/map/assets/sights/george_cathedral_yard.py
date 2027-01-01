"""The yard of St George: the belfry over the west gate and the house with the blue roof.

From photographs (2009, 2012, 2016, 2020): the belfry stands 30 m west of the church, a white octagon of open arches
with the same gables, tent, lantern and gilded onion, on a square storey with a cornice; round the octagon a
terrace with a black railing between four posts with pointed caps. The house in the south-east corner: white,
gables to the west and east, a bright blue metal-tile roof, ridge 7 m above the ground, a blue chimney on the south
slope, a white dormer with a pointed gable on the north one. It stands on the outline of the map; the photographs
would put it about 4 m further to the south-west, across the mapped fence.

guess: everything below the cornice of the square storey (trees and roofs hide it): the passage, the niches above
it, and the two low wings, whose outline is that of the map; the windows of the house that no photograph shows.
"""
import math

from george_cathedral_parts import (BLUE, GLASS, IRON, NICHE, PANE, ROOF, SHADE, TURN, WHITE, at, band, disc, facing, hood,
                                    octagon, slab, tent)
from nevsky_parts import bar, offset, strip
from sight_kit import DOWN, Frame, Hole, old_roofs, walls

B = (-653.87, -115.21)                        # middle of the belfry, solved from three photographs
HALF, LOW, TERRACE = 3.3, 44.2, 54.1
TILE = 'roof_metal_tile__2f6fd6'
NORTH = ((3.3, -3.3), (2.75, -8.41), (-1.93, -9.5), (-6.05, -7.5), (-5.7, -3.3))
SOUTH = ((-4.9, 3.3), (-4.07, 8.05), (.46, 9.18), (4.43, 7.42), (4.0, 3.3))


def belfry(m, grade):
    ground = max(grade(*at(u, 0, B)) for u in (-HALF - 1, 0, HALF + 1))
    gate_storey(m, ground)
    terrace(m)
    octagon(m, B, 2.72, TERRACE - .1, 58.45, (.8, TERRACE + .06, 57.1, SHADE), (.56, .84, .15), (.15, TERRACE, 57.55))
    for y0, y1, o in ((57.6, 57.72, .1), (57.85, 57.95, .12), (58.15, 58.45, .3)) if m.full else ((58.15, 58.45, .25),):
        band(m, WHITE, B, 2.72, y0, y1, o)
    tent(m, B, 2.72, 2.4, 58.47, 1.5, 63.7, .74, .99, 1.45, 2.2)
    wing(m, NORTH, -1)
    wing(m, SOUTH, 1)


def gate_storey(m, ground):
    """The square storey with an arched passage from west to east; the gate stands open."""
    for az in (0, 90, 180, 270):
        f = facing(az, HALF, B)
        through = az in (0, 180)
        holes = [Hole(0, LOW, 2.7, ground + 3.5 - LOW, 1.35, 'open', HALF)] if through else []
        niches = [Hole(s, 51.0, 1.0, 1.95, .5, NICHE, .14) for s in (-1.6, 0, 1.6)]
        f.wall(m, WHITE, -HALF, HALF, LOW, TERRACE - .2, 0, holes + niches)
        for y0, y1, o in ((50.35, 50.55, .14), (53.45, 53.6, .12), (53.6, 53.9, .24)) if m.full else ():
            course(m, f, y0, y1, o)
        course(m, f, 53.9, TERRACE, .42)
        for s in (-1.6, 0, 1.6) if m.full else ():
            hood(m, f, s, 52.45, .55, .76, .1)
        if through:
            hood(m, f, 0, ground + 2.15, 1.4, 1.68, .14)
            for k in (-1, 1):
                m.solid(f.at(k * (HALF + 1.35) / 2, 0), f.at(k * (HALF + 1.35) / 2, -HALF), (HALF - 1.35) / 2, LOW, TERRACE)
        if through and m.full:
            for k in (-1, 1):                                # the leaves of the gate, folded against the passage
                if az == 180:
                    f.block(m, 'door_oak__5b4431', k * 1.27 - .04, k * 1.27 + .04, ground + .1, ground + 2.1, -1.7, -.45)


def course(m, f, y0, y1, o):
    f.block(m, WHITE, -HALF - (o if abs(f.n[0]) < .5 else 0), HALF + (o if abs(f.n[0]) < .5 else 0), y0, y1, -.1, o)


def terrace(m):
    """The floor round the octagon, corner posts with pointed caps, a railing of thin bars."""
    edge = HALF + .2
    m.lid('floor_stone_plinth__b9b4a8', [at(u * edge, v * edge, B) for u, v in ((1, 1), (1, -1), (-1, -1), (-1, 1))],
          TERRACE + .03)
    along = (math.cos(TURN), math.sin(TURN))
    r = HALF - .1
    for u in (-1, 1):
        for v in (-1, 1):
            c = at(u * r, v * r, B)
            m.box(WHITE, c, along, .24, .24, TERRACE, TERRACE + 1.0)
            m.box(WHITE, c, along, .32, .32, TERRACE + 1.0, TERRACE + 1.1, bottom=m.full)
            base = [at(u * r + a * .25, v * r + b * .25, B) for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
            for a, b in zip(base, base[1:] + base[:1]):
                m.face(WHITE, [(a[0], TERRACE + 1.1, a[1]), (b[0], TERRACE + 1.1, b[1]), (c[0], TERRACE + 1.9, c[1])],
                       ((a[0] + b[0]) / 2 - c[0], .1, (a[1] + b[1]) / 2 - c[1]))
    for az in (0, 90, 180, 270):
        f = facing(az, r, B)
        for y in (.12, .5, .92) if m.full else (.9,):
            f.block(m, IRON, -r + .24, r - .24, TERRACE + y - .025, TERRACE + y + .025, -.025, .025)
        for k in range(1, 28) if m.full else ():
            s = (k / 28 * 2 - 1) * (r - .24)
            m.beam(IRON, f.p(s, TERRACE + .1), f.p(s, TERRACE + .92), .028)


def wing(m, ring, sign):
    """A low wing on the outline of the map; its roof climbs to a point at the tower."""
    ring = old_roofs.outward([at(u, v, B) for u, v in ring])
    eaves, eave, peak = offset(ring, .35), 50.0, at(-.6, sign * HALF, B)
    tip = (peak[0], 52.6, peak[1])
    toward = facing(90 * sign, HALF, B)
    for k in range(len(ring)):
        j = (k + 1) % len(ring)
        f = Frame(ring[k], ring[j])
        m.face(ROOF, [(eaves[q][0], eave, eaves[q][1]) for q in (k, j)] + [tip], (f.n[0], 1.5, f.n[1]))
        edge = Frame(eaves[k], eaves[j])
        edge.wall(m, ROOF, -edge.length / 2, edge.length / 2, eave - .1, eave)
        h = f.length / 2
        hidden = f.n[0] * toward.n[0] + f.n[1] * toward.n[1] < -.9     # the side at the tower
        f.wall(m, WHITE, -h, h, LOW, eave - .05, 0, () if hidden else wing_windows(h))
        if hidden:
            continue
        for q in wing_windows(h) if m.full else ():
            hood(m, f, q.s, 48.75, .5, .68, .08)
            f.wall(m, PANE, q.s - .025, q.s + .025, 47.75, 49.12, -.2)
            f.wall(m, PANE, q.s - .42, q.s + .42, 48.65, 48.7, -.18)
        f.block(m, WHITE, -h, h, eave - .3, eave - .12, -.1, .16)
        m.solid(f.at(-h, -.3), f.at(h, -.3), .4, LOW, eave)
    m.lid(WHITE, eaves, eave - .1, DOWN)


def wing_windows(h):
    return [Hole(s, 47.75, .85, 1.4, .42, GLASS, .25) for s in ([0] if h < 2.6 else [-h / 2, h / 2])]


def house(m, grade):
    """The house in the south-east corner of the yard; its walls end inside the thickness of the roof."""
    ring = walls(274499193)
    low = min(grade(*p) for p in ring) - .8
    ground = max(grade(*p) for p in ring)
    eave, peak, sunk = 49.1, 52.1, .07
    sides = [Frame(a, b) for a, b in zip(ring, ring[1:] + ring[:1])]
    for f in sides:
        h, gabled = f.length / 2, f.length < 11.5
        holes = [Hole(s, eave - 2.15 if gabled else ground + 1.1, 1.0, 1.5, 0, GLASS, .2)
                 for s in ((-2.6, .1) if gabled else (-4, 0, 4))]
        if f.n[1] < -.5:                                     # the door looks to the church
            holes[1] = Hole(0, ground + .12, 1.05, 2.15, 0, 'wood_planks__6b4a33', .2)
            dormer(m, f, eave, (peak - eave) / (sides[0].length / 2))
        f.wall(m, WHITE, -h, h, low, eave - sunk, 0, holes)
        for q in holes if m.full else ():
            f.wall(m, PANE, q.s - .03, q.s + .03, q.y, q.y + q.h, -.15)
            f.block(m, WHITE, q.s - .6, q.s + .6, q.y - .1, q.y - .02, -.05, .08)
        m.solid(f.at(-h, -.3), f.at(h, -.3), .4, low, eave)
        if gabled:
            f.shape(m, WHITE, [(-h, eave - sunk), (h, eave - sunk), (0, peak - sunk)], 0)
            f.wall(m, SHADE, -.4, .4, peak - 2.2, peak - 1.2, .02)
    house_roof(m, sides[0], math.dist(sides[0].c, sides[2].c), eave, peak, ground)


def house_roof(m, f, length, eave, peak, ground):
    """Two slopes with gutters, a ridge cap and a chimney to the south; f is the line of the east gable."""
    half = f.length / 2
    pitch, reach, back = (peak - eave) / half, half + .45, -length - .5
    for k in (-1, 1):
        slab(m, TILE, [f.p(0, peak, .5), f.p(k * reach, peak - reach * pitch, .5), f.p(k * reach, peak - reach * pitch, back),
                       f.p(0, peak, back)])
        if m.full:
            f.block(m, BLUE, k * (reach + .06) - .06, k * (reach + .06) + .06, eave - .5, eave - .35, back, .5)
            for o in (-.3, .3 - length):                     # downpipes at the corners
                bar(m, BLUE, [f.p(k * (reach + .06), eave - .48, o), f.p(k * (half + .1), eave - 1.0, o),
                              f.p(k * (half + .1), ground - .3, o)], .1)
    s, o, w = -2.4, -8.6, .3
    top = [(s - w, o - w), (s + w, o - w), (s + w, o + w), (s - w, o + w)]
    f.block(m, TILE, s - w, s + w, peak + (s - w) * pitch - .1, peak - .25, o - w, o + w)
    if m.full:
        f.block(m, BLUE, -.12, .12, peak - .03, peak + .05, back, .5)
        f.block(m, TILE, s - w - .08, s + w + .08, peak - .3, peak - .2, o - w - .08, o + w + .08)
        for a, b in zip(top, top[1:] + top[:1]):
            m.face(TILE, [f.p(a[0], peak - .2, a[1]), f.p(b[0], peak - .2, b[1]), f.p(s, peak + .1, o)],
                   (f.d[0] * (a[0] + b[0] - 2 * s) + f.n[0] * (a[1] + b[1] - 2 * o), .5,
                    f.d[1] * (a[0] + b[0] - 2 * s) + f.n[1] * (a[1] + b[1] - 2 * o)))


def dormer(m, f, eave, pitch):
    """A white pointed gable over the north wall, its blue roof running back into the slope."""
    line = [(-1.3, -.2), (-1.3, .2), (-.85, .95), (-.35, 1.5), (0, 1.8), (.35, 1.5), (.85, .95), (1.3, .2), (1.3, -.2)]
    line = [(s, eave + h) for s, h in (line if m.full else line[::2])]
    f.shape(m, WHITE, line, .25)
    disc(m, f, 0, eave + 1.05, .2, .27, SHADE)
    outer = [(s * 1.08, y + .08 * (y > eave)) for s, y in line]
    strip(m, f, TILE, line, outer, .45, .45, f.out)
    for (a, b), (c, d) in zip(zip(line, line[1:]), zip(outer, outer[1:])):
        across, up = d[1] - c[1], c[0] - d[0]
        out = (-f.d[0] * across, -up, -f.d[1] * across)
        deep = [(eave - y) / pitch - .15 for y in (c[1], d[1])]
        m.face(TILE, [f.p(*c, .45), f.p(*d, .45), f.p(*d, deep[1]), f.p(*c, deep[0])], out)
        m.face(WHITE, [f.p(*a, .45), f.p(*b, .45), f.p(*b, .25), f.p(*a, .25)], tuple(-k for k in out))
