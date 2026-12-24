"""Whole boughs for the middle and low levels, put together from the finished twig cards."""

import numpy as np

from canvas import Canvas
from twig_cards import TWIG, _at, _curve


def hanging_bough(twigs, strands, rng, frame):
    """Branches that arch to both sides with weeping strands under them."""
    wide = 1.6
    canvas = Canvas(256, 256, *(frame or (wide, (0.5, 0.97))))
    arcs = []
    for k in range(7):
        side = 1 if k % 2 else -1
        length = wide * rng.uniform(0.3, 0.62)
        arcs.append(_curve(rng, length, side * rng.uniform(1.0, 1.7), (0, -0.05), side * rng.uniform(0.35, 1.0), 8))
        canvas.twig(arcs[-1][0], np.linspace(0.014, 0.005, 9), TWIG['brown'])
    count = 34
    for k in range(count):
        depth = k / (count - 1)
        points, angles = arcs[k % len(arcs)]
        base, a = _at(points, angles, rng.uniform(0.15, 1.0))
        if k % 4 == 3:
            canvas.card(twigs[k % 2], base, a + rng.uniform(-0.5, 0.9), rng.uniform(0.7, 1.0), 0.9, 0.8 + 0.25 * depth)
        else:
            canvas.card(strands[k % 2], base, rng.normal(0, 0.08), rng.uniform(0.5, 0.95), rng.uniform(0.7, 1.1), 0.6 + 0.42 * depth)
    return canvas.finish(), canvas.wide, canvas.pivot


def needle_bough(twigs, rng, frame):
    """A flat bough of a spruce: side branches along a stem, shorter to the tip."""
    wide = 1.5
    canvas = Canvas(256, 256, *(frame or (wide, (0.5, 0.03))))
    points, angles = _curve(rng, wide * 0.8, rng.uniform(-0.1, 0.1))
    canvas.twig(points, np.linspace(0.024, 0.008, len(points)), TWIG['brown'])
    count = 20
    for k in range(count):
        t = 0.05 + 0.93 * k / (count - 1)
        base, a = _at(points, angles, t)
        side = 1 if k % 2 else -1
        turn = side * rng.uniform(0.8, 1.05) * (1.05 - 0.3 * t)
        size = (1.25 - 0.75 * t) * rng.uniform(0.85, 1.1)
        canvas.card(twigs[rng.integers(len(twigs))], base, a + turn, size, rng.uniform(0.75, 1.0), 0.8 + 0.25 * t)
    canvas.card(twigs[0], points[-1] * 0.93, angles[-1], 0.6)
    return canvas.finish(), canvas.wide, canvas.pivot


def ball(twigs, rng, frame):
    """A loose ball of twigs, dark at the back."""
    reach = twigs[0][1] * twigs[0][0].shape[0] / twigs[0][0].shape[1]
    wide = 3.0 * reach
    canvas = Canvas(256, 256, *(frame or (wide, (0.5, 0.5))))
    count = 32
    for k in range(count):
        depth = k / (count - 1)
        turn = k * 2.39996 + rng.normal(0, 0.3)
        far = wide * 0.40 * np.sqrt(rng.uniform(0.02, 1)) * (1 - 0.3 * depth)
        out = np.array([np.sin(turn), np.cos(turn)])
        base = out * (far - 0.4 * reach) - np.array([0, 0.05 * wide])
        canvas.card(
            twigs[rng.integers(len(twigs))], base, turn + rng.normal(0, 0.5), rng.uniform(0.7, 0.95),
            rng.uniform(0.7, 1.0), 0.6 + 0.42 * depth, 0.4, tuple(out * 0.5),
        )
    return canvas.finish(), canvas.wide, canvas.pivot


def cluster_card(kind, twigs, strands, rng, frame=None):
    if strands:
        return hanging_bough(twigs, strands, rng, frame)
    if kind in ('spruce', 'spruce_blue'):
        return needle_bough(twigs, rng, frame)
    return ball(twigs, rng, frame)
