"""The water of the basin of Hunski krynytsi: one calm level sheet of one colour, which the game lights."""
import math

from sight_kit import UP

WATER = 'water__6bae89'


def sheet(m, c, radius, y):
    """The level water out to `radius`."""
    sides = 72 if m.full else 24
    ring = [(c[0] + radius * math.cos(6.283185 * k / sides), c[1] + radius * math.sin(6.283185 * k / sides))
            for k in range(sides)]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        m.face(WATER, [(x, y, z) for x, z in (c, a, b)], UP)
