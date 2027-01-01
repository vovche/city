"""The cut corner of Zarvanska 8: its door with a stair, the open balcony and the glazed one (t_013, t_014)."""
from rows_troitska import MINT
from town_kit import GLASS, IRON, RUBBLE, WHITE
from zarvanska_parts import BROWN, TIN, UPVC, around, glazed, jambs, railing, scroll

IVORY, SHUTTER, BLUE = 'plaster_worn__eceae2', 'wood_planks__5a3826', 'metal_painted__3c5a74'
MID, HIGH = 3.45, 7.05                               # the two string courses over the floor


def corner_front(m, f, floor, eave):
    """The cut corner: a carved door, an open balcony over it and a glazed one on top."""
    h = f.length / 2
    glazed(m, f, MINT, (-h, h), floor, floor + MID, [], [(0, floor, 1.3, 2.6, .05, SHUTTER, .22)])
    door = [(0, floor + MID + .14, 1.2, 2.5, 0, BROWN, ())]
    glazed(m, f, IVORY, (-h, h), floor + MID, floor + HIGH, door)
    glazed(m, f, IVORY, (-h, h), floor + HIGH, eave, [(0, floor + 7.2, 1.2, 2.4, 0, BROWN, ())])
    jambs(m, f, 0, floor + MID + .14, 1.2, 2.5, .12, .035, IVORY)
    jambs(m, f, 0, floor, 1.3, 2.6, .1, .04, IVORY)
    if m.full:
        leaves(m, f, floor)
    low, high = floor + MID + .13, floor + HIGH + .02
    f.block(m, IRON, -1.2, 1.2, low - .12, low, -.03, 1.12)
    railing(m, f, around(0, 1.17, 1.08), low, 1.02, .19, IRON, True)
    f.block(m, BLUE, -1.11, 1.11, low + .12, low + .9, .98, 1.02)
    valance(m, f, low - .12)
    for s in (-1.15, 1.15):
        scroll(m, f, s, low - .12, 1.0, 1.55)
    aerial(m, f, floor + 4.1)
    veranda(m, f, high, floor + 9.78)


def leaves(m, f, floor):
    """Two carved leaves with a bow over the panels."""
    f.block(m, BROWN, -.035, .035, floor + .03, floor + 2.55, -.21, -.14)
    for u in (-1, 1):
        for low, high in ((.14, .85), (1.0, 2.25)):
            f.block(m, 'wood_planks__6b4630', u * .35 - .22, u * .35 + .22, floor + low, floor + high, -.21, -.165)
        bow = [(u * (.14 + .09 * k), floor + 2.33 - .02 * k * k) for k in range(6)]
        for p, q in zip(bow, bow[1:]):
            m.beam(BROWN, f.p(p[0], p[1], -.16), f.p(q[0], q[1], -.16), .06)
        m.beam(IRON, f.p(u * .1, floor + 1.02, -.13), f.p(u * .1, floor + 1.22, -.13), .035)


def aerial(m, f, y):
    """A mast with two arms of a television aerial beside the balcony (t_013, t_014)."""
    for s, high in ((.86, 2.3), (1.05, 2.6)) if m.full else ():
        m.beam(IRON, f.p(s, y, .1), f.p(s, y + high, .1), .035)
    for k, reach in ((1.75, .75), (1.4, .55)) if m.full else ():
        m.beam(IRON, f.p(1.05, y + k, .1), f.p(1.05, y + k - .08, .1 + reach), .025)
        for u in range(5):
            o = .2 + (reach - .15) * u / 4
            m.beam(IRON, f.p(.93, y + k - .1 * o, o), f.p(1.17, y + k - .1 * o, o), .015)


def valance(m, f, y):
    """The corrugated apron that hangs from the lower balcony."""
    f.block(m, IRON, -1.2, 1.2, y - .1, y, .98, 1.1)
    for k in range(17) if m.full else ():
        s = -1.15 + 2.3 * k / 16
        f.block(m, UPVC, s - .06, s + .06, y - .2, y - .07, 1.08, 1.12)


def veranda(m, f, y, top):
    """A slab on two stubs, a lattice before a boarded parapet, white glazing and a tin roof."""
    f.block(m, IVORY, -1.2, 1.2, y - .14, y, -.03, 1.12)
    for s in (-.75, .75):
        f.block(m, IVORY, s - .11, s + .11, y - .36, y - .13, -.03, .92)
    f.block(m, 'plaster_worn__9fb0b4', -1.11, 1.11, y - .01, y + 1.08, -.03, .96)
    railing(m, f, around(0, 1.17, 1.08), y, 1.04, .19, IRON, True)
    f.block(m, 'glass__93a4ab', -1.07, 1.07, y + 1.07, top - .02, -.03, .9)
    f.block(m, WHITE, -1.15, 1.15, y + 1.07, y + 1.17, -.03, 1.0)
    f.block(m, WHITE, -1.15, 1.15, top - .1, top, -.03, 1.0)
    f.block(m, TIN, -1.22, 1.22, top - .005, top + .06, -.03, 1.2)
    if not m.full:
        return
    f.block(m, WHITE, -1.13, 1.13, top - .62, top - .54, .85, .97)
    for s in (-1.1, -.5, .5, 1.1):
        f.block(m, WHITE, s - .045, s + .045, y + 1.16, top - .09, .86, .97)
    f.block(m, WHITE, -.035, .035, y + 1.16, top - .6, .86, .96)
    for s in (-.24, .24):
        f.block(m, GLASS, s - .12, s + .12, y + 1.24, top - .68, .8, .93)
    for s in (-1.1, 1.1):
        f.block(m, WHITE, s - .045, s + .045, y + 1.16, top - .09, .3, .38)
    f.block(m, WHITE, -1.13, -1.05, top - .62, top - .54, 0, .9)
    f.block(m, WHITE, 1.05, 1.13, top - .62, top - .54, 0, .9)


def porch(m, f, foot, floor, grade):
    """The landing before the corner door with steps down to the right along the wall."""
    f.block(m, RUBBLE, -1.22, .85, foot, floor - .03, -.02, 1.3)
    ground = min(grade(*f.at(s, .7)) for s in (1, 2))
    n = max(2, round((floor - ground) / .17))
    for k in range(1, n):
        f.block(m, RUBBLE, .85 + .3 * (k - 1), .85 + .3 * k, foot, floor - .03 - (floor - ground) * k / n, .1, 1.25 + .03 * k)
    railing(m, f, [(-1.17, .1), (-1.17, 1.24), (-.1, 1.24)], floor - .03, .95, .16, IRON, True)
    end = .85 + .3 * (n - 1)
    m.solid(f.at(-1.17, 1.24), f.at(-.1, 1.24), .06, foot, floor + .95)
    m.deck(.55, (*f.at(end + .35, .7), ground), (*f.at(.85, .7), floor - .03), (*f.at(-1.2, .7), floor - .03))
