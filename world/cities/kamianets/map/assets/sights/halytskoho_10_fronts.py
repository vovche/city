"""The fronts of the corner house: Lesi Ukrainky street (west), Danyla Halytskoho street (north), the gap in the
south."""
from halytskoho_10_parts import (BLACK, BROWN, CREAM, DARKWOOD, DUSK, FOOT, GLASS, GREY, IRON, MAUVE, ORANGE, PLASTIC,
                                 ROSE,
                                 SALMON, SHEET, SHUTTER, STONE, TILE, WHITE, bricked_window, dado, grille, hood,
                                 low_trim,
                                 low_window, mouldings, pilaster, quoins, round_trim, round_window, shutter)
from shevchenka_17_kit import rail
from sight_kit import shade

LOW, TOP = 2.97, 7.58
WEST = (2.8, 7.55, 10.45, 13.37, 17.97)
NORTH = (2.91, 5.35, 9.37, 12.38, 15.36)
SOUTH = (2.98, 5.95, 8.92)
OUT = .07                                                   # a corner pilaster stands so far before the wall


def plinth(m, f, spans, mat, y=-.005):
    for a, b in spans:
        f.block(m, mat, a, b, FOOT, y, 0, .09)
        if m.full and mat == TILE:                          # the joints of the grey tiles
            for k in range(1, round((b - a) / .45)):
                rail(m, f, shade(TILE, .8), a + .45 * k - .006, a + .45 * k + .006, FOOT, y - .01, 0, .094)


def glazed_door(m, f, s, half, y, top):
    """A white door: a pane above, a panel below."""
    if not m.full:
        f.block(m, PLASTIC, s - half, s + half, y, y + .8, 0, .05)
        return
    o, back = -.3, -.39
    for a, b, c, d in ((s - half, s - half + .16, y, top), (s + half - .13, s + half, y, top),
                       (s - half, s + half, top - .17, top), (s - half, s + half, y, y + .1),
                       (s - half, s + half, .4, .52)):
        rail(m, f, PLASTIC, a, b, c, d, back, o)
    f.block(m, shade(PLASTIC, .95), s - half + .1, s + half - .1, y + .05, .45, back, o - .03)
    f.tube(m, PLASTIC, [(s - half + .2, .5, o + .04), (s - half + .2, .72, o + .04)], .03)


def steps(m, f, s0, s1, top, count, grade, mat=TILE, tread=.34, spread=.2):
    """Low steps before a door, the upper one as wide as a landing."""
    low = min(grade(*f.at(s, tread * count)) for s in (s0, s1)) - f.y
    high = (top - low) / count
    for k in range(count):                                  # k = 0 is the landing
        reach = tread * (k + 1) + .25
        f.block(m, mat, s0 - spread * k, s1 + spread * k, FOOT, top - high * k - .003 * k, .02, reach)
    m.deck((s1 - s0) / 2, (*f.at((s0 + s1) / 2, -.1), f.y + top), (*f.at((s0 + s1) / 2, tread + .25), f.y + top),
           (*f.at((s0 + s1) / 2, tread * count + .45), f.y + low))


def ramp(m, f, s0, s1, s2, top, out, grade):
    """A tiled landing from s0 to s1 before the shop door and its slope down to the right along the wall (00)."""
    low, tile = min(grade(*f.at(s2, o)) for o in (0, out)) - f.y, shade(TILE, 1.08)
    f.block(m, TILE, s0, s1, FOOT, top, .02, out)
    slope = [f.p(s1, top, .02), f.p(s2, low, .02), f.p(s2, low, out), f.p(s1, top, out)]
    m.face(tile, slope, (0, 1, 0))
    m.face(TILE, [slope[2], slope[3], f.p(s1, FOOT, out), f.p(s2, FOOT, out)], f.f.out)
    m.face(TILE, [slope[1], slope[2], f.p(s2, FOOT, out), f.p(s2, FOOT, .02)], (f.f.d[0], 0, f.f.d[1]))
    for k in range(1, 5) if m.full else ():                 # joints of the tiles in front
        s = s0 + (s1 - s0) * k / 5
        rail(m, f, shade(TILE, .8), s - .006, s + .006, FOOT, top - .01, out, out + .004)
    half, y = out / 2 - .02, f.y + top
    m.deck(half, (*f.at(s0, out / 2), y), (*f.at(s1, out / 2), y), (*f.at(s2, out / 2), f.y + low))
    foot = grade(*f.at((s0 + s1) / 2, out + .4))
    m.deck((s1 - s0) / 2, (*f.at((s0 + s1) / 2, -.1), y), (*f.at((s0 + s1) / 2, out), y),
           (*f.at((s0 + s1) / 2, out + .4), foot))


def west_front(m, f, grade):
    """Three painted parts parted by white quoins; two doors, two wide shutters, a window with a closed shutter."""
    end, a0, a1, b0, b1 = f.length, 4.72, 5.7, 15.17, 16.01
    upper = [round_window(m, f, s, bars=False) for s in WEST]
    for s in WEST:
        round_trim(m, f, s, WHITE)
        hood(m, f, s, WHITE if a1 < s < b0 else STONE)
    f.panel(m, ORANGE, 0, a1, LOW, TOP, upper[:1], WHITE)
    f.panel(m, ROSE, a1, b0, LOW, TOP, upper[1:4], WHITE)
    f.panel(m, ORANGE, b0, end, LOW, TOP, upper[4:], WHITE)
    window = low_window(m, f, 2.87, CREAM, back=shade(SHUTTER, .9))
    f.panel(m, MAUVE, 0, a1, FOOT, LOW, [window], CREAM)
    low_trim(m, f, 10.55, .51, .82, -.02, 2.2, WHITE)
    middle = [shutter(m, f, 6.87, 8.62, 0, 2.58), shutter(m, f, 10.04, 11.06, -.25, 2.1, False),
              shutter(m, f, 12.32, 14.07, 0, 2.58)]
    f.panel(m, ROSE, a1, b0, FOOT, LOW, middle, WHITE)
    low_trim(m, f, 17.92, .56, .82, -.02, 2.12, WHITE)
    glazed_door(m, f, 17.92, .56, -.25, 2.02)
    f.panel(m, MAUVE, b0, end, FOOT, LOW, [f.opening(17.92, -.25, 1.12, 2.27, back=GLASS, deep=.4)], WHITE)
    for a, b in ((a0, a1), (b0, b1)):
        quoins(m, f, a, b, WHITE, 0, 2.95)
        quoins(m, f, a, b, WHITE, 3.28, 7.12)
    quoins(m, f, -OUT, .84, CREAM, 0, 2.95, OUT, shade(CREAM, .8))
    f.block(m, WHITE, 19.8, end + OUT, 0, 2.95, 0, OUT)
    pilaster(m, f, 0, .78, STONE, shade(STONE, .93), (OUT, 0))
    pilaster(m, f, 19.8, end, STONE, shade(STONE, .93), (0, OUT))
    mouldings(m, f, (WHITE, STONE), ((0, a0 + .02, 1), (a0 + .02, b0 + .02, 0), (b0 + .02, end, 1)),
              ((0, .84, 1, (1, 0)), (a0 - .03, a1 + .03, 0, (0, 0)), (b0 - .03, b1 + .03, 0, (0, 0)),
               (19.76, end, 1, (0, 1))),
              (1, 1))
    dado(m, f, [s + k * .69 for s in WEST[1:4] for k in (-1, 1)], WHITE)
    dado(m, f, [s + k * .69 for s in (WEST[0], WEST[4]) for k in (-1, 1)], STONE)
    plinth(m, f, ((-.09, 9.99), (11.11, 17.34), (18.5, end + .09)), TILE)
    steps(m, f, 9.6, 11.5, -.25, 2, grade)
    ramp(m, f, 16.75, 18.55, 19.85, -.25, 1.0, grade)


def gateway(m, f, s):
    """The old double door under three panes: carved panels below, bare boards (01)."""
    low_trim(m, f, s, .74, 1.02, -.02, 1.98, STONE)
    if m.full:
        o, back = -.12, -.24
        rows = ((s - .74, s + .74, 1.32, 1.46, .07), (s - .74, s + .74, 1.78, 1.9, .02),
                (s - .74, s - .64, -.49, 1.8, .02),
                (s + .64, s + .74, -.49, 1.8, .02), (s - .24, s - .19, 1.46, 1.8, 0),
                (s + .19, s + .24, 1.46, 1.8, 0),
                (s - .035, s + .035, -.45, 1.32, .035))
        for a, b, c, d, more in rows:
            rail(m, f, BROWN, a, b, c, d, back, o + more)
        f.block(m, shade(BROWN, .9), s - .64, s + .64, -.48, 1.33, back, o - .05)
        for k in (-1, 1):
            for c, d in ((-.4, .1), (.2, .55), (.65, 1.22)):
                a, b = sorted((s + k * .1, s + k * .58))
                f.block(m, BROWN if c > 0 else shade(BROWN, .7), a, b, c, d, back, o - .025)
                f.block(m, shade(BROWN, .85), a + .06, b - .06, c + .06, d - .06, back, o - .01)
        f.tube(m, IRON, [(s + .08, .55, o + .02), (s + .08, .82, o + .02)], .03)
    else:
        f.block(m, BROWN, s - .74, s + .74, -.45, 1.4, 0, .05)
    return f.opening(s, -.5, 1.48, 2.46, .1, GLASS, .26)


def shop_door(m, f, s0, s1, y, top):
    """Of 01: a white frame, a brown door between two narrow lights."""
    if m.full:
        o, back = -.2, -.33
        for a, b, c, d in ((s0, s0 + .08, y, top), (s1 - .08, s1, y, top), (s0, s1, top - .22, top),
                           (s0 + .38, s0 + .45, y, top),
                           (s1 - .52, s1 - .45, y, top)):
            rail(m, f, PLASTIC, a, b, c, d, back, o)
        for a, b in ((s0 + .06, s0 + .39), (s1 - .46, s1 - .06)):
            f.block(m, PLASTIC, a, b, y, .62, back, o - .03)
        f.block(m, DARKWOOD, s0 + .44, s1 - .51, y, top - .2, back, o - .06)
        for c, d in ((.05, .85), (1.0, 1.75)):
            f.block(m, shade(DARKWOOD, 1.25), s0 + .54, s1 - .61, c, d, back, o - .045)
        f.tube(m, ZINC_HANDLE, [(s0 + .5, .8, o - .02), (s0 + .5, 1.0, o - .02)], .025)
    else:
        f.block(m, PLASTIC, s0, s1, y, .62, 0, .05)
        f.block(m, DARKWOOD, s0 + .4, s1 - .5, y, top - .2, 0, .06)
    return f.opening((s0 + s1) / 2, y, s1 - s0, top - y, deep=.35)


ZINC_HANDLE = 'metal_painted__b9bcbd'


def awning(m, f, s0, s1):
    """The lean-to of dark tin over the shop door, white cheeks at its ends."""
    high, low, out = 2.9, 2.42, .85
    top = [f.p(s0, high, .02), f.p(s1, high, .02), f.p(s1, low, out), f.p(s0, low, out)]
    m.face('roof_metal_tile__3b2b2a', top, (f.f.out[0], 1, f.f.out[2]))
    m.face(PLASTIC, [(x, y - .05, z) for x, y, z in top], (0, -1, 0))
    m.face(SHEET, [top[3], top[2], *((x, y - .05, z) for x, y, z in (top[2], top[3]))], f.f.out)
    for s, sign in ((s0, -1), (s1, 1)):
        for k in (1, -1):
            m.face(PLASTIC, [f.p(s, high, .02), f.p(s, low, out), f.p(s, low - .05, out), f.p(s, low - .05, .02)],
                   (f.f.d[0] * sign * k, 0, f.f.d[1] * sign * k))


def north_front(m, f, grade):
    """Five arched windows, two of them bricked up; below an old window and door, a newly painted shop at the right
    end."""
    end, cut = f.length, 10.26
    upper = [bricked_window(m, f, NORTH[0], .08), bricked_window(m, f, NORTH[1], -.24)]
    upper += [round_window(m, f, s, DARKWOOD, sink=.03) for s in NORTH[2:]]
    for s in NORTH:
        round_trim(m, f, s, STONE)
        hood(m, f, s, STONE)
    f.panel(m, ORANGE, 0, end, LOW, TOP, upper, STONE)
    left = [low_window(m, f, 2.93, WHITE, BROWN, sink=.1), gateway(m, f, 5.35),
            low_window(m, f, 9.37, STONE, sink=.03)]
    grille(m, f, 2.93)
    f.panel(m, SALMON, 0, cut, FOOT, LOW, left, STONE)
    right = [shop_door(m, f, 11.78, 13.4, -.15, 2.2), low_window(m, f, 15.38, GREY, half=.47, sink=.05)]
    f.block(m, PLASTIC, 14.93, 15.83, 1.76, 1.93, -.12, .02)
    f.panel(m, DUSK, cut, end, FOOT, LOW, right, GREY)
    awning(m, f, 11.5, 13.68)
    f.block(m, STONE, 0, .6, 0, 7.12, 0, .05)
    f.block(m, STONE, 6.45, 7.05, 3.28, 7.12, 0, .05)       # the flat strip between the second and the third window
    f.block(m, WHITE, 17.83, end, 0, 2.95, 0, OUT)
    pilaster(m, f, 17.83, end, STONE, ORANGE)
    mouldings(m, f, (STONE, WHITE), ((0, end, 0),), ((17.8, end, 0, (0, 1)),), (1, 1))
    dado(m, f, [s + k * .69 for s in NORTH for k in (-1, 1)], STONE)
    plinth(m, f, ((-.09, 4.57), (6.13, cut)), BLACK)
    plinth(m, f, ((cut, 11.74), (13.44, end)), TILE)
    steps(m, f, 11.7, 13.5, -.15, 2, grade, 'stone_plinth__5d6063', spread=0)


def south_side(m, f):
    """Three axes in the gap between the houses, bare grey plaster behind them (00)."""
    end = f.length
    upper = [round_window(m, f, s, bars=False) for s in SOUTH]
    for s in SOUTH:
        round_trim(m, f, s, WHITE)
        hood(m, f, s, STONE)
    f.panel(m, ORANGE, 0, 10.15, LOW, TOP, upper, WHITE)
    f.panel(m, GREY, 10.15, end, LOW, TOP)
    f.panel(m, MAUVE, 0, end, FOOT, LOW, [low_window(m, f, s, WHITE) for s in SOUTH], WHITE)
    quoins(m, f, 0, .73, WHITE, 0, 2.95, OUT, shade(WHITE, .85))
    pilaster(m, f, 0, .75, STONE, ORANGE)
    f.block(m, GREY, 11.8, end, 0, 2.95, 0, OUT)
    pilaster(m, f, 11.8, end, STONE, GREY)
    mouldings(m, f, (STONE,), ((0, end, 0),), ((0, .8, 0, (1, 0)), (11.76, end, 0, (0, 1))), (1, 1))
    dado(m, f, [s + k * .69 for s in SOUTH for k in (-1, 1)], STONE)
    plinth(m, f, ((0, end + .09),), TILE)
