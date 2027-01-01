"""'governor-fence': the stone fence of the Podilia governor's house on Hohol Street.

It is the mapped old wall (way 274565518) from (-110, 405) round the bend to the corner (-142, 452): the photographers of
governor/01 (2019) and 02 (2016) stood 2 and 7 m from it, 02 looks up the street from that corner. 02: coursed yellow-grey
rubble, about 3.1 m high, dark wooden coping, a sharp corner that turns into the yard. 01: a carved white stone doorway,
walled up with rubble, in a niche under a flat arch of split stones. guess: the place of the doorway, 4 m before the bend.
One wall 0.9 m thick on the mapped line. 'inner-town-walls' of ../ramparts goes on where the return ends, at (-139.2, 454.9):
its first path must begin there, or a low ruin stands in the same place.
"""
import math

from hospitalna_houses_parts import noise
from sight_kit import DOWN, Frame, Hole, leaves, sprout

WAY = 274565518
CORNER, BEND, END = (-142.06, 452.16), (-129.11, 426.15), (-110.07, 404.56)
YARD = (-117.75, 474.66)
WALL, ARCH, COPING = ('limestone_slab__aea58c', ('stone_plinth__b3a78c', 'stone_plinth__9a9789', 'stone_plinth__c0a878'),
                      'wood_shingle__4b433b')
CARVED, INFILL = 'stone_plinth__c9bcaa', 'stone_rubble__9b9078'
RUBBLE = ('stone_plinth__a39d8e', 'stone_plinth__8e897d', 'stone_plinth__b5a98f', 'stone_plinth__bcb7aa', 'stone_plinth__94805f')
GAP = 'plain__2b2721'
HIGH, FRONT, BACK = 3.2, .45, .45
IN = .22                                           # how far the carved frame lies behind the face of the wall
DOOR = 25.0                                        # metres from the corner


def fence(m, grade):
    turn = Frame(CORNER, YARD)
    inside = turn.at(4.0 - turn.length / 2)
    path = [inside, CORNER, BEND, END]
    marks, line = pieces(path, 3.4)
    tops = [grade(*p) + HIGH for p in marks]
    out, back = shifted(marks, -FRONT), shifted(marks, BACK)
    ends = (Frame(marks[1], marks[0]), Frame(marks[-2], marks[-1]))
    lids = [ends[0].at(ends[0].length / 2 + .06), *marks[1:-1], ends[1].at(ends[1].length / 2 + .06)]
    cap0, cap1 = shifted(lids, -FRONT - .14), shifted(lids, BACK + .12)
    for k in range(len(marks) - 1):
        low = min(grade(*p) for p in (out[k], out[k + 1], back[k], back[k + 1])) - 1.0
        door = line[k] == 1 and k == next(i for i in range(len(marks)) if line[i] == 1 and reach(marks, i + 1) > DOOR + 1)
        if door:
            niche(m, grade, Frame(out[k + 1], out[k]), low, tops[k + 1], tops[k])
        else:
            face(m, (out[k + 1], out[k]), low, tops[k + 1], tops[k])
        face(m, (back[k], back[k + 1]), low, tops[k], tops[k + 1])
        cover(m, (cap0[k], cap0[k + 1], cap1[k + 1], cap1[k]), tops[k], tops[k + 1], k)
        m.solid(marks[k], marks[k + 1], .45, low, max(tops[k], tops[k + 1]))
    for i, a, b in ((0, out[0], back[0]), (-1, back[-1], out[-1])):
        m.panel(WALL, a, b, grade(*marks[i]) - 1.2, tops[i])
    plants(m, grade, path)


def reach(marks, k):
    """Metres from the corner to a mark."""
    start = next(i for i, p in enumerate(marks) if p == CORNER)
    return sum(math.dist(p, q) for p, q in zip(marks[start:k], marks[start + 1:k + 1]))


def pieces(path, step):
    """Points along the path and, for each, the number of the side that starts there."""
    out, side = [], []
    for i, (a, b) in enumerate(zip(path, path[1:])):
        n = max(1, round(math.dist(a, b) / step))
        for k in range(n):
            out.append((a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) if k else a)
            side.append(i)
    return out + [path[-1]], side + [-1]


def shifted(marks, d):
    """The line moved to the right of its direction by d, mitred at the bends."""
    out = []
    for i, p in enumerate(marks):
        a, b = marks[max(i - 1, 0)], marks[min(i + 1, len(marks) - 1)]
        u, v = (Frame(a, p) if a != p else Frame(p, b)).n, (Frame(p, b) if b != p else Frame(a, p)).n
        k = d / (1 + u[0] * v[0] + u[1] * v[1])
        out.append((p[0] + (u[0] + v[0]) * k, p[1] + (u[1] + v[1]) * k))
    return out


def face(m, line, y0, t0, t1):
    """One side of a piece, seen from outside left to right; its crest runs from t0 to t1."""
    f = Frame(*line)
    d = f.length / 2
    m.face(WALL, [f.p(-d, y0), f.p(d, y0), f.p(d, t1), f.p(-d, t0)], f.out, [(-d, -y0), (d, -y0), (d, -t1), (-d, -t0)])


def cover(m, ring, t0, t1, seed):
    """Dark boards on the crest, a little uneven, sloping to the street."""
    a, b, c, d = ring
    up = .05 * noise(seed, 3) if m.full else 0
    high = [t0 + .06, t1 + .06, t1 + .22, t0 + .22]
    pts = [(p[0], y + up, p[1]) for p, y in zip((a, b, c, d), high)]
    low = [(p[0], y - .1, p[1]) for p, y in zip((a, b, c, d), (t0 + .06, t1 + .06, t1 + .06, t0 + .06))]
    m.face(COPING, pts, (0, 1, 0))
    m.face(COPING, low, DOWN)
    centre = [sum(p[k] for p in pts) / 4 for k in range(3)]
    for i in range(4):
        j = (i + 1) % 4
        mid = [(pts[i][k] + pts[j][k]) / 2 - centre[k] for k in range(3)]
        m.face(COPING, [low[i], low[j], pts[j], pts[i]], (mid[0], 0, mid[2]))


def niche(m, grade, f, low, t0, t1):
    """The walled-up doorway: a carved frame in a shallow niche, an arch of stones on edge."""
    y = max(grade(*f.at(s, .3)) for s in (-.7, .7)) - .05
    flat, h = min(t0, t1), f.length / 2
    hole = Hole(0, y, 1.62, 2.62, .3, back=INFILL, deep=IN + .1)
    f.wall(m, WALL, -h, h, low, flat, 0, [hole])
    if abs(t0 - t1) > .01:
        s = h if t1 > t0 else -h
        f.shape(m, WALL, [(-h, flat), (h, flat), (s, max(t0, t1))], 0)
    n = 15 if m.full else 4
    for k in range(n):                             # stones on edge over the niche
        a, b = (math.pi * (.04 + .92 * v / n) for v in (k, k + .86))
        inner = [(math.cos(v) * .84, y + 2.32 + math.sin(v) * .31) for v in (a, b)]
        tall = .42 + .1 * noise(k, 5)
        outer = [(math.cos(v) * (.84 + .12), y + 2.32 + math.sin(v) * .31 + tall * (.55 + .45 * math.sin(v))) for v in (b, a)]
        f.shape(m, ARCH[k % 3], inner + outer, .05 + .03 * noise(k, 6), .1)
    for s in (-1, 1):
        if m.full:
            quoins(m, f, s, y)
        frame(m, f, s, y)
    for d, (w, a, b) in enumerate(((.74, 1.98, 2.2), (.66, 1.9, 2.06), (.56, 1.82, 1.95))):
        f.block(m, CARVED, -w, w, y + a, y + b, -.12 - IN, (-.03, -.045, -.06)[d] - IN)
    for k in range(18 if m.full else 0):           # leaves on the lintel, beads on the jambs
        s = -.62 + .073 * k
        m.beam('stone_plinth__ded3c4', f.p(s - .02, y + 2.09, -.025 - IN), f.p(s + .03, y + 2.17, -.025 - IN), .025)
    infill(m, f, y)


def infill(m, f, y):
    """Rubble in the door (01): courses of uneven height, shifted joints, a dark gap under the lintel."""
    f.shape(m, GAP, [(-.55, y + 1.62), (.55, y + 1.62), (.55, y + 1.84), (-.55, y + 1.84)], -IN - .07)
    low, row = y + .01, 0
    while m.full and low < y + 1.68:
        high = min(low + .09 + .17 * noise(row, 1), y + 1.79)
        count = 2 + int(2.99 * noise(row, 2))
        parts = [.35 + noise(row, k, 3) for k in range(count)]
        ends = [-.53 + 1.06 * sum(parts[:k]) / sum(parts) for k in range(count + 1)]
        for k, (a, b) in enumerate(zip(ends, ends[1:])):
            wild = lambda n: .03 * noise(row, k, n)
            top = high - (.11 * noise(row, k, 9) if high > y + 1.7 else 0)
            stone = [(a + .006 + wild(4), low + wild(5) * .5), (b - .006 - wild(6), low + wild(7) * .5),
                     (b - .006 - wild(8), top - .008 - wild(10)), (a + .006 + wild(11), top - .008 - wild(12))]
            f.shape(m, RUBBLE[int(4.99 * noise(row, k, 13))], stone, -IN - .05 + .035 * noise(row, k, 14), .07)
        low, row = high, row + 1


def quoins(m, f, side, y):
    """Corner stones of the niche: long and short ones in uneven courses."""
    low, k = y + .02, 0
    while low < y + 2.2:
        high = min(low + .13 + .19 * noise(k, side + 7), y + 2.32)
        w = (.14, .3)[k % 2] + .1 * noise(k, side + 2)
        f.block(m, ARCH[int(2.99 * noise(k, side + 9))], *sorted((side * (.77 + .02 * noise(k, 4)), side * (.82 + w))), low + .01,
                high - .01, -.12, .025 + .03 * noise(k, side + 5))
        low, k = high, k + 1


def frame(m, f, side, y):
    """A jamb: flat band, bead, inner fillet, on a plain foot."""
    for a, b, o in ((.62, .74, -.03), (.54, .63, -.05)):
        f.block(m, CARVED, *sorted((side * a, side * b)), y, y + 1.99, -.12 - IN, o - IN)
    f.block(m, CARVED, *sorted((side * .52, side * .77)), y - .2, y + .34, -.12 - IN, -.015 - IN)
    for k in range(22 if m.full else 0):
        c = y + .42 + .066 * k
        f.block(m, 'stone_plinth__ded3c4', *sorted((side * .655, side * .7)), c, c + .04, -.05 - IN, -.016 - IN)


def plants(m, grade, path):
    """Weeds at the foot of the wall, more of them by the doorway (01, 02)."""
    f = Frame(path[2], path[1])
    for k in range(26):
        s, o = -f.length / 2 + 1.1 * k + .4, FRONT + .35 + .3 * noise(k, 2)
        c = f.at(s, o)
        if k % 5 == 2:
            leaves(m, c, grade(*c) - .06, .28, .38, 'plain__5d7f3a')
        elif m.full:
            sprout(m, ('plain__5f7f45', 'plain__7d8a4c')[k % 2], c, grade(*c) - .03, .28, .42, 6, k)
