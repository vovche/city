"""Where every cell of the leaf atlas lies: 6 layers of 1024 px, cells of 256 px (or 128 x 512).

A kind of leaf owns one square of 512 px with twigs for the near level, and one half square with
two clusters (whole boughs) for the middle and low levels.
"""

from dataclasses import dataclass

LAYER_PIXELS = 1024
LAYERS = 6
SQUARE = 512
CELL = 256
KINDS = (
    'linden', 'chestnut', 'maple', 'oak', 'birch', 'poplar', 'willow', 'fruit',
    'lilac', 'locust', 'walnut', 'spruce', 'spruce_blue', 'pine', 'thuja',
)
# Kinds whose twigs hang as long strands: two cells of 128 x 512 and two of 256 x 256.
HANGING = ('birch', 'willow')


@dataclass(frozen=True)
class Cell:
    kind: str
    name: str
    layer: int
    x: int
    y: int
    width: int
    height: int


def _square(index):
    layer, k = divmod(index, 4)
    return layer, (k % 2) * SQUARE, (k // 2) * SQUARE


def cells():
    """All cells in a fixed order: per kind its twigs, then its clusters."""
    out = []
    for i, kind in enumerate(KINDS):
        layer, x, y = _square(i)
        if kind in HANGING:
            out += [Cell(kind, f'strand{k}', layer, x + 128 * k, y, 128, 512) for k in range(2)]
            out += [Cell(kind, f'twig{k}', layer, x + 256, y + 256 * k, 256, 256) for k in range(2)]
        else:
            out += [
                Cell(kind, f'twig{k}', layer, x + 256 * (k % 2), y + 256 * (k // 2), 256, 256)
                for k in range(4)
            ]
    for i, kind in enumerate(KINDS):
        layer, x, y = _square(len(KINDS) + i // 2)
        out += [
            Cell(kind, f'cluster{k}', layer, x + 256 * k, y + 256 * (i % 2), 256, 256)
            for k in range(2)
        ]
    return out
