"""The carved lines on the pillar over the spring of Mary, each stroke where the photographs show it.

Measured on the photographs laid flat (06 and 01 the front, 03 the right side), in centimetres: across from the axis of
the side, up from the plinth. Cut into the stone and painted over in the same turquoise: a stroke is a dark line with a
lit lower edge.
Front: `Маріенскій / Ручей.` in the old spelling. Right side: a small cross, a year, `Въ память.`
The second figure of the year is a loop with a tail open to the left, as a 9; the old spelling beside it speaks for
1865, but the year is cut more roughly than the line and runs into it. It is drawn as it is cut.
Worn under the paint, drawn as the cuts that are still seen and not as a reading: on the front two lines of capitals
under the garland (the first begins with Е), a row of four large signs under the name and two signs high up.
"""
import math

FURROW = 'plaster_worn__1f776b'
CUT, WORN, EDGE = 'plaster_worn__103f3b', 'plaster_worn__1a5f57', 'plaster_worn__63b9a8'


def arc(x, y, wide, high, first, last, parts=8):
    """Part of an oval by its half axes; degrees from the right, upwards."""
    turns = (math.radians(first + (last - first) * k / parts) for k in range(parts + 1))
    return [(x + wide * math.cos(a), y + high * math.sin(a)) for a in turns]


def stem(x, low, top):
    """An upright with the wedge of a serif on its left shoulder."""
    return [[(x, low), (x, top)], [(x - .6, top), (x + .1, top - .15)], [(x - .25, top - .3), (x, top - .6)]]


NAME = [
    *stem(-17.4, 79.9, 87.0), [(-17.5, 87.0), (-14.9, 81.2), (-12.9, 87.0)], *stem(-12.9, 79.8, 87.0),      # М
    *stem(-9.2, 79.6, 83.9), arc(-10.2, 81.0, .95, 1.3, 20, 340), arc(-10.3, 83.1, 1.1, .8, 20, 160, 4),    # а
    *stem(-7.0, 77.2, 84.0), arc(-6.3, 81.7, 1.5, 2.1, 110, -110),                                           # р
    *stem(-3.2, 79.5, 84.0), [(-3.2, 85.6), (-2.9, 85.9)],                                                   # і
    arc(-.2, 81.6, 1.4, 2.2, 0, 310, 12), [(-1.5, 81.7), (1.2, 81.7)],                                       # е
    *stem(2.7, 79.4, 83.9), *stem(5.1, 79.4, 83.9), [(2.7, 81.7), (5.1, 81.7)],                              # н
    arc(7.9, 81.6, 1.4, 2.2, 45, 315, 10), [(8.9, 83.2), (8.8, 82.6)],                                       # с
    *stem(10.6, 79.3, 83.9), [(12.4, 83.8), (10.7, 81.6), (12.6, 79.4)],                                     # к
    *stem(14.3, 79.3, 83.8), [(14.1, 85.3), (14.5, 85.5)],                                                   # і
    *stem(16.1, 79.3, 83.8), *stem(18.5, 79.2, 83.8), [(16.1, 79.7), (18.5, 83.3)],                          # й
    [(16.3, 85.6), (17.0, 85.1), (17.7, 85.1), (18.4, 85.6)],
    *stem(-13.9, 67.9, 74.1), arc(-13.1, 72.5, 1.7, 1.55, 100, -110),                                        # Р
    *stem(-10.1, 71.6, 72.1), [(-10.1, 72.1), (-8.5, 68.2)], [(-7.0, 72.1), (-8.5, 68.2), (-9.0, 66.6), (-9.7, 66.4)],
    *stem(-5.6, 70.4, 72.1), [(-5.6, 70.6), (-5.1, 69.9), (-3.8, 70.0)], *stem(-3.8, 67.7, 72.1),            # ч
    arc(-.7, 69.9, 1.35, 2.15, 0, 310, 12), [(-2.0, 70.0), (.6, 70.0)],                                      # е
    *stem(2.4, 67.6, 72.0), *stem(4.9, 67.6, 72.0), [(2.4, 68.1), (4.9, 71.5)],                              # й
    [(2.8, 73.7), (3.4, 73.2), (4.0, 73.2), (4.6, 73.7)], [(7.4, 67.7), (7.8, 67.7)]]

YEAR = [                                                  # the middle of a furrow over a centimetre wide
    [(-6.4, 95.6), (-7.4, 93.9), (-8.7, 87.6), (-9.5, 85.2), (-10.6, 84.6)],
    arc(-2.4, 93.4, 2.5, 2.9, 0, 360, 16), [(-2.4, 96.3), (.2, 95.3), (3.0, 95.5)],
    [(-1.0, 91.0), (-.6, 88.6), (-1.1, 85.8), (-2.6, 84.3), (-4.4, 84.6), (-5.8, 84.1), (-6.7, 82.4)],
    [(8.8, 95.2), (7.0, 94.7), (4.9, 91.8), (3.5, 88.8), (3.2, 86.2), (3.9, 84.0), (5.6, 83.1), (7.6, 83.9),
     (8.3, 86.1), (7.3, 88.3), (5.5, 89.0), (3.8, 88.0)],
    [(19.4, 94.7), (17.6, 93.9), (15.7, 93.0), (15.0, 91.0), (14.7, 89.0), (16.7, 88.2), (18.3, 87.2), (18.7, 85.6),
     (17.7, 83.6), (15.6, 82.5), (13.6, 82.0)]]
CROSS = [[(-18.6, 99.2), (-16.6, 99.9), (-14.4, 100.0)], [(-15.8, 101.8), (-17.1, 98.0)]]

MEMORY = [
    *stem(-15.9, 75.9, 82.5), [(-15.9, 82.5), (-14.4, 82.2), (-13.8, 81.0), (-14.5, 79.7), (-15.8, 79.5)],   # В
    [(-14.5, 79.7), (-13.6, 78.4), (-13.8, 76.6), (-14.7, 75.9), (-15.9, 75.9)],
    [(-12.6, 80.2), (-11.1, 80.6)],                                                                         # ъ
    [(-11.1, 80.6), (-11.1, 75.9), (-9.9, 76.0), (-9.4, 77.2), (-9.9, 78.4), (-11.1, 78.5)],
    *stem(-7.3, 75.9, 80.7), *stem(-5.3, 75.9, 80.5), [(-7.3, 80.6), (-5.3, 80.5)],                          # п
    *stem(-1.9, 75.9, 80.3), arc(-2.8, 77.4, .85, 1.4, 20, 340), arc(-2.9, 79.6, 1.0, .8, 20, 160, 4),       # а
    *stem(0, 75.8, 80.2), [(0, 80.2), (1.5, 76.4), (3.2, 80.2)], [(3.2, 80.2), (3.2, 75.8)],                 # м
    [(6.6, 75.7), (6.6, 80.2), (5.3, 80.1), (4.6, 79.2), (5.2, 78.1), (6.6, 78.0)], [(5.4, 78.0), (4.5, 75.8)],  # я
    [(7.6, 79.6), (7.7, 80.3), (11.0, 80.3), (11.1, 79.6)], [(9.4, 80.3), (9.4, 75.8)],                      # т
    *stem(12.5, 75.8, 80.3), [(12.5, 75.8), (13.8, 75.9), (14.3, 77.0), (13.8, 78.1), (12.5, 78.2)],         # ь
    [(16.2, 75.6), (16.6, 75.6)]]

OLD = [
    [(-23.0, 111.9), (-18.5, 111.6)], [(-22.6, 108.6), (-19.6, 108.3)], [(-23.0, 105.2), (-18.5, 104.9)],
    [(-15.4, 111.5), (-10.5, 111.3)], [(-15.0, 111.0), (-14.9, 106.2), (-12.6, 105.9)],
    [(-9.2, 105.1), (-6.5, 110.5), (-3.6, 104.9)], [(-7.6, 107.0), (-5.0, 107.2)],
    [(5.9, 108.8), (6.9, 107.6)], [(10.4, 109.7), (12.2, 106.0), (14.1, 110.3), (15.2, 106.2)],
    [(-18.3, 99.0), (-18.6, 90.8)], [(-15.8, 102.0), (-12.7, 102.2), (-12.5, 90.9)],
    [(-6.7, 91.0), (-6.6, 100.9), (-.9, 100.9), (-.7, 91.5)],
    [(-22.6, 52.7), (-19.0, 52.5), (-14.6, 51.6), (-15.6, 49.6)], [(-19.4, 56.4), (-19.2, 50.4)],
    [(-17.8, 47.4), (-17.4, 43.4)],
    [(-9.0, 56.8), (-7.9, 57.3), (-8.0, 54.5), (-5.9, 51.6)],
    [(1.2, 57.4), (4.2, 57.9), (5.2, 55.6), (5.0, 51.4), (5.7, 48.3)], [(1.4, 57.0), (2.2, 53.9), (4.8, 53.4)],
    [(15.0, 56.6), (10.7, 56.5), (11.4, 52.5), (11.9, 48.9), (15.0, 48.5)],
    [(-7.9, 188.6), (-7.8, 180.2)], arc(1.6, 187.8, 1.9, 3.1, 0, 360, 12), [(.2, 187.2), (3.9, 179.2)]]

SIDES = {0: ((NAME, .5, CUT), (OLD, .62, WORN)), 1: ((CROSS, .6, CUT), (MEMORY, .5, CUT))}
BLANK = {0: ((-20, 20, 65, 89), (-25, 17, 42, 60), (-25, 17, 89, 114), (-10, 6, 178, 193)), 1: ((-20, 21, 74, 103),)}


def written(k, s, h):
    """Whether a place on side `k`, in metres, belongs to a line of text: no chips there."""
    return any(a < 100 * s < b and c < 100 * h < d for a, b, c, d in BLANK.get(k, ()))


def carve(m, at, look, k):
    """The lines of side `k` (0 the front, 1 the right); `at(s, h, out)` is a place on that side, in metres."""
    for lines, pen, mat in SIDES.get(k, ()):
        for line in lines:
            for a, b in zip(line, line[1:]):
                bar(m, EDGE, at, look, a, b, pen, (.22, -.28), .006)
                bar(m, mat, at, look, a, b, pen, (0, 0), .01)
    for line in YEAR if k == 1 else ():
        for a, b in zip(line, line[1:]):
            bar(m, FURROW, at, look, a, b, 1.1, (0, 0), .004)
            bar(m, EDGE, at, look, a, b, .4, (.42, -.34), .007)
            bar(m, CUT, at, look, a, b, .55, (-.34, .27), .01)


def bar(m, mat, at, look, a, b, pen, off, out):
    """One straight piece of a stroke, half a pen longer at each end so that corners close."""
    k = pen / 2 / math.hypot(b[0] - a[0], b[1] - a[1])
    x, y = (b[0] - a[0]) * k, (b[1] - a[1]) * k
    m.face(mat, [at((s + off[0]) / 100, (h + off[1]) / 100, out) for s, h in (
        (a[0] - x + y, a[1] - y - x), (b[0] + x + y, b[1] + y - x), (b[0] + x - y, b[1] + y + x),
        (a[0] - x - y, a[1] - y + x))], look)
