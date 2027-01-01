"""College of food industry at Suvorova street 2, a former convent and school for noble girls, with its yard buildings.

OpenStreetMap relation 3654243: outer way 274499178, closed courtyard 274499179. Certain: cameras fitted to photographs
00, 03, 04 and 07 agree with this outline within a few pixels, and with one set of heights on all its sides: sills 4.88
and 9.85, belt 8.7 to 9.1, cornice from 12.4, eave 13.4 m over one zero line. The two storeys keep their level while the
ground rises from the south-western corner to the north-eastern one, so the foot grows from half a metre to a storey.
State of 2016 and 2017: red sheet roof on the front, the wing and the northern range, grey slate and open rafters on the
western range and the southern projection. The zero line is 87.0 m: the front stands in the terrain as on photograph 02.
The western side, the boiler house and the meadow stand on a terrace (00, 03, 05, 07) that the 30 m terrain model lets
slide down by up to 3 m: an entry in the pads of site.json raises it to 87.3 to 87.7 m along the walls.
guess: the roofs' ridges, the closed courtyard, the sides that look at the southern yard. Outline © OpenStreetMap
contributors, ODbL.
"""
import food_college_front as street
import food_college_near as near
import food_college_yard as yard
from food_college_parts import (BELT, CORNICE, EAVE, FOOTING, PALE, PEACH, RED, SLATE, WHITE, YELLOW, Rect,
                                Wall, eaves, roofs, sweep)
from sight_kit import Sight, bush, keep_clear, leaves, old_roofs, outline

WAY, COURT = 274499178, 274499179
ZERO = 87.0
CORNERS = (2, 18, 17, 14, 13, 12, 11, 10, 9, 8, 7, 5, 4, 3)   # of the mapped ring, without its tiny steps


class Grid:
    """Metres along the northern wall (u, from the north-western corner) and square to it to the south (v)."""

    def __init__(self, origin, east):
        self.o = origin
        long = ((east[0] - origin[0]) ** 2 + (east[1] - origin[1]) ** 2) ** .5
        self.d = (east[0] - origin[0]) / long, (east[1] - origin[1]) / long

    def __call__(self, p):
        x, z = p[0] - self.o[0], p[1] - self.o[1]
        return x * self.d[0] + z * self.d[1], z * self.d[0] - x * self.d[1]

    def back(self, u, v):
        return self.o[0] + u * self.d[0] - v * self.d[1], self.o[1] + u * self.d[1] + v * self.d[0]


def mouldings(m, walls):
    """Belt and cornice round the house, broken by the middle part of the front and the link of the projection."""
    front = walls[9]
    s0, s1 = street.MID
    side, start = walls[3], yard.LINK
    first = [front.at(s1), *(w.a for w in walls[10:]), *(w.a for w in walls[:4])]
    block = [side.at(start, -.6), side.at(start, .1), side.at(side.length, .1), *(w.a for w in walls[5:10]),
             front.at(s0)]
    for path in (first, block):
        sweep(m, WHITE, path, BELT, ZERO)
        sweep(m, WHITE, path, CORNICE, ZERO)
        eaves(m, path, ZERO)


def ranges(grid, walls):
    """The roofs over the ranges of the plan."""
    p = [grid(w.a) for w in walls]
    # The walls are a little askew: every range reaches to the farther end of its wall, so no slit opens at an eave.
    across = lambda pick, *ks: pick(p[k][0] for k in ks)
    along = lambda pick, *ks: pick(p[k][1] for k in ks)
    north, west, south, mid = 0, across(min, 1, 2), along(max, 2, 3), across(min, 3, 4)
    far, block, deep = along(max, 4, 5), across(max, 5, 6), along(max, 6, 7)
    inner, end, east = across(min, 7, 8), along(max, 8, 9), across(max, 9, 10)
    top, wing, link = along(min, 10, 11), across(min, 11, 12), along(max, 12, 13)
    court = [grid(q) for q in outline(COURT)]
    (c0, c1), (r0, r1) = ((max(v for v in line if v < min(line) + 1), min(v for v in line if v > max(line) - 1))
                          for line in zip(*court))
    s0, s1 = street.MID
    v0, v1 = (grid(walls[9].at(s))[1] for s in (s1, s0))
    return [Rect(west, c0, north, south, SLATE), Rect(c1, east, top, end, RED), Rect(west, east, north, r0, RED),
            Rect(west, east, r1, south, SLATE), Rect(mid + 1.2, east, r1, deep, SLATE),
            Rect(wing, east, top, link, RED),
            Rect(mid - .1, block, p[3][1] + yard.LINK, far, SLATE), Rect(mid + 3.6, block, deep, far, SLATE),
            Rect(mid, block, p[3][1] + yard.STEP + .4, far, SLATE, yard.LOW_EAVE, .45), Rect(inner, east, r1, end, RED),
            Rect(east - street.BACK, east + street.FACE, v0, v1, RED, EAVE + street.HIGH)]


def garden(m, front, grade):
    """The bed beside the drive (photograph 04): a white kerb, a dense hedge, low leaves before it."""
    a, b, near_side = 6.0, 57.0, 9.9
    count = 14 if m.full else 5
    for k in range(count):
        s0, s1 = (a + (b - a) * q / count for q in (k, k + 1))
        ends = [(s, front.ground(grade, s, near_side) - .12, near_side) for s in (s0, s1 + .01)]
        front.beam(m, 'plaster_worn__dcdad2', *ends, .16, .55)
    for k in range(34):
        s = a + 1.0 + (b - a - 2) * k / 33
        bush(m, front.at(s, near_side + 1.7), 1.35 + .35 * (k * .618 % 1))
    for k in range(17) if m.full else ():
        s = a + .8 + (b - a - 1.6) * (k + .3 * (k * .618 % 1)) / 17
        c = front.at(s, near_side + .65)
        leaves(m, c, grade(*c) - .05, .42, .5, ('plain__4c6b34', 'plain__5d7a3c')[k % 2])


def open_ground(m, grid, front, grade):
    """No trees of the generator inside the house, on the meadow before the northern side and before the walls."""
    boxes = [(-.5, 60, -.5, 58), (38, 60, -25, 0), (45, 60, 58, 82.5), (17, 25, 58, 68), (-14, 0, -8, 62),
             (0, 38, -24, -.5), (0, 17, 56, 70), (25, 45, 58, 72)]
    for u0, u1, v0, v1 in boxes:
        keep_clear(m, grade, [grid.back(*p) for p in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))])
    keep_clear(m, grade, [front.at(s, o) for s, o in ((0, 0), (107, 0), (107, 14), (0, 14))])


def build(m, grade):
    ring = outline(WAY)
    points = [ring[k] for k in CORNERS]
    walls = [Wall(a, b, ZERO) for a, b in zip(points, points[1:] + points[:1])]
    north, west, south, side, end, flank, back, inner, tail, front, top, wing, step, link = walls
    grid = Grid(points[1], points[0])
    yard.north(m, north, grade)
    yard.west(m, west, grade)
    yard.south(m, south, grade)
    yard.projection(m, side, grade)
    yard.plain(m, end, grade, (2.2, 5.4), PEACH, FOOTING, 3.9)
    yard.plain(m, flank, grade, (2.6, 6.6), PEACH, FOOTING)
    yard.plain(m, back, grade, (2.4, 6.2, 10.0, 13.8, 17.6), YELLOW, FOOTING)
    yard.plain(m, inner, grade, (3.0, 7.0, 11.0, 15.0, 19.0, 22.0), YELLOW, FOOTING)
    yard.plain(m, tail, grade, (3.0, 7.3, 11.6), PALE, FOOTING, 4.6, 'wood_planks__4a2a22')
    street.front(m, front, grade)
    yard.plain(m, top, grade, (2.8, 7.9, 13.2, 18.4), YELLOW, FOOTING, 4.7)
    yard.wing(m, wing, grade)
    yard.plain(m, step, grade, (), YELLOW, FOOTING, 4.7)
    yard.link(m, link, grade)
    mouldings(m, walls)
    street.top(m, front)
    roofs(m, ranges(grid, walls), grid.back, ZERO)
    inside = old_roofs.outward(old_roofs.clean(outline(COURT)))[::-1]
    for a, b in zip(inside, inside[1:] + inside[:1]):
        yard.court(m, Wall(a, b, ZERO), grade)
    sweep(m, WHITE, inside, CORNICE, ZERO, closed=True)
    eaves(m, inside, ZERO, closed=True)
    for w in walls:
        w.solid(m, 0, w.length, min(w.ground(grade, s) for s in (0, w.length / 2, w.length)) - 1, 13)
    near.build(m, grade, ZERO, grid)
    street.drive(m, front, grade)
    garden(m, front, grade)
    open_ground(m, grid, front, grade)


SIGHTS = {'food-college': Sight('Коледж харчової промисловості на вулиці Суворова, 2', WAY, build,
                                replaces=(WAY, COURT, near.HALL, near.BOILER, near.CHIMNEY, near.SHED), reach=70)}
