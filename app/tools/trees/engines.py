"""The ways a tree is put together: foliage masses, spruce, thuja column, pollarded trunk."""

import numpy as np

import foliage
from skeleton import UP, Wood, bend, trunk_path, unit
from tree import by_masses, leaf_cards


def broad(spec, cells, rng):
    wood, masses = by_masses(spec, rng)
    return wood, masses, leaf_cards(spec, wood, masses, cells, rng)


def spruce(spec, cells, rng):
    """Whorls of boughs that sag and turn up at the tip; twigs hang from them like a curtain."""
    H, foot, R = spec['height'], spec['clear'], spec['radius']
    wood = Wood()
    trunk = wood.path(trunk_path(H, 0.004, 0.03, rng, 0.25), -1)
    y = foot
    boughs = []
    while y < H - 0.35:
        t = (y - foot) / (H - foot)
        long = R * (1 - t) ** 0.95 * (0.62 + 0.38 * min(t / 0.10, 1)) + 0.06
        count = 6 if t < 0.75 else 5
        turn0 = rng.uniform(0, 6.283)
        for k in range(count):
            turn = turn0 + k / count * 6.283 + rng.normal(0, 0.16)
            size = long * rng.uniform(0.72, 1.14)
            out = np.array([np.cos(turn), 0, np.sin(turn)])
            at = trunk[min(int((y + rng.normal(0, 0.1)) / H * (len(trunk) - 1)), len(trunk) - 2)]
            start = wood.place[at]
            pitch = -0.42 + 0.95 * t
            goal = start + out * size + UP * pitch * size
            steps = max(3, int(size / 0.22))
            points = bend(start, out + UP * (pitch * 0.4 + 0.15), goal, out + UP * (pitch + 0.75), steps, 0.03, rng)
            limb = len(boughs) + 1
            nodes = wood.path(points, at, limb, 0)
            boughs.append((nodes, size, out, t))
        y += (0.40 - 0.16 * t) * rng.uniform(0.85, 1.15)
    wood.finish(spec['trunk'], tip_radius=0.004, thickening=2.0)
    cards = foliage.Cards()
    twigs = [i for i, c in enumerate(cells) if c['kind'] == spec['kind'] and c['name'].startswith('twig')]
    total = sum(b[1] for b in boughs)
    for nodes, size, out, t in boughs:
        count = max(4, int(spec['cards'] * (size + 0.15) / (total + 0.15 * len(boughs))))
        side = np.cross(out, UP)
        for k in range(count):
            s = 0.10 + 0.90 * ((k + rng.uniform(0, 1)) / count) ** 0.85
            i = min(int(s * len(nodes)), len(nodes) - 1)
            p = wood.P[nodes[i]]
            d = unit(wood.P[nodes[i]] - wood.P[wood.up[nodes[i]]])
            hand = 1 if k % 2 else -1
            kind = k % 5
            if kind == 4:  # under the bough, hanging
                along = unit(d * 0.4 - UP * rng.uniform(0.6, 1.1) + side * hand * 0.35)
                face = unit(out + side * rng.normal(0, 0.8))
            else:
                angle = rng.uniform(0.55, 1.05) * (1.15 - 0.75 * s)
                along = unit(d * np.cos(angle) + side * hand * np.sin(angle) - UP * rng.uniform(0.0, 0.35))
                face = unit(UP + out * 0.5 + rng.normal(0, 0.45, 3))
            grown = (0.85 + 0.35 * min(size / 2, 1) * (1 - s * 0.55)) * (1 - 0.5 * max(t - 0.6, 0) / 0.4)
            normal = unit(out * 0.85 + UP * 0.55 + rng.normal(0, 0.1, 3))
            tint = np.clip(rng.normal(0.48 + 0.09 * (s - 0.5), 0.06), 0.05, 0.95)
            cards.add(p, along, face, grown * rng.uniform(0.85, 1.12), twigs[rng.integers(len(twigs))], normal, 0.0, wood.limbs[nodes[0]], tint)
    top = wood.P[trunk[-1]]
    for k in range(12):  # the leading shoot, slim to the very tip
        turn = k * 2.39996
        out = np.array([np.cos(turn), 0, np.sin(turn)])
        place, size = top - UP * (0.12 + 0.11 * k), 0.34 + 0.03 * k
        cards.add(place, UP + out * (0.1 + 0.09 * k), out, size, twigs[k % 4], unit(out + UP), 0, 0, 0.55)
    masses = np.array([[0, (H + foot) / 2, 0, R, (H - foot) / 2]])
    return wood, masses, cards.array()


def thuja(spec, cells, rng):
    """A dense column of upright sprays around several thin stems."""
    H, R = spec['height'], spec['radius']
    wood = Wood()
    for k in range(3):
        turn = k * 2.1
        path = trunk_path(H * rng.uniform(0.75, 0.92), 0, 0.03, rng, 0.25, (np.cos(turn) * 0.05, np.sin(turn) * 0.05))
        path[:, [0, 2]] += np.array([np.cos(turn), np.sin(turn)]) * (path[:, 1:2] / H) * R * 0.3
        wood.path(path, -1, k + 1, 0)
    wood.finish(spec['trunk'], thickening=2.0, trunks=3)
    twigs = [i for i, c in enumerate(cells) if c['kind'] == spec['kind'] and c['name'].startswith('twig')]
    cards = foliage.Cards()
    bumps = rng.uniform(0, 6.283, 4)
    n = spec['cards']
    for k in range(n):
        t = ((k + 0.5) / n) ** 0.92
        turn = k * 2.39996
        wide = R * min(1, 0.62 + 2.6 * t) * (1 - max(t - 0.45, 0) / 0.55) ** 0.62 if t < 1 else 0
        wide *= 1 + 0.10 * np.sin(2 * turn + bumps[0] + 5 * t) + 0.07 * np.sin(3 * turn + bumps[1] - 9 * t)
        out = np.array([np.cos(turn), 0, np.sin(turn)])
        deep = 1 - 0.55 * rng.uniform(0, 1) ** 2.2
        p = out * wide * deep * 0.86 + UP * (t * H * 0.93)
        along = unit(UP + out * rng.uniform(0.1, 0.55) + rng.normal(0, 0.16, 3))
        face = unit(out + np.cross(out, UP) * rng.normal(0, 0.9))
        cards.add(p, along, face, rng.uniform(0.75, 1.1) * (0.9 if H < 3.5 else 1), twigs[rng.integers(len(twigs))],
                  unit(out + UP * 0.35), 0, k % 7, np.clip(rng.normal(0.42 + 0.14 * deep, 0.06), 0, 1))
    return wood, np.array([[0, H / 2, 0, R, H / 2]]), cards.array()


def pollard(spec, cells, rng):
    """A trunk cut back to knuckles every few years: thick stumps with tufts of straight shoots."""
    foot, H, R = spec['clear'], spec['height'], spec['radius']
    wood = Wood()
    trunk = wood.path(trunk_path(foot, 0.01, 0.04, rng, 0.25), -1)
    count = 5 if H < 7 else 7
    rows = []
    for k in range(count):
        turn = k * 2.39996 + rng.normal(0, 0.2)
        out = np.array([np.cos(turn), 0, np.sin(turn)])
        up = foot + (H - foot) * (0.25 + 0.5 * k / (count - 1))
        goal = out * R * (0.62 - 0.35 * k / (count - 1)) * rng.uniform(0.8, 1.15) + UP * up
        at = trunk[-1 - (count - 1 - k) // 2]
        stump = wood.path(bend(wood.place[at], out + UP, goal, UP + out * 0.3, 5, 0.06, rng), at, k + 1, k)
        for i in stump:
            wood.mass[i] = -1
        side = min(R * 0.42, 0.8)
        rows.append((*(goal + UP * 0.25), side, side * 1.1))
        for _ in range(11):
            d = unit(rng.normal(0, 1, 3) * np.array([1, 0.5, 1]) + out * 0.5 + UP * 1.1)
            long = rng.uniform(0.6, 1.25) * side * 1.7
            wood.path([goal + d * long * s + UP * 0.12 * long * s * s for s in (0.25, 0.5, 0.75, 1)], stump[-1], k + 1, k)
    wood.finish(spec['trunk'], tip_radius=0.006, thickening=1.75)
    masses = np.array(rows)
    return wood, masses, leaf_cards(spec, wood, masses, cells, rng)


ENGINES = {'masses': broad, 'spruce': spruce, 'thuja': thuja, 'pollard': pollard}
