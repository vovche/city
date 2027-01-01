"""The yard of school 11 (gymnasium 4), Zlahody 27-B, after the photographs on the school's own site:
paving of two kinds along the front, a lawn with a bed and two broad thujas before the door, a low
green fence to the street, the yellow fence of the kindergarten along the drive by the north end.
Widths are judged by eye from the photographs; the pitch behind stands where the map has it."""
import math

from shevchenka_17_kit import floor
from old_roofs import edges, outward
from sight_kit import UP, Frame, Sight, bush, lathe, leaves, outline, shade, sprout

FRONT = (-1845.882, -28.6497), (-1843.9047, -70.7563)      # the east wall, south end first
SETTS, TILES, ASPHALT = 'floor_cobble_setts__8d8180', 'floor_stone_plinth__a3917f', 'floor_stone_plinth__6f6d69'
SOIL, LAWN, KERB = 'floor_plain__5b4636', 'green_lawn', 'stone_plinth__a9a59b'
GREEN, YELLOW, WHITE = 'metal_painted__2f5a45', 'metal_painted__c9a93a', 'plaster_smooth__e6e6e2'
NET, POST = 'metal_painted__5b6b62', 'metal_painted__8b9092'
THUJA, SHRUB = 'plain__5c7038', ('plain__56733a', 'plain__6b8a45', 'plain__43602f')
DOOR = 0.0                                                # metres from the middle of the front
BOOTH, BRICK = 795716242, 'brick_silicate__b3805c'
BED, NEAR, FAR, STREET = 7.3, 11.5, 22.3, 23.5             # half width of the lawn, its edges, the fence


def build(m, grade):
    f = Frame(*FRONT)
    paving(m, f, grade)
    lawn(m, f, grade)
    green = lambda a, b: railing(m, grade, f.at(a, STREET), f.at(b, STREET), GREEN, 1.15, .22, 2.5)
    green(DOOR - BED - .2, DOOR + BED + .2)
    green(DOOR + BED + 3.6, 21.5)
    green(-20.0, DOOR - BED - 3.6)
    for a, b in (((-1882, -84.6), (-1819.5, -81.6)), ((-1880.2, -115.5), (-1882, -84.6))):
        railing(m, grade, a, b, YELLOW, 1.3, .2, 2.5, .12)
    pitch(m, grade)
    booth(m, grade)
    ornament(m, f, grade, DOOR + BED + 1.0, NEAR + 1.0, NEAR + 5.8)


def paving(m, f, grade):
    step, split = 2.5 if m.full else 7, DOOR - 1
    floor(m, f, grade, TILES, -21, split, .1, NEAR, .05, step)
    floor(m, f, grade, SETTS, split, 21, .1, NEAR, .05, step)
    for s in (DOOR - BED - 3.6, DOOR + BED + .2):
        floor(m, f, grade, TILES, s, s + 3.4, NEAR, STREET + 1.2, .05, step)
    floor(m, f, grade, ASPHALT, 22.5, 28.5, -16, STREET + 1.2, .045, step)      # the drive by the north end
    floor(m, f, grade, ASPHALT, 21, 22.5, -.5, NEAR, .045, step)


def lawn(m, f, grade):
    step = 2.0 if m.full else 6
    a, b = DOOR - BED, DOOR + BED
    floor(m, f, grade, SOIL, a, b, NEAR, NEAR + 1.1, .06, step)
    floor(m, f, grade, SOIL, a, a + .9, NEAR + 1.1, FAR, .06, step)
    floor(m, f, grade, SOIL, b - .9, b, NEAR + 1.1, FAR, .06, step)
    floor(m, f, grade, LAWN, a + .9, b - .9, NEAR + 1.1, FAR, .07, step)
    at = lambda s, o: (f.at(s, o), grade(*f.at(s, o)))
    big = ((a + 1.0, NEAR + 1.9, 3.7, 9.6), (b - 1.0, NEAR + 1.9, 3.5, 9.2), (b + 7.6, 18.2, 2.3, 8.2), (b + 12.6, 19.2, 2.5, 8.6))
    for k, (s, o, radius, height) in enumerate(big):
        c, y = at(s, o)
        lathe(m, WHITE, c, y - .2, [(.27, 0), (.23, 1.3)], 8)                # whitewashed trunk
        lathe(m, 'wood_raw__5b4838', c, y + 1.1, [(.23, 0), (.17, 1.8)], 8)
        thuja(m, c, y + 1.3, radius, height - 1.3, k)
        m.solid((c[0] - .3, c[1]), (c[0] + .3, c[1]), .3, y - .3, y + 2.4)
    if not m.full:
        return
    for s0, s1, o0, o1 in ((a, b, NEAR, NEAR), (a, a, NEAR, FAR), (b, b, NEAR, FAR)):
        p, q = f.at(s0, o0), f.at(s1, o1)
        count = 6
        for k in range(count):
            u, v = (tuple(i + (j - i) * t / count for i, j in zip(p, q)) for t in (k, k + 1))
            m.beam(KERB, (u[0], grade(*u) + .05, u[1]), (v[0], grade(*v) + .05, v[1]), .1, .16)
    for k in range(16):                                      # roses and shrubs on the bed towards the door
        s, o = DOOR + (k * .618 % 1 - .5) * 2 * (BED - 2.6), NEAR + .35 + .8 * (k * .382 % 1)
        c, y = at(s, o)
        leaves(m, c, y, .3 + .12 * (k % 3), .35 + .16 * (k % 4), SHRUB[k % 3])
    for k in range(44):                                      # the round clump in the middle of the lawn
        r, t = 2.1 * math.sqrt((k + .5) / 44), 2.39996 * k
        c, y = at(DOOR + r * math.cos(t), 18.3 + .8 * r * math.sin(t))
        sprout(m, ('plain__6f7f6a', *SHRUB)[k % 4], c, y + .05, .3, .35 + .5 * (1 - r / 2.1), 7, k)
    for k in range(9):                                       # young trees and shrubs along the fence
        c, y = at(DOOR - BED + 1.2 + k * 1.55, FAR + .3)
        for q in range(3):
            sprout(m, SHRUB[(k + q) % 3], (c[0] + .22 * math.cos(2.1 * q), c[1] + .22 * math.sin(2.1 * q)), y - .03, .42, .75 + .2 * (k % 3), 9, k + 2.1 * q)
    c, y = at(b + 1.0, NEAR + .5)                            # the flagpole by the lawn
    lathe(m, 'metal_painted__d9d9d6', c, y - .1, [(.06, 0), (.045, 4), (.03, 8.0)], 8)


def thuja(m, c, y, radius, height, turn):
    """An old spreading thuja: hanging sprays in uneven tiers over a dark heart, widest in its lower third."""
    wide = lambda u: (.72 + 1.1 * u if u < .25 else max(.05, 1 - ((u - .25) / .75) ** 2.2))
    lump = lambda t, u: 1 + .13 * math.sin(3 * t + 7 * u + turn) + .09 * math.sin(5 * t - 11 * u + 2 * turn)
    heart = [(radius * wide(u) * (.84 if m.full else .94), height * u) for u in (0, .12, .3, .55, .8)] + [(.02, height * .97)]
    lathe(m, shade(THUJA, .5) if m.full else THUJA, c, y, heart, 9 if m.full else 7)
    if not m.full:
        return
    count = round(48 * radius * height)
    for k in range(count):
        u, t = 1 - (1 - (k + .5) / count) ** .62, 2.39996 * k + turn
        d, tone = (math.cos(t), math.sin(t)), (1, 1.2, .8, 1.08, .9)[k * 7 % 5]
        r = radius * wide(u) * lump(t, u) * (.86 + .16 * (k * .7549 % 1))
        size = (.5 + .35 * (k * .5698 % 1)) * (1 - .45 * u)
        fall = -.75 + 1.5 * u + .5 * (k * .3247 % 1)                         # low twigs hang, the top ones rise
        x, h, z = c[0] + d[0] * (r - size * .7), y + height * u, c[1] + d[1] * (r - size * .7)
        run, up, w = size * math.cos(fall), size * math.sin(fall), size * .42
        lean = .3 * math.sin(5 * k)
        pts = [(x, h, z), (x + d[0] * run * .55 - d[1] * w, h + up * .5 - w * lean, z + d[1] * run * .55 + d[0] * w),
               (x + d[0] * run, h + up, z + d[1] * run), (x + d[0] * run * .55 + d[1] * w, h + up * .5 + w * lean, z + d[1] * run * .55 - d[0] * w)]
        for sign in (1, -1):
            m.face(shade(THUJA, tone), pts, (-d[0] * up * sign, run * sign, -d[1] * up * sign))


def booth(m, grade):
    """The brick booth on the corner under pale blue ribbed sheets, of which a photograph shows the top. guess: its door and height."""
    ring = outward(outline(BOOTH))
    y = max(grade(*p) for p in ring)
    low, top = min(grade(*p) for p in ring) - .4, y + 3.4
    for a, b, length, _, _ in edges(ring):
        m.panel(BRICK, a, b, low, top)
        m.solid(a, b, .26, low, top)
        if a[0] < -1829 and b[0] < -1829:
            Frame(a, b).block(m, 'metal_painted__5d6a70', -.55, .55, y - .05, y + 2.1, .01, .05)
    x0, x1, z0, z1 = (pick(p[k] for p in ring) + way * .35 for k in (0, 1) for pick, way in ((min, -1), (max, 1)))
    mid = (x0 + x1) / 2
    for x in (x0, x1):
        m.face('metal_profiled__9fb9c9', [(x, top - .1, z0), (x, top - .1, z1), (mid, top + .85, z1), (mid, top + .85, z0)], (x - mid, 2.2, 0))
        m.face('metal_profiled__8aa3b3', [(x, top - .1, z0), (x, top - .1, z1), (mid, top + .85, z1), (mid, top + .85, z0)], (mid - x, -2.2, 0))
    for z, way in ((z0 + .35, -1), (z1 - .35, 1)):
        m.face(BRICK, [(x0 + .35, top - .02, z), (x1 - .35, top - .02, z), (mid, top + .72, z)], (0, 0, way))


def ornament(m, f, grade, s, o0, o1):
    """The fence with a red, white and black pattern of embroidery beside the flagpole."""
    a, b = f.at(s, o0), f.at(s, o1)
    g = Frame(a, b)
    y = min(grade(*a), grade(*b))
    cell, rows = .2, 8
    count = round(g.length / cell)
    for k in range(0, count + 1, 5):
        q = -g.length / 2 + k * cell
        m.beam('metal_painted__2a2c2e', g.p(q, y - .4), g.p(q, y + 1.9), .07)
    for h in (.2, 1.84):
        m.beam('metal_painted__2a2c2e', g.p(-g.length / 2, y + h), g.p(g.length / 2, y + h), .05)
    for k in range(count) if m.full else ():
        for j in range(rows):
            ring = abs((k % 8) - 3.5) + abs(j - 3.5)
            mat = ('plain__a8232b', 'metal_painted__e8e6e0', 'plain__1f2022', None)[int(ring) % 4]
            if mat:
                q = -g.length / 2 + (k + .5) * cell
                g.block(m, mat, q - .09, q + .09, y + .25 + j * cell, y + .43 + j * cell, -.015, .015)
    m.solid(a, b, .26, y - .4, y + 1.9)


def railing(m, grade, a, b, mat, high, gap, span, bow=0.0):
    """Posts, two rails and upright bars that follow the ground; `bow`: how far the bars belly outwards."""
    f = Frame(a, b)
    count = max(1, round(f.length / span))
    p = lambda s, h, o=0.0: (f.at(s, o)[0], grade(*f.at(s)) + h, f.at(s, o)[1])
    for k in range(count + 1):
        s = -f.length / 2 + f.length * k / count
        if m.full or k % 4 == 0:
            m.beam(mat, p(s, -.3), p(s, high + .06), .07 if m.full else .12)
        if k == count:
            continue
        t = s + f.length / count
        for h in (.15, high):
            m.beam(mat, p(s, h), p(t, h), .045 if m.full else .1)
        m.solid(f.at(s), f.at(t), .26, min(p(s, 0)[1], p(t, 0)[1]) - .4, max(p(s, high)[1], p(t, high)[1]))
        if m.full:
            for j in range(1, round(span / gap)):
                q = s + (t - s) * j / round(span / gap)
                if bow:
                    m.beam(mat, p(q, .15), p(q, high * .6, bow), .025)
                    m.beam(mat, p(q, high * .6, bow), p(q, high), .025)
                else:
                    m.beam(mat, p(q, .15), p(q, high), .025)


def pitch(m, grade):
    """The ball court behind the school: a net on high posts and two goals. The map gives its outline."""
    ring = (-1954, -38), (-1953, -52), (-1928, -51), (-1929, -36)
    c = [sum(q[k] for q in ring) / 4 for k in (0, 1)]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        f = Frame(a, b)
        count = max(1, round(f.length / 4))
        p = lambda s, h: (f.at(s)[0], grade(*f.at(s)) + h, f.at(s)[1])
        gate = a == ring[2]                                   # the side towards the school stays open in the middle
        for k in range(count + 1):
            s = -f.length / 2 + f.length * k / count
            m.beam(POST, p(s, -.3), p(s, 3.2), .08)
            if k == count or gate and k == count // 2:
                continue
            t = s + f.length / count
            m.solid(f.at(s), f.at(t), .26, p(s, -.4)[1], p(s, 3.2)[1])
            m.beam(POST, p(s, 3.2), p(t, 3.2), .05)
            if m.full:
                for j in range(1, 8):
                    m.beam(NET, p(s, .4 * j), p(t, .4 * j), .018)
                for j in range(1, 10):
                    q = s + (t - s) * j / 10
                    m.beam(NET, p(q, .05), p(q, 3.2), .018)
    for a, b in ((ring[0], ring[1]), (ring[2], ring[3])):
        mid = [(a[k] + b[k]) / 2 for k in (0, 1)]
        n = math.dist(mid, c)
        o = [mid[k] + (c[k] - mid[k]) / n * 1.3 for k in (0, 1)]
        d = [(b[k] - a[k]) / math.dist(a, b) * 1.5 for k in (0, 1)]
        y = grade(*o)
        l, r = ((o[0] + d[0] * k, o[1] + d[1] * k) for k in (-1, 1))
        for u, v in (((*l, 0), (*l, 2)), ((*r, 0), (*r, 2)), ((*l, 2), (*r, 2))):
            m.beam(WHITE, (u[0], y + u[2], u[1]), (v[0], y + v[2], v[1]), .1)


SIGHTS = {'school-11-yard': Sight('Подвір’я школи №11', 805076385, build, (805076383, BOOTH), 100.0)}
