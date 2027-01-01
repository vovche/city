"""The closed wrought iron gate between the houses 35 and 37, drawn after a-shev-37/01 (2015) and 02 (2017).

Two leaves between round posts with crowns, 2.7 m high under a crest of scrolls 0.65 m high; sheet iron at the foot. Each leaf: a
border of short bars with crosses in its corners, two rows of three hearts and between them a rosette of scrolls and stepped
lines round a ring. Narrow lattices of thin iron beside the posts. In the photographs the gate is 3.5 m wide and joins both
houses. On the map they stand 6.3 m apart, corner to corner: the gate is a tenth larger, and `pier` closes the rest.
"""
import math

from shevchenka_35_parts import IRON, arc, wire
from sight_kit import lathe, shade as tone

LEAF, POST, FOOT, TOP = 1.34, 1.45, -.7, 2.12
MESH = .33                                                  # the width of a lattice
WIDTH = 2 * (POST + .07 + MESH)
SIDE = .15                                                  # the border of a leaf
ROWS = (0.0, .48, 1.46, 1.93)                               # hearts, rosette, hearts
MASONRY, BASE, COPING = 'plaster_worn__e4e2dc', 'stone_plinth__8d8a94', 'roof_tin__777b7d'
SHEET = 'metal_painted__232326'
THIN, ROD = .017, .024


def pier(m, w):
    """guess: a plastered wall with a grey plinth, as high as the lattices, between number 35 and the gate."""
    end = w.length
    w.block(m, MASONRY, 0, end, .24, 1.86, -.14, .14, sunk=False)
    w.block(m, BASE, 0, end, w.foot, .24, -.18, .18, sunk=False)
    w.block(m, COPING, 0, end, 1.86, 1.92, -.2, .2, sunk=False)
    w.block(m, MASONRY, end - .42, end + .02, .25, 2.06, -.22, .22, sunk=False)
    w.block(m, COPING, end - .47, end + .07, 2.06, 2.13, -.27, .27, sunk=False)


def gate(m, w, ground):
    """`w`: the line of the gate, WIDTH long; `ground`: its height."""
    c = w.length / 2
    for side in (-1, 1):
        post(m, w, c + side * POST, ground)
        s0, s1 = sorted((c + side * (POST + .07), c + side * (w.length / 2 - .01)))
        lattice(m, w, s0, s1, ground)
        leaf(m, w, c, side)
        if m.full:
            crest(m, w, c, side)
    w.block(m, IRON, c - .035, c + .035, FOOT - .02, 2.62, .0, .05, sunk=False)
    if not m.full:
        w.shape(m, IRON, [(c - .75, TOP), (c + .75, TOP), (c + .3, 2.42), (c, 2.75), (c - .3, 2.42)], .02)
        return
    star(m, w, c, 2.7, .075, .06)
    w.block(m, SHEET, c - .17, c + .0, .62, 1.3, .027, .06, sunk=False)     # the plate of the lock and its box
    w.block(m, SHEET, c + .22, c + .43, .28, .52, .008, .07, sunk=False)


def post(m, w, s, ground):
    at = w.at(s)
    if not m.full:
        lathe(m, IRON, at, w.y, [(.07, ground - .3), (.07, 2.4), (.01, 2.55)], 5)
        return
    lathe(m, IRON, at, w.y, [(.07, ground - .4), (.07, 2.33), (.1, 2.34), (.1, 2.37), (.07, 2.39), (.03, 2.4)], 12)
    for k in range(6):
        a = 2 * math.pi * k / 6
        bow = [(.05, 2.39), (.085, 2.44), (.07, 2.5), (.015, 2.54)]
        pts = [(at[0] + r * math.cos(a), w.y + y, at[1] + r * math.sin(a)) for r, y in bow]
        for p, q in zip(pts, pts[1:]):
            m.beam(IRON, p, q, .016)
    lathe(m, IRON, at, w.y, [(.012, 2.53), (.03, 2.57), (.012, 2.6), (.018, 2.62), (.002, 2.68)], 6)


def lattice(m, w, s0, s1, ground):
    """Rows of flat ovals between upright bars."""
    top = 1.88
    for y in (ground + .05, .3, .95, top):
        wire(m, w, IRON, [(s0, y), (s1, y)], 0, .03)
    count = 2
    for k in range(count + 1):
        s = s0 + (s1 - s0) * k / count
        wire(m, w, IRON, [(s, ground + .02), (s, top)], 0, .026)
    if not m.full:
        return
    rows = round((top - ground) / .062)
    for k in range(1, rows):
        y = ground + .05 + (top - ground - .05) * k / rows
        wire(m, w, IRON, [(s0, y), (s1, y)], 0, .02, flat=True)
    waves = round((s1 - s0) / .083)
    for k in range(1, waves):
        s = s0 + (s1 - s0) * k / waves
        wire(m, w, IRON, [(s, ground + .05), (s, top)], .004, .012, flat=True)


def leaf(m, w, c, side):
    """One leaf; u runs from the outer edge to the middle of the gate."""
    put = lambda u, y: (c + side * (LEAF - u), y)
    bar = lambda u0, u1, y0, y1, o=.02, mat=IRON: w.block(m, mat, *sorted((put(u0, 0)[0], put(u1, 0)[0])), y0, y1, -.015,
                                                          o, sunk=False)
    line = lambda points, wide=THIN: wire(m, w, IRON, [put(*p) for p in points], 0, wide)
    inner = LEAF - .035
    for a, b in ((0, .03), (inner - .03, inner)):
        bar(a, b, FOOT, TOP + (.16 if a == 0 else 0))
    for a, b in ((TOP - .035, TOP), (ROWS[3], ROWS[3] + .03), (-.03, 0), (-.16, -.13), (FOOT, FOOT + .035)):
        bar(.03, inner - .03, a, b)
    edges = sorted(put(u, 0)[0] for u in (SIDE, inner - SIDE + .03))
    w.block(m, SHEET, *edges, FOOT + .02, -.15, -.008, .012, sunk=False)
    if not m.full:
        for k in range(1, 8):
            line([(k * LEAF / 8, -.03), (k * LEAF / 8, TOP)], .05)
        for y in ROWS[1:3]:
            line([(0, y), (LEAF, y)], .05)
        return
    lathe(m, IRON, w.at(put(.015, 0)[0]), w.y, [(.02, TOP + .14), (.032, TOP + .18), (.002, TOP + .28)], 4)
    for a in (SIDE - .02, inner - SIDE + .02):
        bar(a - .01, a + .01, FOOT, TOP - .03)
    for y in ROWS[1:3]:
        bar(SIDE, inner - SIDE, y - .01, y + .01)
    borders(m, w, put, bar, line, inner)
    left, right = SIDE, inner - SIDE
    hearts(line, left, right, ROWS[2], ROWS[3], 1)
    hearts(line, left, right, ROWS[0], ROWS[1], -1)
    rosette(m, w, put, line, (left + right) / 2, (ROWS[1] + ROWS[2]) / 2, (right - left) / 2, (ROWS[2] - ROWS[1]) / 2 - .03)
    for y in ROWS[1:3]:
        for k in range(4):
            lathe(m, IRON, w.at(put(left + (right - left) * (k + .5) / 4, 0)[0], .005), w.y,
                  [(.004, y - .035), (.024, y), (.004, y + .035)], 5)


def borders(m, w, put, bar, line, inner):
    """Short bars between the double edges, a cross in each corner field."""
    flat = lambda points, wide: wire(m, w, IRON, [put(*p) for p in points], 0, wide, flat=True)
    for a, b in ((.03, SIDE - .03), (inner - SIDE + .03, inner - .03)):
        middle = (a + b) / 2
        count = 50
        for k in range(count):
            y = FOOT + .06 + (ROWS[3] - FOOT - .08) * (k + .5) / count
            if not -.16 < y < 0:
                flat([(a, y), (b, y)], .02)
        flat([(middle, FOOT), (middle, ROWS[3])], .014)
        for y0, y1 in ((ROWS[3] + .03, TOP - .035), (-.13, -.03)):
            line([(a, y0), (b, y1)], .022)
            line([(a, y1), (b, y0)], .022)
    for y0, y1 in ((ROWS[3] + .03, TOP - .035), (-.13, -.03)):
        for k in range(23):
            u = SIDE + .02 + (inner - 2 * SIDE - .04) * k / 22
            flat([(u, y0), (u, y1)], .018)
        flat([(SIDE, (y0 + y1) / 2), (inner - SIDE, (y0 + y1) / 2)], .014)


def smooth(points, parts=3):
    """A soft curve through the points of a bent rod."""
    out = []
    for i in range(len(points) - 1):
        a, b, c, d = points[max(i - 1, 0)], points[i], points[i + 1], points[min(i + 2, len(points) - 1)]
        for t in (k / parts for k in range(parts)):
            out.append(tuple(.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3)
                             for p, q, r, s in zip(a, b, c, d)))
    return [*out, points[-1]]


def curl(c, r, start, turn, steps=9):
    """A scroll round c = (u, y): from `start` degrees on its rim inwards by `turn` degrees."""
    return [(c[0] + r * (1 - .72 * k / steps) * math.cos(math.radians(start + turn * k / steps)),
             c[1] + r * (1 - .72 * k / steps) * math.sin(math.radians(start + turn * k / steps))) for k in range(steps + 1)]


def hearts(line, left, right, low, top, up):
    """Three hearts side by side: rods that cross in points under the upper edge and hang down as drops with a scroll inside, a
    bow between two drops, two open scrolls under them. `up` = -1 turns the row over."""
    unit, high = (right - left) / 3, top - low
    hook = ((.5, .955), (.4, .91), (.277, .85), (.14, .68), (.1, .55))
    drop = ((0, .98), (.15, .93), (.277, .85), (.37, .74), (.42, .62), (.4, .54), (.34, .49), (.26, .485), (.18, .53), (.17, .6),
            (.22, .635), (.27, .6))
    bow = ((.1, .55), (.17, .48), (.17, .4), (.09, .325), (0, .31))
    foot = ((.395, .26), (.41, .33), (.35, .38), (.27, .38), (.17, .33), (.105, .21), (.15, .09), (.27, .025), (.39, .05),
            (.425, .11), (.37, .145), (.33, .12))
    for k in range(3):
        c = left + unit * (k + .5)
        for side in (-1, 1):
            put = lambda rows: [(c + side * unit * a, low + high * b if up > 0 else top - high * b) for a, b in rows]
            line(put(hook))
            line(smooth(put(drop), 2))
            line(put(bow))
            line(smooth(put(foot), 2))
            line(put(((.285, .485), (.285, .38))))


# A corner of the rosette in shares of half its width, traced on a-shev-37/02 over the slanting rod; mirrored on that rod.
STEPS = ((.98, .98), (.125, .98), (.125, .88), (.026, .88), (.026, .525), (.135, .515), (.135, .315), (.2, .2))
BENDS = (((.5, .5), (.56, .73), (.51, .89), (.39, .95), (.25, .91), (.2, .79), (.25, .71), (.33, .7), (.39, .76), (.37, .83),
          (.32, .81)),
         ((.25, .91), (.2, .79), (.165, .69), (.115, .65), (.055, .7), (.09, .73)),
         ((.52, .52), (.59, .73), (.66, .9), (.73, .94), (.81, .9), (.79, .84), (.74, .84)),
         ((.44, .44), (.29, .4), (.18, .45), (.16, .54), (.23, .56), (.28, .51), (.24, .47)))


def rosette(m, w, put, line, u, y, half, high):
    """The square in the middle of a leaf: a ring on two crossing rods, scrolls on both sides of each rod, a stepped frame."""
    ring = min(half, high) * .28
    line(arc(u, y, ring, ring, 0, 360, 18), ROD)
    for k in (-1, 1):
        for q in (-1, 1):
            at = lambda a, b: (u + k * a * half, y + q * b * high)
            line([(u, y), at(.86, .86)], ROD)
            line([at(.42, .42), at(.54, .54)], .05)
            for flip in (False, True):
                turn = lambda rows: [at(b, a) if flip else at(a, b) for a, b in rows]
                line(turn(STEPS))
                for n, rows in enumerate(BENDS):
                    line(smooth(turn(rows), 2), (ROD, THIN, THIN, THIN)[n])
                line(turn(((.05, .05), (.17, .08), (.2, .15), (.16, .17))), .012)
            star(m, w, *put(*at(.91, .91)), .04, .01)
    for a, b in ((0, .7), (.7, 0)):                         # knobs between two corners
        for sign in (-1, 1):
            line([(u + sign * a * half - b * .02, y + sign * b * high - a * .02), (u + sign * a * half + b * .02,
                                                                                y + sign * b * high + a * .02)], .035)


def star(m, w, s, y, r, o):
    """A small iron flower, seen from both sides."""
    for k in range(4):
        a = math.pi * k / 4
        wire(m, w, tone(IRON, 1.15), [(s - r * math.cos(a), y - r * math.sin(a)), (s + r * math.cos(a),
                                                                                   y + r * math.sin(a))], o, r * .32)


def crest(m, w, c, side):
    """The scrolls over one leaf, highest beside the middle."""
    put = lambda u, v: (c + side * u * LEAF / 1.25, TOP + v)
    line = lambda points, wide=ROD: wire(m, w, IRON, [put(*p) for p in smooth(points)], .0, wide)
    line([(.04, .4), (.12, .46), (.24, .44), (.36, .33), (.4, .2), (.34, .08), (.2, .01), (.06, .05)])
    wire(m, w, IRON, [put(*p) for p in curl((.17, .19), .12, 200, -430, 18)], .0, ROD)
    wire(m, w, IRON, [put(*p) for p in curl((.19, .33), .08, 270, 400, 12)], .0, THIN)
    star(m, w, *put(.2, .3), .05, .02)
    line([(.04, .4), (.08, .5), (.17, .54), (.22, .5), (.18, .46), (.14, .49)], THIN)
    line([(.04, .52), (.12, .55), (.16, .6), (.11, .64), (.06, .6)], THIN)
    line([(.3, .02), (.42, .1), (.52, .2), (.62, .29), (.72, .3), (.8, .23), (.79, .13), (.71, .08), (.64, .13), (.67, .2),
          (.72, .18)])
    line([(.38, .3), (.46, .18), (.56, .08), (.68, .01)], THIN)
    line([(.42, .1), (.5, .04), (.58, .06), (.56, .12), (.51, .11)], THIN)
    line([(.72, .02), (.82, .06), (.9, .17), (1.0, .23), (1.12, .2), (1.18, .1), (1.13, .02), (1.04, .02), (1.01, .1),
          (1.07, .13)])
    line([(.8, .23), (.86, .16), (.9, .06), (.96, .01)], THIN)
    line([(.64, .29), (.6, .38), (.52, .38), (.5, .32), (.55, .31)], THIN)
    star(m, w, *put(.88, .1), .035, .02)


