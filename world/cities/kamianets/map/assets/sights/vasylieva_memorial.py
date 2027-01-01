"""The memorial on the mass graves of 1941 at Vasylieva street 15: a fenced lawn with five stones along its south side.

The fence is OpenStreetMap way 1251972676, 110 by 46 m. Photograph a-vas-15/01 looks over the lawn from the north-east:
obelisk, cairn, a tall stone stele at the western corner, in this order; c12-vas-15/00 looks along the path from the
south-eastern corner: a stone stele, a slim one on a dark slab, then the others. From the towers over the street in
01 and a-vas-15/00 the cairn stands near x -367, the obelisk near -343; the spacing of the fence posts agrees, and five
stones 23 m apart fill the length. Places are good to about 5 m, the slim stele to about 8 m.

East to west:
- stele of split dark stones, 4.8 m, a dark plate to the path, behind a low angle of wall (00; the plate is unread);
- stele by the sculptor Mykhailo Kolodko: fifteen black courses in a riveted grey steel frame with a diagonal band,
  on a black slab over rubble (05: the side to the lawn). Guess: the side to the path, edgewise in 00, is alike;
- black obelisk on a heap of limed boulders with a paved slope in the east, over two steps (02, a-vas-15/00);
- cairn of eight steps with three plates of 2009 to the murdered Jews of Hungary (01, 03);
- a second stone stele with a black frame beside it (a-vas-15/01, from afar). Guess: made like the first.
Scale: the far fence behind the stones (01, a-vas-15/00) gives the lens, the fence posts of 1.5 bricks the metres, an
eye 1.6 m high the distance: die of the obelisk .62 m wide, third step of the cairn 2.4 m, both some 3 to 4 m off the
fence.
Guess: the gate in the west, like the eastern one; the back of the cairn.
"""
import math

from sight_kit import UP, Frame, Sight, keep_clear, outline
from vasylieva_memorial_fence import black_frame, path, side
from vasylieva_memorial_letters import GILT, HUNGARIAN, JEWISH, SIGNED, UKRAINIAN, bar, lines, russian
from vasylieva_memorial_stone import block, body, pile, round_about
from vasylieva_memorial_wreaths import dark_wreath, lilac, ringed

WAY = 1251972676
K = .9                                              # scale of the cairn against its first measure
PLATE, RIM, SCREW = 'plaster_worn__1f2022', 'metal_painted__8d8f8f', 'metal_painted__a39a7c'
BLACK, GRANITE = 'plaster_worn__26262a', 'plaster_worn__88867f'
STEEL, GLOSS, SEAM = 'metal_painted__8b9098', 'metal_painted__17181a', 'metal_painted__7d8288'


def plate(m, f, s, top, wide, high, inset=.035):
    """A dark plate on four screws."""
    if not m.full:
        f.wall(m, PLATE, s - wide / 2, s + wide / 2, top - high, top, .04)
        return
    f.block(m, RIM, s - wide / 2 - .006, s + wide / 2 + .006, top - high - .006, top + .006, 0, .024)
    f.block(m, PLATE, s - wide / 2, s + wide / 2, top - high, top, .01, .03)
    for a in (-1, 1):
        for b in (0, 1):
            c = s + a * (wide / 2 - inset), top - .02 - b * (high - .045)
            turns = [k * math.pi / 3 for k in range(6)]
            ring = [(c[0] + .014 * math.cos(t), c[1] + .014 * math.sin(t)) for t in turns]
            m.face(SCREW, [f.p(*p, .037) for p in ring], f.out)


def cairn(m, grade, f, s, front):
    """Eight steps of split stones, 3.2 m high; the plates look to the path. `K`: see the note on the scale above."""
    y = grade(*f.at(s, front - 1.35))
    low = min(grade(*f.at(s + a, front - b)) for a in (-1.76, 1.76) for b in (0, 2.7)) - .8
    steps = [(3.9, 0, 3.0, .38), (3.35, .3, 2.45, .36), (2.65, .78, 1.45, .8), (2.1, .9, 1.2, .5),
             (1.5, 1.0, .98, .27), (1.0, 1.1, .74, .74), (.52, 1.16, .54, .24), (.3, 1.22, .36, .25)]
    base, faces = y, []
    for k, row in enumerate(steps):
        wide, back, deep, high = (v * K for v in row)
        o = front - back
        block(m, f, s - wide / 2, s + wide / 2, o - deep, o, low if k == 0 else base - .02, base + high, k + 3,
              .32 if k < 6 else .24, y - .1)
        base += high
        faces.append((Frame(f.at(s - wide / 2, o + .014), f.at(s + wide / 2, o + .014)), base))
    (w, top), (upper, peak) = faces[3], faces[5]
    top, peak = top - .045, peak - .15
    plate(m, w, -.5 * K, top, .52 * K, .41 * K)
    plate(m, w, .51 * K, top, .61 * K, .41 * K, .07)
    plate(m, upper, 0, peak, .5 * K, .4 * K)
    if m.full:
        lines(m, UKRAINIAN, w, .034, -.5 * K, top, k=K)
        lines(m, JEWISH, w, .034, .51 * K, top, k=K)
        lines(m, HUNGARIAN, upper, .034, 0, peak, k=K)
        mark(m, upper, 0, peak - .243)
        lime(m, upper, peak - .4 * K)
        ringed(m, f, s + .1, front - .57, y + .67)
    m.solid(f.at(s - 1.76, front - 1.35), f.at(s + 1.76, front - 1.35), 1.35, low, y + 1.4)
    m.solid(f.at(s - .72, front - 1.35), f.at(s + .72, front - 1.35), .45, y + 1.35, y + 3.1)


def lime(m, f, y):
    """Streaks of lime that run down from under the upper plate (01, 03)."""
    for k in range(11):
        s, long, wide = -.2 + .034 * (k + .7 * (k * .382 % 1)), .03 + .1 * (k * .618 % 1), .008 + .016 * (k * .236 % 1)
        ring = (s, .006), (s + wide, .006), (s + wide * .8, long), (s + wide * .35, long)
        m.face('plaster_worn__8f8b84', [f.p(a, y - b, .02) for a, b in ring], f.out)


def mark(m, f, s, y):
    """The engraving on the upper plate: a shape like a tall box that ends in a point below, its lid lighter."""
    box = [(-.068, .032), (.054, .032), (.054, -.027), (.032, -.054), (0, -.09), (-.027, -.054), (-.076, -.018)]
    for mat, ring in (('plain__55585a', box),
                      ('plain__8b9aa4', [(-.056, .029), (.04, .029), (.059, .056), (-.04, .056)])):
        m.face(mat, [f.p(s + a, y + b * .88, .034 if b < .03 or mat.endswith('a') else .036) for a, b in ring], f.out)


def obelisk(m, grade, f, s, front):
    """The black obelisk; the Yiddish side looks to the path, the Russian one to the east. Two steps of .2 m,
    before them a strip of flat stones level with the ground (02)."""
    o = front - 1.68
    y = grade(*f.at(s, o))
    low = min(grade(*f.at(s + a, o + b)) for a in (-1.9, 1.9) for b in (-1.7, 2)) - .8
    for k, (a, b, high) in enumerate(((1.88, 1.68, .2), (1.6, 1.41, .4))):
        block(m, f, s - a, s + a, o - b, o + b, low if not k else y + .1, y + high, 20 + k, .4, y - .1)
        m.deck(b, (*f.at(s - a, o), y + high), (*f.at(s + a, o), y + high))
    block(m, f, s - 1.95, s + 1.95, front - .02, front + .36, low, y + .05, 22, .36, y - .1)
    block(m, f, s - 1.05, s + 1.05, o - .8, o + .8, y + .38, y + .97, 23, .33)
    block(m, f, s - .93, s + .93, o - .7, o + .7, y + .95, y + 1.08, 24, .36)
    pile(m, f, s, o, y + 1.08, (.76, .6), (.31, .31), .7, .42)
    t = y + 1.85
    body(m, BLACK, f, s, o, [(.31, .31, t - .09), (.31, .31, t + .44), (.257, .257, t + .48)])
    cap = ((.27, .476), (.27, .54), (.24, .57), (.195, .605), (.182, .66))
    body(m, GRANITE, f, s, o, [(a, a, t + h) for a, h in cap])
    body(m, BLACK, f, s, o, [(.157, .157, t + .656), (.104, .104, t + 1.65), (.004, .004, t + 1.73)])
    if m.full:
        east = round_about(f, s - .31, s + .31, o - .31, o + .31)[1]
        russian(m, east, .012, t, .62, .44)
        dark_wreath(m, f, s - .08, o + 1.06, y + .415, .9)
    m.solid(f.at(s - 1.05, o), f.at(s + 1.05, o), .8, y + .2, y + 3.5)


def stone_stele(m, grade, f, s, wreath):
    """A tall pillar of split stones in the lawn; before it a low angle of wall and slabs as far as the path."""
    y = grade(*f.at(s, -5.4))
    block(m, f, s - .47, s + .47, -5.62, -5.2, y - .8, y + 4.72, 30, .36, y - .1)
    f.block(m, STONE_TOP, s - .42, s + .3, y + 4.72, y + 4.79, -5.58, -5.24)
    w = Frame(f.at(s - .47, -5.186), f.at(s + .47, -5.186))
    if m.full:
        w.block(m, PLATE, -.43, .43, y + 1.77, y + 2.6, 0, .07)
        w.block(m, BLACK, -.4, .4, y + 1.8, y + 2.57, .05, .078)
        emblem(m, w, y + 2.57)
    else:
        w.wall(m, PLATE, -.43, .43, y + 1.77, y + 2.6, .05)
    ground = grade(*f.at(s + 1, -3.3))
    block(m, f, s - .5, s + 2.55, -3.62, -3.3, ground - .8, ground + .38, 31, .34, ground - .1)
    block(m, f, s + 2.23, s + 2.55, -5.6, -3.64, ground - .8, ground + .36, 32, .34, ground - .1)
    path(m, f, grade, s - .5, s + 2.55, -3.27, -2.07, 1)
    m.solid(f.at(s - .47, -5.41), f.at(s + .47, -5.41), .21, y - .5, y + 4.7)
    m.solid(f.at(s - .5, -3.46), f.at(s + 2.55, -3.46), .16, ground - .5, ground + .4)
    m.solid(f.at(s + 2.39, -5.6), f.at(s + 2.39, -3.3), .16, ground - .5, ground + .4)
    if wreath and m.full:
        lilac(m, f, s + .1, -4.72, y)


STONE_TOP = 'plaster_worn__58524f'


def emblem(m, f, top):
    """What can be made out on the plate (00): a thin border, a line between two columns of unread text, over it a
    hanging U under a bar, like the black frames, with three short bars, a stem and a dot."""
    thin = lambda a, b, bold=.004: bar(m, GILT, f, .081, (a[0], top + a[1]), (b[0], top + b[1]), bold)
    ring = [(-.38, -.02), (.38, -.02), (.38, -.75), (-.38, -.75)]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        thin(a, b)
    thin((0, -.2), (0, -.68), .003)
    thin((-.065, -.05), (.065, -.05), .009)
    loop = [(.06 * math.cos(math.pi * k / 8), -.07 - .05 * math.sin(math.pi * k / 8)) for k in range(9)]
    for a, b in zip(loop, loop[1:]):
        thin(a, b)
    for half, down in ((.014, .078), (.016, .094), (.02, .119)):
        thin((-half, -down), (half, -down), .006)
    thin((0, -.12), (0, -.155))
    thin((-.012, -.16), (.012, -.16), .012)


def slim_stele(m, grade, f, s, o):
    """Kolodko's stele: 3 m of black courses in a steel frame on a slab of 1.45 by 1.25 m."""
    y = grade(*f.at(s, o))
    block(m, f, s - .55, s + .55, o - .46, o + .46, y - .8, y + .42, 40, .17, y - .1)
    f.block(m, GRANITE, s - .62, s + .62, y + .4, y + .5, o - .53, o + .53)
    f.block(m, GLOSS, s - .72, s + .72, y + .5, y + .75, o - .63, o + .63)
    f.block(m, STEEL, s - .5, s + .5, y + .74, y + .77, o - .1, o + .1)
    top, foot, half, thick = y + 3.74, y + .76, .43, .07
    f.block(m, GLOSS, s - half + .02, s + half - .02, foot, top - .02, o - thick + .02, o + thick - .02)
    for a, b in ((-half, -half + .05), (half - .05, half)):
        f.block(m, STEEL, s + a, s + b, foot, top, o - thick, o + thick)
    for a, b in ((foot, foot + .05), (top - .05, top)):
        f.block(m, STEEL, s - half + .04, s + half - .04, a, b, o - thick + .004, o + thick - .004)
    sides = round_about(f, s - half, s + half, o - thick, o + thick)
    for w in (sides[0], sides[2]):
        courses(m, w, half, foot, top)
    if m.full:
        lines(m, SIGNED, sides[2], -.012, -half + .05, foot + .2)
        dark_wreath(m, f, s + .05, o + .98, y + .02, .9)
    m.solid(f.at(s - .72, o), f.at(s + .72, o), .63, y - .5, y + 3.7)


def courses(m, w, half, foot, top):
    """Joints, diagonal band, corner plates and rivets of one side."""
    if m.full:
        for k in range(1, 15):
            y = foot + .05 + (top - foot - .1) * k / 15
            joint = (-.38, y - .003), (.38, y - .003), (.38, y + .003), (-.38, y + .003)
            m.face(SEAM, [w.p(*p, -.013) for p in joint], w.out)
        for sign in (-1, 1):
            for k in range(15):
                s, y = sign * (half - .024), foot + .06 + (top - foot - .12) * k / 14
                turns = [a * math.pi / 3 for a in range(6)]
                head = [w.p(s + .011 * math.cos(a), y + .011 * math.sin(a), .012) for a in turns]
                m.face('metal_painted__a9adb3', head, w.out)
    o = .006
    for ring in ([(-half, top), (-half + .21, top), (-half + .1, top - .36), (-half, top - .36)],
                 [(half, foot), (half - .2, foot), (half - .09, foot + .36), (half, foot + .36)]):
        w.shape(m, STEEL, ring, o)
    if m.full:
        m.beam(STEEL, w.p(-half + .1, top - .2, -.008), w.p(half - .1, foot + .2, -.008), .012, .036)


def build(m, grade):
    east_south, east_north, west_north, west_south = outline(WAY)
    f = Frame(west_south, east_south)
    half = f.length / 2
    side(m, grade, west_south, east_south)
    side(m, grade, east_south, east_north, gate=0)
    side(m, grade, east_north, west_north)
    count = round(math.dist(west_north, west_south) / 2.3)
    side(m, grade, west_north, west_south, gate=count - 1)
    path(m, f, grade, -half - 4.2, half + 2.6, -2.05, -.36)
    stone_stele(m, grade, f, 45.0, True)
    slim_stele(m, grade, f, 18.5, -4.9)
    obelisk(m, grade, f, -2.4, -3.3)
    cairn(m, grade, f, -25.8, -3.3)
    stone_stele(m, grade, f, -49.2, False)
    black_frame(m, grade, f.at(half - 1.9, -4.6), f.at(half + 2, 1))
    black_frame(m, grade, f.at(-half + 1.9, -4.6), f.at(-half - 2, 1))
    keep_clear(m, grade, [f.at(-half + 1, -2.1), f.at(half - 1, -2.1), f.at(half - 1, -43.5), f.at(-half + 1, -42.8)])


SIGHTS = {'vasylieva-memorial': Sight('Меморіал жертвам масових розстрілів 1941 року, вулиця Васильєва, 15',
                                      WAY, build, reach=30)}
