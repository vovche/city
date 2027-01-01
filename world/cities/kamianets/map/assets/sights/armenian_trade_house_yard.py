"""The ground about the Armenian trade house: the cobbled floor of its gateway, the pavement along the western wall, and the
piece of court wall beside the house with the open-air display of the museum.

Photograph 10: the ridge of the court wall is 2.6 m over the threshold, a kerbed pavement of slabs runs under the rubble wall.
Photographs 06 and 12: a flagged strip between the wall and the white kerb of the lane, five dark wooden cases on the wall,
carved stones leaning below them. The sheets in the cases are blank. guess: which stone leans where.
"""
from sight_kit import UP, Frame
from armenian_church_court import GATEWAY, WEST, coped, kerb, strip
from armenian_trade_house_kit import DARK_WOOD, FLOOR, GATE, PASSAGE, SOUTH_GATE

FLAGS, SLABS = 'floor_stone_plinth__9b978b', 'floor_stone_plinth__8f8b80'
EDGE, CARVED, SHEET = 'stone_plinth__8d8a82', ('stone_plinth__b7ae99', 'stone_rubble__a59c87'), 'plain__cfd0c8'
APRON = 1.55                                                   # the cobbles before the gate slope this far into the street
CASES = (3.4, 5.9, 8.4, 10.9, 13.4)                            # metres from the house


def gateway_floor(m, f, south, y, ground):
    """Setts level with the threshold under the house, sloping to the terrain at both ends, and the way over them."""
    s0, s1 = (f.length / 2 - s for s in PASSAGE)
    c = f.length / 2 - GATE[0]
    face = f.at(c, 0), south.at(SOUTH_GATE[0] - south.length / 2, 0)
    inner = (face[1][0] - face[0][0]) * f.n[0] + (face[1][1] - face[0][1]) * f.n[1]      # the southern front lies here
    wide = 4 if m.full else 1
    for a, b, left, right in ((.35, inner - .1, s1, s0), (.35, APRON, c - 1.85, c + 1.85), (inner - .1, inner - 1.6, s1, s0)):
        level = b == inner - .1
        n = (8 if level else 4) if m.full else 1

        def high(s, o):
            if level:
                return y
            low = ground(*f.at(s, o)) + .05
            return max(low, y + (ground(*f.at(s, b)) + .05 - y) * (o - a) / (b - a)) if o != a else y

        for k in range(n):
            for j in range(wide):
                o0, o1 = a + (b - a) * k / n, a + (b - a) * (k + 1) / n
                t0, t1 = left + (right - left) * j / wide, left + (right - left) * (j + 1) / wide
                m.face(FLOOR, [f.p(s, high(s, o), o) for s, o in ((t0, o0), (t1, o0), (t1, o1), (t0, o1))], UP)
        if not level:
            for s, sign in ((left, -1), (right, 1)):           # kerbs at the sides
                m.face(EDGE, [f.p(s, high(s, a), a), f.p(s, high(s, b), b), f.p(s, y - 1, b), f.p(s, y - 1, a)],
                       (f.d[0] * sign, 0, f.d[1] * sign))
    street, court = f.at(c, APRON), south.at(SOUTH_GATE[0] - south.length / 2, 1.5)
    inside = south.at(SOUTH_GATE[0] - south.length / 2, 0)
    m.deck(1.1, (*street, ground(*street)), (*f.at(c, .35), y), (*inside, y), (*court, ground(*court)))


def pavement(m, f, ground):
    """Slabs and a kerb under the western wall and the wall of the court."""
    over = lambda x, z: ground(x, z) + .03
    s0, s1 = -f.length / 2, f.length / 2 + GATEWAY
    for o0, o1 in ((.08, .74), (.77, 1.43)) if m.full else ((.08, 1.43),):
        strip(m, SLABS, f, s0, s1, o0, o1, over, 1.1 if m.full else 4, .04 if m.full else 0)
    if m.full:
        kerb(m, f, s0, s1, 1.52, ground, EDGE)


def court_wall(m, y, ground):
    """The wall up to the house, level and lower than the old one, and the strip under it."""
    end = WEST.length / 2
    coped(m, Frame(WEST.at(end - GATEWAY), WEST.b), lambda x, z: y - .9, 2.8)
    over = lambda x, z: ground(x, z) + .03
    strip(m, FLAGS, WEST, end - 15, end - .05, .78, 1.33, over, .9 if m.full else 5, .04 if m.full else 0)
    if not m.full:
        return
    kerb(m, WEST, end - GATEWAY - .1, end - .3, 1.4, ground)
    for k, far in enumerate(CASES):
        case(m, WEST, end - far, ground(*WEST.at(end - far, .8)) + .85, k)
    for k, (far, wide, high, lean) in enumerate(((1.3, .5, .35, .1), (2.7, .42, .75, .25), (4.1, .55, .4, .12),
                                                 (4.9, .45, 1.15, .3),
                                                 (6.0, .7, .55, .2), (7.3, .6, 1.3, .33), (9.1, .4, .5, .2),
                                                 (10.3, .5, .45, .15), (12.2, .5, .95, .28))):
        g = ground(*WEST.at(end - far, 1.1))
        a, b = WEST.at(end - far, .92 + lean), WEST.at(end - far, .9)
        m.beam(CARVED[k % 2], (a[0], g - .06, a[1]), (b[0], g + high, b[1]), wide, .17)


def case(m, f, s, y, k):
    """A glazed case on the wall: a dark frame with long posts, blank sheets on a grey board."""
    w, h, o = .68, 1.25, .75
    f.block(m, 'plain__7f8c86', s - w, s + w, y, y + h, o - .05, o + .05)
    for q in (-w, w):
        f.block(m, DARK_WOOD, s + q - .05, s + q + .05, y - .22, y + h + .2, o - .02, o + .13)
    for v in (0, h):
        f.block(m, DARK_WOOD, s - w - .12, s + w + .12, y + v - .05, y + v + .05, o - .02, o + .11)
    for j in range(6):
        c, v = s + (j % 3 - 1) * .4 + .03 * ((j + k) % 3 - 1), y + .2 + .5 * (j // 3)
        f.wall(m, SHEET, c - .13, c + .13, v, v + (.36, .24)[(j + k) % 2], o + .07)
