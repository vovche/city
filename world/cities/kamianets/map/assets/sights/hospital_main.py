"""The old main building of the hospital on Ohiienka street 20a (OpenStreetMap way 349493231).

The only photograph, a-ohi-20a/00 (May 2015), shows between trees a front of three storeys in deep shade, the sun
behind it. A camera fitted to 29 of its points gives three axes 2.906 m apart when the projection is as wide as the
mapped end of the north-eastern wing, 9.62 m; then every storey is 4.5 m high, cornice 14.7 m and pediment 18.2 m over
the ground, and the photographer stood 18.5 m away. The photograph: four giant flat pilasters with Ionic capitals and
fluted necks through the upper two storeys, a ledge with fallen plaster, a ground storey cut into blocks, tall brown
windows 1.26 x 2.5 m, three fascias, a frieze, brackets, a pediment with a big grey patch. To the left the same
storeys go on about 1 m farther back with wide windows below, seen for 7 m; to the right there is only sky: the
projection is the right end of its front.
guess: that this front is the eastern one, to the street: the light rules out the southern front; 17.2 m fit the
projection with two axes beside it, and 18.5 m reach to the fence. The front of the northern wing, 15.8 m long, is the
other candidate, which the photograph cannot rule out. guess: all other sides, which repeat storeys, colours and
cornice plainly; both doors; the hipped slate roofs; chimneys. Left out: wires, the trees before the front.
Outline © OpenStreetMap contributors, ODbL.
"""
import math

from hospital_main_front import pediment_front
from hospital_main_parts import EAVE, EDGE, FOOT, PITCH, SLATE, cornice, gable_roof, ground, lesene, pipe, upper
from lesi_38_parts import Wall
from shapely.geometry import Polygon
from sight_kit import Sight, bush, keep_clear, old_roofs, shade, walls

WAY = 349493231
ZERO = 94.3                                                 # the eye of the photographer
WING, BACK = 9.62, 1.0                                      # width of the projection, the wall beside it stands back
SLOPE, OVER = .42, .5


class Plan:
    """The mapped ring with the step in its eastern front."""

    def __init__(self):
        ring = walls(WAY)
        near = lambda x, z: min(range(len(ring)), key=lambda k: math.dist(ring[k], (x, z)))
        k = near(863.7, -976.32)
        ring = ring[k:] + ring[:k]
        self.east = Wall(ring[0], ring[1], ZERO)
        self.cut = self.east.length - WING
        south, step = self.east.at(0, -BACK), self.east.at(self.cut, -BACK)
        self.ring = [south, step, self.east.at(self.cut), *ring[1:]]
        depth = self.east.length - math.dist(ring[2], ring[3])
        self.body = [south, self.east.at(depth, -BACK), *ring[4:]]   # without the eastern wing under the pediment

    def sides(self):
        """Every wall with the turns at its two ends: 1 round a corner, -1 into one."""
        r, n = self.ring, len(self.ring)
        turn = []
        for i in range(n):
            a, b, c = r[i - 1], r[i], r[(i + 1) % n]
            turn.append(1 if (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < 0 else -1)
        return [(Wall(r[i], r[(i + 1) % n], ZERO), (turn[i], turn[(i + 1) % n])) for i in range(n)]


def rhythm(length):
    """Axes about 3 m apart, half a step from both ends."""
    n = max(1, round(length / 3.05)) if length > 2.6 else 0
    return [length * (k + .5) / n for k in range(n)]


def plain_side(m, f, mitre, grade, crown=None):
    """The storeys without pilasters; a door in the middle of the long front and of the northern wing."""
    axes = rhythm(f.length)
    doors = []
    if f.length > 50 or 15 < f.length < 16.5:
        s = axes[len(axes) // 2]
        doors = [(s, grade(*f.at(s, .7)) - ZERO + .13)]
    ground(m, f, mitre, [s for s in axes if not doors or s != doors[0][0]], grade, doors=doors)
    upper(m, f, axes)
    cornice(m, f, mitre, crown=crown)


def beside(m, f, mitre, grade):
    """The wall south of the projection: two axes, wide windows below, mint strips between the axes."""
    c = f.length + WING / 2
    ground(m, f, mitre, [c - 9.35, c - 6.3], grade, half=1.1)
    upper(m, f, [c - 2 * PITCH - 3.69, c - PITCH - 3.69])
    for s in (c - 11.35, c - 8.42, c - 5.5):
        lesene(m, f, s, .44)
    cornice(m, f, mitre, .74)
    pipe(m, f, f.length - .22, grade(*f.at(f.length - .3, .4)) - ZERO)


def roofs(m, plan):
    """Hipped slate over the body and its western and northern wings; tin behind the pediment."""
    profile = [(0, OVER * SLOPE), (30, (30 + OVER) * SLOPE)]
    for ring in old_roofs.wings(Polygon(plan.body)):
        roof = old_roofs.Roof(ring, profile, OVER)
        for _, face in roof.faces():
            m.face(SLATE, [(x, ZERO + EAVE + .03 + y, z) for x, y, z in face], (0, 1, 0))
        line = roof.outline()
        for a, b in zip(line, line[1:] + line[:1]):
            m.panel(EDGE, a, b, ZERO + EAVE - .02, ZERO + EAVE + .035)
        m.lid(EDGE, line, ZERO + EAVE - .02, (0, -1, 0))
    gable_roof(m, plan.east, plan.cut + WING / 2, 9.62)


def chimneys(m, plan):
    """Brick stacks near the ridges."""
    south = Wall(plan.ring[-1], plan.ring[0], ZERO)
    for s, o in ((9, -7.2), (24, -4.0), (41, -6.4)):
        c = south.at(s, o)
        m.box('brick_old__8a5f4c', c, south.f.d, .55, .35, ZERO + EAVE + 1, ZERO + EAVE + 3.4)
        if m.full:
            m.box(shade('brick_old__8a5f4c', .85), c, south.f.d, .61, .41, ZERO + EAVE + 3.4, ZERO + EAVE + 3.52,
                  bottom=True)


def yard(m, grade, plan):
    """Open ground before the pediment, lilacs at its sides."""
    f = plan.east
    keep_clear(m, grade, [f.at(s, o) for s, o in ((-1, .2), (f.length + 1, .2), (f.length + 1, 14), (-1, 14))])
    for s, o, h in ((16.9, 5.4, 2.4), (18.4, 6.2, 2.7), (3.2, 5.0, 2.2), (1.2, 6.5, 2.6)):
        bush(m, f.at(s, o), h)


def build(m, grade):
    plan = Plan()
    for i, (f, mitre) in enumerate(plan.sides()):
        if i == 0:
            beside(m, f, (1, -1), grade)
        elif i == 2:
            c = f.length / 2
            ground(m, f, mitre, [c - PITCH, c, c + PITCH], grade, rich=True)
            pediment_front(m, f, 0, grade)
        else:
            # The corona stops behind the thicker one of the pediment.
            plain_side(m, f, mitre, grade, {1: (mitre[0], 0), 3: (0, mitre[1])}.get(i))
        f.solid(m, 0, f.length, FOOT, 12)
    roofs(m, plan)
    chimneys(m, plan)
    yard(m, grade, plan)


SIGHTS = {'hospital-main': Sight('Старий корпус лікарні на вулиці Огієнка, 20а', WAY, build, replaces=(WAY,), reach=40)}
