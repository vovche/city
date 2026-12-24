"""Grows the wood of a tree: a graph of nodes from the root flare to the twigs.

Broad trees grow the way they look from outside: the crown is a pile of foliage masses with sky
between them. Every mass gets a limb that leaves the trunk or a lower limb at the angle of the
species; inside the mass the limb divides towards the light.
"""

import numpy as np

UP = np.array([0.0, 1.0, 0.0])
SHOOTS = 1.2  # small shoots per metre of wood that nobody draws but that make it thicker


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Wood:
    """Nodes in the order they grew, so a parent always stands before its children."""

    def __init__(self):
        self.place, self.parent, self.limb, self.mass = [], [], [], []
        self.sturdy = []  # nodes of trunk and limbs, where another limb may begin

    def add(self, place, parent, limb=0, mass=-1):
        self.place.append(np.asarray(place, float))
        self.parent.append(parent)
        self.limb.append(limb)
        self.mass.append(mass)
        return len(self.place) - 1

    def path(self, points, parent, limb=0, mass=-1):
        """Adds points behind each other; returns the numbers of the nodes."""
        out = []
        for p in points:
            parent = self.add(p, parent, limb, mass)
            out.append(parent)
        return out

    def direction(self, i):
        parent = self.parent[i]
        return UP if parent < 0 else unit(self.place[i] - self.place[parent])

    def finish(self, trunk_radius, tip_radius=0.004, thickening=2.2, trunks=1):
        """Radii by the pipe rule, stretched so that the trunk gets its measured thickness."""
        self.P = np.array(self.place)
        self.up = np.array(self.parent)
        n = len(self.P)
        area = np.zeros(n)
        children = np.zeros(n, int)
        for i in range(n - 1, -1, -1):
            if children[i] == 0:
                area[i] = tip_radius**thickening
            p = self.up[i]
            if p >= 0:
                way = np.linalg.norm(self.P[i] - self.P[p])
                area[p] += area[i] + tip_radius**thickening * way * SHOOTS
                children[p] += 1
        r = area ** (1 / thickening)
        most = r[0] if trunks == 1 else np.sort(r[self.up < 0])[-1]
        k = np.log(trunk_radius / tip_radius) / np.log(max(most / tip_radius, 1.01))
        self.r = tip_radius * (r / tip_radius) ** k
        self.children = children
        self.far = np.zeros(n)  # way along the wood from the root
        for i in range(n):
            p = self.up[i]
            if p >= 0:
                self.far[i] = self.far[p] + np.linalg.norm(self.P[i] - self.P[p])
        self.limbs = np.array(self.limb)
        self.masses = np.array(self.mass)
        return self


def bend(start, out, end, arrive, steps, wiggle, rng):
    """A limb from `start` leaving along `out`, reaching `end` along `arrive` (cubic curve)."""
    size = np.linalg.norm(end - start)
    a, b = start + unit(out) * size * 0.34, end - unit(arrive) * size * 0.30
    t = np.linspace(0, 1, steps + 1)[1:, None]
    curve = (1 - t) ** 3 * start + 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t**2 * b + t**3 * end
    turns = rng.normal(0, 0.7, (4, 3))
    wave = sum(np.sin(t * np.pi * (k + 1.5) + k) * turns[k] / (k + 1.5) for k in range(4))
    fade = np.sin(np.linspace(0, 1, steps + 1)[1:, None] * np.pi) ** 0.7
    return curve + wave * fade * wiggle * size


def trunk_path(height, lean, bow, rng, step=0.3, base=(0, 0)):
    n = max(3, int(height / step))
    t = np.linspace(0, 1, n + 1)
    turn = rng.uniform(0, 2 * np.pi)
    sway = bow * (np.sin(t * np.pi * rng.uniform(1.1, 1.7)) + 0.3 * np.sin(t * 7 + turn))
    x = base[0] + np.cos(turn) * (sway + lean * t**1.3 * height)
    z = base[1] + np.sin(turn) * (sway * 0.7 + lean * t**1.3 * height)
    return np.stack([x, t * height, z], 1)


def attach(wood, target, habit, rng):
    """The node a limb to `target` leaves from: near, below, and at the angle of the species."""
    nodes = np.array(wood.sturdy)
    P = np.array([wood.place[i] for i in nodes])
    D = np.array([wood.direction(i) for i in nodes])
    way = target - P
    far = np.linalg.norm(way, axis=1)
    angle = np.arccos(np.clip((unit(way) * D).sum(1), -1, 1))
    rise = way[:, 1] / np.maximum(far, 1e-6)
    turn = np.abs(angle - habit['fork'])
    cost = far * (1 + 1.1 * turn + 3.0 * np.maximum(turn - 0.5, 0)) + 2.0 * np.maximum(habit['rise'] - rise, 0) * far
    cost += np.where(P[:, 1] < habit['clear'], 1e3 + 50 * (habit['clear'] - P[:, 1]), 0)
    limb = np.array([wood.limb[i] for i in nodes])
    cost *= np.where((limb > 0) & (limb < 100), habit['limb_cost'], 1.0) * rng.uniform(0.92, 1.08, len(P))
    return int(nodes[np.argmin(cost)])


def grow_masses(wood, masses, habit, rng):
    """`masses`: rows of centre x, y, z and half axes: side, height. Limbs first, then twigs."""
    wood.sturdy = list(range(len(wood.place)))
    order = np.argsort(masses[:, 1] - 0.15 * np.hypot(masses[:, 0], masses[:, 2]))
    middle = np.array([0, masses[:, 1].mean() - 0.3 * np.ptp(masses[:, 1]), 0])
    for number, m in enumerate(order):
        centre, side, tall = masses[m, :3], masses[m, 3], masses[m, 4]
        axis = np.array([side, tall, side])
        away = unit(centre - middle)
        goal = centre - away * axis * 0.35
        at = attach(wood, goal, habit, rng)
        start = wood.place[at]
        size = np.linalg.norm(goal - start)
        aim = unit(goal - start)
        leave = unit(aim * 0.75 + wood.direction(at) * 0.45 + UP * habit['lift'])
        arrive = unit(aim + UP * habit['reach'])
        steps = max(2, int(size / habit['step']))
        limb_nodes = wood.path(
            bend(start, leave, goal, arrive, steps, habit['wiggle'], rng), at, number + 1, m
        )
        wood.sturdy += limb_nodes[: max(1, int(len(limb_nodes) * 0.7))]
        spray(wood, centre, axis, limb_nodes[len(limb_nodes) // 2:], habit, rng, number + 1, m, away)
    return wood


def spray(wood, centre, axis, start, habit, rng, limb, mass, away):
    """Divides a limb inside its mass: twigs grow towards points spread through the shell."""
    count = int(habit['twigs'] * (axis[0] ** 2 * axis[1]) ** (2 / 3) / habit['twig_area'])
    count = max(count, 6)
    d = unit(rng.normal(0, 1, (count * 3, 3)))
    d = d[(d @ away) > -0.45 - 0.4 * rng.uniform(0, 1, len(d))][:count]
    points = centre + d * axis * rng.uniform(0.5, 1.0, (len(d), 1)) ** 0.6
    step = habit['twig_step']
    nodes = list(start)
    alive = np.ones(len(points), bool)
    P = np.array([wood.place[i] for i in nodes])
    gap = np.linalg.norm(points[:, None] - P[None], axis=2)
    near, dist = gap.argmin(1), gap.min(1)
    for _ in range(40):
        alive &= dist > step * 1.1
        if not alive.any():
            break
        grown = []
        for k in np.unique(near[alive]):
            i = nodes[k]
            pulls = unit(points[alive & (near == k)] - wood.place[i])
            way = unit(pulls.sum(0) + rng.normal(0, 0.12, 3))
            way = unit(way * 0.75 + wood.direction(i) * 0.3 + UP * habit['turn_up'])
            grown.append(wood.add(wood.place[i] + way * step, i, limb, mass))
        fresh = np.array([wood.place[i] for i in grown])
        gap = np.linalg.norm(points[:, None] - fresh[None], axis=2)
        closer = gap.min(1) < dist - 1e-4
        near = np.where(closer, gap.argmin(1) + len(nodes), near)
        dist = np.minimum(dist, gap.min(1))
        nodes += grown
        if not closer.any():
            break
    return nodes
