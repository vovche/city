"""The long low shed behind Tatarska 17: whitewashed walls, a mossy slate roof, its near end open on posts.

s_124: right of number 17 the lean of the roof runs over two posts to a white end wall; the camera, solved from the front of
number 17, puts this outline on the shed and not on the taller house behind it. cbell_004: the east end from the
minaret, low eaves with dark openings and white piers under them.
A guess: the north and east walls, the western half of the south wall, hidden by trees.
"""
from bastion_kit import fresh, sheet
from market_back_kit import HOLLOW, Plan, foot_of, raw, rough
from town_kit import Frame

LIME, SLATE, WOOD = 'plaster_worn__c6c1ba', 'roof_slate__65635a', 'wood_planks__5a5148'
LEAN, LONG, WIDE, CREST = 5.65, 23.15, 9.6, 7.4             # metres along and across the shed
EDGE, RISE = 1.5, 1.45                                      # the low edge of the open end, the ridge over the eaves


def shed(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    plan = Plan((-85.3, -159.3), (-63.0, -153.0))
    south, east, north, west = walls = plan.walls(LEAN, LONG, 0, WIDE)
    foot, ridge = foot_of(walls, grade), eave + RISE
    high = lambda b: eave + RISE * b / CREST if b < CREST else ridge - (ridge - eave - .15) * (b - CREST) / (WIDE - CREST)
    holes = [*rough((9.9, 13.6), foot + .9, 1.5, eave - foot - 1.05), *rough((2.4,), foot + .9, 1.1, eave - foot - 1.1)]
    raw(m, south, LIME, foot, eave + .1, holes)
    raw(m, north, LIME, foot, eave)
    for f, turn in ((west, 1), (east, -1)):
        raw(m, f, LIME, foot, eave)
        end, crest = (turn * WIDE / 2, high(WIDE) - .06), (turn * (CREST - WIDE / 2), ridge - .06)
        f.shape(m, LIME, [(-WIDE / 2, eave), (WIDE / 2, eave), *((end, crest) if turn > 0 else (crest, end))], 0)
    over = .35
    sheet(m, SLATE, [plan.at(a, b) for a, b in ((LEAN - .2, -over), (LONG + over, -over), (LONG + over, 6.04),
                                               (LEAN - .2, 6.04))], [high(-over)] * 2 + [high(6.04)] * 2)
    sheet(m, SLATE, [plan.at(a, b) for a, b in ((-over, EDGE - .3), (LEAN - .2, EDGE - .3), (LEAN - .2, 6.04), (-over, 6.04))],
          [high(EDGE - .3)] * 2 + [high(6.04)] * 2)
    sheet(m, SLATE, [plan.at(a, b) for a, b in ((LEAN - .2, 6.04), (LONG + over, 6.04), (LONG + over, CREST),
                                               (LEAN - .2, CREST))], [high(6.04)] * 2 + [ridge] * 2)
    sheet(m, SLATE, [plan.at(a, b) for a, b in ((LEAN - .2, CREST), (LONG + over, CREST), (LONG + over, WIDE + over),
                                               (LEAN - .2, WIDE + over))], [ridge] * 2 + [high(WIDE + over)] * 2)
    (x0, z0), (x1, z1) = plan.at(LEAN - .2, CREST), plan.at(LONG + over, CREST)
    m.beam('stone_plinth__8f8c82', (x0, ridge + .04, z0), (x1, ridge + .04, z1), .3, .08)
    porch(m, plan, high, grade)


def porch(m, plan, high, grade):
    """The open end: whitened posts, a beam along the slope and one under the low edge."""
    for a, b in ((0, EDGE), (0, 3.7), (0, 5.85), (2.9, EDGE), (2.9, 5.85)):
        x, z = plan.at(a, b)
        m.box(LIME, (x, z), plan.e, .11, .11, grade(x, z) - .5, high(b) - .22)
    f = Frame(plan.at(0, EDGE), plan.at(0, 6.04))
    for a in (0, 2.9):
        (x0, z0), (x1, z1) = plan.at(a, EDGE), plan.at(a, 6.04)
        m.beam(WOOD, (x0, high(EDGE) - .17, z0), (x1, high(6.04) - .17, z1), .12, .16)
    for b in (EDGE, 5.85):
        (x0, z0), (x1, z1) = plan.at(-.2, b), plan.at(LEAN, b)
        m.beam(WOOD, (x0, high(b) - .3, z0), (x1, high(b) - .3, z1), .12, .14)
    m.solid(f.a, f.b, .15, grade(*f.a) - .5, high(0))
