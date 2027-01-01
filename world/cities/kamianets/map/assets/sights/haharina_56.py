"""The pale blue building of the military engineering institute, Haharina street 56, OpenStreetMap way 103475141,
with the monument to the heroes of the ATO before its southern end (node 4790647221).

Photographs c12-gag-56/00 (May 2017, from the south), 01 (May 2016, from the south-east) and 02 (the monument, looking
west). Two cameras fitted to some fifty points of 00 and 01 agree within some 8 pixels; they give the eastern front:
a bay with a pair of windows between white strips with cut joints, then five axes 2.5 m apart with a balcony on the
third, cellar windows down to the path, a belt at 1.7 m, sills at 2.35 and 5.66 m, a coved cornice at 8.8 m over the
foot; then a narrow projection with a round-headed window over a low blue house. South of the blank southern wall a wing
of one window axis stands 3 m further out, 3.8 m behind the front (00, 02).
The flank (18.7 m), the projection and the same flank again with both wings make up just the mapped 46.8 m: the house
was taken for symmetrical, and 00 shows the second balcony beyond the projection.
The map has a plain oblong; its southern, western and northern sides were kept, its eastern one is the projection.
The low house (way 800122152) is mapped 3 m away from the building and 2.8 m further south; on 00 it touches the
projection. Its eastern and northern walls stand as mapped, the southern and western ones as on the photograph.
guess: the northern half, the western and northern walls (the same rhythm, plainer), the roof but for its slates, the
eastern end and the door of the low house, its second and third window.
Left out: the cable on the wall, the satellite dish, the spruce (the canopy map has the trees), notices.
Outline © OpenStreetMap contributors, ODbL.
"""
import math

from haharina_56_parts import (BELT_TONE, BLUE, FOOT, GLASS, HALF, PANE, PIPE, PIPE_PATH, PLINTH, SASH, SLATE,
                               SLATE_PINK, TOP, WHITE, Arch, Wall, balcony, bands, breaks, cellar, drain, fields,
                               ledge, lower, pilaster, plinth, sash, upper)
from haharina_56_yard import yard
from sight_kit import DOWN, UP, Sight

WAY, LOW_HOUSE = 103475141, 800122152
ZERO = 81.85
SOUTH_EAST, NORTH_EAST = (1077.63, 202.76), (1082.05, 156.21)   # corners of the way
CORNER_PIPE = ((.33, 8.36), (.33, 8.25), *PIPE_PATH[2:])      # its funnel sits under the coves of the corner
OUT, WING = .6, 3.0                                         # how far the projection and the wings stand out
# from the southern wall to the projection, to the northern end
FLANK, END = 18.7, 43.76
BACK, NOTCH = -15.2, -3.83                                  # the western wall, the fronts of the wings
MID = END - WING                                            # the northern blank wall
PAIR, AXES = (1.94, 3.47), (6.95, 9.45, 11.95, 14.45, 16.95)
STRIPS = ((0, .68), (4.95, 5.9))


class Plan:
    """Points by metres north of the southern blank wall and metres out of the eastern front."""

    def __init__(self):
        (x, z), long = SOUTH_EAST, math.dist(SOUTH_EAST, NORTH_EAST)
        self.d = (NORTH_EAST[0] - x) / long, (NORTH_EAST[1] - z) / long
        self.n = (-self.d[1], self.d[0])
        self.a = tuple(c - d * -WING - n * OUT for c, d, n in zip(SOUTH_EAST, self.d, self.n))

    def __call__(self, s, o):
        return tuple(a + d * s + n * o for a, d, n in zip(self.a, self.d, self.n))

    def wall(self, a, b):
        return Wall(self(*a), self(*b), ZERO)


def flank(m, plan, north):
    """Seven axes of the eastern front; the northern flank mirrors the southern one."""
    f = plan.wall((END - WING - FLANK, 0), (MID, 0)) if north else plan.wall((0, 0), (FLANK, 0))
    at = (lambda s: FLANK - s) if north else (lambda s: s)
    holes = []
    for c in PAIR:
        holes += [cellar(m, f, at(c), True), lower(m, f, at(c), sill=False), upper(m, f, at(c), sill=False)]
    for top in (2.35, 5.66):
        ledge(m, f, *sorted((at(1.04), at(4.38))), top)
    pier = sorted((at(PAIR[0] + HALF + .15), at(PAIR[1] - HALF - .15)))
    f.block(m, WHITE, *pier, 5.66, 7.86, -.02, .05 if m.full else .02)
    for k, c in enumerate(AXES):
        kind = '' if north else ('', '', 'plastic', 'lattice', 'lattice')[k]
        holes += [cellar(m, f, at(c)), lower(m, f, at(c), kind), upper(m, f, at(c), door=k == 2)]
    f.panel(m, BLUE, 0, FLANK, FOOT, TOP, holes, edge=WHITE)
    for a, b in STRIPS:
        pilaster(m, f, *sorted((at(a), at(b))))
    plinth(m, f, 0, FLANK, [at(c) for c in (*PAIR, *AXES)], [sorted((at(6.3), at(FLANK)))])
    bands(m, f, 0, FLANK, (-1, 1) if north else (1, -1))
    span = lambda a, b: tuple(sorted((at(a), at(b))))
    over = [span(PAIR[0] - .72, PAIR[1] + .72), *(span(c - .72, c + .72) for c in AXES)]
    breaks(m, f, over, [span(*s) for s in STRIPS])
    fields(m, f, *span(STRIPS[0][1], STRIPS[1][0]), [span(PAIR[0] - .95, PAIR[1] + .95)])
    fields(m, f, *span(STRIPS[1][1], FLANK), [span(c - .9, c + .9) for c in AXES])
    balcony(m, f, at(AXES[2]))
    drain(m, f, at(6.06), PIPE_PATH, mat=PIPE)


def projection(m, plan):
    """The narrow middle: a round-headed window of the stairs, a plain one over it; slates above the cornice."""
    a, b = FLANK, MID - FLANK
    f, c = plan.wall((a, OUT), (b, OUT)), (b - a) / 2
    sash(m, f, c, .5, 2.5, 3.65, .3)
    arch = Arch(c, ZERO + 2.5, 1.0, 1.7, arch=.5, back=GLASS if m.full else PANE, deep=.3, trim=WHITE, ring=.14)
    f.panel(m, BLUE, 0, f.length, FOOT, TOP, [arch, upper(m, f, c)], edge=WHITE)
    for s in (0, f.length - .62):
        pilaster(m, f, s, s + .62)
    plinth(m, f, 0, f.length, ())
    bands(m, f, 0, f.length, (1, 1))
    for g, ends in ((plan.wall((a, 0), (a, OUT)), (-1, 1)), (plan.wall((b, OUT), (b, 0)), (1, -1))):
        g.panel(m, BLUE, 0, OUT, FOOT, TOP)
        plinth(m, g, 0, OUT, ())
        bands(m, g, 0, OUT, ends)
        drain(m, g, .2 if ends[0] < 0 else OUT - .2, CORNER_PIPE, mat=PIPE)


def ends(m, plan):
    """Both ends: the blank wall, the wing with its one axis, the gable wall."""
    for north in (False, True):
        s, tip = (MID, END) if north else (0, -WING)
        order = (lambda p, q: (q, p)) if north else (lambda p, q: (p, q))
        blank = plan.wall(*order((s, NOTCH), (s, 0)))
        blank.panel(m, BLUE, 0, blank.length, FOOT, TOP)
        plinth(m, blank, 0, blank.length, ())
        bands(m, blank, 0, blank.length, order(-1, 1))
        drain(m, blank, .14 if north else blank.length - .14, PIPE_PATH, mat=PIPE)
        f = plan.wall(*order((tip, NOTCH), (s, NOTCH)))
        c = 1.62 if not north else WING - 1.62
        f.panel(m, BLUE, 0, WING, FOOT, TOP, [cellar(m, f, c, True), lower(m, f, c), upper(m, f, c)], edge=WHITE)
        pilaster(m, f, *((WING - .68, WING) if north else (0, .68)))
        plinth(m, f, 0, WING, [c])
        bands(m, f, 0, WING, order(1, -1))
        gable = plan.wall(*order((tip, BACK), (tip, NOTCH)))
        axes = (2.0, 6.2) if north else (5.2, 9.4)
        holes = [cellar(m, gable, q) for q in axes]
        gable.panel(m, BLUE, 0, gable.length, FOOT, TOP, holes, edge=WHITE)
        plinth(m, gable, 0, gable.length, axes)
        bands(m, gable, 0, gable.length, (1, 1))
        drain(m, gable, .3 if north else gable.length - .3, PIPE_PATH, mat=PIPE)


def rear(m, plan):
    """The western wall: single axes 2.6 m apart, a strip at both ends and two between (a guess)."""
    f, holes = plan.wall((END, BACK), (-WING, BACK)), []
    axes = [f.length / 2 + 2.6 * (k - 8) for k in range(17)]
    for c in axes:
        holes += [cellar(m, f, c), lower(m, f, c), upper(m, f, c)]
    f.panel(m, BLUE, 0, f.length, FOOT, TOP, holes, edge=WHITE)
    for s in (0, f.length - .68):
        pilaster(m, f, s, s + .68)
    plinth(m, f, 0, f.length, axes)
    bands(m, f, 0, f.length, (1, 1))


def hip(m, plan, mat, box, y, pitch, ridge=None, rim=.05):
    """Slates over (s0, o0, s1, o1) with a flat underside. `ridge`: both ends of it where it does not follow the
    hips."""
    s0, o0, s1, o1 = box
    p = lambda s, o, h=0.0: (plan(s, o)[0], ZERO + y + h, plan(s, o)[1])
    half = min(s1 - s0, o1 - o0) / 2
    along = s1 - s0 > o1 - o0
    if ridge is None:
        ridge = (s0 + half, s1 - half) if along else (o0 + half, o1 - half)
    if along:
        a, b = (p(q, (o0 + o1) / 2, half * pitch) for q in ridge)
        rows = [[(s0, o0), (s0, o1), a], [(s1, o0), (s1, o1), b], [(s0, o0), (s1, o0), b, a], [(s0, o1), (s1, o1), b,
                                                                                               a]]
    else:
        a, b = (p((s0 + s1) / 2, q, half * pitch) for q in ridge)
        rows = [[(s0, o0), (s1, o0), a], [(s0, o1), (s1, o1), b], [(s0, o0), (s0, o1), b, a], [(s1, o0), (s1, o1), b,
                                                                                               a]]
    for row in rows:
        m.face(mat, [q if len(q) == 3 else p(*q) for q in row], UP)
    ring = [(s0, o0), (s1, o0), (s1, o1), (s0, o1)]
    m.face(mat, [p(*q, -rim) for q in ring], DOWN)
    x, z = plan((s0 + s1) / 2, (o0 + o1) / 2)
    for q, r in zip(ring, ring[1:] + ring[:1]):
        side = (p(*q)[0] + p(*r)[0]) / 2 - x, 0, (p(*q)[2] + p(*r)[2]) / 2 - z
        m.face(mat, [p(*q), p(*r), p(*r, -rim), p(*q, -rim)], side)


def roofs(m, plan):
    e, y, pitch = .6, 8.87, .25
    hip(m, plan, SLATE, (-e, BACK - e, MID + e, e), y, pitch)
    wide = (NOTCH - BACK + 2 * e) / 2
    for a, b in ((-WING - e, 9.6), (MID - 9.6, END + e)):
        ridge = (a + wide, b) if a < 0 else (a, b - wide)
        hip(m, plan, SLATE, (a, BACK - e + .02, b, NOTCH + e), y - .015, pitch, ridge)
    a, b = FLANK - e, MID - FLANK + e
    hip(m, plan, SLATE_PINK, (a, -6.0, b, OUT + e), y + .03, .42, (-6.0, OUT + e - (b - a) / 2))


def low_house(m, plan):
    """The low blue house against the projection: windows to the south, a door to the street."""
    s0, s1, t, far, y = 18.9, 21.9, 23.35, 11.15, 3.02
    south, north = plan.wall((s0, OUT), (s0, far)), plan.wall((t, far), (t, 3.5))
    east, west = plan.wall((s0, far), (t, far)), plan.wall((t, 3.5), (s1, 3.5))
    link = plan.wall((s1, 3.5), (s1, OUT))
    wanted = ((south, (1.44, 4.9, 8.3)), (north, (2.2, 5.4)), (east, ()), (west, ()), (link, ()))
    for f, axes in wanted:
        holes = []
        for c in axes:
            sash(m, f, c, .48, 1.37, 2.35, .2)
            holes.append(f.hole(c - .48, c + .48, 1.37, 2.35, back=GLASS if m.full else PANE, deep=.2))
            f.block(m, BELT_TONE, c - .55, c + .55, 1.29, 1.37, -.15, .08)
        if f is east:
            holes = [f.hole(1.7, 2.75, -.42, 1.75, back=SASH, deep=.15)]
            f.block(m, PLINTH, 1.5, 2.95, -1.2, -.42, -.1, .9)
        f.panel(m, BLUE, 0, f.length, FOOT, y, holes, edge=WHITE)
        for a, b in ((0, 1.7), (2.75, f.length)) if f is east else ((0, f.length),):
            f.block(m, PLINTH, a, b, FOOT, -.05, -.05, .03)
        corner = {south: (0, 1), west: (1, -1), link: (-1, 0)}.get(f, (1, 1))
        f.moulding(m, WHITE, [(0, 2.72), (.05, 2.74), (.05, 2.9), (.14, 2.97), (.14, 3.0), (0, 3.01)], 0, f.length,
                   corner)
        f.solid(m, 0, f.length, FOOT, y)
    e = .25
    hip(m, plan, SLATE_PINK, (s0 - e, 3.5 - e, t + e, far + e), y + .05, .42)
    hip(m, plan, SLATE_PINK, (s0 - e + .01, OUT + .06, s1 + e, 6.2), y + .04, .42, (OUT + .06, 6.2))


def solids(m, plan):
    a, b = FLANK, MID - FLANK
    pts = ((-WING, NOTCH), (0, NOTCH), (0, 0), (a, 0), (a, OUT), (b, OUT), (b, 0), (MID, 0), (MID, NOTCH), (END, NOTCH),
           (END, BACK), (-WING, BACK))
    for p, q in zip(pts, pts[1:] + pts[:1]):
        f = plan.wall(p, q)
        f.solid(m, 0, f.length, FOOT, TOP)


def build(m, grade):
    plan = Plan()
    flank(m, plan, False)
    flank(m, plan, True)
    projection(m, plan)
    ends(m, plan)
    rear(m, plan)
    roofs(m, plan)
    low_house(m, plan)
    solids(m, plan)
    yard(m, plan, grade)


SIGHTS = {'haharina-56': Sight('Військово-інженерний інститут і пам’ятник героям АТО, Гагаріна, 56', WAY, build,
                               replaces=(WAY, LOW_HOUSE), reach=35)}
