"""Things that stand on the squares: cast-iron lamps, souvenir stalls, benches.

Lamps, stalls and benches are seen in photographs of the Polish Market (2015-2023); the exact
places of single lamps and benches are a guess.
"""
import math

from town_kit import IRON, WHITE, Frame, ball, lantern, lathe

STALLS = ('plaster_smooth__c9503f', 'plaster_smooth__e0b13c', 'plaster_smooth__4f8f5b', 'plaster_smooth__3f7fa8',
          'plaster_smooth__d9793a', 'plaster_smooth__b9b04a')
WOOD = 'wood_planks__8a6544'
# On the paving only: lanterns along the streets come from the generator.
SQUARE_LAMPS = [(-125, 152), (-121, 128), (-116, 100), (-104, 92), (-72, 96), (-62, 122), (-130, 112),
                (-68, 40), (-46, 46), (-24, 54), (-2, 62)]


def lamps(points, arms=2):
    def build(m, grade):
        for x, z in points:
            y = grade(x, z)
            lantern(m, (x, z), y - .05, arms, math.radians(75))
            m.round_solid((x, z), .2, y, y + 4)
    return build


def stalls(m, grade):
    """Two rows of small coloured kiosks with gables east of the town hall."""
    f = Frame((-93.0, 147.0), (-82.0, 103.0))
    for row, out in enumerate((3.2, 11.6)):
        for k in range(11):
            s = -f.length / 2 + 2.4 + k * 4.0
            x, z = f.at(s, out)
            y, colour = grade(x, z), STALLS[(k * 5 + row * 2) % len(STALLS)]
            f.block(m, colour, s - 1.45, s + 1.45, y - .4, y + 2.35, out - 1.2, out + 1.2)
            front = -1 if row else 1
            low = out + front * 1.22
            f.block(m, 'wood_planks__5a3a28', s - 1.15, s + 1.15, y + .95, y + 2.05, min(low, low + front * .02), max(low, low + front * .02))
            f.block(m, WOOD, s - 1.3, s + 1.3, y + .82, y + .92, *sorted((low, low + front * .5)))
            for e in (-1, 1):
                m.face('roof_metal_tile__7a3a2e', [f.p(s + e * 1.7, y + 2.2, out - 1.6), f.p(s, y + 3.35, out - 1.6),
                                                   f.p(s, y + 3.35, out + 1.6), f.p(s + e * 1.7, y + 2.2, out + 1.6)],
                       (f.d[0] * e, 1.4, f.d[1] * e))
            for o, sign in ((out - 1.2, -1), (out + 1.2, 1)):
                m.face(colour, [f.p(s - 1.45, y + 2.35, o), f.p(s + 1.45, y + 2.35, o), f.p(s, y + 3.3, o)],
                       (f.n[0] * sign, 0, f.n[1] * sign))
        a, b = f.at(-f.length / 2 + .9, out), f.at(-f.length / 2 + 43.9, out)
        ends = [grade(*a), grade(*b)]
        m.solid(a, b, 1.2, min(ends) - .4, max(ends) + 2.6)


def benches(m, grade):
    f = Frame((-122.0, 146.0), (-112.0, 104.0))
    for k in range(6):
        s = -f.length / 2 + 4 + k * 7
        x, z = f.at(s, -5.0)
        y = grade(x, z)
        for o in (-.18, 0, .18):
            f.block(m, WOOD, s - .9, s + .9, y + .42, y + .47, -5 + o - .07, -5 + o + .07)
        f.block(m, WOOD, s - .9, s + .9, y + .62, y + .86, -5.3, -5.26)
        for e in (-.7, .7):
            f.block(m, IRON, s + e - .04, s + e + .04, y - .1, y + .84, -5.28, -5.2)
            f.block(m, IRON, s + e - .04, s + e + .04, y - .1, y + .42, -4.84, -4.76)


def square_things(m, grade):
    lamps(SQUARE_LAMPS)(m, grade)
    benches(m, grade)


def globe(m, grade):
    """The blue globe with an eagle and clipped bushes in the middle of the Armenian Market ring."""
    c = (-216.5, 281.0)
    y = min(grade(c[0] + dx, c[1] + dz) for dx in (-2, 2) for dz in (-2, 2))
    top = grade(*c)
    lathe(m, 'stone_plinth__6f6a62', c, y, [(1.3, 0), (1.3, .5 + top - y), (.7, .7 + top - y), (.5, 3.6 + top - y), (.85, 3.9 + top - y)], 8)
    ball(m, 'metal_painted__24489a', (c[0], top + 5.0, c[1]), 1.15, 14 if m.full else 7)
    bronze = 'metal_painted__3a3228'
    lathe(m, bronze, c, top + 6.1, [(.15, 0), (.3, .35), (.2, .75), (.12, 1.0)], 6)
    for side in (-1, 1):
        root, tip = (c[0], top + 6.75, c[1]), (c[0] + side * 1.35, top + 7.25, c[1] + .25)
        m.beam(bronze, root, tip, .5, .1)
    for k in range(7):
        a = 2 * math.pi * k / 7
        p = (c[0] + math.cos(a) * 3.6, c[1] + math.sin(a) * 3.6)
        ball(m, 'plain__3f5a2c', (p[0], grade(*p) + .45, p[1]), .75, 8 if m.full else 5)
    m.round_solid(c, 1.3, y, top + 4)
