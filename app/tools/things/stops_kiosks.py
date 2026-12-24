"""Stops, kiosks and what else has words on it."""
import math

from kit import GLASS, Wall, paint
from letters import width, write
from thing_kit import BLUE, BROWN, CONCRETE, FOOT, GREY, IRON, RED, RUBBER, WHITE, YELLOW, hashed, metal, wood

INK = paint('plaster_smooth', '#f2efe6')
PANEL = paint('plaster_smooth', '#b4c8cc')
PAPER = paint('plaster_smooth', '#e6e1d2')


def front(x0, x1, z):
    """A wall that looks to -z, for the letters of the kit: seen from outside it runs from x1 to x0."""
    return Wall((x1, z), (x0, z))


def words(m, text, x0, x1, y0, y1, z, ink=INK):
    """A word in the middle of a board, with more air between the letters than the kit gives."""
    size = min((y1 - y0) * .62, (x1 - x0) * .9 / (width(text, 1) + .25 * (len(text) - 1)))
    gap = size * .25
    pen = (x1 - x0 - width(text, size) - gap * (len(text) - 1)) / 2
    if not m.full:
        write(m, ink, front(x0, x1, z), text, (x1 - x0) / 2, y0, x1 - x0, y1 - y0, .012, size=size)
        return
    for letter in text:
        wide = width(letter, size)
        write(m, ink, front(x0, x1, z), letter, pen + wide / 2, y0, wide, y1 - y0, .012, size=size, weight=.15)
        pen += wide + gap


def kiosk_a(m):
    """Bakery kiosk."""
    x, z, y = 1.25, 1.0, 2.35
    wall, trim = paint('metal_painted', '#d8cfb6'), metal(BLUE)
    m.box(CONCRETE, -x - .1, x + .1, FOOT, .1, -z - .1, z + .1, skip='b')
    m.box(wall, -x, x, .1, y, -z, z, skip='bt')
    m.box(metal('#9da3a5'), -x - .18, x + .18, y, y + .16, -z - .35, z + .15)
    m.box(trim, -x - .02, x + .02, .1, .72, -z - .02, z + .02, skip='bt')
    m.face(GLASS, [(-x + .15, .95, -z - .015), (x - .15, .95, -z - .015), (x - .15, 1.85, -z - .015), (-x + .15, 1.85, -z - .015)], (0, 0, -1),
           [(3, 1), (0, 1), (0, 0), (3, 0)])
    board = metal('#8a4a2c')
    m.box(board, -x, x, 1.93, 2.33, -z - .1, -z, skip='s')
    words(m, 'ХЛІБ', -x, x, 1.93, 2.33, -z - .1)
    for s, o in ((-1, -1), (1, 1)):
        m.face(GLASS, [(s * (x + .012), .95, -.75), (s * (x + .012), .95, .1), (s * (x + .012), 1.85, .1), (s * (x + .012), 1.85, -.75)], (o, 0, 0),
               [(1, 1), (0, 1), (0, 0), (1, 0)])
    if m.full:
        for xx in (-x + .15, -.38, .38, x - .15):
            m.box(trim, xx - .03, xx + .03, .92, 1.88, -z - .05, -z, skip='sb')
        for yy in (.9, 1.87):
            m.box(trim, -x + .12, x - .12, yy, yy + .05, -z - .06, -z, skip='s')
        m.box(metal('#b9bdbd'), -x + .1, x - .1, .8, .84, -z - .3, -z, skip='s')
        # Loaves on the shelf behind the glass are too deep to see: they stand in the window itself.
        for i in range(5):
            m.box(paint('plaster_smooth', ('#a8713a', '#8a5528')[i % 2]), -.95 + i * .42, -.68 + i * .42, 1.0, 1.13, -z - .03, -z - .02, skip='bs')
        m.box(wall, .25, .95, .15, 2.1, z, z + .03, skip='bn')
        m.pipe(metal(GREY), [(.9, y + .1, .5), (.9, y + .55, .5)], .05, 6)


def kiosk_b(m):
    """Coffee booth with a striped awning."""
    x, z, y = 1.05, .9, 2.3
    wall, frame = paint('wood_siding', '#5f7f78'), metal(IRON)
    m.box(frame, -x - .05, x + .05, FOOT, .12, -z - .05, z + .05, skip='b')
    for xx, o in ((-x, -1), (x, 1)):
        m.face(wall, [(xx, .12, -z), (xx, .12, z), (xx, y, z), (xx, y, -z)], (o, 0, 0))
    m.face(wall, [(-x, .12, z), (x, .12, z), (x, y, z), (-x, y, z)], (0, 0, 1))
    m.face(wall, [(-x, .12, -z), (x, .12, -z), (x, 1.0, -z), (-x, 1.0, -z)], (0, 0, -1))
    m.face(wall, [(-x, 1.85, -z), (x, 1.85, -z), (x, y, -z), (-x, y, -z)], (0, 0, -1))
    m.face(paint('plaster_smooth', '#3a2f28'), [(-x, 1.0, -z + .12), (x, 1.0, -z + .12), (x, 1.85, -z + .12), (-x, 1.85, -z + .12)], (0, 0, -1))
    m.box(wood(BROWN), -x - .02, x + .02, .96, 1.02, -z - .28, -z + .12, skip='')
    m.box(metal('#4c5254'), -x - .12, x + .12, y, y + .1, -z - .12, z + .12)
    stripes = 9 if m.full else 1
    for i in range(stripes):
        a, b = -x - .05 + (2 * x + .1) * i / stripes, -x - .05 + (2 * x + .1) * (i + 1) / stripes
        cloth = paint('plaster_smooth', ('#b5493c', '#e6e0d0')[i % 2])
        m.face(cloth, [(a, 1.98, -z - .02), (b, 1.98, -z - .02), (b, 1.72, -z - .72), (a, 1.72, -z - .72)], (0, 1, -.35))
        if m.full:
            m.face(cloth, [(a, 1.72, -z - .72), (b, 1.72, -z - .72), (b, 1.6, -z - .73), (a, 1.6, -z - .73)], (0, 0, -1))
    board = metal('#4a3428')
    m.box(board, -.62, .62, y + .1, y + .5, -z - .1, -z - .04)
    words(m, 'КАВА', -.62, .62, y + .1, y + .5, -z - .1)
    if m.full:
        for i, c in enumerate(('#d9d4c6', '#a8473a', '#d9d4c6')):
            m.lathe(paint('plaster_smooth', c), -.6 + i * .16, -z - .02, [(.03, 1.02), (.042, 1.13), (0, 1.13)], 7)
        m.box(metal('#9aa1a4'), .25, .8, 1.02, 1.42, -z + .0, -z + .11, skip='b')


def bus_stop_a(m):
    """Shelter of steel and milky plastic panels."""
    x, z, y = 1.75, .62, 2.35
    frame = metal(BLUE)
    for xx in (-x, x):
        for zz in ((-z, z) if m.full else (z,)):
            m.pipe(frame, [(xx, FOOT, zz), (xx, y, zz)], .035, 5)
    for i in range(3 if m.full else 1):
        a, b = (-x + i * 2 * x / 3 + .04, -x + (i + 1) * 2 * x / 3 - .04) if m.full else (-x, x)
        m.face(PANEL, [(a, .3, z), (b, .3, z), (b, 2.05, z), (a, 2.05, z)], (0, 0, -1), [(i + 1, 1), (i, 1), (i, 0), (i + 1, 0)])
        if m.full:
            for yy in (.28, 2.07):
                m.board(frame, (a, yy, z), (b, yy, z), .05, .04, up=(0, 0, -1), caps=False)
    for xx, o in ((-x, -1), (x, 1)):
        m.face(PANEL, [(xx, .3, -.25), (xx, .3, z - .04), (xx, 2.05, z - .04), (xx, 2.05, -.25)], (o, 0, 0), [(1, 1), (0, 1), (0, 0), (1, 0)])
        if m.full:
            m.pipe(frame, [(xx, .28, z), (xx, .28, -.28), (xx, 2.07, -.28), (xx, 2.07, z)], .018, 4)
    arc = [(-z - .3, y - .02), (-z * .3, y + .16), (z * .6, y + .14), (z + .18, y - .02)] if m.full else [(-z - .3, y + .05), (z + .18, y + .05)]
    roof = paint('metal_profiled', '#8fa3ad')
    for (z0, y0), (z1, y1) in zip(arc, arc[1:]):
        m.face(roof, [(-x - .2, y0, z0), (x + .2, y0, z0), (x + .2, y1, z1), (-x - .2, y1, z1)], (0, z1 - z0, y0 - y1))
    if m.full:
        for xx in (-x - .2, x + .2):
            m.board(frame, (xx, y - .02, -z - .3), (xx, y - .02, z + .18), .06, .03, up=(1, 0, 0))
        m.board(frame, (-x - .2, y - .03, -z - .3), (x + .2, y - .03, -z - .3), .1, .03, up=(0, 0, -1))
        for zz in (.2, .36):
            m.board(wood(YELLOW), (-1.3, .46, zz), (1.3, .46, zz), .14, .035)
        for xx in (-1.0, 1.0):
            m.pipe(metal(IRON), [(xx, FOOT, .28), (xx, .44, .28)], .03, 4)
        m.face(PAPER, [(.95, 1.1, z - .02), (1.4, 1.1, z - .02), (1.4, 1.75, z - .02), (.95, 1.75, z - .02)], (0, 0, -1))
    else:
        m.box(wood(YELLOW), -1.3, 1.3, .43, .48, .12, .44)


def bus_stop_b(m):
    """Old stop of brick and concrete with a painted pattern, as along the roads of the district."""
    x, z, y = 2.1, .8, 2.45
    white, blue, yellow = paint('plaster_worn', '#d9d6cb'), paint('plaster_worn', '#4f7fae'), paint('plaster_worn', '#d6b451')
    m.box(CONCRETE, -x - .25, x + .25, FOOT, .1, -z - .5, z + .25, skip='b')
    m.box(white, -x, x, .1, y, z, z + .22, skip='bt')
    for s in (-1, 1):
        a, b = sorted((s * x, s * (x - .22)))
        m.box(white, a, b, .1, y, -.35, z, skip='bts')
    m.box(paint('concrete_raw'), -x - .2, x + .2, y, y + .2, -z - .55, z + .35)
    m.box(blue, -x + .22, x - .22, .1, .55, z - .012, z, skip='bs')
    cells = 5 if m.full else 0
    for i in range(cells):
        c, w = -1.5 + i * .75, .3
        m.face(yellow if i % 2 else blue, [(c - w, 1.45, z - .015), (c, 1.0, z - .015), (c + w, 1.45, z - .015), (c, 1.9, z - .015)], (0, 0, -1))
        m.face(white if i % 2 else yellow, [(c - .13, 1.45, z - .02), (c, 1.25, z - .02), (c + .13, 1.45, z - .02), (c, 1.65, z - .02)], (0, 0, -1))
    if not m.full:
        m.face(blue, [(-1.6, 1.2, z - .02), (1.6, 1.2, z - .02), (1.6, 1.7, z - .02), (-1.6, 1.7, z - .02)], (0, 0, -1))
    m.box(blue, -x - .21, x + .21, y + .03, y + .17, -z - .56, -z - .55, skip='s')
    if m.full:
        for xx in (-1.2, 1.2):
            m.box(CONCRETE, xx - .1, xx + .1, .1, .47, .25, .65, skip='b')
        for zz in (.3, .45, .6):
            m.board(wood(BROWN), (-1.6, .5, zz), (1.6, .5, zz), .13, .04)
        words(m, 'ЗУПИНКА', -1.3, 1.3, y + .22, y + .62, -z - .5, blue)
        m.box(metal(IRON), -1.35, 1.35, y + .2, y + .24, -z - .5, -z - .46, skip='')
    else:
        m.box(wood(BROWN), -1.6, 1.6, .42, .52, .25, .65)


def stop_sign(m):
    """Post with the plate of a stop and its timetable."""
    m.pipe(metal(GREY), [(0, FOOT, 0), (0, 2.75, 0)], .03, 6, m.full)
    plate, white = metal('#2f62a3'), paint('plaster_smooth', '#eeeae0')
    m.box(plate, -.24, .24, 2.1, 2.7, -.05, -.03)
    m.face(white, [(-.17, 2.2, -.054), (.17, 2.2, -.054), (.17, 2.6, -.054), (-.17, 2.6, -.054)], (0, 0, -1))
    if m.full:
        # A bus from the front.
        ink = paint('plaster_smooth', '#23262a')
        for x0, x1, y0, y1 in ((-.1, .1, 2.28, 2.37), (-.115, .115, 2.37, 2.4), (-.1, .1, 2.5, 2.54), (-.1, -.085, 2.4, 2.5), (.085, .1, 2.4, 2.5),
                               (-.09, -.05, 2.25, 2.28), (.05, .09, 2.25, 2.28)):
            m.face(ink, [(x0, y0, -.057), (x1, y0, -.057), (x1, y1, -.057), (x0, y1, -.057)], (0, 0, -1))
        m.box(PAPER, -.15, .15, 1.35, 1.75, -.045, -.03)


def notice_board(m):
    """Board for the notices of the house under a little roof."""
    x, frame = .75, wood(BLUE)
    for xx in (-x - .05, x + .05):
        m.board(frame, (xx, FOOT, 0), (xx, 1.95, 0), .09, .07, up=(0, 0, -1), caps=False) if m.full else m.strip(frame, (xx, FOOT, 0), (xx, 1.95, 0), .09)
    m.box(paint('wood_siding', '#a89878'), -x, x, .85, 1.8, -.03, .03, skip='' if m.full else 'tb')
    for s in (-1, 1):
        m.face(metal(RED), [(-x - .2, 1.87, s * .24), (x + .2, 1.87, s * .24), (x + .2, 2.05, 0), (-x - .2, 2.05, 0)], (0, 1, s * .8))
    if not m.full:
        m.face(PAPER, [(-.5, 1.05, -.035), (.5, 1.05, -.035), (.5, 1.65, -.035), (-.5, 1.65, -.035)], (0, 0, -1))
        return
    for y in (.85, 1.8):
        m.board(frame, (-x, y, -.03), (x, y, -.03), .07, .05, up=(0, 0, -1), caps=False)
    sheets = ((-.68, 1.3, .3, .4, '#e8e4d8'), (-.33, 1.38, .22, .32, '#ddd3a5'), (-.06, 1.22, .34, .48, '#ece9e0'), (.33, 1.4, .28, .3, '#c9dbe2'),
              (.36, .95, .2, .3, '#ece9e0'), (-.6, .93, .24, .3, '#e2c5bd'), (-.28, .95, .3, .22, '#ece9e0'))
    for i, (a, b, w, h, c) in enumerate(sheets):
        t = (hashed(i, 3) - .5) * .05
        z = -.036 - .002 * i
        m.face(paint('plaster_smooth', c), [(a, b + t, z), (a + w, b - t, z), (a + w + t, b + h - t, z), (a + t, b + h + t, z)], (0, 0, -1))
        if i in (0, 2, 3):
            for k in range(3):
                yy = b + h * (.72 - .2 * k)
                m.face(paint('plaster_smooth', '#5b6068'), [(a + .04, yy, z - .002), (a + w * (.9 - .15 * k), yy, z - .002), (a + w * (.9 - .15 * k), yy + .025, z - .002),
                                                            (a + .04, yy + .025, z - .002)], (0, 0, -1))


def kvass_barrel(m):
    """Yellow barrel on wheels: cold kvass on a hot day."""
    skin = metal('#d9a92f')
    sides = 14 if m.full else 7
    with m.turned(0, 1.12, 0, roll=math.pi / 2):
        m.lathe(skin, 0, 0, [(0, -1.12), (.4, -1.08), (.52, -.95), (.54, 0), (.52, .95), (.4, 1.08), (0, 1.12)] if m.full else [(0, -1.1), (.52, -.95), (.52, .95), (0, 1.1)], sides)
    m.box(metal(IRON), -1.0, 1.0, .5, .6, -.3, .3)
    for x in ((-.55, .35) if m.full else (-.1,)):
        for z in (-.52, .52):
            with m.turned(x, .3, z, pitch=math.pi / 2):
                m.lathe(RUBBER, 0, 0, [(0, -.07), (.18, -.07), (.29, -.075), (.3, 0), (.29, .075), (.18, .07), (0, .07)] if m.full else [(0, -.07), (.3, -.07), (.3, .07), (0, .07)], 12 if m.full else 6)
                if m.full:
                    m.disc(metal(YELLOW), 0, .078, 0, .14, 8)
                    m.disc(metal(YELLOW), 0, -.078, 0, .14, 8, (0, -1, 0))
    if m.full:
        m.pipe(metal(IRON), [(1.0, .55, -.2), (1.75, .45, 0), (1.0, .55, .2)], .03, 5)
        m.pipe(metal(IRON), [(1.65, .46, 0), (1.65, FOOT * .2, 0)], .025, 5)
        m.pipe(metal(IRON), [(-.9, .5, 0), (-.9, -.02, 0)], .025, 5)
        m.lathe(metal('#c79a2c'), 0, 0, [(.2, 1.63), (.2, 1.74), (.23, 1.75), (0, 1.8)], 10)
        with m.turned(0, 1.12, 0, pitch=-.12):
            words(m, 'КВАС', -.75, .75, -.2, .3, -.545, paint('plaster_smooth', '#7a2f22'))
        m.box(wood(WHITE), -1.75, -1.2, .72, .76, -.3, .3)
        for z in (-.25, .25):
            m.pipe(metal(IRON), [(-1.7, 0, z), (-1.7, .72, z)], .015, 4)
        m.pipe(metal('#b4b9ba'), [(-1.12, .85, 0), (-1.3, .85, 0), (-1.3, .8, 0)], .02, 5)
        for i in range(3):
            m.lathe(paint('plaster_smooth', '#cfd8da'), -1.6 + i * .14, -.1 + .1 * (i % 2), [(.03, .76), (.038, .88), (0, .87)], 7)
    else:
        m.face(paint('plaster_smooth', '#7a2f22'), [(-.5, 1.0, -.535), (.5, 1.0, -.535), (.5, 1.25, -.535), (-.5, 1.25, -.535)], (0, 0, -1))


THINGS = {f.__name__: f for f in (kiosk_a, kiosk_b, bus_stop_a, bus_stop_b, stop_sign, notice_board, kvass_barrel)}
