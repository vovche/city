"""The middle and low levels: the same tree with whole boughs on a card, matched by eye of a machine.

Leaf cards of the near level are gathered into groups; each group becomes one big card. Then the
size of all cards is changed until the tree covers as much of the picture as the finer level does,
and their tint until the mean colour is the same, seen from four sides in the light of the game.
"""

import numpy as np

import foliage
from colour import LUMA
from judge import SunMap, draw
from skeleton import UP, unit

SIDES = 4
PIXELS_PER_RADIAN = 935  # a picture 1080 high that sees 60 degrees: thin leaves cover another share at other sizes
EYE_HEIGHT = 1.7  # m
SUN = (0.55, 0.62, 0.56)
TINT_LIGHT = 0.9  # how much brighter a leaf is per 1.0 of tint, see judge.tint_of
TINT_LIMIT = 0.48


def groups(points, count, rng, rounds=7):
    """k-means: `count` groups of near neighbours."""
    centres = points[rng.permutation(len(points))[:count]].copy()
    for _ in range(rounds):
        near = np.empty(len(points), int)
        for i in range(0, len(points), 2000):
            gap = ((points[i:i + 2000, None] - centres[None]) ** 2).sum(2)
            near[i:i + 2000] = gap.argmin(1)
        size = np.bincount(near, minlength=count)
        for k in range(3):
            total = np.bincount(near, points[:, k], count)
            centres[:, k] = np.where(size > 0, total / np.maximum(size, 1), centres[:, k])
    return near, centres, size


def bough_cards(tree, count, rng, tangent):
    """One card per group. `tangent`: 1 lays the cards flat on the crown, 0 turns them freely."""
    near, centres, size = groups(tree.leaf_middle, count, rng)
    kind = tree.spec['kind']
    cells = [i for i, c in enumerate(tree.cells) if c['kind'] == kind and c['name'].startswith('cluster')]
    cards = foliage.Cards()
    turn = 0
    for g in np.nonzero(size)[0]:
        rows = tree.cards[near == g]
        area = tree.leaf_area[near == g].sum()
        cell = cells[turn % len(cells)]
        turn += 1
        fact = tree.cells[cell]
        tall = fact['metres'] * fact['rect'][3] / fact['rect'][2]
        big = np.sqrt(area / (fact['mips'][0] * fact['metres'] * tall))
        out = unit(rows[:, foliage.OUT].mean(0) + 1e-6)
        centre, pivot = centres[g], fact['pivot'][1]
        free = rng.normal(0, 1, 3)
        if pivot > 0.8:  # hanging: straight down from its upper rim
            along = unit(-UP + 0.12 * free)
            base = centre + UP * big * tall * 0.42
            face = unit(out * [1, 0.2, 1] + 0.5 * free * [1, 0, 1])
        elif pivot < 0.2:  # a bough that grows away from the trunk
            away = unit(centre * [1, 0, 1] + 1e-4)
            along = unit(rows[:, foliage.ALONG].mean(0) + away * 0.8)
            base = centre - along * big * tall * 0.45
            side = np.cross(away, UP) * rng.choice([-1, 1])
            face = unit((UP if g % 3 else side) + away * 0.35 + 0.3 * free)
        else:
            face = unit(out * tangent + 0.55 * free * (1.4 - tangent))
            along = unit(UP + 0.7 * rng.normal(0, 1, 3))
            base = centre
        cards.add(
            base, along, face, big, cell, out, rows[:, foliage.SWAY].mean(),
            np.bincount(rows[:, foliage.LIMB].astype(int)).argmax(), rows[:, foliage.TINT].mean(),
        )
    return cards.array()


class Eye:
    """Sees a level from four sides: share of the picture covered, and mean linear colour."""

    def __init__(self, tree, atlas, distance):
        self.atlas, self.height = atlas, tree.spec['height']
        wide = max(tree.spec['radius'] * 1.35, self.height * 0.56)
        self.fov = 2 * np.degrees(np.arctan(wide / distance))
        self.pixels = max(int(2 * wide * PIXELS_PER_RADIAN / distance), 24)
        self.distance = distance

    def look(self, mesh):
        sun = SunMap(mesh, self.atlas, SUN, 320)
        cover, colours = [], []
        for k in range(SIDES):
            turn = k * np.pi / 2 + 0.4
            eye = (np.cos(turn) * self.distance, EYE_HEIGHT, np.sin(turn) * self.distance)
            image, mask, _ = draw(
                mesh, self.atlas, eye, (0, self.height * 0.5, 0), self.fov, (self.pixels, self.pixels),
                sun=SUN, smooth=1, ground=False, sun_map=sun, black=True,
            )
            cover.append(mask.mean())
            colours.append(image.reshape(-1, 3).sum(0) / max(mask.sum(), 1e-6))
        return np.array(cover), np.array(colours)


def match(build, eye, want, rounds=7):
    """Finds card size and tint: `build(scale, tint)` makes the level, `want` = what the eye saw."""
    cover, colour = want
    low, high = 0.25, 2.6
    scale, tint = 1.0, 0.0
    best = None
    for k in range(rounds):
        mesh = build(scale, tint)
        got, seen = eye.look(mesh)
        ratio = got.mean() / cover.mean()
        light = (seen.mean(0) @ LUMA) / (colour.mean(0) @ LUMA)
        score = abs(ratio - 1) + abs(light - 1)
        if best is None or score < best[0]:
            best = (score, mesh, ratio, light, seen.mean(0) / colour.mean(0), scale, tint)
        if abs(ratio - 1) < 0.012 and abs(light - 1) < 0.015:
            break
        low, high = (scale, high) if ratio < 1 else (low, scale)
        step = scale * ratio**-0.75
        scale = step if low < step < high else (low + high) / 2
        tint = float(np.clip(((1 + TINT_LIGHT * tint) / light - 1) / TINT_LIGHT, -TINT_LIMIT, TINT_LIMIT))
    return best


def coarse_levels(tree, near, atlas, reach):
    """Middle and low level with what the eye says about them."""
    rng = np.random.default_rng(tree.seed + 77)
    budget = tree.spec['budget']
    out, facts = [], []
    finer = near
    for number, (cards_wanted, wood_wanted, sides, tolerance) in enumerate((
        (budget[1], budget[2], lambda r: 6 if r > 0.1 else 4 if r > 0.05 else 3, 1.1),
        (budget[3], budget[4], lambda r: 4 if r > 0.09 else 3, 3.0),
    )):
        eye = Eye(tree, atlas, reach[number])
        want = eye.look(finer)  # the level that stands there until the eye is this far
        cards = bough_cards(tree, min(cards_wanted, len(tree.cards) // 3), rng, 0.8 if number else 0.6)
        least = tree.wood_limit(wood_wanted, sides, tolerance)
        build = lambda scale, tint: tree.level(cards, tree.cells, scale, least, sides, tolerance, False, tint)
        score, mesh, ratio, light, rgb, scale, tint = match(build, eye, want)
        out.append(mesh)
        finer = mesh
        facts.append(dict(cover=round(ratio, 3), light=round(light, 3), rgb=np.round(rgb, 3).tolist(), scale=round(scale, 2), tint=round(tint, 2)))
    return out, facts
