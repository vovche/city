"""What an old front wears besides its windows: heads over them, bars, a hood, pipes, an attic.

Seen on photographs of Kamianets-Podilskyi: pairs of windows in one surround (s_075, s_078), heads (s_041,
s_049), bars on the ground floor (s_014, s_081), hoods over a door (s_016, s_028), downpipes at the corners
(s_034, s_075), an attic over the middle of a long front (s_005, s_036, s_067). Shares are judged by eye.
"""
import random

from old_kit import BRICK, DOWN, IRON, PIPE, STONE, TRIM, UP, box, slab

HOODS = ('roof_metal_tile__8d4031', 'roof_seam__6d7274', 'roof_seam__7b4436')


def dress(spec, seed, long, small):
    """Adds the ornament of a guessed house. It has a chance of its own, so the other rules keep their picks."""
    r = random.Random(seed * 40503 % 2 ** 32 + 7)
    chance = [r.random() for _ in range(6)]
    plain = spec['wall'] in (STONE, BRICK) or not spec['trim']
    spec['pipes'] = chance[0] < 0.65
    if chance[1] < 0.35:
        spec['hood'] = r.choice(HOODS)
    if small:
        return spec
    if chance[2] < 0.15 and not spec.get('shops'):
        spec['bars'] = True
    if chance[3] < 0.35 and not plain:
        spec['heads'] = True
    if chance[4] < 0.18 and not spec.get('wide'):
        spec.update(pairs=True, step=3.7, window=[0.95, spec['window'][1]])
    if chance[5] < 0.35 and long > 15 and len(spec['floors']) == 2 and not plain and not spec['dormers']:
        spec['attic'] = 'gable' if r.random() < 0.3 else 'flat'
    return spec


def head(m, at, s, half, y):
    """A ledge over a window."""
    slab(m, TRIM, at, s, half + 0.1, y, y + 0.13, 0.15)
    p, q, a, b = (at(s + u * (half + 0.1), o) for o in (0.15, 0.0) for u in (-1, 1))
    m.face(TRIM, [(p[0], y, p[1]), (q[0], y, q[1]), (b[0], y, b[1]), (a[0], y, a[1])], DOWN)


def bars(m, at, x):
    """Iron bars before a window of the ground floor."""
    for k in range(1, 6):
        slab(m, IRON, at, x.s + x.w * (k / 6 - 0.5), 0.012, x.y, x.y + x.h, 0.09)
    for part in (0.25, 0.75):
        slab(m, IRON, at, x.s, x.w / 2, x.y + x.h * part - 0.012, x.y + x.h * part + 0.012, 0.085)


def hood(m, at, d, n, s, y, mat, half=0.95, deep=0.95):
    """A small roof over the door, with two struts."""
    a, b, p, q = at(s - half, 0.02), at(s + half, 0.02), at(s - half, deep), at(s + half, deep)
    m.face(mat, [(p[0], y, p[1]), (q[0], y, q[1]), (b[0], y + 0.45, b[1]), (a[0], y + 0.45, a[1])], (n[0], 1.0, n[1]))
    m.face('wood_planks__5a3a28', [(p[0], y - 0.04, p[1]), (q[0], y - 0.04, q[1]), (b[0], y - 0.04, b[1]), (a[0], y - 0.04, a[1])], DOWN)
    m.panel('wood_planks__5a3a28', p, q, y - 0.1, y)
    for u, e, w in ((-1, p, a), (1, q, b)):
        side = (d[0] * u, 0.0, d[1] * u)
        m.face(mat, [(e[0], y - 0.04, e[1]), (w[0], y - 0.04, w[1]), (w[0], y + 0.45, w[1])], side)
        t, g = at(s + u * (half - 0.05), 0.02), at(s + u * (half - 0.05), 0.08)
        far = at(s + u * (half - 0.05), deep - 0.1)
        m.face(IRON, [(t[0], y - 0.75, t[1]), (g[0], y - 0.75, g[1]), (far[0], y - 0.04, far[1]),
                      (at(s + u * (half - 0.05), deep - 0.18)[0], y - 0.04, at(s + u * (half - 0.05), deep - 0.18)[1])], side)


def pipes(m, at, length, low, high):
    """Downpipes at both corners: three narrow sides each."""
    for s in (0.62 - length / 2, length / 2 - 0.62):
        rim = [at(s - 0.05, 0.02), at(s - 0.05, 0.13), at(s + 0.05, 0.13), at(s + 0.05, 0.02)]
        for a, b in zip(rim, rim[1:]):
            m.panel(PIPE, a, b, low, high)


def attic(m, spec, at, d, n, length, eave):
    """A wall over the cornice that hides the middle of the roof, a pediment on some."""
    over, trim = spec.get('overhang', 0.42), spec['trim']
    half, high = min(length * 0.19, 5.0), 1.15
    front, back = over + 0.05, -0.3
    middle, deep = (front + back) / 2, (front - back) / 2
    box(m, spec['wall'], at(0, middle), d, half, deep, eave - 0.06, eave + high)
    box(m, trim, at(0, middle), d, half + 0.12, deep + 0.12, eave + high, eave + high + 0.18)
    for u in (-1, 1):
        box(m, spec['wall'], at(u * (half - 0.35), middle), d, 0.4, deep + 0.05, eave - 0.06, eave + high)
    if spec['attic'] != 'gable':
        return
    y, top = eave + high + 0.18, eave + high + 0.18 + half * 0.36
    for o, out in ((front, 1), (back, -1)):
        a, b, c = at(-half, o), at(half, o), at(0, o)
        m.face(spec['wall'], [(a[0], y, a[1]), (b[0], y, b[1]), (c[0], top, c[1])], (n[0] * out, 0.0, n[1] * out))
    for u in (-1, 1):
        a, b, c, e = at(u * (half + 0.1), front + 0.1), at(u * (half + 0.1), back), at(0, back), at(0, front + 0.1)
        m.face(spec['roof'], [(a[0], y, a[1]), (e[0], top + 0.05, e[1]), (c[0], top + 0.05, c[1]), (b[0], y, b[1])], UP)
        m.face(trim, [(a[0], y, a[1]), (e[0], top + 0.05, e[1]), (e[0], top - 0.14, e[1]),
                      (at(u * (half - 0.4), front + 0.1)[0], y, at(u * (half - 0.4), front + 0.1)[1])], (n[0], 0.0, n[1]))
