"""What single houses of rows.py carry beyond the rules: gables, pediments, attics, plot walls.

Every function takes (mesh, outline, foot, floor, eave, top, ground) of the finished house.
"""
import details_boulevard
import details_corner
import details_market_back
import details_side
import details_square
import details_tatarska
import details_troitska
from armenian_north import dominikanska, three
import north_corner
import north_row
import piatnytska_east
import piatnytska_ends
import piatnytska_west
from consistory_front import consistory
from armenian_brick import unfinished
from court_front import court
from east_six import hotel, six
from east_twelve import twelve
from market_eight import market_eight
from market_fourteen import market_fourteen
from market_sixteen import market_sixteen
from market_three import market_three
from seminary_front import seminary
from town_kit import RUBBLE, WHITE, Hole, wall_to
from zarvanska_fifteen import fifteen as zarvanska_fifteen
from zarvanska_thirteen import thirteen as zarvanska_thirteen
from zarvanska_twelve import twelve as zarvanska_twelve
from zarvanska_upper import fourteen, sixteen


def plot_wall(m, ring, foot, floor, eave, top, grade):
    """Dominikanska 2: a plank gate and a stone wall with a tiled cap carry its street front on."""
    dominikanska(m, ring, foot, floor, eave, top, grade)
    f = wall_to(ring, (1, 0.5))
    corner, tile = -f.length / 2, 'roof_clay_tile__9a6248'

    def cap(s0, s1, y):
        for o0, o1 in ((-.75, -.35), (.05, -.35)):
            m.face(tile, [f.p(s0, y, o0), f.p(s1, y, o0), f.p(s1, y + .35, o1), f.p(s0, y + .35, o1)],
                   (f.n[0] * (o0 - o1), 1, f.n[1] * (o0 - o1)))

    for s0, s1, high in ((-1.3, 0, 3.1), (-6.6, -5.3, 3.1), (-9.6, -6.6, 2.3), (-12.6, -9.6, 2.3), (-15.6, -12.6, 2.3)):
        g = [grade(*f.at(corner + s, -.35)) for s in (s0, s1)]
        f.block(m, RUBBLE, corner + s0, corner + s1, min(g) - .5, max(g) + high, -.6, -.1)
        cap(corner + s0 - .05, corner + s1 + .05, max(g) + high)
    ground = grade(*f.at(corner - 3.3, -.35))
    f.block(m, 'wood_planks__4a3428', corner - 5.3, corner - 1.3, ground - .3, ground + 2.7, -.45, -.3)
    cap(corner - 5.3, corner - 1.3, ground + 2.7)
    m.solid(f.at(corner - 15.6, -.35), f.at(corner, -.35), .25, ground - 1, ground + 3.1)


def inn(m, ring, foot, floor, eave, top, grade):
    """White gable over the entrance of the wooden inn."""
    f = wall_to(ring, (0, -1))
    f.block(m, WHITE, -2.6, 2.6, floor - .4, eave + .2, .1, .7)
    f.shape(m, WHITE, [(-2.9, eave + .2), (2.9, eave + .2), (0, eave + 2.6)], .7, 2.4)
    for s in (-1, 1):
        m.face('roof_metal_tile__8f3a2c', [f.p(s * 3.3, eave - .05, .95), f.p(0, eave + 2.75, .95), f.p(0, eave + 2.75, -4.5), f.p(s * 3.3, eave - .05, -4.5)],
               (f.d[0] * s, 1.2, f.d[1] * s))
    m.panel(WHITE, f.at(-1.4, .72), f.at(1.4, .72), floor, floor + 2.7,
            [Hole(0, floor, 1.7, 2.4, .3, back='wood_planks__5a3a28', deep=.12)])


EXTRAS = {**details_troitska.EXTRAS, **details_tatarska.EXTRAS, **details_side.EXTRAS, **details_square.EXTRAS,
          **details_market_back.EXTRAS, **details_corner.EXTRAS, **details_boulevard.EXTRAS,
          82674988: north_row.corner_house, 274366873: north_row.passage_house,
          800120106: north_row.four_bays, 274366868: north_row.white_house, 274366871: north_row.gable_house,
          274366876: north_row.grey_house, 274366875: north_corner.corner,
          193652309: consistory, 82591708: market_fourteen, 234868829: market_sixteen,
          82674987: seminary, 193652264: court,
          193652295: plot_wall, 193652308: three, 193661528: inn,
          1332727721: sixteen, 1332727723: fourteen, 1332727722: zarvanska_twelve,
          193661500: market_eight, 193652285: market_three,
          475266435: six, 193652297: hotel, 193652290: twelve,
          193652296: piatnytska_east.one, 193661501: piatnytska_east.five, 193661517: piatnytska_east.seven,
          193652302: piatnytska_west.ten, 193652279: piatnytska_west.inn, 193652283: piatnytska_west.orange,
          193652286: piatnytska_west.pink, 193652266: piatnytska_ends.corner, 193652275: piatnytska_ends.two,
          193661529: piatnytska_ends.gallery, 193652303: piatnytska_ends.seven,
          193652270: zarvanska_thirteen, 193652298: zarvanska_fifteen,
          193652278: unfinished}
