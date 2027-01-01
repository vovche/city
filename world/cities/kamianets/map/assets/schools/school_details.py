"""Details taken from photographs: exact openings, strips, bands, a gabled porch and a gateway."""
from castle_kit import Hole, UP

BASE = 'stone_plinth__817c74'
CAP = 'metal_painted__e9e9e4'


def local(style, start, end):
    """The part of the openings and strips that belongs to one stretch of a wall."""
    out = dict(style)
    for key in ('openings', 'strips', 'plates', 'hoods', 'pediments'):
        if key in style:
            out[key] = [[row[0] - start, *row[1:]] for row in style[key] if start < row[0] < end]
    return out


def openings(spec, half, foot):
    """[metres from the left end, height over the floor, width, height, rise of the arch, surround]"""
    return [Hole(s - half, foot + y, w, h, more[0] if more else 0, 'window_glass', .15,
                 more[1] if more[1:] else spec.get('trim')) for s, y, w, h, *more in spec['openings']]


def dressing(m, spec, half, foot, low, top, point, at, d, n, holes):
    """Piers [metres from the left end, half width, material, depth, rise over the wall], bands [from, to,
    material] that stop at the openings, hoods over windows [s, y, half width, rise], a crest over the
    cornice [from, to, height, material] and its pediments [s, half width, y, rise, material]."""
    for s, w, mat, *more in spec.get('strips', []):
        depth, over = more or (.12, 0)
        if m.full:
            m.box(mat, point(s - half, depth / 2 - .02), d, w, depth / 2, low, top + over)
        elif w >= .3:
            m.panel(mat, point(s - half - w, .1), point(s - half + w, .1), low, top + over)
    trim = spec.get('pilasters', CAP)
    for x0, x1, h, mat in spec.get('crest', []):
        x, w = (x0 + x1) / 2 - half, (x1 - x0) / 2
        m.box(mat, point(x, -.3), d, w, .35, top, top + h, mat if not m.full else CAP)
    for s, w, y, rise, mat in spec.get('pediments', []):
        x, y = s - half, foot + y
        m.face(mat, [at(x - w, y, .2), at(x + w, y, .2), at(x, y + rise, .2)], n)
        if m.full:
            for a, b in (((x - w, y), (x, y + rise)), ((x + w, y), (x, y + rise)), ((x - w, y), (x + w, y))):
                m.beam(trim, at(*a, .2), at(*b, .2), .3)
    if not m.full:
        return
    for y0, y1, mat in spec.get('bands', []):
        y0, y1, start = max(low, foot + y0), foot + y1, -half
        cuts = sorted((h.s - h.w / 2, h.s + h.w / 2) for h in holes if h.y < y1 and h.y + h.h > y0)
        for left, right in [*cuts, (half, half)] if y1 > low else []:
            if left - start > .05:
                m.box(mat, point((start + left) / 2, .03), d, (left - start) / 2, .06, y0, y1, bottom=True)
            start = right
    for s, w, y0, y1, mat, depth in spec.get('plates', []):
        m.box(mat, point(s - half, depth / 2 - .02), d, w, depth / 2, foot + y0, foot + y1, bottom=True)
    for s, y, w, rise in spec.get('hoods', []):
        x, y = s - half, foot + y
        m.box(trim, point(x, .1), d, w, .12, y, y + .14, bottom=True)
        if rise:
            m.face(trim, [at(x - w, y + .14, .2), at(x + w, y + .14, .2), at(x, y + .14 + rise, .2)], n)


def gateway(m, door, s, foot, ground, at, n):
    """An arched drive from the pavement: its openings below and above the floor line, with a gate."""
    w, high = door['width'], ground + door['height']
    if m.full:
        for left, right in ((s - w / 2, s - .02), (s + .02, s + w / 2)):
            m.face(door['leaf'], [at(left, ground, -.2), at(right, ground, -.2),
                                  at(right, ground + 1.3, -.2), at(left, ground + 1.3, -.2)], n)
        for i in range(13):
            x = s - w / 2 + .06 + i * (w - .12) / 12
            m.beam(door['leaf'], at(x, ground + 1.3, -.2), at(x, ground + 2.3, -.2), .04)
        m.beam(door['leaf'], at(s - w / 2, ground + 2.3, -.2), at(s + w / 2, ground + 2.3, -.2), .07)
    under = [Hole(s, ground, w, foot - ground)] if foot - ground > .02 else []
    return under, Hole(s, max(foot, ground), w, high - max(foot, ground), door['arch'])


def porch(m, spec, door, y, s, ground, point, at, d, n):
    """Two square piers under a low gable whose front carries the name of the school."""
    half, depth, eaves, ridge = door['gable']
    wall, trim = spec['wall'], spec['frame']
    m.box(BASE, point(s, depth / 2), d, half, depth / 2, ground - .3, y)
    for side in (-1, 1):
        m.box(wall, point(s + side * (half - .33), depth - .33), d, .33, .33, ground - .3, y + eaves)
        # Boarded ceiling below, sheet above.
        m.face(door['roof'], [at(s + side * (half + .3), y + eaves, depth + .3), at(s, y + ridge, depth + .3),
                              at(s, y + ridge, 0), at(s + side * (half + .3), y + eaves, 0)], UP)
    m.lid(door['boards'], [point(s - half - .3, depth + .3), point(s + half + .3, depth + .3),
                           point(s + half + .3, 0), point(s - half - .3, 0)], y + eaves, (0, -1, 0))
    m.face(door['front'], [at(s - half - .3, y + eaves, depth + .3), at(s + half + .3, y + eaves, depth + .3),
                           at(s, y + ridge, depth + .3)], n)
    for side in (-1, 1):
        m.beam(trim, at(s + side * (half + .3), y + eaves, depth + .34), at(s, y + ridge, depth + .34), .12)
