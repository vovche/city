"""The inscription on the front of the pedestal of Heroes' Square, in two lines: "Слава Україні", "Героям Слава".

Photo 15 (straight from the front): black letters cut from a plate and screwed to the white wall, capitals .37 m high,
small letters .26 m, the lines 3.3 m long. Outlines measured there. One unit is a pixel of that photograph: x from the
left edge of a letter, y over its line. A black and a red ribbon hang from the foot of the trident over the letters.
"""
import math

from sight_kit import triangulate

RED, SCREW = 'plain__b3202b', 'metal_painted__8f9496'
UNIT = .011                                             # metres
MIDDLE, LINES = 446.2, ((1.535, 1039), (.975, 1090))   # the axis of the front; heights of the lines over the platform


def bow(x, y, rx, ry, start, end, n):
    """Points on an ellipse, from one angle to the other (degrees, against the clock)."""
    turn = [math.radians(start + (end - start) * k / n) for k in range(n + 1)]
    return [(x + rx * math.cos(a), y + ry * math.sin(a)) for a in turn]


def oval(x, y, rx, ry, n):
    return bow(x, y, rx, ry, 0, 360 - 360 / n, n - 1)


# A letter is a list of pieces, a piece its outline and the holes in it.
LETTERS = {
    'С': [[bow(16.7, 17, 16.7, 17.2, 14, 345, 18) + bow(17.2, 17, 8.7, 9.5, 331, 27, 12)]],
    'л': [[[(0, 0), (5, 0), (8.5, 1), (10.8, 3.8), (11.7, 8), (12.1, 16.3), (17, 16.3), (17, 0), (25, 0), (25, 23.7), (5.6, 23.7),
            (4.3, 9.5), (3.5, 6.6), (2, 5.5), (0, 5.5)]]],
    'а': [[[(2, 23), (6, 24), (10, 24.3), (14, 23.8), (17.6, 22), (20.8, 18.6), (22, 13.5), (22, 8), (22.6, 5.9), (24, 5.4),
            (24, .8), (21, 0), (17.5, .4), (15.2, 2.7), (12.6, .5), (9, -.2), (5.5, .3), (2.4, 2.3), (.4, 5.5), (.2, 9),
            (1.2, 12), (3.5, 14.5), (7, 16.1), (11, 16.5), (14, 15.6), (11.6, 17.8), (8, 18.2), (3.5, 17.3)],
           oval(10.6, 8, 2.9, 2.4, 8)]],
    'в': [[[(0, 0), (14, 0), (18, 1.7), (20.2, 5), (20.3, 8.5), (19.3, 11), (17, 13), (18.9, 15.6), (19.2, 18.5), (18.2, 21.6),
            (16, 23.4), (13, 24), (0, 24)],
           [(7, 5.8), (11.6, 5.8), (13, 7.9), (11.6, 10), (7, 10)], [(7, 15), (10.8, 15), (12, 17), (10.8, 19), (7, 19)]]],
    'У': [[[(0, 35), (9, 35), (16.6, 23.6), (20.6, 35.2), (30.5, 35.2), (22.2, 15), (18.5, 6.5), (15, 2), (9.5, 0), (3.5, 1.7),
            (4.5, 7.8), (8.3, 7.4), (10.8, 9.6), (11.6, 13.5)]]],
    'к': [[[(0, 0), (8, 0), (8, 7.2), (11, 7), (14.8, 0), (23.4, 0), (17.7, 13.3), (20, 15.7), (21.5, 19.5), (22, 24), (14.7, 24),
            (14.4, 19.6), (13, 17), (10.8, 16.1), (9, 17), (8, 20), (7.7, 24), (0, 24)]]],
    'р': [[[(0, 24), (5, 24), (7.5, 23), (8.7, 21), *bow(13.3, 12.3, 11.8, 12.1, 107, -109, 14), (9.5, -11.3), (1.7, -11.3),
            (1.7, 18.2), (0, 19.5)], oval(13.1, 12.6, 3.8, 5, 10)]],
    'ї': [[[(5.6, 0), (13.6, 0), (13.6, 24), (5.6, 24)]], [oval(4.1, 31.8, 4.2, 4.2, 12)], [oval(14.6, 31.8, 4.2, 4.2, 12)],
          [[(1.3, 28.9), (4.4, 25.2), (5.6, 23.9), (13.6, 23.9), (14.4, 25.2), (17.6, 28.9), (14, 26.4), (9.5, 25.2),
            (5, 26.4)]]],
    'н': [[[(0, 0), (7.7, 0), (7.7, 8.5), (15, 8.5), (15, 0), (22.7, 0), (22.7, 24), (15, 24), (15, 16.3), (7.7, 16.3), (7.7, 24),
            (0, 24)]]],
    'і': [[[(0, 0), (8.2, 0), (8.2, 23.8), (0, 23.8)]],
          [[(3.6, 23.8), (4.7, 23.8), (4.7, 26.6), (3.6, 26.6)]],
          [oval(4.2, 30.6, 4.5, 4.5, 12)]],
    'Г': [[[(0, 0), (8, 0), (8, 26), (20, 26), (20, 34), (0, 33.6)]]],
    'е': [[[*bow(11.4, 12, 11.4, 11.9, -12, 285, 18), (18, .7), (22, 1.8), (21.4, 7.3), (17, 6.1), (12, 5.9), (9, 7.3),
            (8.2, 9.4)],
           [(8.2, 14.3), (15.4, 14.3), (14.2, 16.3), (11.8, 17), (9.4, 16.3)]]],
    'о': [[oval(12, 12, 12, 12.1, 18), oval(12, 11.8, 4.7, 5.4, 12)]],
    'я': [[[(0, 0), (8, 0), (12.2, 5.8), (15, 5.8), (15, 0), (22.7, 0), (22.7, 24), (8.5, 24), (4.6, 22.8), (2, 20), (1, 16),
            (1.9, 11.7), (4.8, 8.8)], [(14.8, 13), (14.8, 17.2), (11, 17.2), (9.3, 15.1), (11, 13)]]],
    'м': [[[(0, 0), (7.2, 0), (7.2, 9.5), (10.5, 6.4), (12.6, 5.5), (14.7, 6.4), (17.8, 9.5), (17.8, 0), (25, 0), (25, 25.2),
            (23.8, 25.2), (12.6, 14.5), (1.3, 25.2), (0, 25.2)]]]}
WORDS = [[('С', 292.5), ('л', 328), ('а', 356), ('в', 383), ('а', 406), ('У', 440.7), ('к', 469.3), ('р', 495), ('а', 523),
          ('ї', 544), ('н', 561.2), ('і', 587.3)],
         [('Г', 295), ('е', 309.2), ('р', 334.5), ('о', 362.7), ('я', 389), ('м', 414.7), ('С', 456.2), ('л', 491), ('а', 520),
          ('в', 547), ('а', 570.8)]]
SCREWS = {'С': ((4.5, 17.3), (27, 26), (26.8, 8)), 'л': ((15, 20.5), (5.4, 3.7), (21, 3.7)),
          'в': ((3.5, 21), (3.5, 3.7), (13, 13)), 'а': ((11, 21.4), (4, 8.3), (20.3, 3.4)),
          'У': ((6, 31.7), (24.8, 31.7), (9, 4.6)), 'к': ((4, 21.5), (14.7, 14), (4, 3.7)),
          'р': ((5.5, 13), (21, 13.3), (5.5, -8)), 'ї': ((7.6, 2.4), (11.6, 2.4)),
          'н': ((4, 21), (19.2, 21), (3.7, 3.7), (18.8, 3.7)), 'і': ((2.2, 2), (6.2, 2)),
          'Г': ((4, 30), (16.5, 30), (4, 3.7)), 'е': ((4.2, 15), (19, 15), (12, 3)),
          'о': ((12, 20.5), (4, 8.3), (19.5, 8)), 'я': ((12.5, 20.8), (5.5, 3.3), (18.5, 3.7)),
          'м': ((2.2, 20), (23, 20), (12.6, 9))}
# Ribbons tied round the foot of the trident: x, y in the photograph, width, metres from the wall. They pass under the
# letters, only the red one crosses the left arm of the "У"; what the letters hide is left out.
RIBBONS = [('black', [(442.5, 978, 3, .08), (440.2, 990, 3.5, .076), (437.5, 998.5, 2.8, .055), (433.5, 1005.5, 1.9, .036),
                      (428, 1011.5, 1.5, .024), (419, 1017, 1.5, .014)]),
           ('black', [(411.4, 1038, 1.5, .014), (412.4, 1044, 1.5, .024), (411.4, 1051, 1.2, .03)]),
           (RED, [(443.3, 981, 2, .084), (443.6, 987, 4, .084), (446.3, 996, 3.5, .056), (449.7, 1004, 3.5, .036),
                  (452.6, 1010.5, 3.2, .032), (454.8, 1016, 2.2, .014)]),
           ('black', [(443.5, 987, 3, .08), (446, 993.5, 3.5, .07), (450.5, 999, 3.5, .056), (456, 1003.8, 2.6, .034),
                      (462, 1007, 2, .014)]),
           ('black', [(467, 1008, 1.6, .014), (473, 1015.5, 1.5, .014)]),
           (RED, [(461.5, 1023, 3.2, .014), (466, 1027.8, 3.2, .022), (471, 1031.5, 3, .014)]),
           (RED, [(476, 1034, 2.8, .014), (478, 1041, 2.6, .019), (479.8, 1049.5, 2, .034)])]


def joined(outline, holes):
    """One closed line round a letter and its holes, over a slit between the nearest points."""
    line = list(outline)
    for hole in holes:
        i, j = min(((i, j) for i in range(len(line)) for j in range(len(hole))), key=lambda k: math.dist(line[k[0]], hole[k[1]]))
        turn = lambda ring: sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(ring, ring[1:] + ring[:1])) > 0
        inner = hole[j:] + hole[:j]
        inner = inner if turn(line) != turn(hole) else inner[:1] + inner[:0:-1]
        line = line[:i + 1] + inner + inner[:1] + line[i:]
    return line


def coarse(line, by):
    """The line without the points that lie nearer than `by` to its chords."""
    (x0, y0), (x1, y1) = line[0], line[-1]
    long = math.dist(line[0], line[-1]) or 1
    off = [abs((x - x0) * (y1 - y0) - (y - y0) * (x1 - x0)) / long for x, y in line]
    k = max(range(len(line)), key=off.__getitem__)
    return [line[0], line[-1]] if off[k] < by else coarse(line[:k + 1], by)[:-1] + coarse(line[k:], by)


def inscription(m, black, f, y):
    """Both lines on the wall `f`, 2 cm proud of it; y: the platform. From afar only their coarse faces."""
    o = .02 if m.full else .05
    for word, (base, foot) in zip(WORDS, LINES):
        for sign, left in word:
            at = lambda p, out: f.p((left + p[0] - MIDDLE + 1.4) * UNIT, y + base + p[1] * UNIT, out)
            for outline, *holes in LETTERS[sign]:
                if not m.full:
                    half = len(outline) // 2
                    outline, holes = coarse(outline[:half + 1], 1.6)[:-1] + coarse(outline[half:] + outline[:1], 1.6)[:-1], []
                for tri in triangulate(joined(outline, holes)):
                    m.face(black, [at(p, o) for p in tri], f.out)
                for ring in (outline, *holes) if m.full else ():
                    sides(m, black, f, ring, at, o, ring is outline)
            for p in SCREWS[sign] if m.full else ():
                m.face(SCREW, [at((p[0] + a, p[1] + b), o + .01) for a, b in ((-.6, 0), (0, -.6), (.6, 0), (0, .6))], f.out)
    if m.full:
        ribbons(m, black, f, y)


def sides(m, mat, f, ring, at, o, outer):
    """The edges of the plate, from its face back to the wall."""
    left = sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(ring, ring[1:] + ring[:1])) > 0
    k = 1 if left == outer else -1
    for a, b in zip(ring, ring[1:] + ring[:1]):
        s, up = (b[1] - a[1]) * k, (a[0] - b[0]) * k
        m.face(mat, [at(a, o), at(b, o), at(b, 0), at(a, 0)], (f.d[0] * s, up, f.d[1] * s))


def ribbons(m, black, f, y):
    """Bands from the knot on the trident down to the wall, each as wide across its own direction as in the photograph."""
    base, foot = LINES[0]
    for mat, line in RIBBONS:
        edges = []
        for k, (x, h, wide, o) in enumerate(line):
            (x0, h0, *_), (x1, h1, *_) = line[max(k - 1, 0)], line[min(k + 1, len(line) - 1)]
            by = wide / 2 / math.dist((x0, h0), (x1, h1))
            edges.append([f.p((x + d * (h1 - h0) * by - MIDDLE + 1.4) * UNIT, y + base + (foot - h + d * (x1 - x0) * by) * UNIT, o)
                          for d in (-1, 1)])
        for (a, b), (c, d) in zip(edges, edges[1:]):
            for tri in ((a, c, d), (a, d, b)):
                m.face(black if mat == 'black' else mat, list(tri), f.out)
