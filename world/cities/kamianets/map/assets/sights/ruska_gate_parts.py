"""Parts of the Ruska Gate: vaulted ways through a wall, round towers with doors, long shingle roofs, windows."""
import copy
import math

from castle_kit import DARK, DOWN, IRON, UP, Hole, lerp
from castle_parts import polar
from town_kit import GLASS, Frame
from sky import pole

SHINGLE, WOOD, FRAME = 'wood_shingle__827e77', 'wood_raw__6b4a30', 'wood_raw__7d4f35'
STONE, ROUGH = 'stone_rubble__b5ad9a', 'stone_rubble__a39b88'
PLANKS, OAK = 'wood_planks__5f4130', 'wood_raw__9c6f42'
COPING, GILT = 'stone_plinth__bdb6a4', 'metal_painted__b08a3c'


def foot(grade, *points):
    return min(grade(*p) for p in points) - 1.2


def arch_loop(f, hole, o=0.0):
    """Jambs and curve of an opening as points of the map, from its right foot to its left one."""
    half = hole.w / 2
    return [f.p(s, y, o) for s, y in [(hole.s + half, hole.y), *hole.top(), (hole.s - half, hole.y)]]


def portcullis(m, f, way):
    """The lifted timber grate: its teeth hang over the heads of those who pass, two rails hold them."""
    crown = way.y + way.h
    for k in range(6):
        s = way.s + (k - 2.5) * 0.48
        m.beam(OAK, f.p(s, crown - 0.72, -0.45), f.p(s, crown + 0.1, -0.45), 0.13)
        for turn in (-1, 1):
            side = [(s - 0.065, crown - 0.72), (s + 0.065, crown - 0.72), (s, crown - 0.9)]
            m.face(OAK, [f.p(x, y, -0.45 + turn * 0.065 * (y > crown - 0.8)) for x, y in side], tuple(turn * v for v in f.out))
            m.face(OAK, [f.p(s + turn * 0.065, crown - 0.72, o) for o in (-0.515, -0.385)] + [f.p(s, crown - 0.9, -0.45)],
                   (turn * f.d[0], 0, turn * f.d[1]))
    for y in (crown - 0.6, crown - 0.2):
        m.beam(OAK, f.p(way.s - 1.4, y, -0.37), f.p(way.s + 1.4, y, -0.37), 0.13)


def vault(m, mat, loops):
    """Walls and vault of a way between openings, faces turned inwards."""
    if not m.full:
        return
    for one, two in zip(loops, loops[1:]):
        middle = [sum(p[k] for p in one + two) / len(one + two) for k in range(3)]
        for a, b, c, d in zip(one, one[1:], two[1:], two):
            for tri in ([a, b, c], [a, c, d]):
                m.face(mat, tri, tuple(middle[k] - sum(p[k] for p in tri) / 3 for k in range(3)))


def way_solids(m, loops, y0, y1):
    """Nobody walks through the jambs of a vaulted way."""
    for one, two in zip(loops, loops[1:]):
        for a, b, c, d in ((one[0], two[0], one[-1], two[-1]), (one[-1], two[-1], one[0], two[0])):
            out = lambda p, q: lerp((p[0], p[2]), (q[0], q[2]), -0.3 / math.dist((p[0], p[2]), (q[0], q[2])))
            m.solid(out(a, c), out(b, d), 0.3, y0, y1)


def solid_beside(m, f, holes, y0, y1, half=0.35):
    """A wall for the walker, open where the ways lead through."""
    s = -f.length / 2
    for h in sorted(holes, key=lambda h: h.s):
        if h.s - h.w / 2 - s > 0.1:
            m.solid(f.at(s, -half), f.at(h.s - h.w / 2, -half), half, y0, y1)
        s = h.s + h.w / 2
    m.solid(f.at(s, -half), f.at(f.length / 2, -half), half, y0, y1)


def drum(m, mat, c, r, y0, y1, doors, ports=None):
    """Foot of a round tower of 24 sides; a door [(azimuth, Hole)] takes a flat side of three, a port
    {azimuth: Hole} a side of its own. Returns the frames of the doors."""
    step, frames, k = 15, [], 0
    starts = {round(az + 1.5 * step) % 360: hole for az, hole in doors}
    while k < 24:
        az = 360 - k * step
        hole = starts.get(az % 360)
        wide = 3 if hole else 1
        a, b = (polar(c, r, math.radians(v)) for v in (az, az - wide * step))
        f = Frame(a, b)
        small = [h for at, h in (ports or {}).items() if not hole and az - step < at <= az]
        m.panel(mat, a, b, y0, y1, [hole] if hole else small, axis=None if hole else c, u0=math.radians(-az) * r)
        for h in small:
            stones(m, f, h, 0.4)
        if hole:
            frames.append(f)
            m.lid(mat, [polar(c, r, math.radians(az - v * step)) for v in range(4)], y1, DOWN)
        solid_beside(m, f, [hole] if hole else [], y0, y1 + 3)
        k += wide
    return frames


def pitched(m, left, ridge, right, thick=0.16, ends=True, mat=SHINGLE):
    """A roof over sections: rows of (x, y, z) of one eave, the ridge and the other eave."""
    down = lambda p: (p[0], p[1] - thick, p[2])
    for one, two in ((left, ridge), (right, ridge)):
        for a, b, c, d in zip(one, one[1:], two[1:], two):
            for tri in ([a, b, c], [a, c, d]):
                m.face(mat, tri, UP)
                if m.full:
                    m.face(WOOD, [down(p) for p in tri], DOWN)
        for a, b, c in zip(one, one[1:], two):
            m.face(WOOD, [a, b, down(b), down(a)], (a[0] - c[0], 0, a[2] - c[2]))
    for k, j in ((0, 1), (-1, -2)) if ends else ():
        out = (ridge[k][0] - ridge[j][0], 0, ridge[k][2] - ridge[j][2])
        for a, b in ((left[k], ridge[k]), (ridge[k], right[k])):
            m.face(WOOD, [a, b, down(b), down(a)], out)


def window(m, f, s, y, w, h, arch=0.12, trim=None, rows=3):
    """Opening for Frame.wall and its brown casement of two columns of panes."""
    hole = Hole(s, y, w, h, arch, back=GLASS, deep=0.38, trim=trim, sill=bool(trim))
    if m.full:
        o, half = -0.3, w / 2 - 0.05
        for x in (-half, 0, half):
            m.beam(FRAME, f.p(s + x, y, o), f.p(s + x, y + h - (arch if x else 0), o), 0.09)
        for k in range(rows + 1):
            v = y + 0.05 + (h - arch - 0.1) * k / rows
            m.beam(FRAME, f.p(s - half, v, o), f.p(s + half, v, o), 0.09 if k in (0, rows) else 0.05)
    return hole


def gable(m, mat, f, low, eave, rise, thick=0.5):
    """A wall that ends in a gable over the roof, with a stone coping and kneelers at its feet."""
    half = f.length / 2
    foot, peak = eave + 0.55, eave + rise + 0.5
    wide = half + 0.025                                  # its ends stand proud of the long walls
    f.shape(m, mat, [(-wide, low), (wide, low), (wide, foot), (0, peak), (-wide, foot)], 0.0, thick)
    for side in (-1, 1):
        m.beam(COPING, f.p(side * (half + 0.1), foot, -thick / 2), f.p(0, peak + 0.08, -thick / 2), thick + 0.2, 0.2)
        a, b = sorted((side * (half - 0.55), side * (half + 0.22)))
        f.block(m, COPING, a, b, eave + 0.05, foot + 0.32, -thick - 0.12, 0.12)


def cornice(m, mat, f, y, s0, s1):
    """A heavy moulding under the eave, 0.55 m high."""
    for low, high, out in ((0, 0.16, 0.1), (0.16, 0.36, 0.22), (0.36, 0.55, 0.36)) if m.full else ((0, 0.55, 0.3),):
        f.block(m, mat, s0, s1, y + low, y + high, -0.2, out)


def stones(m, f, hole, long, mat='stone_rubble__c0b8a5', count=0):
    """The wedge stones of an arch, uneven, a little proud of the wall."""
    if not m.full:
        return
    count = count or max(5, round(hole.w * 3.6)) | 1
    half, spring = hole.w / 2, hole.y + hole.h - hole.arch
    rise = hole.arch or 0.001
    flat = hole.arch < hole.w / 3
    for k in range(count):
        pts = []
        for t, grow in ((k + 0.06, 0.0), (k + 0.94, 0.0), (k + 0.94, 1.0), (k + 0.06, 1.0)):
            a = math.acos(2 * t / count - 1) if flat else math.pi * (1 - t / count)
            out = grow * long * (0.85 + 0.3 * ((k * 7) % 5) / 4)
            x, y = half * math.cos(a), rise * math.sin(a)
            # Low arches carry stones that lean only a little, high ones turn round the springing.
            dx, dy = (0.35 * math.cos(a), 1.0) if flat else (math.cos(a), math.sin(a))
            pts.append((hole.s + x + dx * out, spring + y + dy * out + 0.01))
        f.shape(m, mat, pts, 0.03, 0.05)


def putlogs(m, c, rows):
    """Small dark holes the scaffolding has left in a round wall: [(radius, height)]."""
    for j, (r, y) in enumerate(rows if m.full else ()):
        for k in range(9):
            a = 2 * math.pi * (k + 0.35 * j) / 9 + 0.13
            d = (-math.sin(a), math.cos(a))
            m.box(DARK, polar(c, r - 0.02, a), d, 0.08, 0.05, y + 0.1 * (k % 3), y + 0.16 + 0.1 * (k % 3), bottom=True)


def flag(m, c, y):
    """A forged swallow-tailed vane on a wooden post."""
    m.beam(WOOD, (c[0], y - 0.4, c[1]), (c[0], y + 1.0, c[1]), 0.2)
    pole(m, IRON, c, y + 0.9, (.8, .6), 1.2, .07, (0, .5, 1.1))
    at = lambda s, h: (c[0] + 0.8 * s, y + h, c[1] + 0.6 * s)
    for out in ((-0.6, 0, 0.8), (0.6, 0, -0.8)):
        for shape in (((0, 1.4), (0.75, 1.4), (0.75, 1.7)), ((0, 1.4), (0.75, 1.7), (0, 2.0)),
                      ((0, 2.0), (0.75, 1.7), (0.75, 2.0)), ((0.75, 1.4), (1.15, 1.4), (0.75, 1.7)),
                      ((0.75, 1.7), (1.15, 2.0), (0.75, 2.0))):
            m.face(IRON, [at(*p) for p in shape], out)


def awning(m, f, s, y, half, out=1.4):
    """A pent roof of shingles on timber brackets."""
    top, low = y + 0.8, y
    slab = [f.p(s - half, top, 0.02), f.p(s + half, top, 0.02), f.p(s + half, low, out), f.p(s - half, low, out)]
    m.face(SHINGLE, slab, UP)
    m.face(WOOD, [(p[0], p[1] - 0.12, p[2]) for p in slab], DOWN)
    for a, b in zip(slab[1:], slab[2:] + slab[:1]):
        side = tuple((a[k] + b[k]) / 2 - f.p(s, y, out / 2)[k] for k in range(3))
        m.face(WOOD, [a, b, (b[0], b[1] - 0.12, b[2]), (a[0], a[1] - 0.12, a[2])], (side[0], 0, side[2]))
    for x in (s - half + 0.3, s + half - 0.3) if m.full else ():
        m.beam(WOOD, f.p(x, low - 0.14, 0.0), f.p(x, low - 0.14, out - 0.1), 0.14)
        m.beam(WOOD, f.p(x, low - 1.2, 0.05), f.p(x, low - 0.2, out - 0.35), 0.12)
        m.beam(WOOD, f.p(x, low - 1.3, 0.07), f.p(x, top - 0.2, 0.07), 0.14)


def white_frame(m, mat, f, h, wide=0.24):
    """A flat plastered frame round a window; returns the window."""
    for s0, s1, y0, y1 in ((-wide, 0, 0, h.h), (h.w, h.w + wide, 0, h.h), (-wide, h.w + wide, h.h, h.h + wide),
                           (-wide, h.w + wide, -wide, 0)):
        f.block(m, mat, h.s - h.w / 2 + s0, h.s - h.w / 2 + s1, h.y + y0, h.y + y1, -0.02, 0.06)
    return h


def mitred(line, o):
    """A line of three points moved sideways, its bend kept closed."""
    (a, bend, b), one, two = line, Frame(line[0], line[1]), Frame(line[1], line[2])
    n = (one.n[0] + two.n[0], one.n[1] + two.n[1])
    k = o / (n[0] * one.n[0] + n[1] * one.n[1])
    return [one.at(-one.length / 2, o), (bend[0] + n[0] * k, bend[1] + n[1] * k), two.at(two.length / 2, o)]


def replace_s(hole, s):
    """The same opening at another place of its wall."""
    other = copy.copy(hole)
    other.s = s
    return other


def props(m, f, grade, y):
    """Four capped posts under the gallery and struts from them over the lane; the last one ends in the gate tower."""
    ground = lambda s, o: grade(*f.at(s, o)) - 0.4
    for s, end in ((3.7, -5.55), (1.6, -5.55), (-0.3, -5.6), (-3.2, -2.4)):
        f.block(m, WOOD, s - 0.2, s + 0.2, ground(s, -1.1), y - 0.3, -1.3, -0.9)
        f.block(m, FRAME, s - 0.42, s + 0.42, y - 0.28, y - 0.02, -1.45, -0.86)
        m.beam('wood_raw__8f8372', f.p(s, y - 0.45, -1.25), f.p(s, y - 0.45, end), 0.22)
        m.solid(f.at(s - 0.2, -1.1), f.at(s + 0.2, -1.1), 0.2, ground(s, -1.1), y)
        if end < -5:
            f.block(m, WOOD, s - 0.15, s + 0.15, ground(s, end), y - 0.6, end - 0.12, end + 0.12)
            f.block(m, 'wood_raw__8f8372', s - 0.3, s + 0.3, y - 0.3, y - 0.18, end - 0.3, end + 0.3)
            m.solid(f.at(s - 0.15, end), f.at(s + 0.15, end), 0.12, ground(s, end), y)
    # A low arched hole at the foot of the wall between the props.
    back, low = Frame(f.b, f.a), grade(*f.at(0.7, -1.0))
    hole = Hole(-0.65, low - 0.3, 1.3, 1.25, 0.5)
    pts = [(hole.s + 0.65, hole.y), *hole.top(), (hole.s - 0.65, hole.y)]
    back.shape(m, DARK, pts, 0.88)
    stones(m, Frame(back.at(-back.length / 2, 0.88), back.at(back.length / 2, 0.88)), hole, 0.3)


def corner_pier(m, y0=6.6, y1=13.4):
    """Closes the notch the ramparts leave at the bend under the gallery, a little behind their two leaning faces."""
    one, two = (0.907, 0.42), (-0.585, -0.81)            # along the wall to the gate and to the gate tower
    low, high = (-348.86, 479.62), (-348.6, 479.3)
    to = lambda p, d: (p[0] + d[0] * 0.6, p[1] + d[1] * 0.6)
    m.panel(ROUGH, to(low, two), low, y0, y1, a1=to(high, two), b1=high)
    m.panel(ROUGH, low, to(low, one), y0, y1, a1=high, b1=to(high, one))
    m.lid(ROUGH, [to(high, two), high, to(high, one), (-348.1, 478.7)], y1)
