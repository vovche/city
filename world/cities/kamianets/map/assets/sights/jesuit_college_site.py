"""The place round the Jesuit college: the terrace over the canyon, the pole at the gable, the garden."""
from jesuit_college_parts import IRON, WHITE, Run
from sight_kit import Frame, bush, leaves, sprout

LAWN = 50.0                                       # the grass at the foot of the canyon side
GRASS, RUBBLE, COPING = 'green_lawn', 'stone_rubble__9b9484', 'stone_plinth__a29b8b'
RAMP = 6.0, 3.0                                   # metres from the canyon corner where the grass leaves the yard


def rim(p):
    """The outer edge of the terrace from the gable round the canyon corner to the south end. It narrows to the south:
    Kuznechna street passes 5 m from that corner and its ground is 5 m lower."""
    gable, wing = Frame(p['nw'], p['ne']), Run([p['nw'], p['wb'], p['w2'], p['sw']], 0)
    side = lambda t: gable.at(t - gable.length / 2, -4.5)
    return [side(RAMP[0]), side(RAMP[1]), side(-5.1), wing.at(16, 5), wing.at(31, 5), wing.at(51, 5), wing.at(60, 3.7),
            wing.at(wing.length - .01, 1.35)]


def terrace(m, grade, p):
    """A flat strip of grass on a rubble wall, where the map's ground falls to the street (gymnasium/12)."""
    outer = rim(p)
    gable, wing = Frame(p['nw'], p['ne']), Run([p['nw'], p['wb'], p['w2'], p['sw']], 0)
    foot = lambda t: gable.at(t - gable.length / 2, .1)
    ends = foot(RAMP[0]), outer[0]
    m.face(GRASS, [(x, grade(x, z) + .03, z) for x, z in ends] + [(x, LAWN, z) for x, z in (outer[1], foot(RAMP[1]))], (0, 1, 0))
    m.lid(GRASS, outer[1:] + [wing.at(wing.length - .01, -.1), wing.at(52.3, -.1), wing.at(31.76, -.1), wing.at(.1, -.1),
                              foot(RAMP[1])], LAWN)
    points = outer[1:] + [wing.at(wing.length - .01, -.1)]
    for a, b in zip(points, points[1:]):
        f = Frame(a, b)
        count = max(1, round(f.length / 4))
        for k in range(count):
            s0, s1 = (-f.length / 2 + f.length * q / count for q in (k, k + 1))
            low = min(grade(*f.at(s, o)) for s in (s0, (s0 + s1) / 2, s1) for o in (0, .4, -.4)) - 1
            m.panel(RUBBLE, f.at(s0), f.at(s1), min(low, LAWN - 1), LAWN)
            m.solid(f.at(s0, -.2), f.at(s1, -.2), .2, min(low, LAWN - 1), LAWN)
        f.block(m, COPING, -f.length / 2 - .06, f.length / 2 + .06, LAWN - .12, LAWN + .07, -.35, .06)
    (x0, z0), (x1, z1) = gable.at(RAMP[0] - gable.length / 2, -2.2), gable.at(RAMP[1] - gable.length / 2, -2.2)
    m.deck(2.2, (x0, z0, grade(x0, z0) + .03), (x1, z1, LAWN), (*gable.at(-4.9 - gable.length / 2, -2.2), LAWN))
    m.deck(2.45, *((*wing.at(s, 2.5), LAWN) for s in (-4, 31.7, 51)))
    m.deck(1.85, *((*wing.at(s, 1.85), LAWN) for s in (50, 60)))
    m.deck(.7, *((*wing.at(s, .7), LAWN) for s in (59, 72)))


def pole(m, grade, run):
    """The concrete pole with its strut in front of the gable, both white at the foot (jesuit/00)."""
    (x, z), (sx, sz), mat = run.at(1.95, 3.2), run.at(2.9, 3.3), 'stone_plinth__8f8b80'
    y, foot = grade(x, z), grade(sx, sz)
    m.beam(mat, (x, y - .5, z), (x, y + 10.9, z), .2)
    tip = (x + .14 * run.frame(2)[0].d[0], y + 10.2, z + .14 * run.frame(2)[0].d[1])
    m.beam(mat, (sx, foot - .4, sz), tip, .18)
    if m.full:
        m.beam(WHITE, (x, y - .3, z), (x, y + 1.3, z), .225)
        at = lambda h: tuple(a + (b - a) * (h + .4) / (tip[1] - foot + .4) for a, b in zip((sx, foot - .4, sz), tip))
        m.beam(WHITE, at(-.3), at(1.3), .205)
        m.beam(IRON, *(run.p(s, y + 10.6, 3.2) for s in (1.45, 2.45)), .07)
    m.solid((x - .12, z), (x + .12, z), .12, y - .5, y + 10)


def garden(m, grade, p):
    """What grows at the walls: the flower bed and the vines in the inner corner, bushes on both sides."""
    yard, west = Run([p['s1'], p['eb'], p['ne']], 0), Run([p['nw'], p['wb'], p['w2'], p['sw']], 0)
    wing = Run([p['s2'], p['s1']], 0)
    for s, o, high in ((18.6, 1.5, 1.6), (38.5, 1.8, 2.4), (39.8, 2.3, 1.7)):
        bush(m, yard.at(s, o), high)
    bush(m, wing.at(1.0, 2.4), 3.8)
    for s, o, high in ((4.5, 3.0, 3.6), (7.4, 2.6, 2.8), (11, 2.4, 2.6), (18.4, 2.6, 2.4), (24.6, 2.4, 2.6), (30.5, 2.7, 2.0),
                       (36.0, 3.2, 3.0), (43.0, 2.8, 2.6), (49.6, 2.8, 2.2), (60.2, 2.2, 2.4)):
        c = west.at(s, o)                                     # planted on the slope under the terrace: so much taller
        if high + LAWN - grade(*c) < 4.6:
            bush(m, c, min(4, high + LAWN - grade(*c)))
    for s, o, high in ((41.7, 1.5, 1.7), (49.6, 1.4, 1.5), (60.3, 1.6, 1.4)):
        leaves(m, west.at(s, o), LAWN - .08, .85, high)
    for k in range(9):
        c = yard.at(3.3 + k * .62 + (3.2 if k > 5 else 0), .75 + .35 * (k % 2))
        leaves(m, c, grade(*c) - .08, .5, .5 + .1 * (k % 3), 'plain__587a3a')
    for k in range(16 if m.full else 0):
        c = wing.at(.7 + 1.1 * (k % 4), 1.1 + .75 * (k // 4))
        sprout(m, ('plain__5f7f45', 'plain__6d8a4c')[k % 2], c, grade(*c) - .03, .34, .62 - .05 * (k % 3), 6, k)
    posts = [yard.at(4.5 + 2.7 * k, 3.4) for k in range(4)]
    for x, z in posts if m.full else ():
        y = grade(x, z)
        m.beam('wood_raw__8f887c', (x, y - .3, z), (x, y + 1.7, z), .08)
    for (x0, z0), (x1, z1) in zip(posts, posts[1:]) if m.full else ():
        m.beam(IRON, (x0, grade(x0, z0) + 1.6, z0), (x1, grade(x1, z1) + 1.6, z1), .015)
    for k, (x, z) in enumerate(posts[:3]):
        for n in range(4 if m.full else 0):
            sprout(m, 'plain__6f8f42', (x, z), grade(x, z) + .15 + .38 * n, .42, .3, 5, k + n)
