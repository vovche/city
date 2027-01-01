"""Fences of the private yards along Pavla Skoropadskoho Street: sheet or boards between brick posts, a wicket that stands
open before every house, closed gates for a car; low railings before number 52.

guess: all of it but the line before number 52 (OpenStreetMap way 274363189). The manner is that of the neighbours on
photographs: wine-red sheet between pale brick posts at Suvorova 69, grey sheet beside school 22.
"""
import math

from sight_kit import Frame, Sight, outline, ways
from skoro_houses import AXIS, HOUSES, Plan, bays_of

PALE, RED_POST, CAP = 'brick_old__cdbb9a', 'brick_red__8d5140', 'stone_plinth__a9a59a'
LOOKS = (('metal_painted__6e2a2c', PALE, 1.75), ('wood_planks__7c5a3c', RED_POST, 1.45), ('metal_painted__3f5a48', PALE, 1.7),
         ('metal_painted__8b9092', CAP, 1.8), ('wood_planks__4f6b5a', CAP, 1.3), ('metal_painted__5b4a3e', RED_POST, 1.7))
IRON = 'metal_painted__2f3437'
STEP, WICKET, GATE = 2.4, 1.3, 3.0
YARD = 24.0                      # one owner, one look of the fence
# side (+1 east, -1 west), from, to (metres down the street from the start of AXIS), distance from its middle, way whose
# ground the row keeps
ROWS = {
    'skoro-fence-25': (1, 424, 478, 15.4, 800120033),
    'skoro-fence-west': (-1, 526, 592, 9.6, 800120077),
    'skoro-fence-middle': (1, 636, 708, 8.6, 800119958),
    'skoro-fence-corner': (-1, 700, 744, 8.6, 800121945),
    'skoro-fence-45': (1, 776, 850, 8.4, 800122890),
    'skoro-fence-46': (-1, 768, 846, 8.6, 513932028),
    'skoro-fence-lower': (1, 866, 958, 8.6, 513932043),
    'skoro-fence-63': (1, 982, 1046, 8.4, 800119805),
}
RAILING = 274363189


def street(side, off, axis=AXIS):
    """The middle of the street moved to one side, as a list of (metres, point)."""
    out, s = [], 0.0
    for a, b in zip(axis, axis[1:]):
        n = math.dist(a, b)
        d = ((b[0] - a[0]) / n, (b[1] - a[1]) / n)
        for t, p in ((s, a), (s + n, b)):
            out.append((t, (p[0] + d[1] * off * side, p[1] - d[0] * off * side)))
        s += n
    return out


def cut(side, start, end, off, axis=AXIS, road=5.6):
    """The line of a row, less houses, crossings, paths and bus stops: straight pieces as pairs of points."""
    from shapely.geometry import LineString, Point, Polygon
    from shapely.ops import substring, unary_union
    marks = street(side, off, axis)
    line = [p for s, p in marks if start < s < end]
    at = lambda t: next((tuple(a[k] + (b[k] - a[k]) * (t - s0) / (s1 - s0) for k in (0, 1))
                         for (s0, a), (s1, b) in zip(marks, marks[1:]) if s1 > s0 and s0 <= t <= s1))
    whole = LineString([at(start), *line, at(end)])
    block = []
    for i, w in ways().items():
        tags = w.get('tags') or {}
        ring = outline(i)
        if min(math.dist(p, whole.coords[0]) for p in ring) > 260:
            continue
        if 'building' in tags and len(ring) > 3:
            block.append(Polygon(ring).buffer(.12))
        elif 'highway' in tags and len(ring) > 1:
            block.append(LineString(ring).buffer(1.4 if tags['highway'] in ('footway', 'path', 'steps') else road))
    free = whole.difference(unary_union(block))
    out = []
    for part in getattr(free, 'geoms', [free]):
        for a, b in zip(part.coords, part.coords[1:]):
            yards = max(1, round(math.dist(a, b) / YARD))
            cuts = [tuple(a[k] + (b[k] - a[k]) * i / yards for k in (0, 1)) for i in range(yards + 1)]
            if math.dist(a, b) > 2.2:
                out += zip(cuts, cuts[1:])
    return out


def openings(f, table=HOUSES, axis=AXIS):
    """Middles of the wickets on a piece: before the door of every house that stands behind it."""
    out = []
    for way in table:
        ring = outline(way)
        c = tuple(sum(p[k] for p in ring) / len(ring) for k in (0, 1))
        behind = -((c[0] - f.a[0]) * f.out[0] + (c[1] - f.a[1]) * f.out[2])
        if not 0 < behind < 22:
            continue
        plan = Plan(way, table[way], axis)
        a, b, length, _, _ = plan.sides[plan.door]
        count, place = bays_of(table[way], length, (a, b) in plan.street)
        door = Frame(a, b).at(place(table[way].get('door_bay', count // 2)), 1)
        s = (door[0] - f.a[0]) * f.d[0] + (door[1] - f.a[1]) * f.d[1] - f.length / 2
        out.append(s)
    lim = f.length / 2 - WICKET / 2 - .5
    kept = []
    for s in sorted(out):
        if abs(s) > f.length / 2 + .5:                              # the next yard has it
            continue
        s = max(-lim, min(lim, s))
        if lim > 0 and all(abs(s - t) > 5 for t in kept):
            kept.append(s)
    return kept or ([0.0] if f.length > 9 else [])


def post(m, f, s, grade, mat, high):
    c = f.at(s)
    y = grade(*c)
    m.box(mat, c, f.d, .17, .17, y - .4, y + high)
    m.box(CAP, c, f.d, .22, .22, y + high, y + high + .08, bottom=True)


def panel(m, f, s0, s1, grade, mat, high, clear=.06):
    """One field of sheet or boards that follows the ground, with rails behind and upright seams."""
    y0, y1 = grade(*f.at(s0)), grade(*f.at(s1))
    for way in (1, -1):
        o = .02 * way
        m.face(mat, [f.p(s0, y0 + clear, o), f.p(s1, y1 + clear, o), f.p(s1, y1 + high, o), f.p(s0, y0 + high, o)],
               (f.out[0] * way, 0, f.out[2] * way))
    m.face(mat, [f.p(s0, y0 + high, -.02), f.p(s1, y1 + high, -.02), f.p(s1, y1 + high, .02), f.p(s0, y0 + high, .02)], (0, 1, 0))
    if not m.full:
        return
    count = max(2, round((s1 - s0) / .3))
    for k in range(1, count):
        s, y = s0 + (s1 - s0) * k / count, y0 + (y1 - y0) * k / count
        m.face(mat, [f.p(s - .05, y + clear, .045), f.p(s + .05, y + clear, .045), f.p(s + .05, y + high, .045),
                     f.p(s - .05, y + high, .045)], f.out)
        for u in (-1, 1):
            m.face(mat, [f.p(s + u * .05, y + clear, .045), f.p(s + u * .08, y + clear, .02), f.p(s + u * .08, y + high, .02),
                         f.p(s + u * .05, y + high, .045)], (f.d[0] * u + f.out[0], 0, f.d[1] * u + f.out[2]))
    for h in (.4, high - .3):
        m.beam(IRON, f.p(s0, y0 + h, -.05), f.p(s1, y1 + h, -.05), .05)


def leaf(m, f, s, grade, mat, high):
    """The open wicket: its leaf is swung into the yard."""
    hinge, end = f.at(s, -.05), f.at(s, -WICKET + .1)
    panel(m, Frame(hinge, end), -(WICKET - .15) / 2, (WICKET - .15) / 2, grade, mat, high - .1)


def fence(m, a, b, grade, look, table=HOUSES, axis=AXIS, looks=LOOKS):
    f = Frame(a, b)
    mat, brick, high = looks[look % len(looks)]
    e, gaps = f.length / 2 - .23, []                                # two owners, two posts side by side
    for s in openings(f, table, axis):
        gaps.append((s - WICKET / 2, s + WICKET / 2, 'open'))
        for t in (s + WICKET / 2, s - WICKET / 2 - GATE):           # the car gate beside the wicket, where there is room
            if -e + .3 < t and t + GATE < e - .3 and all(t + GATE < g[0] or t > g[1] - .01 for g in gaps):
                gaps.append((t, t + GATE, 'gate'))
                break
    gaps.sort()
    marks, solid = [-e], -e
    for g0, g1, kind in [*gaps, (e, e, 'end')]:
        run = g0 - solid
        count = max(1, round(run / STEP))
        for k in range(count):
            if run > .3:
                panel(m, f, solid + run * k / count, solid + run * (k + 1) / count, grade, mat, high)
                marks.append(solid + run * (k + 1) / count)
        if run > .3:
            wall(m, f, solid, g0, grade, high)
        if kind == 'gate':
            panel(m, f, g0, g1, grade, mat, high + .1, .1)
            wall(m, f, g0, g1, grade, high)
        elif kind == 'open':
            leaf(m, f, g1 - .1, grade, mat, high)
        marks += [g0, g1]
        solid = g1
    placed = []
    for s in sorted(marks):
        if all(abs(s - t) > .4 for t in placed):
            placed.append(s)
            post(m, f, s, grade, brick, high + .12)


def wall(m, f, s0, s1, grade, high):
    ys = [grade(*f.at(s)) for s in (s0, (s0 + s1) / 2, s1)]
    m.solid(f.at(s0), f.at(s1), .26, min(ys) - .3, max(ys) + high)


def row(side, start, end, off, table=HOUSES, axis=AXIS, looks=LOOKS, road=5.6):
    def build(m, grade):
        for k, (a, b) in enumerate(cut(side, start, end, off, axis, road)):
            if side < 0:                                            # Frame looks out to the right of its way
                a, b = b, a
            fence(m, a, b, grade, k + round(start) // 7, table, axis, looks)
    return build


def railing(m, grade):
    """A low iron railing before number 52 with open gates on both paths."""
    from shapely.geometry import LineString
    from shapely.ops import unary_union
    line = LineString(outline(RAILING)[3:])
    roads = unary_union([LineString(outline(i)).buffer(2.0) for i, w in ways().items()
                         if (w.get('tags') or {}).get('highway') and len(outline(i)) > 1
                         and line.distance(LineString(outline(i))) < 1 and w['tags'].get('footway') != 'sidewalk'
                         or i == 274363433])
    free = line.difference(roads)
    for part in getattr(free, 'geoms', [free]):
        for a, b in zip(part.coords, part.coords[1:]):
            if math.dist(a, b) < 1:
                continue
            f = Frame(b, a)
            count = max(1, round(f.length / 2.4))
            wall(m, f, -f.length / 2, f.length / 2, grade, 1.0)
            for k in range(count + 1):
                s = -f.length / 2 + f.length * k / count
                post(m, f, s, grade, CAP, .95)
                if k < count:
                    bars(m, f, s, s + f.length / count, grade)


def bars(m, f, s0, s1, grade):
    y0, y1 = grade(*f.at(s0)), grade(*f.at(s1))
    for h in (.2, .85):
        m.beam(IRON, f.p(s0, y0 + h, 0), f.p(s1, y1 + h, 0), .05)
    for k in range(1, 14) if m.full else ():
        s, y = s0 + (s1 - s0) * k / 14, y0 + (y1 - y0) * k / 14
        m.beam(IRON, f.p(s, y + .2, 0), f.p(s, y + .92, 0), .022)


SIGHTS = {aid: Sight('Yards of Skoropadskoho Street', way, row(side, s0, s1, off), reach=95.0)
          for aid, (side, s0, s1, off, way) in ROWS.items()}
SIGHTS['skoro-railing-52'] = Sight('Railing before number 52', RAILING, railing, reach=20.0)
