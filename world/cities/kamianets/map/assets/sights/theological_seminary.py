"""The former theological seminary of Kamianets-Podilskyi, Shevchenka 13, and its wing, Shevchenka 13a.

'theological-seminary', from photographs a-shev-13/NN: 02 (2016) shows the whole street front, 00 (2019, the state built
here, with more plaster gone) its southern half from below and the first window of the southern side. Three storeys over
a grey foot that grows downhill; 17 axes, the middle three closer, the door in the middle between two low arches; pink
ground floor under a white belt with consoles, two brick-red floors with twin round-headed lights: broken cornices over
the first floor, keel arches and white blocks between the windows on the second; brackets under the eaves. Cameras fitted
to both photographs on the mapped outline agree within half a metre: ledge 100.85 m, first floor 4.45 m over it, second
9.45 m, eaves 14.5 m; the axes stand 3.66 m apart, the middle ones 2.8 m. The southern side has a porch with a flat
canopy, a stone stair with an arch under it and an iron fence between pale green posts (02). 01 is a plate, left out.
guess: the northern side repeats the street front; the walls of the yard, the pitch of the roof, the steps of the main door
(cars hide them), the depth of the porch. The map's ground lay over the ledge at the northern arm: two pads lower it
to 100.45 m (metres of the city map), so that the windows there keep their height.
'seminary-wing': see theological_seminary_wing.py.
Outlines © OpenStreetMap contributors, ODbL.
"""
import math

from boys_gymnasium_kit import GLASS, arc, band, guard, quad, slopes, spans, tube
from sight_kit import Frame, Sight, old_roofs, shade
from theological_seminary_parts import (BAND, BELT, DARK_SASH, FIRST, FRIEZE, GREY, JOINT, PATCH, PINK, PL, RED, SECOND, TOP,
                                        WHITE, Light, Side, between, bracket, first_window, ground_window, second_window)
from theological_seminary_porch import doorstep, fence, porch
from theological_seminary_wing import WING_WAY, wing

WAY = 339419438
NW, SW, SE = (480.6, -1081.17), (484.37, -1018.24), (516.25, -1020.13)
RING = [NW, SW, SE, (515.78, -1027.9), (503.45, -1027.17), (502.52, -1042.62), (527.81, -1044.12), (526.95, -1058.5),
        (502.16, -1057.04), (501.65, -1065.45), (528.55, -1067.04), (527.54, -1083.95)]
STREET, SOUTH, NORTH = 0, 1, len(RING) - 1
SHEET, PIPE = 'roof_tin__74787a', 'metal_painted__8d9294'
EAVE, PITCH = 14.6, .3
DOOR_SILL = -.75
PIPES = (11.56, 22.54, 40.5, 51.48)                      # rainwater pipes of the street front, metres from its left end


def street_axes():
    """[(place, half width of the white plate above)]: seven, three closer ones, seven."""
    far = [7.15 + 3.66 * k for k in range(7)]
    return [(-s, 1.42) for s in far[::-1]] + [(-2.8, 1.36), (0, 1.36), (2.8, 1.36)] + [(s, 1.42) for s in far]


def even_axes(f):
    n = max(2, round(f.length / 3.8))
    margin = 2.5 if f.length > 25 else f.length / n / 2
    return [(-f.length / 2 + margin + (f.length - 2 * margin) * k / (n - 1), 1.42 if f.fine else 1.05) for k in range(n)]


def side(m, grade, k):
    f = Side(RING[k], RING[(k + 1) % len(RING)])
    f.fine = k in (STREET, SOUTH, NORTH)
    h, axes = f.length / 2, street_axes() if k == STREET else even_axes(f)
    ground = [grade(*f.at(-h + 2 * h * q / 12)) - PL for q in range(13)]
    low, sill = min(ground) - 1, max(.06, max(ground) + .35)
    upper = [second_window(m, f, *axis) for axis in axes]
    f.panel(m, RED, -h, h, SECOND, TOP, [w for w in upper if w])
    middle = [first_window(m, f, s) if f.fine else first_window(m, f, s, 1.0) for s, _ in axes]
    f.panel(m, RED, -h, h, FIRST, SECOND, [w for w in middle if w])
    if k == STREET:
        lower, taken = entrance(m, f), [s for s, _ in axes if abs(s) > 3]
    else:
        lower, taken = [], low_axes(f, k, axes)
    lower += [ground_window(m, f, s, sill) for s in taken]
    f.panel(m, PINK, -h, h, low, FIRST, [w for w in lower if w])
    foot(m, f, k, ground)
    joints(m, f, k, taken, max(ground))
    if f.fine:
        for a, b in zip([None, *axes], [*axes, None]):
            between(m, f, a, b)
        belt(m, f, axes)


def low_axes(f, k, axes):
    """The southern side has two windows in the corner and the door of the porch on the second axis (02)."""
    if k != SOUTH:
        return [s for s, _ in axes]
    h = f.length / 2
    return [1.35 - h, 3.35 - h, *(s for s, _ in axes[2:])]


def entrance(m, f):
    """The arched door with a white frame and the low arches with narrow windows beside it (02)."""
    r, spring, door = .76, 1.84, 'wood_planks__4f1d20'
    if not m.full:
        for s, wide, top, mat in ((0, 1.1, 2.95, WHITE), (0, .76, 2.6, door), (-2.8, 1.3, 2.9, WHITE), (2.8, 1.3, 2.9, WHITE),
                                  (-2.8, .4, 2.0, GLASS), (2.8, .4, 2.0, GLASS)):
            quad(m, f, mat, s - wide, s + wide, (0 if s else DOOR_SILL), top, .04 if mat == WHITE else .1)
        return []
    frame(m, f, 0, spring, r, r + .42, DOOR_SILL, .13)
    holes = [Light(0, DOOR_SILL, 2 * r, spring + r - DOOR_SILL, r, back=door, deep=.35)]
    f.shape(m, GLASS, [(a, b + .06) for a, b in arc(0, spring, r - .1, 8)], -.31)
    quad(m, f, DARK_SASH, -r, r, spring - .06, spring + .05, -.26)
    for a in (-r + .04, 0, r - .04):
        quad(m, f, DARK_SASH, a - .045, a + .045, DOOR_SILL, spring + (r - .06 if not a else 0), -.29)
    for k in (-1, 1):
        for h0, h1 in ((-.55, .35), (.5, 1.65)):
            quad(m, f, shade(door, .8), k * .36 - .24, k * .36 + .24, h0, h1, -.32)
        s = k * 2.8
        frame(m, f, s, 1.5, 1.0, 1.4, .02, .1)
        holes.append(Light(s, .06, .8, 1.95, .4, back=GLASS, deep=.25))
        for a in (-.36, 0, .36):
            quad(m, f, DARK_SASH, s + a - .035, s + a + .035, .06, (1.98 if not a else 1.62), -.19)
        quad(m, f, DARK_SASH, s - .4, s + .4, 1.3, 1.38, -.18)
    return holes


def frame(m, f, s, spring, r0, r1, foot_h, o):
    """A white arch on straight legs."""
    line = lambda r: [(s - r, foot_h), *arc(s, spring, r, 8)[::-1], (s + r, foot_h)]
    f.ribbon(m, WHITE, line(r0), line(r1), o, 0, 'both')


def foot(m, f, k, ground):
    """The grey foot, the pink strip with white panels over it, the ledge (02)."""
    h, gap = f.length / 2, 1.22 if k == STREET else 0
    parts = spans(-h, h, [(-gap, gap)] if gap else [])
    for a, b in parts:                                   # .1 longer at the corners, where the next side meets it
        ends = (-1, 1) if gap else ()
        f.slab(m, GREY, a - (.1 if a == -h else 0), b + (.1 if b == h else 0), min(ground) - 1, -1.2, .1, ends)
        o = .13 if m.full else .06
        f.slab(m, WHITE, a - (o if a == -h else 0), b + (o if b == h else 0), -.02, .1, o, ends)
    count = round(f.length / .78)
    for q in range(count):
        s = -h + (q + .5) * f.length / count
        if m.full and ground[round(q * 12 / count)] < -.45 and abs(s) > gap + .3 and (k != STREET or s < h - 1.6):
            quad(m, f, WHITE, s - .3, s + .3, -1.1, -.12, .03)
    if not m.full:
        for a, b in parts:
            quad(m, f, WHITE, a, b, -1.0, -.15, .03)
    if k == STREET and m.full:                           # blocked vents of the cellar at the low end, a grille (00, 02)
        for s, _ in street_axes()[-3:]:
            f.shape(m, WHITE, arc(s, -2.2, .5, 8), .12)
        quad(m, f, WHITE, h - .32, h, -1.18, -.02, .03)
        f.slab(m, WHITE, h - 1.25, h - .65, -.92, -.08, .05)
        quad(m, f, 'plain__2a2826', h - 1.12, h - .78, -.79, -.22, .07)


def joints(m, f, k, windows, ground):
    """Ground floor: drawn stone courses, white strips near the corners and along the ledge (00, 02)."""
    h = f.length / 2
    strips = (h - .66,) if k == SOUTH else (.42 - h, h - .66)
    if f.fine:
        for a in strips:
            quad(m, f, WHITE, a, a + .24, .1, BAND, .05)
    if not m.full or not f.fine:
        return
    taken = [(s - .94, s + .94) for s in windows] + [(-h, -h + (.1 if k == SOUTH else .66)), (h - .66, h)]
    taken += [(-4.25, 4.25)] if k == STREET else []
    if k == SOUTH:
        taken.append((4.2 - h, 8.8 - h))
    for a, b in [span for span in spans(-h, h, taken) if span[1] - span[0] > .4]:
        if ground < .1:
            quad(m, f, WHITE, a, b, .1, .27, .05)
        for row in range(7):
            y = .27 + .44 * row
            if y > ground + .1:
                quad(m, f, JOINT, a, b, y - .014, y + .014, .025)
                s = a + (b - a) * (.3 if row % 2 else .7)
                quad(m, f, JOINT, s - .012, s + .012, y, min(y + .44, BAND), .025)


def belt(m, f, axes):
    """Consoles under both rows of windows, pink fields in the white belt between them."""
    h = f.length / 2
    marks = [s + k * .98 for s, _ in axes for k in (-1, 1)]
    if not m.full:
        return
    for s in marks:
        bracket(m, f, s, FIRST - .56, FIRST - .06, .1, .24)
        bracket(m, f, s, SECOND - .4, SECOND - .06, .08, .24)
    for a, b in zip([-h, *marks], [*marks, h]):
        if b - a > .7:
            quad(m, f, PINK, a + .22, b - .22, FIRST - .52, FIRST - .26, .1)


def mouldings(m):
    """What runs round the whole house: the two belts, the frieze, the cornice, the gutter."""
    y = PL
    rows = ([(0, BAND), (.12, BAND), (.12, BAND + .12), (.08, BAND + .16), (.08, FIRST - .1), (.24, FIRST - .06),
             (.24, FIRST), (0, FIRST + .03)],
            [(0, BELT), (.08, BELT), (.08, SECOND - .1), (.26, SECOND - .06), (.26, SECOND), (0, SECOND + .03)],
            [(0, FRIEZE), (.06, FRIEZE), (.12, FRIEZE + .2), (.12, FRIEZE + .32), (0, FRIEZE + .34)])
    for row in rows:
        if not m.full:
            row = [row[0], (row[2][0], row[0][1]), (row[2][0], row[-1][1])]
        band(m, WHITE, RING, [(o, y + h) for o, h in row])
    full = [(-.05, 14.0), (.4, 14.0), (.44, 14.14), (.6, 14.2), (.68, 14.36), (.78, 14.42), (.78, 14.5)]
    band(m, WHITE, RING, [(o, y + h) for o, h in (full if m.full else [full[0], full[1], full[-1]])])
    band(m, PIPE, RING, [(.78, y + 14.49), (.88, y + 14.5), (.88, y + EAVE), (.8, y + EAVE), (.8, y + EAVE - .1)])
    for a, b in zip(RING, RING[1:] + RING[:1]) if m.full else ():
        f = Side(a, b)
        n = max(2, round(f.length / (1.62 if RING.index(a) in (STREET, SOUTH, NORTH) else 3.6)))
        for q in range(n):
            bracket(m, f, (q + .5) * f.length / n - f.length / 2, FRIEZE + .34, 14.02, .13, .4)


def roofs(m):
    """Low hipped sheet roofs over the long body and the three arms, thin masts at the street."""
    f, over = Side(NW, SW), .88
    y, h = PL + EAVE + over * PITCH, f.length / 2
    body = [NW, SW, f.at(h, -19.38), f.at(-h, -20.54)]  # the northern bay of the yard lies half a metre deeper
    slopes(m, SHEET, old_roofs.Roof(body, [(0, 0), (30, 30 * PITCH)], over), y)
    for k, (a, b, inner, along) in enumerate(((2, 3, 4, (SE, SW)), (6, 7, 8, (RING[7], RING[8])), (10, 11, 9, (RING[11], NW)))):
        out, arm, u = Side(RING[a], RING[b]), math.dist(RING[inner], RING[b if k < 2 else a]), Frame(*along).d
        half = out.length / 2                            # so far under the main roof that the ridge dies in its slope
        back = arm + 2 * half + .6
        ring = [out.a, out.b, *((p[0] + u[0] * back, p[1] + u[1] * back) for p in (out.b, out.a))]
        slopes(m, SHEET, old_roofs.Roof(ring, [(0, 0), (30, 30 * PITCH)], over), y - .02 * (k + 1))
    for s in (-17.5, -9, 17, 23) if m.full else ():
        base = PL + EAVE + 1.6
        m.beam(PIPE, f.p(s, EAVE + 1.4, -6), f.p(s, EAVE + 4.6, -6), .05)
        for rise, wide in ((4.4, .5), (4.05, .4)):
            m.beam(PIPE, f.p(s - wide, EAVE + rise, -6), f.p(s + wide, EAVE + rise, -6), .035)
        m.box(PIPE, f.at(s, -6), f.d, .12, .12, base - .3, base + .3)


def pipes(m, grade):
    for k in range(len(RING)):
        f = Side(RING[k], RING[(k + 1) % len(RING)])
        h = f.length / 2
        spots = [-h + .22, *(s - h for s in PIPES), h - .22] if k == STREET else [h - .25] if f.length > 14 else []
        for s in spots:
            foot_h = grade(*f.at(s, .3)) - PL + .2
            tube(m, PIPE, [f.p(s, foot_h, .33), f.p(s, 13.2, .33), f.p(s, 14.3, .86), f.p(s, 14.56, .86)])


def wear(m):
    """Patches where the paint has gone at the southern end of the front (00)."""
    f = Side(NW, SW)
    spots = ((31.0, 5.2, .45, .6), (30.95, 7.6, .5, .7), (30.9, 10.6, .45, .5), (27.28, 5.7, .42, 1.1), (27.3, 7.7, .4, .5),
             (31.1, 6.4, .3, .35), (23.6, 5.3, .35, .5), (27.3, 10.3, .3, .4), (16.3, 8.4, .5, .25), (-20.0, 8.3, .4, .25))
    for n, (s, h, a, b) in enumerate(spots):
        ring = [(s + a * r * math.cos(t), h + b * r * math.sin(t)) for t, r in
                ((q * math.pi / 7, .62 + .38 * (((q * q * 5 + q * 3 + n * 7) % 11) / 10)) for q in range(14))]
        f.shape(m, PATCH, ring, .02)


def seminary(m, grade):
    for k in range(len(RING)):
        side(m, grade, k)
    mouldings(m)
    roofs(m)
    guard(m, RING, min(grade(*p) for p in RING) - 1, PL + TOP)
    doorstep(m, grade, Frame(NW, SW), PL + DOOR_SILL)
    porch(m, grade, Frame(SW, SE))
    fence(m, grade, Frame(NW, SW))
    if m.full:
        pipes(m, grade)
        wear(m)


SIGHTS = {
    'theological-seminary': Sight('Колишня духовна семінарія', WAY, seminary, replaces=(WAY,), reach=45),
    'seminary-wing': Sight('Флігель духовної семінарії', WING_WAY, wing, replaces=(WING_WAY,), reach=45),
}
