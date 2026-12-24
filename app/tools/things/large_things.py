"""Things one sees from afar, and what stands outside the yards."""
import math

from kit import paint
from thing_kit import (BLUE, CONCRETE, DARK, FOOT, GREEN, GREY, IRON, OLD, RED, RUST, SLATE, WHITE, YELLOW, hashed, metal, wood)

GRID = metal('#5d6467')


def hay_bale(m):
    """Round bale in the stubble."""
    r, half, sides = .75, .62, 16 if m.full else 8
    hay, core = paint('plaster_worn', '#b89a55'), paint('plaster_worn', '#a08444')
    with m.turned(0, r - .05, 0, roll=math.pi / 2):
        m.lathe(hay, 0, 0, [(r - .06, -half), (r, -half + .06), (r, half - .06), (r - .06, half)] if m.full else [(r, -half), (r, half)], sides)
        for y, o in ((half, 1), (-half, -1)):
            if m.full:
                for i in range(3):
                    a, b = (.69, .48, .26)[i], (.48, .26, 0)[i]
                    m.lathe(core if i % 2 else hay, 0, 0, [(a, y - o * .01 * i), (b, y - o * .01 * (i + 1))][::-1 if o > 0 else 1][::-1], sides)
            else:
                m.disc(core, 0, y, 0, r, sides, (0, o, 0))
        if m.full:
            for y in (-.35, 0, .35):
                m.lathe(paint('plaster_smooth', '#d8cfae'), 0, 0, [(r + .004, y - .008), (r + .004, y + .008)], sides)


def haystack(m):
    """Stack of hay around a pole."""
    hay = paint('plaster_worn', '#a99355')
    m.lathe(hay, 0, 0, [(1.35, -.1), (1.6, .5), (1.65, 1.1), (1.35, 1.9), (.8, 2.65), (.25, 3.1), (0, 3.15)] if m.full
            else [(1.4, -.1), (1.65, 1.0), (.8, 2.65), (0, 3.1)], 12 if m.full else 7)
    m.strip(OLD, (0, 2.9, 0), (.05, 3.7, 0), .06)
    if m.full:
        for i in range(26):
            t, y = hashed(i, 1) * 6.28, .3 + 1.9 * hashed(i, 2)
            r = 1.62 - max(0, y - 1.1) * .45
            c, s = math.cos(t), math.sin(t)
            m.face(hay, [(r * c - s * .12, y, r * s + c * .12), (r * c + s * .12, y, r * s - c * .12), ((r + .16) * c, y - .3, (r + .16) * s)], (c, .3, s))
        for t in (.4, 2.1, 4.0):
            m.pipe(OLD, [(1.75 * math.cos(t), .55, 1.75 * math.sin(t)), (.95 * math.cos(t), 2.5, .95 * math.sin(t)), (0, 3.2, 0)], .025, 4)


def boat(m):
    """Flat rowing boat pulled up on the bank."""
    skin, inside = wood(BLUE), wood('#8a7a64')
    stations = [(-1.85, .1, .36), (-1.1, .46, .2), (0, .58, .15), (1.0, .52, .17), (1.7, .4, .22)] if m.full else [(-1.85, .05, .33), (0, .58, .15), (1.7, .4, .22)]
    for (z0, w0, k0), (z1, w1, k1) in zip(stations, stations[1:]):
        for s in (-1, 1):
            low0, low1, high0, high1 = (s * w0 * .7, k0 - .12, z0), (s * w1 * .7, k1 - .12, z1), (s * w0, k0 + .3, z0), (s * w1, k1 + .3, z1)
            m.face(skin, [low0, low1, high1, high0], (s, -.3, 0))
            if m.full:
                m.face(inside, [(p[0] * .95, p[1] + .015, p[2]) for p in (low0, low1, high1, high0)], (-s, .3, 0))
                m.board(wood(WHITE), high0, high1, .06, .03)
        m.face(inside, [(-w0 * .7, k0 - .1, z0), (w0 * .7, k0 - .1, z0), (w1 * .7, k1 - .1, z1), (-w1 * .7, k1 - .1, z1)], (0, 1, 0))
    z, w, k = stations[-1]
    m.face(skin, [(-w * .7, k - .12, z), (w * .7, k - .12, z), (w, k + .3, z), (-w, k + .3, z)], (0, 0, 1))
    z, w, k = stations[0]
    m.face(skin, [(-w * .7, k - .12, z), (w * .7, k - .12, z), (w, k + .3, z), (-w, k + .3, z)], (0, 0, -1))
    for z, w in ((-.8, .5), (.35, .55), (1.3, .45)) if m.full else ((.35, .55),):
        m.board(inside, (-w, .36, z), (w, .36, z), .2, .03)
    if m.full:
        for s in (-1, 1):
            m.pipe(wood('#a68c66'), [(s * .22, .44, -1.0), (s * .3, .42, 1.0)], .02, 5)
            m.board(wood('#a68c66'), (s * .3, .42, 1.0), (s * .33, .42, 1.55), .11, .02)


def transformer_box(m):
    """Substation of the block: a steel box with louvred doors."""
    x, z, y = 1.15, .95, 2.1
    skin = metal('#7f9086')
    m.box(CONCRETE, -x - .12, x + .12, FOOT, .18, -z - .12, z + .12, skip='b')
    m.box(skin, -x, x, .18, y, -z, z, skip='bt')
    for s in (-1, 1):
        m.face(metal('#66746c'), [(-x - .12, y, s * (z + .14)), (x + .12, y, s * (z + .14)), (x + .12, y + .28, 0), (-x - .12, y + .28, 0)], (0, 1, s * .3))
        m.face(skin, [(s * x, y, -z), (s * x, y, z), (s * x, y + .26, 0)], (s, 0, 0))
    sign = paint('plaster_smooth', '#e0b92e')
    m.face(sign, [(-.68, 1.25, -z - .03), (-.42, 1.25, -z - .03), (-.55, 1.48, -z - .03)], (0, 0, -1))
    if not m.full:
        return
    for a, b in ((-x + .1, -.03), (.03, x - .1)):
        m.box(skin, a, b, .28, y - .1, -z - .025, -z, skip='s')
        for i in range(5):
            m.box(paint('metal_painted', '#4a544f'), a + .18, b - .18, .42 + i * .1, .46 + i * .1, -z - .04, -z - .025, skip='s')
    m.box(metal(IRON), .1, .14, 1.0, 1.22, -z - .06, -z - .025, skip='s')
    bolt = [(-.545, 1.44), (-.575, 1.36), (-.55, 1.36), (-.56, 1.29), (-.525, 1.38), (-.55, 1.38)]
    m.face(DARK, [(a, b, -z - .034) for a, b in bolt[:3]], (0, 0, -1))
    m.face(DARK, [(a, b, -z - .034) for a, b in bolt[3:]], (0, 0, -1))
    for s in (-1, 1):
        for i in range(4):
            m.box(paint('metal_painted', '#4a544f'), min(s * x, s * (x + .02)), max(s * x, s * (x + .02)), 1.45 + i * .1, 1.49 + i * .1, -.45, .45)


def gas_box(m):
    """Yellow cabinet of the gas line with its pipes."""
    skin, pipe = metal(YELLOW), metal('#d3a92f')
    m.box(skin, -.5, .5, .55, 1.45, -.22, .22)
    for x in (-.35, .35):
        m.pipe(pipe, [(x, FOOT, 0), (x, .56, 0)], .04, 6)
    if m.full:
        m.box(skin, -.46, .46, .6, 1.4, -.24, -.22, skip='s')
        m.box(metal(IRON), .32, .36, .95, 1.08, -.265, -.24, skip='s')
        for i in range(3):
            m.box(paint('metal_painted', '#7d6520'), -.3, .3, .7 + i * .06, .725 + i * .06, -.25, -.24, skip='s')
        m.pipe(pipe, [(.5, 1.25, 0), (.75, 1.25, 0), (.75, 2.2, 0), (.75, 2.25, .12)], .025, 6)


def garage_box(m):
    """Steel garage for one car."""
    x, z, y = 1.6, 2.85, 2.2
    skin = paint('metal_painted', RUST)
    m.face(skin, [(-x, FOOT, z), (x, FOOT, z), (x, y, z), (0, y + .28, z), (-x, y, z)], (0, 0, 1))
    m.face(skin, [(-x, FOOT, -z), (x, FOOT, -z), (x, y, -z), (0, y + .28, -z), (-x, y, -z)], (0, 0, -1))
    for s in (-1, 1):
        m.face(skin, [(s * x, FOOT, -z), (s * x, FOOT, z), (s * x, y, z), (s * x, y, -z)], (s, 0, 0))
        m.face(paint('roof_seam', '#8f8a83'), [(s * (x + .06), y - .01, -z - .08), (s * (x + .06), y - .01, z + .08), (0, y + .29, z + .08), (0, y + .29, -z - .08)], (s * .18, 1, 0))
    if not m.full:
        return
    frame = paint('metal_painted', '#5f4334')
    for s in (-1, 1):
        a, b = sorted((s * .02, s * (x - .14)))
        m.box(skin, a, b, .06, y - .12, -z - .04, -z, skip='s')
        for yy in (.1, 1.05, y - .16):
            m.board(frame, (a + .02, yy, -z - .055), (b - .02, yy, -z - .055), .06, .03, up=(0, 0, -1), caps=False)
        for zz in (-1.4, 0, 1.4):
            m.box(frame, min(s * x, s * (x + .035)), max(s * x, s * (x + .035)), FOOT, y, zz - .03, zz + .03, skip='b')
    m.box(metal(IRON), .08, .24, .95, 1.12, -z - .1, -z - .04, skip='s')


def water_tower(m):
    """Steel water tower: a tank on a thinner pipe, held by three ropes."""
    skin = metal('#8f9a9b')
    sides = 16 if m.full else 9
    m.lathe(skin, 0, 0, [(.62, -.5), (.62, 11.2), (1.5, 12.3), (1.52, 16.6), (1.3, 17.0), (0, 17.7)], sides)
    m.box(CONCRETE, -1.2, 1.2, -.5, .3, -1.2, 1.2, skip='b')
    if not m.full:
        return
    for x in (-.2, .2):
        m.pipe(metal(IRON), [(x, .3, -.75), (x, 11.0, -.75), (x, 12.3, -1.62), (x, 17.0, -1.6), (x, 17.2, -1.25)], .025, 4)
    for i in range(34):
        y = .7 + i * .48
        z = -.75 if y < 11 else -.75 - (y - 11) / 1.3 * .87 if y < 12.3 else -1.61
        m.strip(metal(IRON), (-.2, y, z), (.2, y, z), .03)
    m.lathe(metal(IRON), 0, 0, [(1.56, 12.35), (1.56, 12.45)], sides)
    m.lathe(metal(BLUE), 0, 0, [(1.535, 14.0), (1.535, 14.7)], sides)
    for i in range(3):
        t = 2 * math.pi * i / 3 + .5
        m.pipe(metal(GREY), [(1.5 * math.cos(t), 12.4, 1.5 * math.sin(t)), (6 * math.cos(t), -.3, 6 * math.sin(t))], .02, 3)


def phone_mast(m):
    """Lattice mast in red and white."""
    levels, step = (11, 3.2) if m.full else (5, 7.04)
    wide = lambda y: 1.35 - y * .028  # noqa: E731
    corner = lambda k, y: (wide(y) * math.cos(2 * math.pi * k / 3), y, wide(y) * math.sin(2 * math.pi * k / 3))  # noqa: E731
    for i in range(levels):
        y0, y1 = i * step, (i + 1) * step
        colour = metal((RED, '#dcdad4')[(i if m.full else i) % 2])
        for k in range(3):
            m.strip(colour, corner(k, y0 - (.5 if not i else 0)), corner(k, y1), .16)
            j = (k + 1) % 3
            m.strip(colour, corner(k, y0), corner(j, y1), .07)
            if m.full:
                m.strip(colour, corner(k, y1), corner(j, y1), .07)
    top = levels * step
    for y in (top - 1.2, top - 5.5):
        for k in range(3):
            t = 2 * math.pi * k / 3 + .5
            c, s = math.cos(t), math.sin(t)
            with m.turned(1.0 * c, y, 1.0 * s, yaw=-t - math.pi / 2):
                m.box(paint('plaster_smooth', '#dcdcd6'), -.15, .15, -.9, .9, -.08, .08)
    if m.full:
        m.lathe(paint('plaster_smooth', '#dcdcd6'), .75, -.4, [(0, top - 3.6), (.45, top - 3.5), (.45, top - 3.2), (0, top - 3.1)], 9)
        m.box(metal('#aab0ae'), 1.7, 3.1, FOOT, 1.9, -.6, .6, skip='b')
    m.strip(metal(GREY), (0, top - .2, 0), (0, top + 2.2, 0), .05)


THINGS = {f.__name__: f for f in (hay_bale, haystack, boat, transformer_box, gas_box, garage_box, water_tower, phone_mast)}
__all__ = ['THINGS', 'GRID', 'GREEN', 'SLATE']
