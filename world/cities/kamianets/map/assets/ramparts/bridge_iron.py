"""The iron and the parapets of the Castle bridge, from photographs of 2006-2020 (listed in notes.md): a light grey
railing of thin upright bars, a road barrier of folded steel on the curb, low rubble walls at both ends.

`site.json` tells the generator to pave the deck with setts and to leave the iron to this model ("iron": "model");
the colliders and the lanterns, which shine at night, stay with the generator. The deck is kept in bridge_deck.json,
renewed by `python build.py --ground drive.json`.
"""
import json
import math
from pathlib import Path

from castle_kit import SLAB, STONE
from rampart_kit import chance, outward, ruin
from town_walls import BRIDGE_EAST

DECK = Path(__file__).resolve().parent / 'bridge_deck.json'
STEEL = 'metal_painted__a4aaa9'
RAIL, CURB, PAVEMENT = 4.52, 3.35, 0.2        # from the middle of the deck: the railing, the barrier; rise of the pavement
NORTH, SOUTH = -1, 1
# Where the iron begins and ends, x. Beyond it stand walls. The north stair (way 672669671) comes up at -518.
IRON_WEST, IRON_EAST = -672.0, -556.0
HIGH = 1.1
FOLDS = ((0, .43), (.07, .48), (.07, .54), (.015, .595), (.07, .65), (.07, .71), (0, .76))


def save(drive):
    """The middle of the deck [x, z, y] out of drive.json: the widest row that starts at the castle."""
    rows = [r for r in json.loads(Path(drive).read_text(encoding='utf-8'))['bridges']
            if math.dist(r[1:3], (-702.8, 346.0)) < 1.5]
    row = max(rows, key=lambda r: r[0])
    points = [[round(v, 2) for v in row[k:k + 3]] for k in range(1, len(row) - 2, 3)]
    DECK.write_text(json.dumps(points, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')


class Line:
    """The deck by distance from the castle."""

    def __init__(self):
        self.points = json.loads(DECK.read_text(encoding='utf-8'))
        self.far = [0.0]
        for a, b in zip(self.points, self.points[1:]):
            self.far.append(self.far[-1] + math.dist(a[:2], b[:2]))

    def station(self, x):
        for k, (a, b) in enumerate(zip(self.points, self.points[1:])):
            if a[0] <= x <= b[0]:
                return self.far[k] + (self.far[k + 1] - self.far[k]) * (x - a[0]) / (b[0] - a[0])
        return 0.0 if x < self.points[0][0] else self.far[-1]

    def __call__(self, s, off, up=0.0):
        """A point `off` to the south of the middle and `up` over the carriageway."""
        k = max(0, min(len(self.far) - 2, next((i for i, v in enumerate(self.far) if v > s), len(self.far)) - 1))
        a, b = self.points[k], self.points[k + 1]
        t = (s - self.far[k]) / (self.far[k + 1] - self.far[k])
        dx, dz = ((b[i] - a[i]) / (self.far[k + 1] - self.far[k]) for i in (0, 1))
        return (a[0] + (b[0] - a[0]) * t - dz * off, a[2] + (b[2] - a[2]) * t + up, a[1] + (b[1] - a[1]) * t + dx * off)


def stations(s0, s1, step):
    n = max(1, round((s1 - s0) / step))
    return [s0 + (s1 - s0) * k / n for k in range(n + 1)]


def bar(m, foot, top, half):
    """An upright without its ends."""
    ring = [(-half, -half), (half, -half), (half, half), (-half, half)]
    for (u0, v0), (u1, v1) in zip(ring, ring[1:] + ring[:1]):
        m.face(STEEL, [(foot[0] + u0, foot[1], foot[2] + v0), (foot[0] + u1, foot[1], foot[2] + v1),
                       (top[0] + u1, top[1], top[2] + v1), (top[0] + u0, top[1], top[2] + v0)], (u0 + u1, 0.0, v0 + v1))


def railing(m, line, side, s0, s1):
    off = side * RAIL
    posts = stations(s0, s1, 2.4 if m.full else 7.2)
    for a, b in zip(posts, posts[1:]):
        for up, thick in ((HIGH, .07), (HIGH - .16, .04), (.14, .04)) if m.full else ((HIGH, .1), (.14, .06)):
            m.beam(STEEL, line(a, off, PAVEMENT + up), line(b, off, PAVEMENT + up), thick)
        if m.full:
            for s in stations(a, b, .135)[1:-1]:
                bar(m, line(s, off, PAVEMENT + .14), line(s, off, PAVEMENT + HIGH - .16), .011)
    for s in posts:
        bar(m, line(s, off, PAVEMENT - .05), line(s, off, PAVEMENT + HIGH), .04)


def barrier(m, line, side, s0, s1):
    """Folded steel on short posts, its waves to the carriageway."""
    posts = stations(s0, s1, 2.0 if m.full else 8.0)
    folds = FOLDS if m.full else (FOLDS[0], FOLDS[-1])
    for a, b in zip(posts, posts[1:]):
        for (d0, h0), (d1, h1) in zip(folds, folds[1:]):
            quad = [line(a, side * (CURB - d0), h0), line(b, side * (CURB - d0), h0),
                    line(b, side * (CURB - d1), h1), line(a, side * (CURB - d1), h1)]
            p, q = line(a, 0), line(a, side)
            out = (p[0] - q[0], 0.0, p[2] - q[2])
            m.face(STEEL, quad, out)
            m.face(STEEL, quad, tuple(-k for k in out))
    if m.full:
        for s in posts:
            bar(m, line(s, side * (CURB + .08), .1), line(s, side * (CURB + .08), .72), .055)


def parapet(m, line, side, s0, s1, high=.95, thick=.55):
    """A low rubble wall on the edge of the deck, its top worn."""
    marks = stations(s0, s1, 2.2)
    tops = [PAVEMENT + high + .16 * (chance(side, round(s)) - .5) for s in marks]
    near, away = side * (RAIL - .12), side * (RAIL - .12 + thick)
    for a, b, ha, hb in zip(marks, marks[1:], tops, tops[1:]):
        p, q = line(a, 0), line(a, side)
        out = (q[0] - p[0], 0.0, q[2] - p[2])
        for off, way in ((near, tuple(-k for k in out)), (away, out)):
            m.face(STONE, [line(a, off, -.7), line(b, off, -.7), line(b, off, hb), line(a, off, ha)], way)
        m.face(STONE, [line(a, near, ha), line(b, near, hb), line(b, away, hb), line(a, away, ha)], (0.0, 1.0, 0.0))
    for s, h, back in ((s0, tops[0], -1), (s1, tops[-1], 1)):
        p, q = line(s, 0), line(min(s + .5, s1) if s < s1 else s - .5, 0)
        turn = (1 if s < s1 else -1) * back
        m.face(STONE, [line(s, near, -.7), line(s, away, -.7), line(s, away, h), line(s, near, h)],
               ((q[0] - p[0]) * turn, 0.0, (q[2] - p[2]) * turn))


def fill(m, line, edge, s0, s1):
    """Flags between the deck and the round work of the east end."""
    ring = [line(s, RAIL + .05) for s in stations(s0, s1, 6.0)]
    m.lid(SLAB, [(p[0], p[2]) for p in ring] + list(edge)[::-1], line((s0 + s1) / 2, 0)[1] + .02)


def ironwork(m, ground):
    line = Line()
    west, east, end = line.station(IRON_WEST), line.station(IRON_EAST), line.far[-1]
    for side in (NORTH, SOUTH):
        railing(m, line, side, west, east)
        barrier(m, line, side, west, east)
    parapet(m, line, NORTH, 0.0, west)
    parapet(m, line, NORTH, east, line.station(-519.3))
    parapet(m, line, NORTH, line.station(-514.2), end)          # east of the stair
    parapet(m, line, SOUTH, east, end)
    fill(m, line, BRIDGE_EAST, east, end)
    # The tall wall with small ports that hides the bridge from the castle road.
    path = [(p[0], p[2]) for p in (line(s, RAIL + .9) for s in stations(0.0, west - 1.0, 9.0))]
    ruin(m, outward(path, (-690.0, 340.0)), 1.1, [line(0, 0)[1] + 3.1] * len(path), ground, STONE, level=True)
