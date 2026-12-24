"""Playgrounds and what stands between the blocks of flats."""
import math

from kit import paint
from thing_kit import (BLUE, CONCRETE, DARK, FOOT, GREEN, GREY, IRON, OLD, ORANGE, RAW, RED, RUBBER, SKY, WHITE, YELLOW, metal, wood)

SAND = paint('plaster_smooth', '#c9b184')


def swing(m):
    """Two seats under a bar on two A-frames."""
    frame, chain = metal(BLUE), metal(GREY)
    half, high = 1.75, 2.15
    for x in (-half, half):
        for z in (-.75, .75):
            m.pipe(frame, [(x * 1.04, FOOT, z), (x, high, 0)], .035, 6)
        if m.full:
            m.pipe(frame, [(x * 1.02, .75, -.48), (x * 1.02, .75, .48)], .02, 4)
    m.pipe(metal(YELLOW), [(-half - .08, high, 0), (half + .08, high, 0)], .04, 6, m.full)
    for x, swung in ((-.75, .1), (.75, -.22)):
        y = .5 + abs(swung) * .12
        for dx in (-.21, .21):
            if m.full:
                m.pipe(chain, [(x + dx, high, 0), (x + dx, y, swung)], .009, 3)
                m.pipe(chain, [(x + dx, y + .32, swung * .8 + .14), (x + dx, y, swung + .14)], .009, 3)
        m.board(wood(RED), (x - .26, y, swung), (x + .26, y, swung), .3, .035)
        if m.full:
            m.board(wood(RED), (x - .24, y + .33, swung + .16), (x + .24, y + .33, swung + .16), .11, .025, up=(0, 0, 1))
        else:
            m.strip(chain, (x, high, 0), (x, y, swung), .03)


def slide(m):
    """Ladder at the back, slope to the front."""
    rail, plate = metal(RED), metal('#9aa9b3')
    top, w = 1.75, .26
    path = [(top, .75), (top, .3), (1.45, -.05), (.75, -.85), (.36, -1.35), (.25, -1.85)] if m.full else [(top, .75), (top, .3), (.3, -1.35), (.25, -1.85)]
    for (y0, z0), (y1, z1) in zip(path, path[1:]):
        n = (0, z0 - z1, y1 - y0)
        m.face(plate, [(-w, y0, z0), (w, y0, z0), (w, y1, z1), (-w, y1, z1)], n)
        for s in (-1, 1):
            m.face(rail, [(s * w, y0 - .04, z0), (s * w, y1 - .04, z1), (s * (w + .03), y1 + .15, z1), (s * (w + .03), y0 + .15, z0)], (s, 0, 0))
    for s in (-1, 1):
        x = s * (w + .04)
        m.pipe(metal(BLUE), [(x, FOOT, 1.25), (x, top, .78), (x, top + .62, .72), (x, top + .62, .35), (x, top + .1, .2)] if m.full
               else [(x, FOOT, 1.25), (x, top + .6, .7)], .02, 5)
        m.pipe(metal(BLUE), [(x, FOOT, .3), (x, top, .3)], .022, 5)
        if m.full:
            m.pipe(metal(BLUE), [(x, FOOT, -.95), (x, .68, -.92)], .02, 4)
    for k in range(6 if m.full else 3):
        t = (k + .6) / (6.3 if m.full else 3.3)
        m.pipe(metal(YELLOW), [(-w - .03, top * t, 1.22 - .47 * t), (w + .03, top * t, 1.22 - .47 * t)], .016, 4)


def sandbox(m):
    """Sand under a wooden mushroom."""
    half = 1.05
    for i, (a, b, up) in enumerate((((-half, -half), (half, -half), (0, 0, -1)), ((half, -half), (half, half), (1, 0, 0)),
                                    ((half, half), (-half, half), (0, 0, 1)), ((-half, half), (-half, -half), (-1, 0, 0)))):
        colour = wood((BLUE, YELLOW, RED, GREEN)[i])
        m.board(colour, (a[0], .1, a[1]), (b[0], .1, b[1]), .34, .04, up=up)
        if m.full:
            m.board(colour, (a[0], .29, a[1]), (b[0], .29, b[1]), .2, .03)
    m.face(SAND, [(-half, .14, -half), (half, .14, -half), (half, .14, half), (-half, .14, half)], (0, 1, 0))
    if m.full:
        m.lathe(SAND, -.45, -.5, [(.4, .13), (.2, .27), (0, .33)], 9)
        m.lathe(paint('plaster_smooth', YELLOW), .55, -.45, [(.07, .14), (.095, .3), (.08, .3)], 8)
    m.lathe(paint('plaster_smooth', WHITE), 0, 0, [(.085, .1), (.075, 1.75)], 8 if m.full else 5)
    cap = paint('metal_painted', '#b5402f')
    rim = [(.25, 1.66), (1.12, 1.6), (1.17, 1.66), (1.0, 1.93), (.6, 2.17), (0, 2.27)]
    m.lathe(cap, 0, 0, rim if m.full else [(.2, 1.62), (1.15, 1.62), (.8, 2.08), (0, 2.27)], 14 if m.full else 8)
    if m.full:
        for i in range(9):
            t, r = i * 2.4, (.42, .8)[i % 2]
            y = 2.225 if r < .5 else 2.075
            n = (math.cos(t) * r * .55, 1, math.sin(t) * r * .55)
            m.disc(paint('plaster_smooth', WHITE), math.cos(t) * r, y + .012, math.sin(t) * r, (.1, .13, .08)[i % 3], 7, tuple(v / math.sqrt(sum(q * q for q in n)) for v in n))


def climbing_arch(m):
    """Bent ladder to climb over."""
    steps = 9 if m.full else 5
    arc = [(1.35 * math.cos(math.pi * i / steps), 1.55 * math.sin(math.pi * i / steps) if 0 < i < steps else FOOT) for i in range(steps + 1)]
    for z, colour in ((-.4, RED), (.4, RED)):
        m.pipe(metal(colour), [(x, y, z) for x, y in arc], .024, 5)
    for i, (x, y) in enumerate(arc[1:-1]):
        m.pipe(metal((YELLOW, BLUE, GREEN)[i % 3]), [(x, y, -.4), (x, y, .4)], .017, 4)


def climbing_wall(m):
    """Row of ladders with bars to hang on."""
    for i, x in enumerate((-1.5, -.5, .5, 1.5)):
        m.pipe(metal(GREEN), [(x, FOOT, 0), (x, (2.3, 2.3, 1.9, 1.5)[i], 0)], .028, 5)
    for i in range(5 if m.full else 3):
        y = (.45 + i * .42) if m.full else .5 + i * .7
        m.pipe(metal(YELLOW), [(-1.5, y, 0), (-.5, y, 0)], .016, 4)
        if y < 1.6:
            m.pipe(metal(RED), [(.5, y * .85, 0), (1.5, y * .85, 0)], .016, 4)
    m.pipe(metal(YELLOW), [(-1.5, 2.3, 0), (-.5, 2.3, 0)], .02, 5)
    m.pipe(metal(BLUE), [(-.5, 1.9, 0), (.5, 1.9, 0)], .02, 5)


def seesaw(m):
    plank = wood(YELLOW)
    m.board(plank, (-1.35, .28, 0), (1.35, .82, 0), .22, .05)
    m.pipe(metal(BLUE), [(0, FOOT, -.22), (0, .52, -.13), (0, .52, .13), (0, FOOT, .22)] if m.full else [(0, FOOT, 0), (0, .5, 0)], .035, 5)
    for s in (-1, 1):
        x = s * 1.0
        y = .55 + x * .2
        if m.full:
            m.pipe(metal(RED), [(x, y, -.05), (x, y + .26, -.05), (x, y + .26, -.2)], .015, 4)
            m.pipe(metal(RED), [(x, y, .05), (x, y + .26, .05), (x, y + .26, .2)], .015, 4)
            m.board(wood(RED), (x + s * .1, y + .05 + s * .04, 0), (x + s * .34, y + .05 + s * .09, 0), .26, .03)


def carousel(m):
    """Roundabout the children push themselves."""
    sides = 12 if m.full else 8
    m.lathe(metal(BLUE), 0, 0, [(.88, .2), (.92, .22), (.92, .3), (.88, .32)] if m.full else [(.9, .2), (.9, .3)], sides)
    m.disc(wood(ORANGE), 0, .31, 0, .89, sides)
    m.lathe(metal(IRON), 0, 0, [(.07, FOOT), (.06, .95)], 7 if m.full else 4)
    for i in range(6 if m.full else 3):
        t = math.pi * i / 3 * (1 if m.full else 2)
        c, s = math.cos(t), math.sin(t)
        m.pipe(metal((RED, YELLOW)[i % 2]), [(.05 * c, .92, .05 * s), (.7 * c, .92, .7 * s), (.86 * c, .8, .86 * s), (.88 * c, .3, .88 * s)] if m.full
               else [(0, .92, 0), (.86 * c, .85, .86 * s), (.88 * c, .3, .88 * s)], .017, 4)
    if m.full:
        for i in range(3):
            t = math.pi * (i / 1.5 + 1 / 6)
            with m.turned(yaw=t):
                m.board(wood(GREEN), (-.24, .55, -.52), (.24, .55, -.52), .22, .03)
                for x in (-.18, .18):
                    m.board(metal(IRON), (x, .32, -.52), (x, .54, -.52), .04, .02, up=(0, 0, 1), caps=False)


def pullup_bars(m):
    """Three bars of different heights, polished by hands."""
    for x, y in ((-2.1, 2.3), (-.7, 2.3), (.7, 1.95), (2.1, 1.5)):
        m.pipe(metal(GREEN), [(x, FOOT, 0), (x, y + .04, 0)], .035, 6, m.full)
    for x, y in ((-2.1, 2.25), (-.7, 1.9), (.7, 1.45)):
        m.pipe(metal('#a3abae'), [(x, y, 0), (x + 1.4, y, 0)], .017, 5)


def tennis_table(m):
    """Table tennis for all weathers."""
    top = paint('metal_painted', '#3f6f63')
    m.box(top, -1.37, 1.37, .7, .76, -.76, .76, skip='' if m.full else 'b')
    white = paint('plaster_smooth', WHITE)
    if m.full:
        for z in (-.745, 0, .745):
            m.face(white, [(-1.37, .764, z - .012), (1.37, .764, z - .012), (1.37, .764, z + .012), (-1.37, .764, z + .012)], (0, 1, 0))
        for x in (-1.355, 1.355):
            m.face(white, [(x - .012, .764, -.76), (x + .012, .764, -.76), (x + .012, .764, .76), (x - .012, .764, .76)], (0, 1, 0))
    m.face(metal('#b5babb'), [(0, .76, -.82), (0, .76, .82), (0, .91, .82), (0, .91, -.82)], (1, 0, 0))
    for x in (-.85, .85):
        m.box(CONCRETE, x - .07, x + .07, FOOT, .7, -.5, .5, skip='tb')


def carpet_frame(m):
    """Bars for beating carpets."""
    pole = metal(GREEN)
    for x in (-1.25, 1.25):
        m.pipe(pole, [(x, FOOT, -.4), (x, 1.55, -.4), (x, 1.55, .4), (x, FOOT, .4)], .032, 6)
    for z, y in ((-.4, 1.55), (.4, 1.55), (0, 1.55), (.4, .8)):
        m.pipe(pole, [(-1.25, y, z), (1.25, y, z)], .028, 5)
    if m.full:
        # Somebody has just brought one.
        rug, line = paint('plaster_worn', '#96463c'), paint('plaster_worn', '#cdae72')
        for z, s in ((-.437, -1), (-.363, 1)):
            low = .62 if s < 0 else .85
            m.face(rug, [(-.75, low, z + s * .03), (.45, low, z + s * .03), (.45, 1.585, z), (-.75, 1.585, z)], (0, 0, s))
            for x0, x1 in ((-.7, -.64), (.34, .4)):
                m.face(line, [(x0, low + .05, z + s * .036), (x1, low + .05, z + s * .036), (x1, 1.58, z + s * .006), (x0, 1.58, z + s * .006)], (0, 0, s))
        m.face(rug, [(-.75, 1.585, -.437), (.45, 1.585, -.437), (.45, 1.585, -.363), (-.75, 1.585, -.363)], (0, 1, 0))


def drying_rack(m):
    """Lines between two posts, with the washing of the day."""
    pole = metal(BLUE)
    half, high = 2.4, 1.85
    for x in (-half, half):
        m.pipe(pole, [(x, FOOT, 0), (x, high, 0)], .035, 6)
        m.pipe(pole, [(x, high, -.75), (x, high, .75)], .025, 5, m.full)
    lines = (-.7, -.25, .25, .7) if m.full else ()
    for z in lines:
        m.pipe(metal(GREY), [(-half, high + .02, z), (0, high - .06, z), (half, high + .02, z)], .006, 3)
    washing = [(-.7, -1.7, .85, .95, WHITE), (-.7, -.7, .5, .55, '#c98a86'), (-.25, .3, 1.25, 1.15, '#dfe3e6'), (.25, -1.4, .55, .7, SKY),
               (.25, -.65, .5, .45, YELLOW), (.7, .6, .9, .95, '#8fae9a')]
    for z, x, w, h, colour in washing if m.full else washing[::2]:
        y = high - .05
        cloth = paint('plaster_smooth', colour)
        sway = .05 if m.full else 0
        if not m.full:
            m.face(cloth, [(x, y - h, z), (x + w, y - h, z), (x + w, y, z), (x, y, z)], (0, 0, -1))
            continue
        for i in range(3):
            a, b = x + w * i / 3, x + w * (i + 1) / 3
            za, zb = z + sway * (i % 2), z + sway * ((i + 1) % 2)
            m.face(cloth, [(a, y - h, za), (b, y - h, zb), (b, y, z), (a, y, z)], (0, 0, -1))


def swan_bed(m):
    """The swan somebody cut out of an old tyre, with flowers on its back."""
    white = paint('plaster_smooth', '#e4e2db')
    m.tyre(white, 0, 0, .1, .36, .24, .24, 14 if m.full else 7)
    m.disc(paint('soil_garden'), 0, .17, .1, .27, 10 if m.full else 6)
    if m.full:
        m.pipe(white, [(0, .16, -.24), (0, .34, -.4), (0, .58, -.42), (0, .76, -.33), (0, .82, -.42), (0, .78, -.5)], .042, 6)
        m.pipe(paint('plaster_smooth', '#c9542f'), [(0, .78, -.49), (0, .73, -.58)], .024, 5, True)
        for s in (-1, 1):
            m.face(white, [(s * .33, .2, -.12), (s * .46, .5, .06), (s * .44, .46, .32), (s * .3, .2, .38)], (s, .5, 0))
        m.plants(-.22, .22, -.12, .32, .17, 14, .3, (RED, YELLOW, '#c77fa0'), 3, True)
    else:
        m.strip(white, (0, .16, -.3), (0, .8, -.42), .09)
        m.plants(-.22, .22, -.12, .32, .17, 14, .3, (RED, YELLOW), 3, True)


def flower_bed(m):
    """Painted tyres full of flowers."""
    for i, (x, z, colour) in enumerate(((-.75, .05, BLUE), (0, -.08, YELLOW), (.75, .06, '#dcd9cf'))):
        m.tyre(paint('plaster_smooth', colour), x, 0, z, .34, .22, .22, 14 if m.full else 7)
        m.disc(paint('soil_garden'), x, .17, z, .25, 9 if m.full else 5)
        m.plants(x - .2, x + .2, z - .2, z + .2, .17, 13, .34, ((RED, ORANGE), ('#c77fa0', WHITE), (YELLOW, RED))[i], 11 + i, True)


THINGS = {f.__name__: f for f in (swing, slide, sandbox, climbing_arch, climbing_wall, seesaw, carousel, pullup_bars, tennis_table, carpet_frame,
                                  drying_rack, swan_bed, flower_bed)}
__all__ = ['THINGS', 'DARK', 'OLD', 'RAW', 'RUBBER']
