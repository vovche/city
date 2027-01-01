"""Balconies of Shevchenka street 15: flat ones before the niches of the street fronts, deep ones elsewhere.

Photograph a-shev-15/00: before the front the slabs lie between the pilasters and stand out by less than half a metre,
the rest of the floor is the niche. Painted sheets with a star and curls on iron posts; the third floor of the western
niche is closed in with thin dark frames, a narrow awning hangs over the fourth. At the northern end of the cut corner:
an ornamented sheet on a white-edged slab with glass above, a smooth white panel with glass, a steep awning.
A wall is a shevchenka_17_kit.Wall, heights over the zero of shevchenka_15.py.
"""
import math

from shevchenka_15_parts import GLASS, IRON, NICHE, SASH, SHEET, TEAL, WHITE
from shevchenka_17_kit import spiral, wire
from sight_kit import shade

CONCRETE, THICK, RAIL = 'stone_plinth__8b867c', .15, .87
FLAT, DEEP = .45, .92                                       # metres out of the wall: street niches, cut corner and yard
TIN, DARK = 'roof_tin__7c8486', 'roof_tin__4c4a4a'
PLASTIC, LATH = 'metal_painted__c9ced1', 'metal_painted__d6dadc'
# Closed-in balconies: paint of the frame, its width, metres between uprights, parapet, paint of the roof.
GLAZED = {'glazed': (SASH, .08, .6, 'laths', TIN), 'smooth': (SASH, .08, .75, 'smooth', TIN),
          'sheet': (SASH, .08, .62, 'sheet', TIN), 'dark': (IRON, .05, .8, 'sheet', DARK)}
# Awnings: where the sheet begins (metres before the wall), its front edge over the floor, its rise to the wall.
ROOFED = {'awning': (.02 - NICHE, 2.05, .28), 'steep': (0, 1.9, .55), 'roofed': (0, 2.35, .3)}


def slab(m, f, s0, s1, floor, out, white=False):
    """A slab with a broken edge on two steel beams, or with a white rim."""
    f.block(m, CONCRETE, s0, s1, floor - THICK, floor, -.02, out)
    if not m.full:
        return
    if white:
        f.block(m, WHITE, s0 - .04, s1 + .04, floor - .12, floor + .02, -.02, out + .04)
    for k in () if white else range(7):
        a, b = (s0 - .02 + (s1 - s0 + .04) * q / 7 for q in (k, k + 1))
        rough = .02 + .03 * abs(math.sin(k * 3.7 + s0))
        f.block(m, shade(CONCRETE, 1.08), a, b, floor - THICK - .02 + rough, floor - .03 - rough / 2, out - .03,
                out + rough, sunk=True)
    for s in (s0 + .35, s1 - .35):
        f.block(m, 'metal_painted__5b3a30', s - .05, s + .05, floor - THICK - .12, floor - THICK + .01, -.02, out - .1)


def edges(f, s0, s1, out):
    """The three free sides as (point at t from 0 to 1, length, outward direction): front, left, right."""
    d, n, deep = f.f.d, f.f.n, out - .06
    return ((lambda t, y, q=0: f.p(s0 + (s1 - s0) * t, y, deep + q), s1 - s0, (n[0], 0, n[1])),
            (lambda t, y, q=0: f.p(s0 + .06 - q, y, deep * t), deep, (-d[0], 0, -d[1])),
            (lambda t, y, q=0: f.p(s1 - .06 + q, y, deep * t), deep, (d[0], 0, d[1])))


def ornaments(m, f, s0, s1, y, o):
    """A star of bent strips on the middle sheet, curls on the two others."""
    c, wide = (s0 + s1) / 2, (s1 - s0) / 3
    for a, b in ((.36, .27), (.36, -.27), (0, .22), (.3, 0)):
        wire(m, f, TEAL, [(c - a * wide, y - b), (c + a * wide, y + b)], o, .035, flat='front')
    for q in (c - wide, c + wide):
        for ds, dy, side in ((-.17, -.17, 1), (.17, -.17, -1), (-.17, .17, 1), (.17, .17, -1)):
            wire(m, f, TEAL, spiral(q + ds, y + dy, .12, side, 90, 1.1, 5), o, .022, flat='front')


def sheets(m, f, s0, s1, floor, out, rich=True, bare=False):
    """The parapet of painted sheets on iron posts; `rich`: with ornaments; `bare`: only bars at the left end."""
    for k, (at, long, way) in enumerate(edges(f, s0, s1, out)):
        for sign in (1, -1) if not (bare and k == 1) else ():
            ring = [at(t, floor + y, -.05) for t, y in ((0, .08), (1, .08), (1, .84), (0, .84))]
            m.face(SHEET, ring, tuple(sign * q for q in way))
        for y in (.06, .55, RAIL) if bare and k == 1 else (.06, RAIL) if m.full and rich else (RAIL,):
            m.beam(IRON, at(0, floor + y), at(1, floor + y), .04)
        count = 3 if long > 1.5 else 1
        for q in range(count + 1) if m.full else ():
            m.beam(IRON, at(q / count, floor), at(q / count, floor + RAIL), .04)
    if m.full and rich:
        ornaments(m, f, s0, s1, floor + .46, out - .085)
        for at, _, way in edges(f, s0, s1, out)[1:] if out == DEEP else ():     # a star on the ends too
            for t0, y0, t1, y1 in ((.2, .2, .8, .72), (.2, .72, .8, .2), (.5, .24, .5, .68), (.25, .46, .75, .46)):
                u, v = (0, .02) if y0 == y1 else (.025, 0)
                ring = [(t0 - u, y0 - v), (t0 + u, y0 + v), (t1 + u, y1 + v), (t1 - u, y1 - v)]
                m.face(TEAL, [at(q, floor + y, -.028) for q, y in ring], way)


def canopy(m, f, s0, s1, floor, out, back, front, rise, wide=.1):
    """A sheet-metal awning on two thin posts."""
    y, far, n = floor + front, out + (.08 if back else .25), f.f.out
    for a, sign in ((.04, 1), (0, -1)):
        m.face(DARK if back else 'roof_tin__7f8688',
               [f.p(s0 - wide, y + rise + a, back), f.p(s1 + wide, y + rise + a, back), f.p(s1 + wide, y + a, far),
                f.p(s0 - wide, y + a, far)], (n[0] * .2 * sign, sign, n[2] * .2 * sign))
    f.block(m, DARK if back else 'roof_tin__7f8688', s0 - wide, s1 + wide, y - .03, y + .04, far - .03, far + .01)
    for s in (s0 + .08, s1 - .08) if m.full else ():
        m.beam(IRON, f.p(s, floor + .8, out - .08), f.p(s, y + .06, out - .08), .04)


def parapet(m, f, s0, s1, floor, out, kind, rich):
    """The closed lower part under the glass; returns the height of the sill over the floor."""
    if kind == 'sheet' and m.full:
        sheets(m, f, s0, s1, floor, out, rich)
        return RAIL
    f.block(m, PLASTIC if kind == 'laths' else WHITE, s0 + .04, s1 - .04, floor + .005, floor + 1.0, -.02, out - .04)
    for at, long, _ in edges(f, s0, s1, out) if kind == 'laths' and m.full else ():
        count = max(2, round(long / .3))
        for k in range(count + 1):
            m.beam(LATH, at(k / count, floor + .02, .02), at(k / count, floor + .98, .02), .03)
        for y in (.12, .86):
            m.beam(LATH, at(0, floor + y, .03), at(1, floor + y, .03), .045)
    return 1.0


def closed(m, f, s0, s1, floor, out, room, kind, rich):
    """A closed-in balcony; its flat roof ends under the slab above: `room` metres from floor to floor."""
    frame, thick, step, low, tin = GLAZED[kind]
    top = floor + min(2.5, room - THICK - .15)
    sill = floor + parapet(m, f, s0, s1, floor, out, low, rich)
    f.block(m, GLASS, s0 + .1, s1 - .1, sill - .02, top, -.02, out - .1)
    f.block(m, tin, s0 - .06, s1 + (.14 if kind == 'dark' else .06), top + .05, top + .1, -.02, out + .08)
    for at, long, _ in edges(f, s0, s1, out) if m.full else ():
        for y in (sill + .03, sill + (top - sill) * .66, top + .02):
            m.beam(frame, at(0, y), at(1, y), thick)
        count = max(1, round(long / step))
        for k in range(count + 1):
            m.beam(frame, at(k / count, sill), at(k / count, top), thick + .005)


def balcony(m, f, s0, s1, floor, kind, room=9.0, niche=None, out=DEEP, rich=True):
    """kind: 'open', one of ROOFED or one of GLAZED; `niche` (s0, s1): the floor runs back into it."""
    slab(m, f, s0, s1, floor, out, kind == 'sheet')
    if niche and m.full:
        f.block(m, CONCRETE, niche[0] - .02, niche[1] + .02, floor - THICK, floor, -NICHE - .02, -.02)
    if kind in GLAZED:
        closed(m, f, s0, s1, floor, out, room, kind, rich)
        return
    sheets(m, f, s0, s1, floor, out, rich, kind == 'awning')
    m.solid(f.at(s0, out - .08), f.at(s1, out - .08), .08, f.y + floor, f.y + floor + RAIL)
    if kind in ROOFED:
        canopy(m, f, s0, s1, floor, out, *ROOFED[kind], 0 if kind == 'awning' else .1)
