"""What else stands in the yards of private houses. Each function builds one thing, near (`m.full`) or far."""
import math

from kit import paint
from thing_kit import (BARK, BLUE, DARK, FOOT, GREEN, GREY, IRON, LOG_END, MINT, OLD, RED, SKY, SLATE, SOIL, WHITE,
    YELLOW, hashed, metal, wood)
from yard_buildings import ridge


def woodpile(m):
    """Split firewood between two posts under a sheet of slate."""
    half, deep, high = 1.2, .2, 1.15
    m.box(OLD, -half, half, .06, high - .08, -deep, deep, skip='b')
    if m.full:
        r = .082
        row, y = 0, .06 + r
        while y < high:
            count = 14 - row % 2
            for i in range(count):
                x = -half + r + i * 2 * r * 1.02 + (row % 2) * r
                size = r * (.86 + .22 * hashed(row, i, 5))
                for side in (-1, 1):
                    out = deep + .015 + .05 * hashed(row, i, side + 9)
                    turn, sides = hashed(row, i, side) * 6.28, 5 if hashed(i, row) < .6 else 6
                    ring = [(x + size * math.cos(turn + 6.28 * k / sides), y + size * math.sin(turn + 6.28 * k / sides), side * out) for k in range(sides)]
                    tone = ('#c8a878', '#b58f62', '#a5835b', '#8f7a60')[int(hashed(i, row, side, 3) * 4)]
                    m.face(paint('plaster_smooth', tone), ring, (0, 0, side))
            y += r * 1.8
            row += 1
        for x in (-half - .05, half + .05):
            m.board(OLD, (x, FOOT, 0), (x, high + .1, 0), .1, .08, up=(0, 0, -1))
        for x, z in ((-.6, 0), (.4, .05)):
            m.log((x - .3, high - .02, z), (x + .35, high + .02, z + .06), .08, 6)
    else:
        for s in (-1, 1):
            m.face(paint('plaster_smooth', '#a98a63'), [(-half, .06, s * .22), (half, .06, s * .22), (half, high - .05, s * .22), (-half, high - .05, s * .22)], (0, 0, s))
    roof = [(-half - .15, high + .2, -deep - .22), (half + .15, high + .2, -deep - .22), (half + .15, high + .06, deep + .22), (-half - .15, high + .06, deep + .22)]
    m.face(SLATE, roof, (0, 1, .2))


def log_heap(m):
    """Logs waiting for the axe, and the chopping block."""
    rows = [(0, 4), (1, 3), (2, 2)] if m.full else [(0, 2)]
    r = .13 if m.full else .24
    for row, count in rows:
        for i in range(count):
            z = (i - (count - 1) / 2) * r * 2.05
            slip = (hashed(row, i) - .5) * .3
            m.log((-.95 + slip, r + row * r * 1.75, z), (.95 + slip, r + row * r * 1.75, z), r * (.9 + .15 * hashed(i, row, 4)), 7 if m.full else 5)
    if m.full:
        m.lathe(BARK, 1.55, -.3, [(.23, FOOT), (.2, .42)], 9)
        m.disc(LOG_END, 1.55, .42, -.3, .2, 9)
        m.board(wood('#9a7d58'), (1.5, .42, -.3), (1.18, .98, -.5), .035, .03)
        m.box(metal(IRON), 1.42, 1.62, .4, .52, -.33, -.29)


def well(m):
    """Well with a concrete ring, a drum and a little roof."""
    sides = 14 if m.full else 7
    post, y = wood(BLUE), .78
    m.lathe(paint('concrete_raw'), 0, 0, [(.56, FOOT), (.55, y), (.42, y), (.42, .3)] if m.full else [(.56, FOOT), (.55, y)], sides)
    if m.full:
        m.disc(DARK, 0, .32, 0, .43, sides)
    else:
        m.disc(DARK, 0, y - .02, 0, .5, sides)
    for x in (-.7, .7):
        m.board(post, (x, FOOT, 0), (x, 1.95, 0), .11, .1, up=(0, 0, -1)) if m.full else m.strip(post, (x, FOOT, 0), (x, 1.95, 0), .12)
    ridge(m, wood(BLUE), -.72, .72, -.5, .5, 1.85, 2.35, over=.18, thick=.04)
    for x, o in ((-.72, -1), (.72, 1)):
        m.face(post, [(x, 1.85, -.5), (x, 1.85, .5), (x, 2.33, 0)], (o, 0, 0))
    if m.full:
        m.log((-.62, 1.3, 0), (.62, 1.3, 0), .095, 8, wood('#9a8a72'), LOG_END)
        m.pipe(metal(IRON), [(.6, 1.3, 0), (.86, 1.3, 0), (.86, 1.02, -.12), (1.02, 1.02, -.12)], .016, 4)
        m.pipe(metal(GREY), [(.08, 1.2, -.06), (.08, .98, -.06)], .008, 3)
        m.lathe(metal('#a9afb1'), .08, -.06, [(.09, .72), (.125, .95), (.115, .95), (.09, .78)], 9)
        m.pipe(metal(IRON), [(-.035, .95, -.06), (.08, 1.04, -.06), (.195, .95, -.06)], .007, 3)
        for x in (-.7, .7):
            m.board(post, (x, 1.5, 0), (x, 1.85, -.4), .06, .05, up=(1, 0, 0), caps=False)


def kennel(m):
    x, z, y, top = .42, .58, .59, .98
    side = wood('#a08a68')
    m.face(side, [(-x, 0, z), (x, 0, z), (x, y, z), (0, top - .03, z), (-x, y, z)], (0, 0, 1))
    m.face(side, [(-x, 0, -z), (x, 0, -z), (x, y, -z), (0, top - .03, -z), (-x, y, -z)], (0, 0, -1))
    for xx, o in ((-x, -1), (x, 1)):
        m.face(side, [(xx, FOOT * .4, -z), (xx, FOOT * .4, z), (xx, y, z), (xx, y, -z)], (o, 0, 0))
    hole = [(-.19, .08), (.19, .08), (.19, .4), (.14, .5), (0, .55), (-.14, .5), (-.19, .4)]
    m.face(DARK, [(a, b, -z - .012) for a, b in (hole if m.full else hole[:3] + hole[4:5] + hole[6:])], (0, 0, -1))
    roof = wood(RED)
    drop = .1
    for s in (-1, 1):
        n = (s * (top - y), x, 0)
        m.face(roof, [(s * (x + .1), y - drop, -z - .14), (s * (x + .1), y - drop, z + .1), (0, top, z + .1), (0, top, -z - .14)], n)
        if m.full:
            m.face(roof, [(s * (x + .1), y - drop - .03, -z - .14), (s * (x + .1), y - drop - .03, z + .1), (0, top - .03, z + .1), (0, top - .03, -z - .14)],
                   tuple(-c for c in n))
            m.board(wood(WHITE), (s * (x + .1), y - drop, -z - .15), (0, top, -z - .15), .07, .025, up=(0, 0, -1))
    if m.full:
        m.lathe(metal(SKY), .62, -.75, [(.09, 0), (.13, .07), (.115, .07), (.085, .02), (0, .02)], 9)


def table_yard(m):
    """Table under the apple tree with two benches."""
    top, leg = wood(GREEN), OLD
    if m.full:
        for i in range(5):
            m.board(top, (-.85, .74, -.3 + i * .15), (.85, .74, -.3 + i * .15), .14, .03)
        for x in (-.65, .65):
            m.board(leg, (x, FOOT, -.18), (x, .72, -.18), .08, .08, up=(0, 0, -1), caps=False)
            m.board(leg, (x, FOOT, .18), (x, .72, .18), .08, .08, up=(0, 0, -1), caps=False)
            m.board(leg, (x, .69, -.33), (x, .69, .33), .08, .05, caps=False)
        for z in (-.72, .72):
            for d in (-.08, .08):
                m.board(top, (-.85, .43, z + d), (.85, .43, z + d), .15, .035)
            for x in (-.6, .6):
                m.lathe(BARK, x, z, [(.1, FOOT), (.09, .41)], 7)
        m.lathe(paint('plaster_smooth', WHITE), .25, .05, [(.05, .755), (.08, .86), (.05, .95), (.055, .97)], 8)
        m.plants(.19, .31, -.01, .11, .93, 4, .22, (YELLOW, RED, WHITE), 4)
    else:
        m.box(top, -.85, .85, .7, .755, -.37, .37)
        for z in (-.72, .72):
            m.box(top, -.85, .85, .4, .45, z - .15, z + .15)
        for x in (-.65, .65):
            m.strip(leg, (x, FOOT, 0), (x, .7, 0), .1)


def arbour(m):
    """Frame of pipes that the vine has covered."""
    half, long, high = 1.1, 1.8, 2.15
    pole = metal(GREEN)
    for x in (-half, half):
        for z in (-long, 0, long) if m.full else (-long, long):
            m.pipe(pole, [(x, FOOT, z), (x, high, z)], .025, 4)
    if m.full:
        for z in (-long, 0, long):
            m.pipe(pole, [(-half, high, z), (half, high, z)], .02, 4)
    greens = [paint('plaster_smooth', c) for c in ('#4c6b35', '#3d5a2f', '#5b7a3f')]
    count = 95 if m.full else 9
    for i in range(count):
        big = .3 if m.full else 1.05
        if hashed(i, 1) < .62:
            x, z, y = (hashed(i, 2) - .5) * 2.4, (hashed(i, 3) - .5) * 4, high + .02 + .14 * hashed(i, 4)
            n = ((hashed(i, 5) - .5) * .9, 1, (hashed(i, 6) - .5) * .9)
        else:
            s = 1 if hashed(i, 2) < .5 else -1
            x, z, y = s * (half + .08 * hashed(i, 4)), (hashed(i, 3) - .5) * 3.8, .35 + 1.8 * hashed(i, 5)
            n = (s, .5, (hashed(i, 6) - .5))
        with m.turned(x, y, z, yaw=hashed(i, 7) * 6.28 if abs(n[1]) >= 1 else (0 if n[0] > 0 else math.pi), roll=0 if abs(n[1]) >= 1 else -1.0,
                      pitch=(hashed(i, 8) - .5) * .8):
            w = big * (.7 + .5 * hashed(i, 9))
            m.face(greens[i % 3], [(-w * .6, 0, -w * .4), (0, .03, -w * .75), (w * .6, 0, -w * .35), (w * .4, -.04, w * .5), (-w * .35, -.04, w * .55)], (0, 1, 0))
    if m.full:
        for x, z in ((-half - .06, -long + .1), (half + .06, long - .3)):
            m.pipe(BARK, [(x, FOOT, z), (x + .05, .7, z + .06), (x - .04, 1.5, z), (x * .9, high, z + .1)], .03, 4)


def barrel(m):
    """Water for the beds."""
    skin = paint('plaster_smooth', '#3f6fae')
    if m.full:
        m.lathe(skin, 0, 0, [(.27, -.05), (.29, .05), (.29, .28), (.305, .3), (.29, .32), (.29, .6), (.305, .62), (.29, .64), (.28, .9), (.25, .9), (.25, .8)], 13)
        m.disc(paint('plaster_smooth', '#2a3a40'), 0, .8, 0, .25, 13)
    else:
        m.lathe(skin, 0, 0, [(.29, -.05), (.29, .9)], 7)
        m.disc(DARK, 0, .88, 0, .28, 6)


def wheelbarrow(m):
    tub = metal(GREEN)
    low = [(-.17, .3, -.32), (.17, .3, -.32), (.17, .3, .25), (-.17, .3, .25)]
    high = [(-.3, .6, -.55), (.3, .6, -.55), (.3, .58, .42), (-.3, .58, .42)]
    m.face(tub, low, (0, 1, 0))
    for i, out in enumerate(((0, 0, -1), (1, 0, 0), (0, 0, 1), (-1, 0, 0))):
        j = (i + 1) % 4
        m.face(tub, [low[i], low[j], high[j], high[i]], out)
    if not m.full:
        m.strip(metal(IRON), (0, .3, .2), (0, .55, 1), .06)
        m.box(DARK, -.04, .04, 0, .36, -.75, -.4)
        return
    for s in (-1, 1):
        m.pipe(metal(IRON), [(s * .05, .2, -.62), (s * .17, .29, -.2), (s * .24, .33, .3), (s * .28, .56, 1.0)], .016, 4)
        m.pipe(metal(IRON), [(s * .2, .3, .2), (s * .22, .0, .34)], .014, 4)
        m.pipe(DARK, [(s * .27, .53, .88), (s * .285, .575, 1.05)], .022, 5, True)
    with m.turned(0, .2, -.62, roll=math.pi / 2):
        m.lathe(paint('plaster_smooth', '#2e2e2f'), 0, 0, [(.12, -.035), (.185, -.04), (.2, 0), (.185, .04), (.12, .035)], 12)
        m.disc(metal(YELLOW), 0, .02, 0, .13, 9)
        m.disc(metal(YELLOW), 0, -.02, 0, .13, 9, (0, -1, 0))
    m.face(SOIL, [(-.24, .5, -.45), (.24, .5, -.45), (.23, .53, .33), (-.23, .53, .33)], (0, 1, 0))


def compost(m):
    """Heap between old boards."""
    for y in ((.12, .3, .48, .66) if m.full else (.4,)):
        wide = .14 if m.full else .7
        for x in (-.7, .7):
            m.board(OLD, (x, y, -.7), (x, y, .7), wide, .025, up=(1, 0, 0))
        m.board(OLD, (-.7, y, .7), (.7, y, .7), wide, .025, up=(0, 0, 1))
        if y < .5:
            m.board(OLD, (-.7, y, -.7), (.7, y, -.7), wide, .025, up=(0, 0, -1))
    ring = [(-.67, -.67), (0, -.68), (.67, -.67), (.68, 0), (.67, .67), (0, .68), (-.67, .67), (-.68, 0)]
    for i, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1])):
        m.face(SOIL, [(a[0], .38, a[1]), (b[0], .4, b[1]), (.08, .78, .05)], ((a[0] + b[0]) / 2, 1.4, (a[1] + b[1]) / 2))
    m.plants(-.4, .4, -.4, .4, .52, 9, .28, ('#6f8a3f', '#8a7d3f'), 7)


def beehives(m):
    """Three hives in the orchard, each in its own colour."""
    for i, (x, colour) in enumerate(((-.95, BLUE), (0, YELLOW), (.95, MINT))):
        z = (.12, -.05, .08)[i]
        body, frame = wood(colour), wood(WHITE)
        m.box(body, x - .26, x + .26, .3, .92, z - .24, z + .24, skip='b' if m.full else 'bt')
        m.box(paint('metal_painted', '#a9afb1'), x - .31, x + .31, .92, 1.0, z - .29, z + .29, skip='' if m.full else 'b')
        if not m.full:
            m.strip(OLD, (x, 0, z), (x, .3, z), .3)
            continue
        for dx in (-.2, .2):
            for dz in (-.18, .18):
                m.board(OLD, (x + dx, FOOT, z + dz), (x + dx, .3, z + dz), .05, .05, up=(0, 0, 1), caps=False)
        m.face(DARK, [(x - .13, .37, z - .246), (x + .13, .37, z - .246), (x + .13, .4, z - .246), (x - .13, .4, z - .246)], (0, 0, -1))
        m.board(frame, (x - .16, .345, z - .29), (x + .16, .345, z - .29), .1, .015)
        m.board(frame, (x - .26, .62, z - .25), (x + .26, .62, z - .25), .03, .015, up=(0, 0, -1))


def scarecrow(m):
    """Friendly guard of the beds in an old hat."""
    m.strip(OLD, (0, FOOT, 0), (0, 1.5, 0), .06) if not m.full else m.board(OLD, (0, FOOT, .03), (0, 1.5, .03), .05, .05)
    shirt, hat = paint('plaster_worn', '#b5564a'), paint('plaster_smooth', '#c4a25e')
    m.board(OLD, (-.62, 1.2, .03), (.62, 1.2, .03), .05, .04)
    body = [(.3, .72), (.23, 1.0), (.2, 1.27), (.09, 1.33)]
    m.lathe(shirt, 0, 0, body if m.full else [body[0], body[2]], 8 if m.full else 5)
    for s in (-1, 1):
        a, b = (s * .16, 1.22, 0), (s * .52, 1.18, 0)
        m.pipe(shirt, [a, b], .08, 6) if m.full else m.strip(shirt, a, b, .16)
    m.lathe(paint('plaster_smooth', '#cdb48a'), 0, 0, [(0, 1.3), (.09, 1.33), (.125, 1.45), (.1, 1.57), (0, 1.6)], 9)
    m.lathe(hat, 0, 0, [(.29, 1.53), (.14, 1.57), (.11, 1.7), (0, 1.72)], 10)
    if m.full:
        for s in (-1, 1):
            m.disc(DARK, s * .045, 1.48, -.119, .014, 6, (0, 0, -1))
            for k in range(4):
                m.strip(paint('plaster_smooth', '#c9b069'), (s * .5, 1.18, 0), (s * (.66 + .03 * k), 1.08 + .06 * k, .04 * (k - 1.5)), .012)
        m.pipe(DARK, [(-.05, 1.415, -.113), (0, 1.4, -.122), (.05, 1.415, -.113)], .006, 3)
        for x, y, c in ((-.1, .9, BLUE), (.1, 1.08, YELLOW)):
            z = -.3 if y < 1 else -.235
            m.face(paint('plaster_smooth', c), [(x - .055, y - .06, z), (x + .055, y - .06, z), (x + .055, y + .06, z + .035), (x - .055, y + .06, z + .035)], (0, 0, -1))


THINGS = {f.__name__: f for f in (woodpile, log_heap, well, kennel, table_yard, arbour, barrel, wheelbarrow, compost,
                                  beehives, scarecrow)}
