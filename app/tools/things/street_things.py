"""Benches, bins, bicycles and what else stands along the streets."""
import math

from kit import paint
from thing_kit import (BARK, BLUE, BROWN, CONCRETE, DARK, FOOT, GREEN, GREY, IRON, ORANGE, RED, RUBBER, WHITE,
    YELLOW, metal, wood)


def seat(m, colour, half, slats, back, y=.45):
    """Slats of a seat and of a back that leans away from the front."""
    for z in slats:
        m.board(colour, (-half, y, z), (half, y, z), .1 if len(slats) > 2 else .16, .035)
    for yy, z in back:
        m.board(colour, (-half, yy, z), (half, yy, z), .1, .03, up=(0, .28, -1))


def bench_a(m):
    """Park bench: two concrete feet, painted slats."""
    paintwork = wood(GREEN)
    if m.full:
        seat(m, paintwork, .95, (-.2, -.07, .06, .19), ((.62, .27), (.76, .31), (.9, .35)))
        for x in (-.68, .68):
            m.box(CONCRETE, x - .06, x + .06, FOOT, .1, -.27, .33, skip='b')
            m.box(CONCRETE, x - .05, x + .05, .1, .43, -.22, .24, skip='b')
            m.board(metal(IRON), (x, .4, .24), (x, .95, .385), .05, .03, up=(1, 0, 0), caps=False)
    else:
        m.box(paintwork, -.95, .95, .42, .47, -.25, .24)
        m.face(paintwork, [(-.95, .57, .27), (.95, .57, .27), (.95, .95, .37), (-.95, .95, .37)], (0, .2, -1))
        for x in (-.68, .68):
            m.face(CONCRETE, [(x, FOOT, -.25), (x, FOOT, .28), (x, .42, .24), (x, .42, -.22)], (1, 0, 0))


def bench_b(m):
    """A plank on two posts beside the gate."""
    plank = wood(BROWN)
    m.board(plank, (-.8, .46, -.085), (.8, .46, -.085), .16, .045)
    m.board(plank, (-.8, .46, .085), (.8, .46, .085), .16, .045)
    for x in (-.55, .55):
        m.lathe(BARK, x, 0, [(.1, FOOT), (.09, .44)], 8 if m.full else 4)


def bench_c(m):
    """Bench of the station: bent steel at both ends and in the middle, brown slats."""
    slat, steel = wood(BROWN), metal(IRON)
    if m.full:
        seat(m, slat, .98, (-.2, -.08, .04, .16), ((.58, .26), (.71, .31), (.84, .35)))
        for x in (-.9, 0, .9):
            m.pipe(steel, [(x, 0, -.28), (x, .3, -.24), (x, .42, -.16), (x, .42, .2), (x, .55, .28), (x, .92, .4)], .017, 4)
            m.pipe(steel, [(x, .42, .1), (x, .22, .18), (x, 0, .36)], .017, 4)
            if x:
                m.pipe(steel, [(x, .4, -.2), (x, .64, -.24), (x, .66, .0), (x, .66, .31)], .015, 4)
    else:
        m.box(slat, -.98, .98, .42, .46, -.25, .21)
        m.face(slat, [(-.98, .53, .25), (.98, .53, .25), (.98, .9, .37), (-.98, .9, .37)], (0, .2, -1))
        for x in (-.9, .9):
            m.face(steel, [(x, 0, -.26), (x, 0, -.2), (x, .42, .15), (x, .42, -.2)], (1, 0, 0))


def bin_a(m):
    """Tipping street bin between two posts."""
    body = metal(GREEN)
    sides = 10 if m.full else 6
    m.lathe(body, 0, 0, [(0, .22), (.15, .22), (.2, .5), (.21, .72), (.19, .72), (.17, .5)] if m.full else [(.16, .22), (.21, .72)], sides)
    m.disc(DARK, 0, .6 if m.full else .7, 0, .18, sides)
    if m.full:
        for s in (-1, 1):
            m.pipe(metal(IRON), [(s * .25, FOOT, 0), (s * .25, .78, 0)], .018, 5, True)
            m.pipe(metal(IRON), [(s * .25, .55, 0), (s * .19, .55, 0)], .014, 4)
    else:
        for s in (-1, 1):
            m.strip(metal(IRON), (s * .24, FOOT, 0), (s * .24, .78, 0), .04)


def bin_c(m):
    """Concrete urn with a tin inside."""
    body = paint('concrete_raw')
    m.lathe(body, 0, 0, [(.17, -.05), (.17, .06), (.12, .1), (.2, .32), (.24, .62), (.2, .64), (.17, .5)] if m.full else [(.15, 0), (.24, .63)], 10 if m.full else 6)
    m.disc(DARK, 0, .54 if m.full else .6, 0, .18, 8)


def container(m, x, z, colour, yaw=0.0):
    """Four-wheeled bin for the whole block."""
    skin = metal(colour)
    with m.turned(x, 0, z, yaw=yaw):
        low, high = [(-.55, .2, -.36), (.55, .2, -.36), (.55, .2, .36), (-.55, .2, .36)], [(-.66, 1.08, -.48), (.66, 1.08, -.48), (.66, 1.08, .48), (-.66, 1.08, .48)]
        for i, out in enumerate(((0, 0, -1), (1, 0, 0), (0, 0, 1), (-1, 0, 0))):
            j = (i + 1) % 4
            m.face(skin, [low[i], low[j], high[j], high[i]], out)
        lid = paint('metal_painted', '#4a5458' if colour != YELLOW else '#5b5a4a')
        m.box(skin, -.7, .7, 1.06, 1.12, -.52, .52, skip='t')
        if m.full:
            arc = [(-.5, 1.12), (-.3, 1.26), (.1, 1.3), (.5, 1.14)]
            for (z0, y0), (z1, y1) in zip(arc, arc[1:]):
                m.face(lid, [(-.67, y0, z0), (.67, y0, z0), (.67, y1, z1), (-.67, y1, z1)], (0, z1 - z0, y0 - y1))
            for s in (-1, 1):
                m.face(lid, [(s * .67, y, zz) for zz, y in arc], (s, 0, 0))
                m.pipe(metal(IRON), [(s * .72, .95, -.2), (s * .78, .95, -.2), (s * .78, .95, .2), (s * .72, .95, .2)], .015, 4)
                for zz in (-.27, .27):
                    with m.turned(s * .42, .09, zz, roll=math.pi / 2):
                        m.lathe(RUBBER, 0, 0, [(0, -.025), (.09, -.025), (.09, .025), (0, .025)], 7)
            for xx in (-.33, 0, .33):
                m.box(skin, xx - .025, xx + .025, .3, 1.0, -.47, -.4, skip='bs')
        else:
            m.face(lid, [(-.67, 1.13, -.5), (.67, 1.13, -.5), (.67, 1.28, .0), (-.67, 1.28, .0)], (0, 1, -.3))
            m.face(lid, [(-.67, 1.28, .0), (.67, 1.28, .0), (.67, 1.13, .5), (-.67, 1.13, .5)], (0, 1, .3))


def bin_b(m):
    container(m, 0, 0, GREEN)


def bin_shelter(m):
    """Three containers behind a fence of profiled sheets."""
    x, z = 2.6, .95
    sheet, post = paint('metal_profiled', GREEN), metal(IRON)
    m.box(CONCRETE, -x - .15, x + .15, FOOT, .05, -z - .5, z + .15, skip='b')
    m.face(sheet, [(-x, .15, z), (x, .15, z), (x, 1.75, z), (-x, 1.75, z)], (0, 0, 1))
    for xx, o in ((-x, -1), (x, 1)):
        m.face(sheet, [(xx, .15, -z), (xx, .15, z), (xx, 1.75, z), (xx, 1.75, -z)], (o, 0, 0))
        m.pipe(post, [(xx, 0, -z), (xx, 1.8, -z)], .03, 4)
    if m.full:
        for xx in (-x, -.87, .87, x):
            m.pipe(post, [(xx, 0, z - .03), (xx, 1.8, z - .03)], .03, 4)
        m.board(post, (-x, 1.76, z), (x, 1.76, z), .07, .04)
        for xx in (-x, x):
            m.board(post, (xx, 1.76, -z), (xx, 1.76, z), .07, .04)
    for i, colour in enumerate((GREEN, BLUE, YELLOW)):
        with m.turned(-1.62 + i * 1.62, .05, .15 + .08 * (i % 2)):
            container(m, 0, 0, colour, (.05, -.04, .08)[i])


def planter(m):
    """Concrete bowl of flowers."""
    m.lathe(paint('concrete_raw'), 0, 0, [(.3, -.05), (.3, .06), (.2, .12), (.35, .3), (.58, .46), (.58, .55), (.5, .55), (.48, .47)] if m.full
            else [(.25, 0), (.25, .15), (.58, .5), (.5, .52)], 14 if m.full else 7)
    m.disc(paint('soil_garden'), 0, .48, 0, .5, 12 if m.full else 7)
    m.plants(-.44, .44, -.44, .44, .47, 34, .32, (RED, RED, WHITE, '#c77fa0'), 21, True)


def flower_bed_round(m):
    """Round bed behind a ring of whitewashed bricks."""
    r, count = 1.3, 22
    for i in range(count if m.full else 0):
        with m.turned(yaw=2 * math.pi * i / count):
            with m.turned(0, .02, -r, pitch=.5):
                m.box(paint('plaster_worn', '#dcdad2'), -.13, .13, -.1, .16, -.045, .045, skip='b')
    if not m.full:
        m.lathe(paint('plaster_worn', '#dcdad2'), 0, 0, [(r + .06, 0), (r, .14)], 10)
    m.lathe(paint('soil_garden'), 0, 0, [(r, .04), (.6, .16), (0, .2)], 12 if m.full else 8)
    for i, (k, colours) in enumerate(((1.12, (YELLOW, ORANGE)), (.72, (RED, '#b9384a')), (.35, (WHITE, '#c77fa0')))):
        m.plants(-k, k, -k, k, .1 + .04 * i, (34, 22, 10)[i], .34 + .1 * i, colours, 31 + i, True)


def wheel(m, colour, x, y, r=.33):
    sides = 14
    ring = [(x + r * math.cos(2 * math.pi * i / sides), y + r * math.sin(2 * math.pi * i / sides), 0) for i in range(sides + 1)]
    m.pipe(colour, ring, .018, 4)
    for i in range(4):
        t = math.pi * i / 4 + .2
        m.strip(metal(GREY), (x - r * math.cos(t), y - r * math.sin(t), 0), (x + r * math.cos(t), y + r * math.sin(t), 0), .008)


def bicycle(m):
    """Town bicycle, seen from its left side at the front (-z); it leans a little."""
    frame, dark = metal(BLUE), metal('#2b2d2f')
    with m.turned(pitch=.1):
        if not m.full:
            for x in (-.52, .52):
                m.disc(paint('plaster_smooth', '#55585a'), x, .33, 0, .32, 8, (0, 0, -1))
            m.strip(frame, (-.52, .33, 0), (.4, .85, 0), .05)
            m.strip(frame, (-.05, .28, 0), (-.18, .85, 0), .05)
            m.strip(dark, (-.3, .92, 0), (-.05, .92, 0), .08)
            m.strip(dark, (.38, .98, -.2), (.38, .98, .2), .04)
            return
        for x in (-.52, .52):
            wheel(m, RUBBER, x, .33)
        head, crank, saddle, hub = (.36, .8, 0), (-.06, .29, 0), (-.2, .8, 0), (-.52, .33, 0)
        for a, b in ((head, crank), (crank, saddle), (saddle, (.34, .72, 0)), (saddle, hub), (crank, hub)):
            m.pipe(frame, [a, b], .016, 5)
        m.pipe(frame, [(.31, .95, 0), (.36, .8, 0), (.44, .52, 0), (.52, .33, 0)], .015, 5)
        m.pipe(metal('#b4b9ba'), [(.25, .98, -.27), (.36, 1.0, -.2), (.33, .97, 0), (.36, 1.0, .2), (.25, .98, .27)], .011, 4)
        for s in (-1, 1):
            m.pipe(dark, [(.17, .975, s * .275), (.27, .98, s * .268)], .017, 5, True)
            m.pipe(metal('#b4b9ba'), [(crank[0], crank[1], s * .04), (crank[0] + s * .15, crank[1] - .06 * s, s * .07)], .01, 4)
            m.box(dark, crank[0] + s * .15 - .04, crank[0] + s * .15 + .04, crank[1] - .06 * s - .012, crank[1] - .06 * s + .012, min(s * .07, s * .15), max(s * .07, s * .15))
        m.pipe(metal('#b4b9ba'), [saddle, (-.215, .9, 0)], .012, 4)
        m.lathe(dark, -.24, 0, [(0, .9), (.085, .91), (.1, .945), (0, .955)], 7)
        m.box(dark, -.17, -.02, .915, .94, -.022, .022)
        for a, b in (((-.72, .72, -.05), (-.28, .7, -.05)), ((-.72, .72, .05), (-.28, .7, .05)), ((-.7, .72, 0), (-.52, .33, .0))):
            m.pipe(dark, [a, b], .008, 3)
        for x in (-.52, .52):
            arc = [(x + .37 * math.cos(t) * (1 if x > 0 else -1) * -1, .33 + .37 * math.sin(t), 0) for t in (.1, .6, 1.1, 1.6, 2.1)]
            for a, b in zip(arc, arc[1:]):
                m.face(frame, [(a[0], a[1], -.025), (b[0], b[1], -.025), (b[0], b[1], .025), (a[0], a[1], .025)], (a[0] - x, a[1] - .33, 0))
        m.lathe(paint('plaster_smooth', '#d8d4c4'), .44, 0, [(0, .8), (.04, .82), (.045, .87), (0, .88)], 7)


def bicycle_rack(m):
    """Hoops in the pavement with one bicycle in them."""
    steel = metal(GREY)
    for x in (-1.0, -.35, .3, .95):
        m.pipe(steel, [(x, FOOT * .5, -.4), (x, .62, -.4), (x, .75, -.27), (x, .75, .27), (x, .62, .4), (x, FOOT * .5, .4)] if m.full
               else [(x, 0, -.4), (x, .75, -.38), (x, .75, .38), (x, 0, .4)], .022, 5)
    with m.turned(.45, 0, 0, yaw=math.pi / 2):
        bicycle(m)


def water_pump(m):
    """Street pump: press the handle and wait for the water."""
    body = metal(BLUE)
    if m.full:
        m.lathe(body, 0, 0, [(.17, FOOT), (.17, .05), (.115, .08), (.105, .75), (.13, .78), (.13, .9), (.1, .97), (0, 1.0)], 12)
        m.pipe(body, [(0, .72, -.08), (0, .74, -.24), (0, .66, -.3)], .032, 7)
        m.pipe(metal(IRON), [(0, .95, .02), (0, 1.02, .14), (0, .92, .5)], .018, 5, True)
        m.box(CONCRETE, -.45, .45, FOOT, .04, -.75, .3, skip='b')
        m.lathe(metal('#a9afb1'), 0, -.33, [(.1, .04), (.14, .3), (.13, .3), (.1, .08), (0, .08)], 10)
    else:
        m.lathe(body, 0, 0, [(.13, FOOT), (.11, .9), (0, 1.0)], 6)
        m.box(CONCRETE, -.45, .45, FOOT, .04, -.75, .3, skip='b')
        m.strip(metal(IRON), (0, .95, 0), (0, .92, .5), .04)


def cafe_table(m):
    """Table and chairs of a summer café under a parasol."""
    cloth = paint('plaster_smooth', '#c65b45')
    seg = 8
    rim, top = 1.35, (2.15, 2.62)
    for i in range(seg):
        a, b = 2 * math.pi * i / seg, 2 * math.pi * (i + 1) / seg
        c = cloth if i % 2 or not m.full else paint('plaster_smooth', '#e8e2d2')
        p = lambda t, r, y: (r * math.cos(t), y, r * math.sin(t))  # noqa: E731
        out = (math.cos((a + b) / 2), 1.6, math.sin((a + b) / 2))
        m.face(c, [p(a, rim, top[0]), p(b, rim, top[0]), (0, top[1], 0)], out)
        if m.full:
            m.face(c, [p(a, rim, top[0]), p(b, rim, top[0]), p(b, rim, top[0] - .14), p(a, rim, top[0] - .14)], (out[0], 0, out[2]))
    m.pipe(metal('#c9c9c2'), [(0, 0, 0), (0, top[1] - .02, 0)], .022, 5)
    m.disc(paint('metal_painted', '#dedbd0'), 0, .73, 0, .42, 12 if m.full else 6)
    if m.full:
        m.lathe(metal('#dedbd0'), 0, 0, [(.42, .7), (.42, .73)], 12)
        m.lathe(CONCRETE, 0, 0, [(.26, 0), (.26, .07), (0, .08)], 9)
        for x, z, c in ((.16, .12, '#d8d4c4'), (-.18, -.08, '#a8473a')):
            m.lathe(paint('plaster_smooth', c), x, z, [(.03, .735), (.045, .82), (0, .81)], 7)
    for i in range(3 if m.full else 2):
        with m.turned(yaw=i * 2.09 + .5):
            seat_colour = metal(GREEN)
            if not m.full:
                m.face(seat_colour, [(-.2, .45, -.95), (.2, .45, -.95), (.2, .45, -.57), (-.2, .45, -.57)], (0, 1, 0))
                m.face(seat_colour, [(-.2, .45, -.95), (.2, .45, -.95), (.2, .85, -1.0), (-.2, .85, -1.0)], (0, 0, 1))
                continue
            m.box(seat_colour, -.2, .2, .43, .455, -.95, -.55)
            m.face(seat_colour, [(-.19, .58, -.97), (.19, .58, -.97), (.18, .86, -1.02), (-.18, .86, -1.02)], (0, .1, 1))
            for x in (-.18, .18):
                m.pipe(metal(IRON), [(x, 0, -1.0), (x, .45, -.95), (x, .86, -1.03)], .012, 3)
                m.pipe(metal(IRON), [(x, 0, -.52), (x, .44, -.57)], .012, 3)


THINGS = {f.__name__: f for f in (bench_a, bench_b, bench_c, bin_a, bin_c, bin_b, bin_shelter,
                                  planter, flower_bed_round, bicycle, bicycle_rack, water_pump, cafe_table)}
