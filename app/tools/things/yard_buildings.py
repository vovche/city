"""Small buildings behind the houses. Each function builds one, near (`m.full`) or far."""
import math

from kit import GLASS, paint
from thing_kit import (unit3, BLUE, CONCRETE, DARK, FOOT, GREEN, GREY, IRON, MINT, OLD, RAW, SKY, SLATE, WHITE,
    YELLOW, metal, wood)

SILICATE = paint('brick_silicate')
STONE = paint('stone_plinth')
FILM = paint('glass_film', '#cfd6d2')


def gable(m, wall, x0, x1, z, y, top, out):
    m.face(wall, [(x0, y, z), (x1, y, z), ((x0 + x1) / 2, top, z)], (0, 0, out))


def ridge(m, mat, x0, x1, z0, z1, y, top, over=.25, thick=.05, edge=None):
    """Two slopes with the ridge along x."""
    mid, rise = (z0 + z1) / 2, top - y
    drop = rise / (mid - z0) * over
    for z, s in ((z0 - over, -1), (z1 + over, 1)):
        n = (0, mid - z0, s * rise)
        m.face(mat, [(x0 - over, y - drop, z), (x1 + over, y - drop, z), (x1 + over, top, mid), (x0 - over, top, mid)], n)
        if m.full:
            m.face(edge or mat, [(x0 - over, y - drop, z), (x1 + over, y - drop, z), (x1 + over, y - drop - thick, z),
                                 (x0 - over, y - drop - thick, z)], (0, 0, s))
            for x, o in ((x0 - over, -1), (x1 + over, 1)):
                m.face(edge or mat, [(x, y - drop, z), (x, top, mid), (x, top - thick * 1.6, mid), (x, y - drop - thick, z)], (o, 0, 0))
            m.face(edge or mat, [(x0 - over, y - drop - thick, z), (x1 + over, y - drop - thick, z), (x1 + over, top - thick, mid),
                                 (x0 - over, top - thick, mid)], tuple(-c for c in n))


def plank_door(m, mat, x0, x1, y0, y1, z, handle=True):
    """A door of upright boards on the front (-z)."""
    m.box(mat, x0, x1, y0, y1, z - .045, z, skip='s')
    if not m.full:
        return
    for y in (y0 + .28, y1 - .3):
        m.board(mat, (x0 + .03, y, z - .06), (x1 - .03, y, z - .06), .11, .03, up=(0, 0, -1))
    m.board(mat, (x0 + .08, y0 + .34, z - .058), (x1 - .08, y1 - .36, z - .058), .1, .025, up=(0, 0, -1))
    if handle:
        m.box(metal(IRON), x1 - .13, x1 - .09, (y0 + y1) / 2 - .08, (y0 + y1) / 2 + .08, z - .09, z - .045, skip='s')


def window(m, x0, x1, y0, y1, z, frame=WHITE):
    trim = paint('wood_planks', frame)
    if not m.full:
        m.face(GLASS, [(x0, y0, z - .02), (x1, y0, z - .02), (x1, y1, z - .02), (x0, y1, z - .02)], (0, 0, -1))
        return
    m.face(GLASS, [(x0, y0, z - .012), (x1, y0, z - .012), (x1, y1, z - .012), (x0, y1, z - .012)], (0, 0, -1),
           [(1, 1), (0, 1), (0, 0), (1, 0)])
    for a, b in (((x0, y0), (x1, y0)), ((x0, y1), (x1, y1)), ((x0, y0), (x0, y1)), ((x1, y0), (x1, y1)), (((x0 + x1) / 2, y0), ((x0 + x1) / 2, y1))):
        m.board(trim, (*a, z - .03), (*b, z - .03), .06, .04, up=(0, 0, -1), caps=False)


def shed_a(m):
    """Shed of grey boards under a sloping slate roof."""
    x, z, high, low = 1.6, 1.15, 2.35, 1.95
    for zz, h, o in ((-z, high, -1), (z, low, 1)):
        m.face(RAW, [(-x, FOOT, zz), (x, FOOT, zz), (x, h, zz), (-x, h, zz)], (0, 0, o))
    for xx, o in ((-x, -1), (x, 1)):
        m.face(RAW, [(xx, FOOT, -z), (xx, FOOT, z), (xx, low, z), (xx, high, -z)], (o, 0, 0))
    over, slope = .28, (high - low) / (2 * z)
    a, b = high + over * slope + .03, low - over * slope + .03
    roof = [(-x - over, a, -z - over), (x + over, a, -z - over), (x + over, b, z + over), (-x - over, b, z + over)]
    m.face(SLATE, roof, (0, 1, slope))
    if m.full:
        m.face(OLD, [(p[0], p[1] - .07, p[2]) for p in roof], (0, -1, -slope))
        m.board(OLD, (-x - over, a - .06, -z - over), (x + over, a - .06, -z - over), .13, .03, up=(0, 0, -1))
        for xx in (-x - over, x + over):
            m.board(OLD, (xx, a - .06, -z - over), (xx, b - .06, z + over), .12, .03, up=(1, 0, 0))
        for xx in (-x, x):
            m.board(OLD, (xx, FOOT, -z - .01), (xx, high, -z - .01), .1, .05, up=(0, 0, -1), caps=False)
        m.box(STONE, -x - .05, x + .05, FOOT, .1, -z - .05, z + .05, skip='b')
        window(m, .55, 1.15, 1.15, 1.65, -z, SKY)
    plank_door(m, OLD, -1.05, -.2, .1, 1.95, -z - .01)


def shed_b(m):
    """Brick shed with two doors: hens on one side, tools on the other."""
    x, z, y, top = 2.2, 1.45, 2.15, 3.15
    for zz, o in ((-z, -1), (z, 1)):
        m.face(SILICATE, [(-x, FOOT, zz), (x, FOOT, zz), (x, y, zz), (-x, y, zz)], (0, 0, o))
    for xx, o in ((-x, -1), (x, 1)):
        m.face(SILICATE, [(xx, FOOT, -z), (xx, FOOT, z), (xx, y, z), (xx, top - .06, 0), (xx, y, -z)], (o, 0, 0))
    ridge(m, SLATE, -x, x, -z, z, y, top, edge=OLD)
    door = wood(GREEN)
    plank_door(m, door, -1.75, -.85, .08, 1.95, -z)
    plank_door(m, door, -.45, .45, .08, 1.95, -z)
    window(m, .95, 1.7, 1.05, 1.65, -z)
    if m.full:
        m.box(CONCRETE, -x - .04, x + .04, FOOT, .16, -z - .04, z + .04, skip='b')
        for x0, x1 in ((-1.85, -.75), (-.55, .55), (.85, 1.8)):
            m.box(CONCRETE, x0, x1, 1.95 if x0 < .8 else 1.65, 2.07 if x0 < .8 else 1.77, -z - .03, -z + .02, skip='s')
        m.box(CONCRETE, -1.95, .65, FOOT, .08, -z - .75, -z - .04, skip='bs')
        m.pipe(metal(GREY), [(1.5, 2.5, .5), (1.5, 3.55, .5)], .06, 6)


def shed_c(m):
    """Low tool shed of painted boards with a tin roof."""
    x, z, high, low = 1.05, .85, 2.0, 1.75
    side = wood(BLUE)
    for zz, h, o in ((-z, high, -1), (z, low, 1)):
        m.face(side, [(-x, FOOT, zz), (x, FOOT, zz), (x, h, zz), (-x, h, zz)], (0, 0, o))
    for xx, o in ((-x, -1), (x, 1)):
        m.face(side, [(xx, FOOT, -z), (xx, FOOT, z), (xx, low, z), (xx, high, -z)], (o, 0, 0))
    roof = [(-x - .2, high + .06, -z - .25), (x + .2, high + .06, -z - .25), (x + .2, low, z + .2), (-x - .2, low, z + .2)]
    m.face(paint('metal_profiled', GREY), roof, (0, 1, .15))
    if m.full:
        m.face(OLD, [(p[0], p[1] - .05, p[2]) for p in roof], (0, -1, 0))
        for zz, yy in ((-z - .25, high + .03), (z + .2, low - .03)):
            m.board(OLD, (-x - .2, yy, zz), (x + .2, yy, zz), .07, .03, up=(0, 0, -1))
        m.log((x + .22, FOOT, -.5), (x + .05, 1.5, -.42), .022, 5)
        m.box(metal(IRON), x + .1, x + .3, FOOT, .1, -.62, -.4)
    plank_door(m, wood(WHITE), -.45, .4, .06, 1.75, -z)


def outhouse(m):
    """The little house at the end of the path, with a heart in its door."""
    x, z, high, low = .55, .6, 2.25, 2.0
    side = wood(GREEN)
    for zz, h, o in ((-z, high, -1), (z, low, 1)):
        m.face(side, [(-x, FOOT, zz), (x, FOOT, zz), (x, h, zz), (-x, h, zz)], (0, 0, o))
    for xx, o in ((-x, -1), (x, 1)):
        m.face(side, [(xx, FOOT, -z), (xx, FOOT, z), (xx, low, z), (xx, high, -z)], (o, 0, 0))
    roof = [(-x - .15, high + .08, -z - .25), (x + .15, high + .08, -z - .25), (x + .15, low, z + .18), (-x - .15, low, z + .18)]
    m.face(SLATE, roof, (0, 1, .2))
    plank_door(m, wood(MINT), -.38, .38, .1, 1.95, -z)
    if m.full:
        m.face(OLD, [(p[0], p[1] - .05, p[2]) for p in roof], (0, -1, 0))
        m.board(OLD, (-x - .15, high + .04, -z - .25), (x + .15, high + .04, -z - .25), .09, .03, up=(0, 0, -1))
        heart = [(0, 1.42), (-.085, 1.52), (-.075, 1.58), (-.035, 1.59), (0, 1.555), (.035, 1.59), (.075, 1.58), (.085, 1.52)]
        m.face(DARK, [(a, b, -z - .052) for a, b in heart], (0, 0, -1))


def summer_shower(m):
    """Shower of the summer kitchen: a barrel in the sun on a boarded booth."""
    x, z, y = .6, .6, 2.05
    frame = metal(BLUE)
    for xx in (-x, x):
        for zz in (-z, z):
            m.pipe(frame, [(xx, FOOT, zz), (xx, y + .05, zz)], .028, 5)
    cloth = paint('metal_profiled', SKY)
    for xx, o in ((-x, -1), (x, 1)):
        m.face(cloth, [(xx, .25, -z), (xx, .25, z), (xx, 1.85, z), (xx, 1.85, -z)], (o, 0, 0))
    m.face(cloth, [(-x, .25, z), (x, .25, z), (x, 1.85, z), (-x, 1.85, z)], (0, 0, 1))
    m.box(RAW, -x - .05, x + .05, y, y + .06, -z - .05, z + .05)
    barrel = metal('#30343a')
    if m.full:
        with m.turned(0, y + .36, 0, roll=math.pi / 2):
            m.lathe(barrel, 0, 0, [(0, -.5), (.29, -.5), (.3, -.18), (.315, -.16), (.3, -.14), (.3, .14), (.315, .16), (.3, .18), (.29, .5), (0, .5)], 12)
        m.pipe(metal(GREY), [(0, y, 0), (0, 1.9, 0), (0, 1.88, -.1)], .015, 4)
        m.face(paint('plaster_smooth', YELLOW), [(-x + .05, .3, -z), (.0, .3, -z), (.0, 1.8, -z), (-x + .05, 1.8, -z)], (0, 0, -1))
        m.box(RAW, -x, x, .02, .08, -z, z, skip='b')
    else:
        m.box(barrel, -.5, .5, y + .06, y + .62, -.27, .27, skip='b')


def greenhouse(m):
    """Arched greenhouse under film; the green of the plants shows through its lower half."""
    half, high, long, steps = 1.45, 2.05, 3.0, 8 if m.full else 5
    arc = [(half * math.cos(math.pi * i / steps), high * math.sin(math.pi * i / steps) ** .8 if 0 < i < steps else 0) for i in range(steps + 1)]
    bend = lambda x, y: unit3((x / half, y / high * .8, 0))  # noqa: E731
    for (x0, y0), (x1, y1) in zip(arc, arc[1:]):
        n = (y1 - y0) * -1, x1 - x0
        n = (abs(n[0]) * (1 if x0 + x1 > 0 else -1), abs(n[1]), 0)
        m.face(FILM, [(x0, y0 or FOOT, -long), (x1, y1 or FOOT, -long), (x1, y1 or FOOT, long), (x0, y0 or FOOT, long)], n,
               normals=[bend(x0, y0), bend(x1, y1), bend(x1, y1), bend(x0, y0)])
    for z, o in ((-long, -1), (long, 1)):
        m.face(FILM, [(x, y or FOOT, z) for x, y in arc], (0, 0, o))
    if not m.full:
        return
    rib = metal(GREY)
    for k in range(5):
        z = -long - .02 + k * (2 * long + .04) / 4
        m.pipe(rib, [(x * 1.012, y * 1.012 if y else FOOT, z) for x, y in arc], .018, 4)
    m.board(RAW, (-half, .1, -long - .02), (half, .1, -long - .02), .2, .04, up=(0, 0, -1))
    for x in (-half - .02, half + .02):
        m.board(RAW, (x, .08, -long), (x, .08, long), .22, .03, up=(1, 0, 0))
    m.face(FILM, [(-.42, .06, -long - .05), (.42, .06, -long - .05), (.42, 1.8, -long - .05), (-.42, 1.8, -long - .05)], (0, 0, -1))
    for a, b in (((-.42, .06), (-.42, 1.8)), ((.42, .06), (.42, 1.8)), ((-.42, 1.8), (.42, 1.8)), ((-.42, .95), (.42, .95))):
        m.board(RAW, (*a, -long - .07), (*b, -long - .07), .06, .04, up=(0, 0, -1), caps=False)


def cellar(m):
    """The way down to the potatoes: a low brick house with a door in front of a grassy mound."""
    brick = paint('brick_red')
    x, z = .8, -1.0
    m.face(brick, [(-x, FOOT, z), (x, FOOT, z), (x, 1.5, z), (0, 1.95, z), (-x, 1.5, z)], (0, 0, -1))
    for s in (-1, 1):
        m.face(brick, [(s * x, FOOT, z), (s * x, FOOT, .4), (s * x, 1.1, .4), (s * x, 1.5, z)], (s, 0, 0))
        m.face(SLATE, [(s * (x + .12), 1.42, z - .12), (0, 2.0, z - .12), (0, 1.55, .7), (s * (x + .12), 1.0, .7)], (s * .5, 1, .3))
    plank_door(m, wood(GREEN), -.42, .42, .05, 1.4, z - .01)
    grass = paint('grass_lawn')
    steps = 10 if m.full else 6
    rings = [(1.75, 2.0, FOOT), (1.35, 1.55, .55), (.8, 1.0, 1.0)]
    for (ax, az, ay), (bx, bz, by) in zip(rings, rings[1:]):
        for i in range(steps):
            t, u = math.pi * i / steps, math.pi * (i + 1) / steps
            p = lambda rx, rz, y, a: (rx * math.cos(a), y, .1 + rz * math.sin(a))  # noqa: E731
            q = lambda a: (math.cos(a) * .7, .72, math.sin(a) * .7)  # noqa: E731
            m.face(grass, [p(ax, az, ay, t), p(ax, az, ay, u), p(bx, bz, by, u), p(bx, bz, by, t)], q((t + u) / 2), normals=[q(t), q(u), q(u), q(t)])
    m.face(grass, [(.8 * math.cos(math.pi * i / steps), 1.0, .1 + math.sin(math.pi * i / steps)) for i in range(steps + 1)], (0, 1, 0))
    if m.full:
        m.pipe(metal(GREY), [(.3, .9, .5), (.3, 1.75, .5)], .06, 6)
        m.lathe(metal(GREY), .3, .5, [(.12, 1.78), (0, 1.88)], 7)


THINGS = {f.__name__: f for f in (shed_a, shed_b, shed_c, outhouse, summer_shower, greenhouse, cellar)}
