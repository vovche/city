"""Models of Svidnytskoho Street: the houses of svid_rows.py in groups, and the fences before them.

guess: every fence but those of svid_corner.py; the mixture of green and white sheet with old boards is that of the photograph.
"""
from sight_kit import Sight
from skoro_fences import CAP, PALE, row as fences
from skoro_houses import row
from svid_rows import AXES, GROUPS, HOUSES, LOWER, MAIN, UPPER

LOOKS = (('metal_painted__3f7a5c', CAP, 1.55), ('wood_planks__8c8374', CAP, 1.25), ('metal_painted__d9dad6', PALE, 1.7),
         ('wood_planks__7c4a35', CAP, 1.3), ('metal_painted__4f9e45', CAP, 1.6), ('metal_painted__8b9092', CAP, 1.7),
         ('wood_planks__5f7d64', CAP, 1.35))
# name -> axis, side (+1 to the left of the way of the map), from, to, distance from the middle, a house that keeps the ground
ROWS = {
    'svid-fence-top-west': (MAIN, -1, 8, 118, 4.6, 800122437),
    'svid-fence-top-east': (MAIN, 1, 8, 104, 4.6, 800119956),
    'svid-fence-bend-east': (MAIN, 1, 104, 136, 4.6, 800123090),
    'svid-fence-garden': (MAIN, 1, 194, 238, 4.6, 800122616),
    'svid-fence-inner': (MAIN, -1, 178, 314, 4.6, 513932009),
    'svid-fence-lane-east': (UPPER, -1, 4, 174, 4.4, 513932025),
    'svid-fence-lane-west': (UPPER, 1, 4, 174, 4.4, 513932113),
    'svid-fence-down-east': (LOWER, 1, 4, 62, 4.4, 513932100),
    'svid-fence-down-west': (LOWER, -1, 4, 84, 4.4, 800122824),
}
SIGHTS = {aid: Sight('Houses of Svidnytskoho Street', members[0], row(members, HOUSES, AXES[way]), replaces=members, reach=95.0)
          for aid, (way, members) in GROUPS.items()}
SIGHTS.update({aid: Sight('Yards of Svidnytskoho Street', house, fences(side, s0, s1, off, HOUSES, AXES[way], LOOKS, 3.9),
              reach=120.0)
               for aid, (way, side, s0, s1, off, house) in ROWS.items()})
