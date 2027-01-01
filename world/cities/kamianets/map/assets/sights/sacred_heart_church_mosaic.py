"""The mosaic on the front of the Sacred Heart church, in plain coloured shapes without faces (photographs 01, 03, 08).

Gold ground with paler rays; above the round window a blue figure with spread arms, a white disc before it, over a bank
of clouds; below on both sides a robed figure with raised wings, ochre on the left and dark red on the right, standing
on clouds that run from the outer edge to the steps of the frame. Everything lies between .05 and .14 m before the wall.
The scroll and the dove are in sacred_heart_church_letters.
"""
import math

from sacred_heart_church_letters import dove, scroll
from sacred_heart_church_parts import Y

GOLD, RAY, HALO = 'plain__bba75e', 'plain__cbb976', 'plain__e3d9ae'
CLOUD, SHADE = 'plain__e4e4e0', 'plain__a9adb0'
BLUE, DARK, PALE, SKIN = 'plain__3f6fae', 'plain__2f5288', 'plain__a9adb0', 'plain__b99572'
WING, PLUME = 'plain__8a5a34', 'plain__a98a35'


def disc(m, f, mat, s, y, r, o, n=9, flat=1.0):
    f.shape(m, mat, [(s + r * math.cos(2 * math.pi * k / n), Y + y + r * flat * math.sin(2 * math.pi * k / n))
                     for k in range(n)], o)


def mosaic(m, f, inner):
    draw = lambda mat, pts, o: f.shape(m, mat, [(s, Y + y) for s, y in pts], o)
    f.shape(m, GOLD, [(s * .999, y) for s, y in inner][::-1], .05)
    if m.full:
        rays(draw)
    mary(m, f, draw)
    clouds(m, f, draw, [(-1.52, 9.95), (-1.2, 9.62), (-.7, 9.58), (0, 9.5), (.7, 9.58), (1.2, 9.62), (1.52, 9.95)],
           [(1.75, 9.3), (.95, 9.0), (.3, 8.74), (-.3, 8.74), (-.95, 9.0), (-1.75, 9.3)], 1)
    for k, robe, fold in ((-1, 'plain__a98a35', 'plain__8a6a2a'), (1, 'plain__93392f', 'plain__6e2a26')):
        angel(m, f, draw, k, robe, fold)
        clouds(m, f, draw, [(k * s, y) for s, y in ((2.68, 5.15), (2.3, 5.2), (1.85, 5.05), (1.4, 5.35), (.95, 5.75),
                                                    (.6, 5.55))],
               [(k * s, y) for s, y in ((.52, 5.0), (1.16, 4.96), (1.2, 4.35), (1.55, 4.2), (1.75, 4.6),
                                        (2.68, 4.72))], 0)
    if m.full:
        scroll(m, f)
        dove(m, f)


def rays(draw):
    """Paler gold from the figure down and to the sides."""
    for a in range(9):
        t = math.pi * (a + .5) / 9
        d = (math.cos(t), -math.sin(t))
        reach = min(2.66 / max(abs(d[0]), .01), 5.0)
        tip = [(max(-2.66, min(2.66, reach * d[0] + w * d[1])), min(9.7, 9.4 + reach * d[1] - w * d[0]))
               for w in (-.2, .2)]
        draw(RAY, [(.3 * d[0], 9.4 + .3 * d[1]), *tip], .056)


def mary(m, f, draw):
    """A compact blue body, wide sleeves with small hands, a halo, the white disc on its lap."""
    disc(m, f, HALO, -.05, 11.2, .46, .058, 16 if m.full else 8)
    draw(BLUE, [(-.95, 9.55), (.8, 9.55), (.92, 10.0), (.62, 10.45), (.55, 10.95), (.12, 11.02), (-.3, 11.0),
                (-.42, 10.5), (-.85, 10.05)], .066)
    for k, high in ((-1, 11.25), (1, 11.2)):
        draw(BLUE, [(k * .3, 10.95), (k * .3, 10.55), (k * .62, 10.62), (k * 1.0, 11.0), (k * .85, 11.22),
                    (k * .6, 10.98)], .07)
        draw(SKIN, [(k * .86, 11.2), (k * .99, 11.02), (k * 1.1, 11.18), (k * 1.04, high + .06)], .074)
    if not m.full:
        return
    draw(DARK, [(.0, 11.36), (-.24, 11.2), (-.2, 10.85), (.12, 10.8), (.2, 11.2)], .073)
    disc(m, f, SKIN, -.03, 11.15, .15, .08, 10)
    for k in (-1, 1):
        draw(DARK, [(k * .2, 10.75), (k * .36, 10.6), (k * .8, 9.9), (k * .62, 9.85)], .073)
        draw(PALE, [(k * .1, 10.75), (k * .16, 10.75), (k * .48, 10.2), (k * .4, 10.18)], .077)
        draw('plain__9a4638', [(k * .75, 9.9), (k * 1.2, 9.85), (k * 1.32, 10.3), (k * 1.05, 10.12)], .076)
    for r, mat, o in ((.4, SHADE, .098), (.36, 'plain__eeeeea', .104), (.23, 'plain__cfd3cf', .11)):
        disc(m, f, mat, 0, 9.95, r, o, 14)


def clouds(m, f, draw, upper, lower, grow):
    """A bank between two lines, closed and pale, its rim and its body set with round puffs over grey shadows."""
    draw(CLOUD, [*upper, *lower], .08)
    middle = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(upper, lower[::-1])]
    rows = [(p, .27 + .05 * (k % 2)) for k, p in enumerate(upper)] + [(p, .25) for p in middle[1:]]
    if grow:
        rows += [(p, .3) for p in lower]
    for k, ((s, y), r) in enumerate(rows):
        s = max(-2.66 + r, min(2.66 - r, s))
        edge = .52 + r if not grow else 0
        s = math.copysign(max(abs(s), edge), s) if edge else s
        if m.full:
            disc(m, f, SHADE, s, y, r, .084 + .006 * (k % 2), 9, .85)
            disc(m, f, CLOUD, s - .02, y + .035, r * .84, .096 + .006 * (k % 2), 9, .85)
        elif k % 2 == 0:
            disc(m, f, CLOUD, s, y, r, .084, 6, .85)


def angel(m, f, draw, k, robe, fold):
    """A wide robe that flares at the foot, wings raised on both sides of the head."""
    g = lambda *pts: [(k * s, y) for s, y in pts]
    draw(WING, g((1.72, 7.5), (1.42, 8.1), (1.2, 9.0), (1.52, 8.75), (1.8, 8.3), (1.95, 7.9)), .06)
    draw(WING, g((2.1, 7.7), (2.12, 8.1), (2.35, 8.45), (2.64, 8.85), (2.66, 8.0), (2.45, 7.4)), .06)
    draw(robe, g((2.66, 5.0), (1.45, 5.0), (1.5, 5.8), (1.58, 6.6), (1.62, 7.3), (1.58, 7.75), (1.85, 8.0), (2.2, 7.98),
                 (2.42, 7.65), (2.36, 7.2), (2.5, 6.4), (2.62, 5.7)), .068)
    draw(robe, g((1.6, 7.75), (1.38, 8.3), (1.5, 8.5), (1.7, 8.2), (1.95, 7.95), (1.8, 7.5)), .072)
    if not m.full:
        return
    for t in (.04, .13):                                         # feathers
        draw(PLUME, g((1.48 + t, 8.0 + t), (1.27 + t, 8.8 - t), (1.36 + t, 8.76 - t), (1.56 + t, 8.1 + t)), .064)
        draw(PLUME, g((2.2 + t, 8.0 - t), (2.46 + t, 8.6 - t), (2.52 + t, 8.5 - t), (2.28 + t, 7.92 - t)), .072)
    for t in (-.42, -.14, .14, .4):
        draw(fold, g((2.04 + t, 5.05), (1.92 + t, 5.05), (1.94 + t * .6, 6.3), (1.96 + t * .45, 7.4),
                     (2.02 + t * .45, 7.4), (2.04 + t * .6, 6.3)), .074)
    draw(HALO if k > 0 else 'plain__7a3a2c', g((1.6, 7.4), (1.62, 7.27), (2.4, 7.12), (2.39, 7.26)), .08)
    disc(m, f, HALO, k * 1.98, 8.27, .31, .076, 12)
    disc(m, f, 'wood_planks__4c2f22', k * 1.98, 8.25, .18, .082, 9)
    disc(m, f, SKIN, k * 1.97, 8.2, .12, .088, 9)
