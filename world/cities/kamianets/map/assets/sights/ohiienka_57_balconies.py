"""Balconies of the house at Ohiienka street 57: a slab on two consoles, white mosaic panels with a stair of small
squares, some of them glazed by their owners. Colours of sheets are muted."""
from ohiienka_57_parts import BROWN, GLASS, IRON, LEDGE, TIN, WHITE, quad
from sight_kit import shade

PANEL, INK, TILE = 'plaster_worn__d5d3cb', 'plain__3c3a3a', ('plain__8a8d8c', 'plain__93705f')
FLOORS = (4.7, 7.85)                                        # tops of the slabs of the storeys 2 and 3
DEEP, SLAB, RAIL = .95, .16, .92


def faces(f, c, half):
    """Three outer faces of a balcony: a function from (metres along, height, metres out) to a point, length, normal."""
    d, n = f.f.d, f.f.out
    front = (lambda s, y, o=0.0: f.p(c - half + s, y, DEEP + o)), 2 * half, n
    left = (lambda s, y, o=0.0: f.p(c - half - o, y, s)), DEEP, (-d[0], 0, -d[1])
    right = (lambda s, y, o=0.0: f.p(c + half + o, y, DEEP - s)), DEEP, (d[0], 0, d[1])
    return front, left, right


def sheet(m, mat, at, s0, s1, y0, y1, o, out):
    m.face(mat, [at(s0, y0, o), at(s1, y0, o), at(s1, y1, o), at(s0, y1, o)], out)


def mosaic(m, at, s0, s1, y, out, tile):
    """One panel: a stair of three framed squares, small angles in two corners."""
    c, q = (s0 + s1) / 2, .22
    for k in (-1, 0, 1):
        s, h = c + k * .17, y + RAIL / 2 - k * .17
        for mat, r, o in ((INK, q / 2, .015), (tile, q / 2 - .03, .027)):
            sheet(m, mat, at, s - r, s + r, h - r, h + r, o + .024 * (k + 1), out)
    for s, h, turn in ((s1 - .1, y + RAIL - .14, -1), (s0 + .1, y + .14, 1)):
        sheet(m, INK, at, min(s, s + turn * .1), max(s, s + turn * .1), h - .015, h + .015, .018, out)
        sheet(m, INK, at, s - .015, s + .015, min(h, h - turn * .1), max(h, h - turn * .1), .02, out)


def ribs(m, mat, at, s0, s1, y, out, o=.018):
    for k in range(round((s1 - s0) / .16)):
        sheet(m, shade(mat, .78), at, s0 + .06 + .16 * k, s0 + .1 + .16 * k, y + .05, y + RAIL - .02, o, out)


def bracket(m, f, s, y, wide=.2):
    """A pale moulded bracket with a wavy foot, `y`: the underside of its slab."""
    curve = ((0, .46), (.14, .44), (.22, .31), (.46, .24), (.58, .12), (.84, .1), (.92, .02))
    d = f.f.d
    for (o0, h0), (o1, h1) in zip(curve, curve[1:]):
        for side in (-1, 1):
            u = s + side * wide / 2
            m.face(PANEL, [f.p(u, y, o0), f.p(u, y, o1), f.p(u, y - h1, o1), f.p(u, y - h0, o0)],
                   (d[0] * side, 0, d[1] * side))
        a, b = s - wide / 2, s + wide / 2
        out = f.f.out
        m.face(PANEL, [f.p(a, y - h0, o0), f.p(b, y - h0, o0), f.p(b, y - h1, o1), f.p(a, y - h1, o1)],
               (out[0] * (h0 - h1), o0 - o1, out[2] * (h0 - h1)))


def balcony(m, f, c, storey, half=1.0, skin=PANEL, glazed=None, under='consoles', tile=0, half_white=False):
    """`skin`: mosaic panels or the colour of ribbed sheets; `glazed`: colour of the frames over them, or None.
    `under`: consoles, brackets, 'slab' alone, or None where it stands on the roof of the shop.
    `half_white`: the right half of the front is a white ribbed sheet."""
    y = FLOORS[storey]
    if under:
        f.block(m, LEDGE, c - half - .05, c + half + .05, y - SLAB, y, -.05, DEEP + .05)
    for s in (c - .72, c + .72) if under == 'brackets' and m.full else ():
        bracket(m, f, s, y - SLAB)
    for s in (c - half + .2, c + half - .2) if under == 'consoles' and m.full else ():
        f.block(m, LEDGE, s - .1, s + .1, y - SLAB - .2, y - SLAB, 0, .75)
        f.block(m, LEDGE, s - .1, s + .1, y - SLAB - .42, y - SLAB - .2, 0, .4)
    for s0, s1, o0, o1 in ((c - half, c + half, DEEP - .05, DEEP), (c - half, c - half + .05, 0, DEEP - .05),
                           (c + half - .05, c + half, 0, DEEP - .05)):
        f.block(m, skin, s0, s1, y + .03, y + RAIL, o0, o1)
        if m.full:
            f.block(m, IRON, s0, s1, y + RAIL, y + RAIL + .04, o0, o1 + .01)
    for side, (at, length, out) in enumerate(faces(f, c, half)) if m.full else ():
        if skin == PANEL:
            count = max(1, round(length / 1.0))
            for k in range(count):
                if half_white and k and side == 0:
                    a, b = length * k / count + .02, length - .01
                    sheet(m, WHITE, at, a, b, y + .04, y + RAIL - .01, .02, out)
                    ribs(m, WHITE, at, a, b, y, out, .04)
                    continue
                mosaic(m, at, length * k / count, length * (k + 1) / count, y, out, TILE[tile])
                sheet(m, INK, at, length * k / count - .012, length * k / count + .012, y + .04, y + RAIL, .018, out)
        else:
            ribs(m, skin, at, 0, length, y, out)
    if glazed:
        glaze(m, f, c, y + RAIL + .04, y + 2.55, half, glazed)


def glaze(m, f, c, low, high, half, mat):
    """Glass on three sides behind posts and a rail, a tin roof over it."""
    f.block(m, GLASS, c - half + .05, c + half - .05, low - .01, high, .02, DEEP - .06)
    f.block(m, TIN if mat != WHITE else WHITE, c - half - .12, c + half + .12, high, high + .07, -.02, DEEP + .14)
    for at, length, out in faces(f, c, half) if m.full else ():
        count = max(2, round(length / .5))
        for k in range(count + 1):
            s = min(max(length * k / count, .035), length - .035)
            m.beam(mat, at(s, low, -.035), at(s, high, -.035), .06)
        for h in (low + .03, low + (high - low) * .7, high - .04):
            m.beam(mat, at(.03, h, -.035), at(length - .03, h, -.035), .05)


def rounded(m, plan, c, y0, y1):
    """The balcony over the pale shop: lined with white ribbed sheets, its front bent in a bow."""
    count, half, deep = (8 if m.full else 3), 1.55, 1.05
    bow = [(c - half + 2 * half * k / count, -.55 - deep * .55 * (1 - (2 * k / count - 1) ** 2))
           for k in range(count + 1)]
    ring = [plan(c - half, .02), *(plan(*p) for p in bow), plan(c + half, .02)]
    for a, b in zip(ring, ring[1:]):
        m.panel(PANEL, a, b, y0, y1)
    m.lid(LEDGE, ring, y0, (0, -1, 0))
    m.lid(LEDGE, ring, y1)
    if m.full:
        for a, b in zip(ring, ring[1:]):
            m.beam(WHITE, (a[0], y1, a[1]), (b[0], y1, b[1]), .08)
            m.beam(shade(PANEL, .8), (a[0], y0 + .42, a[1]), (b[0], y0 + .42, b[1]), .05)


STYLES = {'brown': dict(glazed=BROWN), 'yellow': dict(glazed='wood_planks__b39a62'),
          'wine': dict(skin='metal_painted__5a2f35', glazed=WHITE, under='brackets'),
          'blue': dict(skin='metal_painted__4a5f80', glazed=IRON, under='slab'), 'open': {}, 'warm': dict(tile=1),
          'shop': dict(tile=1, under=None, half_white=True), 'roof': dict(tile=1, under='slab')}


def balconies(m, f, rows):
    for c, storey, style in rows:
        balcony(m, f, c, storey, **STYLES[style])
        if not m.full:
            quad(m, f, GLASS, c - .6, c + .6, FLOORS[storey] + 1, FLOORS[storey] + 2.15, .05)
