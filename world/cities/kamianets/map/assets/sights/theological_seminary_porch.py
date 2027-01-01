"""Steps of the main door, the southern porch with its stair, the fence beside it (photograph a-shev-13/02).

guess: the steps of the main door, the number of steps and the depth of the porch, the length of the fence."""
from boys_gymnasium_kit import quad
from sight_kit import Frame, Hole, flight
from theological_seminary_parts import PL, WHITE

STONE, SLAB = 'limestone_slab__9b9689', 'stone_plinth__a8a294'
GREEN, IRON, CAP = 'plaster_worn__a5c3b4', 'metal_painted__1f2322', 'plaster_worn__c9d3ca'
AXIS, WIDE, DEEP = 6.42, 2.0, 2.3                        # door of the porch from the corner, half width, how far it stands out


def doorstep(m, grade, f, top):
    """A landing and one straight flight down to the footway."""
    low = grade(*f.at(0, 2.4))
    f.block(m, 'stone_plinth__8d897d', -1.25, 1.25, low - .8, top + .02, -.3, 1.0)
    n = max(1, round((top - low) / .16))
    flight(m, 'stone_plinth__8d897d', f.at(0, 1.0 + .3 * n), f.at(0, 1.0), 1.25, low, top, grade=grade)
    m.deck(1.2, (*f.at(0, 0), top), (*f.at(0, 1.05), top))


def porch(m, grade, f):
    """A landing under a flat canopy, stairs away from the wall, an open arch under the landing, close to the house."""
    s = AXIS - f.length / 2
    low = grade(*f.at(s, 6))
    a, b = s - WIDE, s + WIDE
    vault(m, f, a, b, low - 1)
    f.block(m, SLAB, a - .05, b + .05, PL - .12, PL + .02, .01, DEEP)
    n = max(2, round((PL - low) / .16))
    end = DEEP + .3 * n
    flight(m, 'stone_plinth__8d897d', f.at(s, end), f.at(s, DEEP), WIDE - .3, low, PL + .02, grade=grade)
    m.deck(WIDE, (*f.at(s, 0), PL + .02), (*f.at(s, DEEP + .05), PL + .02))
    for k in (-1, 1):
        cheek(m, grade, f, s + k * (WIDE - .15), low, end)
        c = s + k * (WIDE - .22)
        f.block(m, WHITE, c - .2, c + .2, PL - .02, PL + 3.42, DEEP - .5, DEEP - .1)
        m.solid(f.at(c - .2, DEEP - .3), f.at(c + .2, DEEP - .3), .2, PL, PL + 3.4)
    f.block(m, WHITE, a - .15, b + .15, PL + 3.4, PL + 3.62, .1, DEEP + .1)
    f.block(m, 'roof_tin__74787a', a - .2, b + .2, PL + 3.62, PL + 3.68, .1, DEEP + .15)
    door(m, f, s)


def vault(m, f, a, b, low):
    """The body of the landing with a passage right through it, .2 to 1.2 m from the house (02)."""
    top = PL - .12
    for s, deep, one, two in ((a, b - a, 0, DEEP), (b, 0, DEEP, 0)):
        middle = .7 - DEEP / 2 if s == a else DEEP / 2 - .7
        m.panel(STONE, f.at(s, one), f.at(s, two), low, top, [Hole(middle, low, 1.0, top - .85 - low, .5, 'open', deep)])
    m.panel(STONE, f.at(a, DEEP), f.at(b, DEEP), low, top)


def cheek(m, grade, f, s, low, end):
    """The stone side of the stair with an iron rail."""
    line = [(DEEP, low - 1), (end, low - 1), (end, low + .25), (DEEP, PL + .2)]
    side = Frame(f.at(s, 0), f.at(s, 1))
    figure = [(o - .5, y) for o, y in line]
    side.shape(m, STONE, figure, .15, .3)
    m.solid(f.at(s, 0), f.at(s, end), .15, low - .5, PL + .9)
    if m.full:
        m.beam(IRON, f.p(s, PL + 1.0, DEEP - .1), f.p(s, low + 1.05, end), .05)
        for k in range(6):
            o = DEEP + (end - DEEP) * (k + .2) / 5.4
            y = PL + .2 + (low + .05 - PL) * (o - DEEP) / (end - DEEP)
            m.beam(IRON, f.p(s, y - .1, o), f.p(s, y + .8, o), .035)


def door(m, f, s):
    """The dark red double door in a white frame."""
    y = PL + .02
    f.block(m, WHITE, s - 1.2, s + 1.2, y, y + 2.85, .02, .12)
    quad(m, f, 'wood_planks__4f1d20', s - .95, s + .95, y, y + 2.6, .15)
    for a in (-.88, -.04, .04, .88) if m.full else ():
        f.block(m, 'wood_planks__431719', s + a - .05, s + a + .05, y, y + 2.55, .13, .19)


def fence(m, grade, f):
    """From the corner of the house southwards: pale green posts and an iron grille on a low stone wall."""
    h = f.length / 2
    posts = [h + .5, h + 6.4, h + 12.3]
    for s in posts:
        y = grade(*f.at(s, -.3))
        f.block(m, GREEN, s - .28, s + .28, y - .8, y + 2.2, -.58, -.02)
        f.block(m, CAP, s - .34, s + .34, y + 2.2, y + 2.32, -.64, .04)
        m.solid(f.at(s - .28, -.3), f.at(s + .28, -.3), .28, y - .5, y + 2.3)
    for a, b in zip(posts, posts[1:]):
        ground = [grade(*f.at(s, -.3)) for s in (a, (a + b) / 2, b)]
        top = max(ground) + .55
        f.block(m, STONE, a + .28, b - .28, min(ground) - .8, top, -.5, -.1)
        m.solid(f.at(a, -.3), f.at(b, -.3), .2, min(ground) - .5, top + 1.5)
        if not m.full:
            continue
        for y in (.12, .75, 1.35):
            m.beam(IRON, f.p(a + .28, top + y, -.3), f.p(b - .28, top + y, -.3), .04)
        n = round((b - a - .56) / .24)
        for k in range(1, n):
            s = a + .28 + (b - a - .56) * k / n
            m.beam(IRON, f.p(s, top + .02, -.3), f.p(s, top + 1.42, -.3), .022)
