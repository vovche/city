"""The common grave of soldiers in the Ruski Filvarky cemetery (Hrushevskoho 74): the gilded group on a hill of rock,
slabs with the names, and 65 m to the north-west a second row of them among ferns.

Not on the map: the way given is the cemetery itself, which no other model uses; nothing is replaced.
Photographs c12-hrush-74 (2016), places of the cameras from their files:
02 (827,1653): the group on a black plate of about 1.2 x 1.05 m, 1.4 m over the ground, on a heap of boulders painted
grey, broad on the left (3.1 x 2.5 m at its foot); a strip of gravel, whitewashed kerbs, sandy paths, a lawn in front on
the right, a flower bed behind on the right, a low black fence behind; a tall wreath on the shaded side of the rock.
01 (the same camera): a slab of grey chips in a black frame, about 1 x 1.4 m, lies with a slight slope behind a white
kerb; a strip of bare earth and the black fence behind it: sergeants. 03 (760,1611): a slab upon its black block among
ferns: privates. The sergeant's own white stone of 04 stands in cemetery_graves.py.
guess: the direction (the sun of 02 and 03 and the grid of the cemetery: the wreath looks north-east to the main path,
the rows run north-west); how the two cameras are joined (left as it is); the number of slabs (four and three); the far
ends of the bed and the fence; the back of the group. The place is sure within some 8 m; the second row stands 7 m
south-east of the camera of 03, clear of the graves of cemetery_graves.py.
Left out: the names on the slabs (lines only); of the ribbon on the wreath only the first word can be read.
"""
from memory_square_parts import draped
from sight_kit import Frame, Sight, keep_clear, leaves, sprout
from soldiers_memorial_figures import group
from soldiers_memorial_grave import west
from soldiers_memorial_parts import BLACK, GREEN, Plot, columbine, fence, kerb, names
from soldiers_memorial_rock import heap
from soldiers_memorial_wreath import offerings, tribute

ROWS = (-3.4, -6.05, -8.7, -11.35)                            # the slabs beside the rock: 1.6 m clear between them
CENTRE, ALONG, FERNS = (821.2, 1651.4), (.788, -.616), (766.0, 1616.0)
SIZE = 1.08                                                  # of the group, over the measures of its module
GRAVEL, SAND = 'floor_plaster_worn__8b8882', 'floor_plaster_worn__9a8a76'


def monument(m, plot):
    """The heap, the black plate, the two soldiers, flowers and the wreath."""
    y = plot.grade(*CENTRE)
    heap(m, plot, y)
    m.box(BLACK, CENTRE, plot.u, .6, .53, y + 1.15, y + 1.4)
    axis = lambda p, q: tuple(u * p + v * q for u, v in zip(plot.u, plot.v))
    right, near = axis(.766, -.643), axis(.643, .766)
    place = lambda f, h, u: (CENTRE[0] + SIZE * (right[0] * u + near[0] * f), y + 1.4 + SIZE * h,
                             CENTRE[1] + SIZE * (right[1] * u + near[1] * f))
    group(m, place, lambda n: (right[0] * n[2] + near[0] * n[0], n[1], right[1] * n[2] + near[1] * n[0]))
    if m.full:
        offerings(m, place)
    tribute(m, Frame(plot.at(1.1, .88), plot.at(1.41, .24)), 0, .03, plot.level(1.26, .56) + .03)
    m.solid(plot.at(-1.75, .15), plot.at(1.15, .15), 1.15, y - .5, y + 1.3)
    m.solid(plot.at(-.6, 0), plot.at(.6, 0), .5, y + 1.3, y + 3.4)


def yard(m, plot):
    """Gravel round the rock, sandy paths, whitewashed kerbs, the bed with the slabs, the fence."""
    draped(m, GRAVEL, plot.grade, [[plot.at(*p) for p in ((-2.15, -1.5), (1.98, -1.5), (.94, 2.2), (-2.15, 2.2))]], .03)
    for mat, *ring in ((SAND, -3.85, 5.0, 2.2, 4.3),
                       (SAND, -3.85, -2.27, -12.5, 2.2),
                       (SAND, .42, 2.4, -12.5, -1.5)):
        draped(m, mat, plot.grade, [plot.ring(*ring)], .03)
    kerb(m, plot, (2.04, -1.5), (1.0, 2.2), (5.0, 2.2))
    kerb(m, plot, (.8, 1.45), (1.11, 1.56))                # a short end that runs under the rock
    kerb(m, plot, (2.45, -12.4), (2.45, -1.43), (5.0, -1.43))
    kerb(m, plot, (-2.2, .95), (-2.2, -12.4), (.35, -12.4), (.35, -1.9), (-2.13, -1.9))
    kerb(m, plot, (-2.13, .95), (-1.75, .95))
    for k, b in enumerate(ROWS):
        names(m, Plot(plot.grade, plot.at(-.72, b), tuple(-v for v in plot.v)), 10 + k, 26 - k % 2)
    fence(m, plot, -3.95, -1.0, -12.4)
    for k in range(46 if m.full else 0):                   # columbines and tufts between the slabs
        a, b = -2.0 + 2.2 * (k * .618034 % 1), -2.1 - 10.1 * (k * .7548777 % 1)
        if min(abs(b - s) for s in ROWS) < .62 and a > -1.55:
            continue
        columbine(m, plot.at(a, b), plot.level(a, b), .4 + .3 * (k * .382 % 1), k)
        sprout(m, GREEN, plot.at(a, b), plot.level(a, b) - .02, .2, .16, 5, k)
    for a, b, r, h in ((-1.1, -2.4, .4, .4), (-.1, -2.35, .33, .3), (-1.8, -2.8, .3, .35)):
        leaves(m, plot.at(a, b), plot.level(a, b) - .03, r, h)
    for a, b in ((.3, 2.3), (.5, 1.9), (-1.6, 1.6), (-.9, 1.7), (2.1, 1.8), (3.0, 1.9), (3.9, 1.7), (-2.5, 2.8),
                 (.7, 3.2)):
        sprout(m, GREEN, plot.at(a, b), plot.level(a, b) - .01, .13, .1, 7, a)


def build(m, grade):
    plot = Plot(grade, CENTRE, ALONG)
    monument(m, plot)
    yard(m, plot)
    rest = Plot(grade, FERNS, ALONG)
    west(m, rest)
    keep_clear(m, grade, plot.ring(-4.3, 5.2, -12.9, 5.5))
    keep_clear(m, grade, rest.ring(-4.3, 5.5, -2.5, 4.5))


SIGHTS = {'soldiers-memorial': Sight('Братська могила воїнів на Руськофільварецькому кладовищі', 965528873, build,
                                     reach=-110)}
