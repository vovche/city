"""Leaf cards: where they hang, how they turn, how much sky they see."""

import numpy as np

from records import CARD, PER_METRE, SIZE_STEP, byte, folded, side_of, unfolded
from skeleton import UP, unit

IN_GRASS = 0.12  # m that a card may reach into the ground
SKY_RAYS = 26


class Cards:
    """A list of cards: middle of the stalk, direction of the twig, side the leaves show."""

    def __init__(self):
        self.rows = []

    def add(self, base, along, face, size, cell, out, sway, limb, tint=0.5):
        self.rows.append((*base, *along, *face, size, cell, *out, sway, limb, tint))

    def array(self):
        return np.array(self.rows, float).reshape(-1, 17)


BASE, ALONG, FACE, SIZE, CELL, OUT = slice(0, 3), slice(3, 6), slice(6, 9), 9, 10, slice(11, 14)
SWAY, LIMB, TINT = 14, 15, 16


def leafy_nodes(wood, most_radius):
    """Nodes thin enough to carry leaves, the tips twice as likely as the rest."""
    thin = (wood.r < most_radius) & (wood.masses >= 0)
    return np.nonzero(thin)[0]


def on_twigs(wood, masses, habit, count, cells, rng):
    """`count` cards along the thin wood, spread evenly over the nodes."""
    nodes = leafy_nodes(wood, habit['leafy_radius'])
    tips = nodes[wood.children[nodes] == 0]
    pool = np.concatenate([nodes, tips, tips]) if habit.get('tips', True) else nodes
    picks = np.concatenate([rng.permutation(pool) for _ in range(count // len(pool) + 1)])[:count]
    cards = Cards()
    height = wood.P[:, 1].max()
    middle = np.array([0, (masses[:, 1].min() + masses[:, 1].max()) / 2 - 0.1 * height, 0])
    for i in picks:
        p, parent = wood.P[i], wood.up[i]
        d = unit(p - wood.P[parent])
        m = masses[wood.masses[i]]
        axis = np.array([m[3], m[4], m[3]])
        local = unit((p - m[:3]) / axis)
        crown = unit((p - middle) / np.array([1, 0.8, 1]))
        out = unit(0.55 * local + 0.75 * crown + 0.15 * UP)
        side = rng.normal(0, 1, 3)
        side = unit(side - d * (side @ d))
        spread = habit['spread'] * (0.35 if wood.children[i] == 0 else 1.0)
        along = unit(d + side * spread + local * habit['leaf_out'] + UP * habit['leaf_lift'])
        face = unit(out * 0.7 + UP * habit['face_up'] + rng.normal(0, habit['face_free'], 3))
        base = p - (p - wood.P[parent]) * rng.uniform(0, 0.8)
        cards.add(
            base, along, face, habit['leaf_size'] * rng.uniform(0.82, 1.18), cells[rng.integers(len(cells))],
            out, 0.0, wood.limbs[i], np.clip(rng.normal(0.5, 0.08), 0.1, 0.9),
        )
    return cards.array()


def hang_strands(wood, masses, habit, count, cells, rng):
    """Weeping twigs: chains of long cards that arch out of the tips and fall."""
    nodes = leafy_nodes(wood, habit['leafy_radius'])
    tips = nodes[wood.children[nodes] == 0]
    pool = np.concatenate([tips, tips, nodes])
    picks = np.concatenate([rng.permutation(pool) for _ in range(count // len(pool) + 2)])
    cards = Cards()
    lengths = habit['strand']
    placed = 0
    centre = np.array([0, masses[:, 1].mean(), 0])
    for i in picks:
        if placed >= count:
            break
        p = wood.P[i].copy()
        out = unit((p - centre) * np.array([1, 0.4, 1]) + 1e-3)
        flat = unit(out * np.array([1, 0, 1]))
        d = unit(flat * rng.uniform(0.35, 0.9) + UP * rng.uniform(-0.5, 0.1) + rng.normal(0, 0.25, 3))
        turn = rng.normal(0, 0.6, 3) * np.array([1, 0, 1])
        face = unit(flat + turn)
        long = min(rng.uniform(*lengths), max(p[1] - habit['strand_end'] * rng.uniform(0.7, 1.5), 0.6))
        size = habit['strand_size'] * rng.uniform(0.85, 1.1)
        tint = np.clip(rng.normal(0.5, 0.07), 0.1, 0.9)
        pieces = max(1, round(long / (size * habit['strand_metres'])))
        for k in range(pieces):
            along = unit(d * 0.75**k * (0.8 if k else 1) + UP * -(0.55 + 0.6 * k))
            cards.add(
                p, along, face, size, cells[rng.integers(len(cells))], unit(out + UP * (0.35 - 0.2 * k)),
                0.25 * (k + 1), wood.limbs[i], tint,
            )
            p = p + along * size * habit['strand_metres'] * 0.93
            d = along
            placed += 1
    return cards.array()


class SkyGrid:
    """How much sky a place sees through the crown: rays through a grid of leaf area."""

    def __init__(self, leaves, area, cell=0.55):
        self.cell = cell
        self.low = leaves.min(0) - 2 * cell
        size = np.ceil((leaves.max(0) - self.low) / cell).astype(int) + 3
        grid = np.zeros(size)
        np.add.at(grid, tuple(((leaves - self.low) / cell).astype(int).T), area)
        self.grid = grid / cell**3  # leaf area per cubic metre
        k = np.arange(SKY_RAYS) + 0.5
        y = np.sqrt(k / SKY_RAYS) * 0.97 + 0.03  # more rays upwards, as the light of the sky falls
        turn = k * 2.39996
        self.rays = np.stack([np.sqrt(1 - y**2) * np.cos(turn), y, np.sqrt(1 - y**2) * np.sin(turn)], 1)

        middles = np.stack(np.meshgrid(*(np.arange(n) + 0.5 for n in size), indexing='ij'), 3).reshape(-1, 3)
        self.table = self._march(middles * cell + self.low).reshape(size)

    def _march(self, places):
        share = np.zeros(len(places))
        size, step = np.array(self.grid.shape), self.cell * 0.9
        reach = int(np.linalg.norm(size) * 0.55) + 2
        for ray in self.rays:
            depth = np.zeros(len(places))
            for k in range(1, reach):
                q = ((places + ray * (k * step) - self.low) / self.cell).astype(int)
                inside = ((q >= 0) & (q < size)).all(1)
                if not inside.any():
                    break
                depth[inside] += self.grid[tuple(q[inside].T)] * step
            share += np.exp(-0.5 * depth)
        return share / SKY_RAYS

    def seen(self, places):
        """Between the middles of the cells the table is read smoothly."""
        q = (places - self.low) / self.cell - 0.5
        top = np.array(self.table.shape) - 1
        q = np.clip(q, 0, top - 1e-6)
        k = q.astype(int)
        f = q - k
        out = 0
        for corner in np.ndindex(2, 2, 2):
            c = np.array(corner)
            weight = np.where(c, f, 1 - f).prod(1)
            out = out + weight * self.table[tuple(np.minimum(k + c, top).T)]
        return out


def draw(mesh, cards, facts, scale, open_of, sway_of, phase_of, bend, soft, tint_shift=0.0):
    """Turns cards into bent quads. `facts`: cells of the atlas, `scale`: size of all cards,
    `soft`: how much a card is lit as a part of the round crown and not as a sheet of its own."""
    n = len(cards)
    rows = np.zeros(n, CARD)
    cell = cards[:, CELL].astype(int)
    pivot = np.array([f['pivot'] for f in facts], float)[cell]
    hung = pivot[:, 1:2] > 0.8  # strands hang from the top of their picture
    rows['base'] = np.round(cards[:, BASE] * PER_METRE)
    rows['along'] = folded(unit(np.where(hung, -cards[:, ALONG], cards[:, ALONG])))
    rows['out'] = folded(unit(cards[:, OUT]))
    rows['cell'] = cell
    rows['size'] = np.clip(np.round(cards[:, SIZE] * scale / SIZE_STEP), 1, 255)
    base, y, out = rows['base'] / PER_METRE, unfolded(rows['along']), unfolded(rows['out'])
    side = side_of(y)
    third = np.cross(y, side)
    face = cards[:, FACE] - y * (cards[:, FACE] * y).sum(1, keepdims=True)
    spin = np.arctan2((face * third).sum(1), (face * side).sum(1))
    rows['spin'] = np.round(spin / (2 * np.pi) * 256).astype(int) % 256
    spin = rows['spin'][:, None] / 256 * 2 * np.pi
    z = side * np.cos(spin) + third * np.sin(spin)
    x = np.cross(y, z)
    rect = np.array([f['rect'] for f in facts], float)[cell]
    box = np.array([f['box'] for f in facts], float)[cell]
    k = (np.array([f['metres'] for f in facts])[cell] * rows['size'] * SIZE_STEP / rect[:, 2])[:, None]
    left, right = box[:, 0:1] - pivot[:, 0:1] * rect[:, 2:3], box[:, 2:3] - pivot[:, 0:1] * rect[:, 2:3]
    foot, head = (1 - pivot[:, 1:2]) * rect[:, 3:4] - box[:, 3:4], (1 - pivot[:, 1:2]) * rect[:, 3:4] - box[:, 1:2]
    size = np.maximum((head - foot) * k, 1e-3)
    drop = bend * size
    shape = np.stack([
        (x * left + y * foot) * k - z * drop * 0.5, (x * right + y * foot) * k + z * drop * 0.5,
        (x * left + y * head) * k + z * drop * 0.2, (x * right + y * head) * k - z * drop,
    ], 1)
    sunk = -IN_GRASS - (base[:, 1] + shape[..., 1].min(1))
    rows['base'][:, 1] += np.round(np.maximum(sunk, 0) * PER_METRE).astype(int)
    base = rows['base'] / PER_METRE
    corners = base[:, None] + shape
    own = corners - corners.mean(1, keepdims=True)
    turned = np.where((z * out).sum(1, keepdims=True) < -1e-6, -z, z)
    normal = unit(out[:, None] * soft + turned[:, None] * (1 - soft) + 0.35 * own / size[:, None])
    u0, u1 = (rect[:, 0] + box[:, 0]) / 1024, (rect[:, 0] + box[:, 2]) / 1024
    v0, v1 = (rect[:, 1] + box[:, 1]) / 1024, (rect[:, 1] + box[:, 3]) / 1024
    uv = np.stack([np.stack([u0, v1], 1), np.stack([u1, v1], 1), np.stack([u0, v0], 1), np.stack([u1, v0], 1)], 1)
    flat = corners.reshape(-1, 3)
    a = np.arange(n)[:, None] * 4
    faces = np.concatenate([a + [0, 1, 2], a + [2, 1, 3]], 1).reshape(-1, 3)
    rows['sway'], rows['phase'] = byte(sway_of(base, cards)), byte(phase_of(cards[:, LIMB]))
    rows['tint'] = byte(np.clip(cards[:, TINT] + tint_shift, 0, 1))
    rows['open'] = byte(open_of(flat)).reshape(-1, 4)
    mesh.cards.append(rows)
    each = lambda v: np.repeat(v, 4)
    far = np.linalg.norm(corners - base[:, None], axis=2)
    sway = rows['sway'][:, None] / 255 + 0.25 * far / np.maximum(far.max(1, keepdims=True), 1e-6)
    mesh.add(
        faces, place=flat, normal=normal.reshape(-1, 3), uv=uv.reshape(-1, 2), kind=1,
        layer=each(np.array([f['layer'] for f in facts])[cell]), sway=np.minimum(sway, 1).ravel(),
        phase=each(rows['phase'] / 255), open=rows['open'].ravel() / 255, tint=each(rows['tint'] / 255),
        through=each(np.array([f['through'] for f in facts])[cell]),
    )
