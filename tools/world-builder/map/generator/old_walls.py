"""Walls of the old houses: openings, mouldings, sashes, steps and balconies (see old_houses.py)."""
import math

import old_dress
from old_kit import (BRICK, DOOR, DOWN, GLASS, IRON, PASSAGE, PIPE, SOCLE, STONE, TRIM, UP, Flat, band, box, opening,  # noqa: F401
                     slab)


def wall(m, spec, a, b, length, d, n, foot, tops, blind, public, main, hole, grade):
    floor, eave = tops[0], tops[-1]
    at = lambda s, o=0.0: (a[0] + d[0] * (s + length / 2) + n[0] * o, a[1] + d[1] * (s + length / 2) + n[1] * o)
    socle, trim = spec.get('socleMat', SOCLE), spec.get('trim')
    m.face(socle, [(p[0], floor, p[1]) for p in (at(-length / 2, .06), at(length / 2, .06), b, a)], UP)
    margin = min(1.1, length * 0.16)
    bays = 0 if blind else max(1, spec.get('bays') or round((length - 2 * margin) / (spec['step'] * (1 if public else 1.3))))
    if not blind and length < 2.4:
        bays = min(bays, 1)
    front = public and main and not blind
    passage = front and length > 15 and spec.get('passage')
    shops = spec.get('shops', 0) if front and length >= 6 else 0
    if passage:
        bays = min(bays, int((length - 2 * margin) / 3.0))
    elif shops:
        bays = max(2, bays)
    step = (length - 2 * margin) / max(bays, 1)
    place = lambda i: -length / 2 + margin + step * (i + 0.5)
    doors = {int(i): v for i, v in (spec.get('doors') or {}).items()}
    rise = [floor - grade(*at(place(i), .5)) for i in range(bays)]
    cellar = []
    entrance = None
    if main and bays:                       # where the ground comes closest to the floor
        i = min(range(bays), key=lambda k: (max(rise[k], 1.0), abs(k - bays // 2)))
        entrance = i
        if passage:
            doors[i] = 'passage'
        if shops:
            nearest = sorted((j for j in range(bays) if j != i), key=lambda j: abs(j - i))
            if passage:
                doors[nearest.pop(0)] = 'door'
            for j in nearest[:shops]:
                doors[j] = 'shop'
        if passage:
            draw_passage(m, at, n, place(i), grade(*at(place(i), .12)), tops[1], step, passage)
        elif shops or rise[i] < 1.3:
            doors[i] = 'door'
        elif rise[i] > 2.45:
            cellar.append(hole(place(i), floor - rise[i] + 0.1, 1.15, 2.15, back=spec.get('door', DOOR), deep=0.3, trim=trim))
    # A wall that stands high over the slope has windows in its stone foot.
    for i in range(bays):
        if rise[i] > 1.9 and not any(abs(h.s - place(i)) < 0.1 for h in cellar) and doors.get(i) is None and step > 1.4:
            tall = 1.15 if rise[i] > 2.6 else 0.6
            cellar.append(hole(place(i), floor - 0.55 - tall, 0.9, tall, back=GLASS, deep=0.3, trim=trim if tall > 1 else None))
    m.panel(socle, at(-length / 2, .06), at(length / 2, .06), foot, floor, cellar)
    for f, (y0, y1) in enumerate(zip(tops, tops[1:])):
        look = {**spec, **(spec.get('storeys') or {}).get(str(f), {})}
        w, h = look['window']
        if public and not f and spec.get('wide'):
            w *= 1.45
        w = min(w, step - 0.45)
        # Upper windows stand a little lower than those of the main storey.
        h = min(h, (y1 - y0) - 1.35)
        sill = y0 + min(0.95, (y1 - y0 - h) * 0.45)
        arch = min(look.get('arch', 0.0), w / 2)
        frame = trim
        if f and public and look.get('upperArch'):
            arch, frame = look['upperArch'], TRIM
        holes = []
        for i in range(bays):
            s, kind = place(i), doors.get(i) if f == 0 else None
            if kind is None and i in look.get('skip', ()):
                continue
            if kind == 'passage':
                continue
            if f == 1 and front and i == entrance and spec.get('ironBalcony') and step >= 2:
                holes.append(hole(s, y0 + .13, w, sill + h - y0 - .13, arch, back=GLASS, trim=frame))
                balcony(m, at, d, n, s, y0 + .13)
            elif kind == 'gate':              # a passage into the yard
                wide = min(3.0, step - 0.4)
                high = min(3.1, y1 - y0 - 0.5)
                holes.append(hole(s, y0, wide, high, wide * 0.42, back=DOOR, deep=0.35, trim=trim))
            elif kind == 'arch':
                wide = min(2.6, step - 0.4)
                holes.append(hole(s, y0, wide, min(3.2, y1 - y0 - 0.4), wide / 2, back=GLASS, deep=0.4, trim=trim))
            elif kind == 'shop':
                holes.append(hole(s, y0 + 0.35, min(2.2, step - 0.5), min(2.3, y1 - y0 - 0.9), back=GLASS, deep=0.18, trim=trim))
            elif kind:
                holes.append(hole(s, y0, 1.15, 2.35, 0.0, back=spec.get('door', DOOR), deep=0.25, trim=trim))
                if spec.get('hood') and step > 2:
                    old_dress.hood(m, at, d, n, s, y0 + 2.62, spec['hood'])
            elif w > 0.45:
                pair = public and look.get('pairs') and 2 * w + 0.5 < step
                for u in (-w / 2 - 0.14, w / 2 + 0.14) if pair else (0,):
                    holes.append(hole(s + u, sill, w, h, arch, back=GLASS, deep=0.2, trim=frame, sill=bool(frame)))
                    if public and not f and look.get('bars'):
                        old_dress.bars(m, at, holes[-1])
                half = w + 0.14 if pair else w / 2
                if f and public and look.get('heads'):
                    old_dress.head(m, at, s, half + 0.15, sill + h + 0.18)
                if f and public and look.get('panels'):
                    slab(m, TRIM, at, s, half, y0 + .21, sill - .22, .03)
        mat = look.get('ground', look['wall']) if f == 0 else look['wall']
        m.panel(mat, a, b, y0, y1, holes)
        for x in holes:
            if m.full and x.back == GLASS:
                sashes(m, at, x)
            if x.back != GLASS and x.y == y0:
                steps(m, at, d, x, y0, foot)
        if public and f and not blind:
            for i in look.get('balconies', ()) if hasattr(m, 'beam') else ():
                balcony(m, at, d, n, place(i), y0 + 0.05)
        if f and spec.get('belt') and length > 1:
            band(m, trim or mat, a, b, at, length, y0 - 0.14, 0.24, 0.07, public)
    if spec.get('cornice'):
        c = spec['cornice']
        band(m, trim or spec['wall'], a, b, at, length, eave - c, c * 0.45, c * 0.35, public)
        band(m, trim or spec['wall'], a, b, at, length, eave - c * 0.55, c * 0.55, c * 0.8, True)
    if trim and public and length > 3 and not blind and spec.get('corners', True):
        for s in (-length / 2 + 0.27, length / 2 - 0.27):
            slab(m, trim, at, s, 0.27, floor, eave - 0.2, 0.05)
    for s in spec.get('pilasters', ()):
        slab(m, trim or TRIM, at, s * length, 0.24, tops[min(1, len(tops) - 2)], eave - 0.3, 0.12)
    if front and spec.get('attic'):
        old_dress.attic(m, spec, at, d, n, length, eave)
    if public and spec.get('pipes') and length > 5 and not blind:
        old_dress.pipes(m, at, length, floor - 0.2, eave - 0.1)
    if public and m.full and length > 5:
        for s in (-length / 2 + 0.62, length / 2 - 0.62):
            m.beam(PIPE, (*at(s, .12)[:1], floor - 0.2, at(s, .12)[1]), (*at(s, .12)[:1], eave - 0.1, at(s, .12)[1]), 0.1)


def sashes(m, at, x, mat='wood_planks__e2ddd0'):
    """Frame, a post and a transom behind the reveal."""
    o, t = -x.deep + 0.05, 0.075
    bar = lambda s0, s1, y0, y1: m.face(mat, [(*at(s, o)[:1], y, at(s, o)[1]) for s, y in (
        (s0, y0), (s1, y0), (s1, y1), (s0, y1))], tuple(p - q for p, q in zip((at(0, 1)[0], 0, at(0, 1)[1]), (at(0)[0], 0, at(0)[1]))))
    left, right, top = x.s - x.w / 2, x.s + x.w / 2, x.y + x.h
    bar(left, left + t, x.y, top - x.arch * 0.9)
    bar(right - t, right, x.y, top - x.arch * 0.9)
    bar(left, right, x.y, x.y + t)
    bar(x.s - t / 2, x.s + t / 2, x.y, top)
    bar(left, right, x.y + x.h * 0.68, x.y + x.h * 0.68 + t)
    if not x.arch:
        bar(left, right, top - t, top)


def steps(m, at, d, x, floor, foot):
    if x.w > 1.6:
        return
    for k in range(2):
        box(m, 'stone_plinth__8d897d', at(x.s, 0.3 + 0.3 * k), d, x.w / 2 + 0.25, 0.3, foot, floor - 0.02 - 0.17 * k)


def draw_passage(m, at, n, s, ground, ceiling, step, kind):
    """Both layers stand clear of the projecting stone foot."""
    top = min(ground + 3.15, ceiling - .4)
    normal = (n[0], 0, n[1])
    for mat, rim, offset in ((TRIM, .17, .10), (PASSAGE, 0, .13)):
        half = min(1.5, (step - .4) / 2) + rim
        outline = [(-half, ground - 1), (half, ground - 1)]     # a street may fall along the gate
        if kind == 'round':
            outline.extend((half * math.cos(k * math.pi / 6), top - .8 + (.8 + rim) * math.sin(k * math.pi / 6))
                           for k in range(7))
        else:
            outline.extend(((half, top + rim), (-half, top + rim)))
        m.face(mat, [(at(s + u, offset)[0], y, at(s + u, offset)[1]) for u, y in outline], normal)


def flat_railing(m, at, s, y, half, deep):
    """Ten slab triangles, two underneath and 28 for the wrought iron."""
    rim = [at(s - half, .1), at(s - half, deep), at(s + half, deep), at(s + half, .1)]
    m.face('stone_plinth__bdb6a4', [(x, y - .14, z) for x, z in rim], DOWN)
    for a, b in zip(rim, rim[1:]):
        m.panel(IRON, a, b, y + .91, y + .98)
    m.panel(IRON, rim[1], rim[2], y + .09, y + .14)
    for k in range(8):
        x = s + (2 * k / 7 - 1) * (half - .03)
        slab(m, IRON, at, x, .025, y, y + .91, deep - .03)
    for side in (-1, 1):
        m.panel(IRON, at(s + side * half, .5 + side * .025), at(s + side * half, .5 - side * .025), y, y + .91)


def balcony(m, at, d, n, s, y, half=1.0, deep=0.95):
    if not hasattr(m, 'beam'):
        box(m, 'stone_plinth__bdb6a4', at(s, (deep + .1) / 2), d, half, (deep - .1) / 2, y - .14, y)
        flat_railing(m, at, s, y, half, deep)
        return
    box(m, 'stone_plinth__bdb6a4', at(s, deep / 2), d, half, deep / 2, y - 0.14, y)
    rail = [at(s - half, .02), at(s - half, deep - .05), at(s + half, deep - .05), at(s + half, .02)]
    for p, q in zip(rail, rail[1:]):
        m.beam(IRON, (p[0], y + 0.98, p[1]), (q[0], y + 0.98, q[1]), 0.05)
        m.beam(IRON, (p[0], y + 0.1, p[1]), (q[0], y + 0.1, q[1]), 0.04)
        count = round(math.dist(p, q) / 0.16) if m.full else 0
        for k in range(count + 1 if count else 0):
            x, z = p[0] + (q[0] - p[0]) * k / count, p[1] + (q[1] - p[1]) * k / count
            m.beam(IRON, (x, y, z), (x, y + 0.98, z), 0.022)
