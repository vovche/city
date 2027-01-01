"""What stands below the cafe across the walk (alley/10): the wall of field stone, the white swan on its pier, the stones in a
ball of wire."""
import math

from alley_angels_parts import Figure
from alley_angels_stone import SNOW, curve
from sight_kit import Frame, lathe
from swan_lake_parts import COPING, RUBBLE, WHITE, noise

STONES = 'stone_rubble__b3a78f', 'stone_rubble__8c8068', 'stone_rubble__675d4b'


def stone_ball(m, c, y, r=.47):
    """Round stones, light and dark, in a ball of wire on a low base."""
    lathe(m, COPING, c, y, [(.24, -.4), (.24, .12), (.02, .125)], 8)
    h = y + r + .08
    core, mat = (r * .78, 'stone_rubble__3d382f') if m.full else (r * .95, RUBBLE)
    rows = [(core * math.cos(math.radians(a)), core * math.sin(math.radians(a))) for a in range(-90, 91, 30 if m.full else 60)]
    lathe(m, mat, c, h, rows, 10)
    for k in range(76 if m.full else 0):
        up, a, size = 1 - 2 * (k + .5) / 76, 2.4 * k, .066 + .024 * noise(k, 11)
        q, flat = r - size - .012, math.sqrt(1 - up * up)
        g = Figure(m, STONES[int(3 * noise(k, 12))], (c[0] + q * flat * math.cos(a), c[1] + q * flat * math.sin(a)), h + q * up,
                   (math.cos(a), math.sin(a)), 1.0)
        g.lump(0, 0, 0, size, 6, size * (.8 + .3 * noise(k, 13)), size * 1.1)
    wires = 14 if m.full else 0
    at = lambda a, b: (c[0] + r * math.cos(b) * math.cos(a), h + r * math.sin(b), c[1] + r * math.cos(b) * math.sin(a))
    for k in range(wires):
        a = 2 * math.pi * k / wires
        for j in range(8):
            b = math.radians(-80 + 20 * j)
            m.beam('metal_painted__6f6253', at(a, b), at(a, b + math.radians(20)), .012)
            m.beam('metal_painted__6f6253', at(a, b), at(a + 2 * math.pi / wires, b), .012)
    m.round_solid(c, r, y - .3, y + 2 * r)


def cafe_wall(m, grade):
    """The wall of field stone below the cafe; before it the white swan on a pier of the same stone and the ball of stones."""
    f = Frame((356.4, -210.27), (350.4, -210.74))
    h = f.length / 2
    ground = [grade(*f.at(-h + f.length * k / 6, .6)) for k in range(7)]
    foot, top = min(ground) - .9, max(ground[3:]) + 1.95
    f.block(m, RUBBLE, -h, h, foot, top - .1, .03, .27)
    f.block(m, COPING, -h - .03, h + .03, top - .1, top, .01, .33)
    s, pier = 2.0, grade(*f.at(2.0, .55)) + 1.42
    f.block(m, RUBBLE, s - .34, s + .34, foot, pier - .07, .25, .74)
    f.block(m, COPING, s - .4, s + .4, pier - .07, pier, .24, .8)
    if m.full:
        f.block(m, WHITE, s - .1, s + .03, pier - .5, pier - .07, .5, .765)       # a streak of white paint
    m.solid(f.at(-h, .15), f.at(h, .15), .15, foot, top)
    m.solid(f.at(s - .38, .5), f.at(s + .38, .5), .3, foot, pier + .4)
    white_swan(m, f.at(s, .5), pier, f.d)
    ball = f.at(.2, .78)
    stone_ball(m, ball, grade(*ball))


def white_swan(m, c, y, look):
    """A little white swan at rest, its neck one arch with the head bent down."""
    g = Figure(m, SNOW, c, y - .01, look, .62)
    g.limb([(-.3, .2, 0, .03, .02), (-.2, .15, 0, .11, .09), (0, .13, 0, .16, .13), (.17, .15, 0, .1, .09)], 10)
    neck = [(.14, .15, 0, .062), (.24, .23, 0, .048), (.27, .34, 0, .04), (.26, .45, 0, .036), (.31, .53, 0, .035),
            (.385, .53, 0, .04), (.43, .465, 0, .034), (.455, .39, 0, .012)]
    g.limb(curve(neck, 2) if m.full else neck[::2], 8)
    for s in (-1, 1):
        g.limb([(.12, .17, .12 * s, .035, .07), (-.06, .21, .15 * s, .035, .1), (-.27, .27, .1 * s, .015, .04)], 7)
