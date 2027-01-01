"""Polskyi Rynok 10: the shell of a three-storey house without a roof behind a green fence (u_190, u_197, u_200, u_148).

A guess: the south end of the front, which trees hide on every photograph, and the ground inside.
"""
import json
import math
from pathlib import Path

from front_kit import patch
from old_roofs import outward
from pink_parts import Arch, console, mould
from rows_east import RUIN
from town_kit import PALE, Hole, wall_to

STONE, OLD, BRICK = 'stone_rubble__8b867b', 'plaster_worn__ada288', 'brick_old__8a5847'
FENCE = 'metal_painted__1d4a35'
TALL, THICK = 12.2, .65
FRONT, BACK = (-9.4, -6.3, -3.2, -.1, 3.0, 6.1, 9.2), (-9.3, -5.9, -2.6, 1.4, 5.4, 8.7)


def shell(m, f, base, low, holes, coats):
    """A wall one sees through: both faces, the depth of its openings and a broken top."""
    back = type(f)(f.at(f.length / 2, -THICK), f.at(-f.length / 2, -THICK))
    top = base + TALL
    for l, r, mat in coats:
        part = type(f)(f.at(l), f.at(r))
        local = [Hole(h.s - (l + r) / 2, h.y, h.w, h.h, h.arch, h.back, h.deep) for h in holes if l < h.s < r]
        m.panel(mat, part.a, part.b, low, top, local, edge=STONE)
    m.panel(STONE, back.a, back.b, low, top, [Hole(-h.s, h.y, h.w, h.h, h.arch, 'open', .02) for h in holes if h.back == 'open'])
    n = 9
    for k in range(n):                                   # courses of brick left under the eaves
        s0, s1 = f.length * (k / n - .5), f.length * ((k + 1) / n - .5)
        rise = .28 + .16 * math.sin(k * 2.3)
        f.block(m, BRICK if k % 3 else STONE, s0, s1, top - .35, top + rise, -THICK - .02, .06)
        f.block(m, PALE, s0, s1, top + rise, top + rise + .09, -THICK - .08, .22 if k % 4 else .05)
    m.solid(f.a, f.b, .35, low, top)


def slab(m, f, s, y):
    """What is left of a balcony."""
    f.block(m, PALE, s - 1.05, s + 1.05, y - .14, y, -.05, .95)
    for u in (-.75, .75) if m.full else ():
        console(m, f, s + u, y - .13, .7)


def ruin(m, grade):
    plan = json.loads((Path(__file__).resolve().parent / 'houses.json').read_text(encoding='utf-8'))[str(RUIN)]
    ring = outward([tuple(p) for p in plan['ring']])
    front, rear = wall_to(ring, (-1, -.26)), wall_to(ring, (1, .26))
    base = max(grade(*front.at(s)) for s in (-9, 0, 9))
    low = min(grade(*p) for p in ring) - .8
    hole = lambda s, y, w, h, arch=0.0, back='open': Arch(s, base + y, w, h, arch, back, THICK if back == 'open' else .22)
    door, dark = (1, 5), 'plain__191613'
    holes = []
    for k, s in enumerate(FRONT):
        shut = 'plaster_old__9c927b' if k == 3 else None     # sky shows only through the top row
        holes.append(hole(s, 4.75 if k in door else 5.35, 1.15, 2.6 if k in door else 1.95, 0, shut or dark))
        holes.append(hole(s, 8.6 if k in door else 9.15, 1.1, 2.15 if k in door else 1.65, 0, shut or 'open'))
        holes.append(hole(s, 1.0, 1.15, 1.7, 0, BRICK) if k in (0, 1, 6) else hole(s, 0, 1.35, 2.9, .67, dark) if k in (2, 4)
                     else hole(s, 1.6, .8, 1.1, .2, BRICK))
    half = front.length / 2
    shell(m, front, base, low, holes, [(-half, -4.75, STONE), (-4.75, 1.45, OLD), (1.45, half, OLD)])
    for k, s in enumerate(FRONT):
        if k in door:
            slab(m, front, s, base + 4.7)
            slab(m, front, s, base + 8.55)
        elif k in (2, 3, 4):                             # hoods left over the windows of the first floor
            y = base + 7.55
            front.block(m, OLD, s - .85, s + .85, y, y + .14, -.03, .16)
            line = [(-.85, .14), (.85, .14), (0, .62)] if k != 3 else [(.85 * math.cos(a * math.pi / 6),
                    .14 + .4 * math.sin(a * math.pi / 6))
                                                                      for a in range(7)]
            front.shape(m, OLD, [(s + u, y + v) for u, v in line], .13, .16)
        else:
            front.block(m, PALE, s - .85, s + .85, base + 7.5, base + 7.66, -.03, .2)
        if k in (2, 4):
            front.block(m, OLD, s - .95, s + .95, base + 2.95, base + 3.1, -.03, .2)
    mould(m, front, -half, half, base + 4.15, [(-.1, .06, .07), (.06, .2, .14)], mat=OLD)
    for s, y, w, h in ((-10.3, 7.2, .5, 1.4), (-8.0, 8.4, .9, .5), (-4.9, 6.4, .4, 1.1), (5, 8.3, .8, .5)) if m.full else ():
        patch(m, front, BRICK, s, base + y, w, h, .025)
    half = rear.length / 2
    holes = []
    for k, s in enumerate(BACK):
        tall = k in (1, 4)
        holes += [hole(s, 5.0 if tall else 5.5, 1.15, 2.4 if tall else 1.8), hole(s, 8.7 if tall else 9.1, 1.1,
                2.2 if tall else 1.65),
                  hole(s, .9, 1.2, 2.0, .3 if k == 3 else 0)]
        if tall:
            slab(m, rear, s, base + 4.95)
            slab(m, rear, s, base + 8.65)
    shell(m, rear, base, low, holes, [(-half, -7.7, OLD), (-7.7, half, STONE)])
    fence(m, front, grade)


def fence(m, f, grade):
    """Green profiled sheets round the front."""
    h, out = f.length / 2, 2.6
    line = [f.at(-h + .1, .1), f.at(-h + .1, out), f.at(h - .1, out), f.at(h - .1, .1)]
    for a, b in zip(line, line[1:]):
        g = type(f)(a, b)
        n = max(1, round(g.length / 2.5))
        for k in range(n):
            s0, s1 = g.length * (k / n - .5), g.length * ((k + 1) / n - .5)
            y = min(grade(*g.at(s0)), grade(*g.at(s1)))
            g.block(m, FENCE, s0, s1, y - .2, y + 2.2, -.03, .03)
            for j in range(9) if m.full else ():
                s = s0 + (s1 - s0) * (j + .5) / 9
                for side in (.03, -.05):
                    g.block(m, FENCE, s - .05, s + .05, y - .2, y + 2.2, side, side + .02)
        m.solid(a, b, .1, min(grade(*a), grade(*b)) - .3, max(grade(*a), grade(*b)) + 2.2)


ASSETS = {'polskyi-rynok-10': ('Польський Ринок, 10, руїна', RUIN, ruin, [])}
