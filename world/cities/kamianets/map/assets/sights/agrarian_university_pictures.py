"""The two pictures on the street ends of the agrarian university (agrarian_university), photograph c12-pdatu/04.

North: a mosaic, traced in outline: a great face on the left, a dark figure with a small head over it, the loop of a
line at its feet. Its lowest half metre stands behind shrubs. South: pale slats on dark green with fields of the
brick left open between them. guess: everything of the south picture above four metres (a birch hides it).
"""
from agrarian_university_parts import GREY, INK

OCHRE, SAND, RED = 'plain__ab8a55', 'plain__d2b98a', 'plain__6e3f33'
DISC = [(6.41, 6.01), (6.82, 6.75), (7.52, 7.52), (8.37, 8.06), (9.77, 8.32), (11.27, 8.16), (12.17, 7.72),
        (12.64, 7.11), (12.75, 6.1), (12.82, 5.04), (12.83, 3.89), (12.97, 2.61), (12.98, .5), (9.72, .5),
        (9.93, 2.84), (7.43, 2.81), (6.75, 2.69), (6.69, 3.57), (6.45, 4.43), (6.38, 5.22)]
LOOP = [(7.27, .5), (7.37, 2.77), (7.89, 2.96), (8.34, 2.94), (9.2, 2.54), (9.74, 1.76), (9.73, .9)]
FIELDS = [                                                  # the large parts, also seen from afar
    (GREY, [(6.6, 6.2), (6.99, 6.76), (7.68, 7.49), (8.53, 7.96), (8.36, 7.54), (8.3, 6.51), (8.54, 6.1),
            (6.59, 6.13)]),
    (OCHRE, [(8.75, 7.94), (11.34, 7.75), (11.43, 7.02), (11.3, 6.41), (10.25, 6.47), (9.73, 6.07), (8.7, 6.06),
             (8.38, 6.69), (8.47, 7.51)]),
    (SAND, [(6.46, 5.95), (9.73, 6.03), (9.77, 5.85), (6.44, 5.79)]),
    (OCHRE, [(6.81, 5.66), (8.66, 5.7), (9.74, 5.62), (9.46, 4.7), (9.15, 4.01), (9.22, 3.7), (7.96, 3.5),
             (7.67, 3.0), (7.09, 3.67), (6.9, 4.46), (6.69, 5.1)]),
    (OCHRE, [(10.07, 5.51), (11.13, 5.53), (11.2, 4.71), (10.77, 3.56), (10.43, 3.18), (10.1, 3.34), (10.09, 4.65)]),
    (OCHRE, [(11.5, 5.19), (11.81, 4.84), (12.11, 3.9), (11.33, 3.81), (11.24, 4.12), (11.35, 4.72)]),
    (OCHRE, [(10.62, 2.78), (11.31, 2.68), (11.28, 1.54), (11.2, .55), (10.25, .55), (10.6, 2.15)]),
    (OCHRE, [(11.7, 3.01), (12.03, 2.94), (11.78, .55), (11.51, .55)]),
    (INK, [(9.76, 8.75), (10.18, 8.86), (10.58, 8.74), (10.94, 8.36), (10.65, 7.87), (10.36, 7.89), (9.95, 8.36)])]
LINES = [                                                   # features drawn over them
    (SAND, [(10.0, 8.46), (10.37, 8.47), (10.53, 8.32), (10.36, 7.94), (10.03, 8.05)]),
    (INK, [(8.77, 7.62), (9.91, 7.58), (11.33, 7.65), (11.26, 7.53), (9.79, 7.47), (8.76, 7.53)]),
    (INK, [(9.78, 7.41), (10.01, 7.43), (9.98, 6.63), (9.74, 6.61)]),
    (INK, [(8.8, 6.55), (9.3, 6.75), (9.7, 6.4), (9.3, 6.2)]),
    (INK, [(6.81, 5.62), (8.09, 5.63), (8.02, 5.53), (6.8, 5.52)]),
    (INK, [(7.16, 5.29), (7.62, 5.45), (8.0, 5.35), (7.88, 5.22), (7.57, 5.31), (7.2, 5.16)]),
    (INK, [(8.55, 5.23), (9.29, 5.23), (9.15, 4.99), (8.76, 5.06)]),
    (RED, [(8.02, 4.99), (8.41, 5.04), (8.41, 4.48), (8.01, 4.48)]),
    (SAND, [(7.54, 4.42), (8.94, 4.38), (8.84, 4.3), (7.54, 4.3)]),
    (INK, [(7.54, 4.3), (8.84, 4.3), (8.83, 4.18), (7.53, 4.18)]),
    (INK, [(8.33, 3.82), (9.07, 3.86), (8.89, 3.72), (8.38, 3.7)]),
    (RED, [(10.46, 4.85), (10.69, 4.87), (10.78, 4.1), (10.48, 4.08)])]


def mosaic(m, f):
    f.plate(m, 'plain__2a3536', DISC, .03)
    stroke(m, f, INK, LOOP, .1 if m.full else .2)
    for mat, figure in FIELDS:
        f.plate(m, mat, figure, .045)
    for mat, figure in LINES if m.full else ():
        f.plate(m, mat, figure, .06)


def stroke(m, f, mat, line, wide):
    """A bent line of even width, mitred at its corners."""
    rims = []
    for k, (s, y) in enumerate(line):
        (s0, y0), (s1, y1) = line[max(k - 1, 0)], line[min(k + 1, len(line) - 1)]
        long = ((s1 - s0) ** 2 + (y1 - y0) ** 2) ** .5 / wide * 2
        rims.append(((s - (y1 - y0) / long, y + (s1 - s0) / long), (s + (y1 - y0) / long, y - (s1 - s0) / long)))
    for (a, b), (c, d) in zip(rims, rims[1:]):
        f.flat(m, mat, [a, b, d, c], .045)


OPEN = [                                                    # fields where the brick shows
    [(4.34, 1.17), (4.58, 1.17), (4.5, 3.34), (4.5, 8.4), (4.26, 8.4), (4.26, 3.3)],
    [(5.52, 2.79), (5.67, 2.73), (5.38, 1.81), (5.28, 1.89), (5.28, 2.16)],
    [(4.95, 1.9), (5.29, 1.69), (5.45, 1.52), (5.45, 1.46), (4.95, 1.45)],
    [(4.95, 1.37), (5.47, 1.38), (5.48, 1.27), (4.95, 1.26)],
    [(5.79, 2.12), (5.62, 1.68), (5.96, 1.17), (6.08, 1.17), (6.04, 1.72), (6.05, 2.32)],
    [(5.36, 3.36), (5.74, 3.46), (5.66, 3.18), (5.4, 3.11)]]


def slats(m, f):
    """Pale upright slats on dark green; a smooth green band bends between the open fields in the middle."""
    a, b, y0, y1 = 2.1, 7.15, 1.15, 8.5
    f.block(m, 'metal_painted__1f3a29', a, b, y0, y1, .05)
    for k in range(int((b - a) / .15)) if m.full else ():
        s = a + .06 + .15 * k
        if s < 4.2 or s > 6.1:
            f.rect(m, 'metal_painted__7d8a72', s, s + .05, y0 + .06, y1 - .06, .07)
        elif s > 4.55:
            f.rect(m, 'metal_painted__7d8a72', s, s + .05, 4.1, y1 - .06, .07)
    for points in OPEN:
        f.plate(m, 'plain__c4a87c', points, .075)
