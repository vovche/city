"""One tree of one species: grows the wood, hangs the leaves, builds the near level."""

import numpy as np

import foliage
from mesh import BARKS, Mesh, wood_mesh
from skeleton import UP, Wood, grow_masses, trunk_path, unit
from species import outline

# Bend of a card as a share of its length, and `soft` of foliage.draw.
NEAR_CARD = (0.18, 0.7)
COARSE_CARD = (0.22, 0.8)
# Chosen so that sunlit crowns are to asphalt as in a photograph of the town.
LEAF_TO_LEAF = 0.7


def crown_masses(spec, rng):
    """Foliage masses over the outline of the crown, big and small, with gaps between them."""
    n, foot, top = spec['masses'], spec['clear'], spec['height']
    rows = []
    for i in range(n):
        t = np.clip((i + 0.5) / n + rng.normal(0, 0.25 / n), 0, 1)
        side = spec['radius'] * spec['mass'] * rng.uniform(0.72, 1.22)
        side *= 0.75 + 0.35 * outline(spec, t)
        tall = side * spec['flat']
        y = foot + tall * 0.8 + t * (top - foot - 1.8 * tall)
        far = max(outline(spec, t) * spec['radius'] * rng.uniform(0.88, 1.08) - side, 0)
        turn = i * 2.39996 + rng.normal(0, 0.35)
        rows.append((np.cos(turn) * far, y, np.sin(turn) * far, side, tall))
    return np.array(rows)


def stems_of(spec, wood, rng):
    """The trunk, or several stems that lean apart. Returns the tops."""
    height = spec['clear'] + (spec['height'] - spec['clear']) * spec['leader']
    if spec['stems'] == 1:
        wood.path(trunk_path(height, spec['lean'], spec['bow'], rng), -1)
        return
    for k in range(spec['stems']):
        turn = k * 2.39996 + rng.uniform(-0.3, 0.3)
        out = np.array([np.cos(turn), np.sin(turn)])
        apart = 0.05 + 0.10 * (k % 3) * min(spec['radius'], 1.5)
        path = trunk_path(height * rng.uniform(0.7, 1.0), 0, spec['bow'] * 0.6, rng, 0.25, out * apart)
        t = path[:, 1] / path[-1, 1]
        spread = spec['radius'] * rng.uniform(0.25, 0.55) * t**1.2
        path[:, 0] += out[0] * spread
        path[:, 2] += out[1] * spread
        wood.path(path, -1, limb=100 + k)


def by_masses(spec, rng):
    wood = Wood()
    stems_of(spec, wood, rng)
    masses = crown_masses(spec, rng)
    habit = {**spec['habit'], 'clear': spec['clear'] * 0.72}
    grow_masses(wood, masses, habit, rng)
    wood.finish(spec['trunk'], thickening=spec['thickening'], trunks=spec['stems'])
    return wood, masses


def leaf_cards(spec, wood, masses, cells, rng):
    habit = {**spec['habit'], **{k: spec[k] for k in ('strand', 'strand_size', 'strand_metres', 'strand_end') if k in spec}}
    twigs = [i for i, c in enumerate(cells) if c['kind'] == spec['kind'] and c['name'].startswith('twig')]
    parts = [foliage.on_twigs(wood, masses, habit, spec['cards'], twigs, rng)]
    if spec.get('strands'):
        long = [i for i, c in enumerate(cells) if c['kind'] == spec['kind'] and c['name'].startswith('strand')]
        parts.append(foliage.hang_strands(wood, masses, habit, spec['strands'], long, rng))
    cards = np.concatenate(parts)
    cards[:, foliage.TINT] = np.clip(cards[:, foliage.TINT] + spec.get('leaf_tint', 0), 0, 1)
    return cards


class Tree:
    def __init__(self, spec, cells, seed):
        from engines import ENGINES

        rng = np.random.default_rng(seed)
        self.spec, self.cells, self.seed = spec, cells, seed
        self.wood, self.masses, self.cards = ENGINES[spec['engine']](spec, cells, rng)
        self.height = max(self.wood.P[:, 1].max(), 0.1)
        fill = np.array([c['mips'][0] * c['rect'][3] / c['rect'][2] for c in cells])
        metres = np.array([c['metres'] for c in cells])
        k = self.cards[:, foliage.CELL].astype(int)
        self.leaf_area = fill[k] * (metres[k] * self.cards[:, foliage.SIZE]) ** 2
        tall = metres[k] * self.cards[:, foliage.SIZE] * np.array([c['rect'][3] / c['rect'][2] for c in cells])[k]
        self.leaf_middle = self.cards[:, foliage.BASE] + self.cards[:, foliage.ALONG] * tall[:, None] * 0.45
        self.sky = foliage.SkyGrid(self.leaf_middle, self.leaf_area)
        self.look = {
            'bark': BARKS.index(spec['bark']), 'whitewash': spec['whitewash'], 'flare': spec['flare'],
            'bark_tint': spec['bark_tint'],
        }

    def open_at(self, places):
        """Leaves hand light on to each other: a crown is brighter inside than the sky it sees."""
        return self.sky.seen(places) ** LEAF_TO_LEAF

    def sway_wood(self, places, radii):
        """0 at the foot, about 0.3 at the top of the trunk, up to 0.8 where twigs begin."""
        high = np.clip(places[:, 1] / self.height, 0, 1) ** 1.6 * 0.3
        fine = np.clip(1 - radii / (0.22 * self.spec['trunk']), 0, 1) * 0.45
        return np.clip(high + fine * np.clip(places[:, 1] / self.height * 3, 0, 1), 0, 1)

    def sway_leaf(self, base, cards):
        return np.clip(self.sway_wood(base, np.full(len(base), 0.004)) + cards[:, foliage.SWAY], 0, 1)

    @staticmethod
    def phase(limb):
        return np.modf(np.asarray(limb, float) * 0.61803 + 0.13)[0]

    def level(self, cards, facts, scale, least, sides, tolerance, near, tint_shift=0.0):
        mesh = Mesh()
        wood_mesh(
            mesh, self.wood, self.look, self.open_at, least, sides, tolerance, self.sway_wood, self.phase,
            foot=0.15,
        )
        bend, soft = NEAR_CARD if near else COARSE_CARD
        foliage.draw(mesh, cards, facts, scale, self.open_at, self.sway_leaf, self.phase, bend, soft, tint_shift)
        return mesh.finish()

    def near(self):
        sides = lambda r: 10 if r > 0.12 else 7 if r > 0.05 else 5 if r > 0.02 else 3
        least = self.wood_limit(self.spec['budget'][0], sides, 0.35)
        return self.level(self.cards, self.cells, 1.0, least, sides, 0.35, True)

    def wood_limit(self, triangles, sides, tolerance):
        """Least radius of the limbs that fit into the budget."""
        low, high = 0.006, self.spec['trunk'] * 0.8
        dark = lambda p: np.zeros(len(p))
        for _ in range(9):
            middle = np.sqrt(low * high)
            mesh = Mesh()
            wood_mesh(mesh, self.wood, self.look, dark, middle, sides, tolerance, self.sway_wood, self.phase, 0.15)
            low, high = (low, middle) if sum(len(f) for f in mesh.faces) < triangles else (middle, high)
        return high
