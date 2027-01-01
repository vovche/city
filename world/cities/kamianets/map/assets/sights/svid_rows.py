"""Houses of Svidnytskoho Street (once Horkoho) in the Polish Folwarks: the lane bends down to the edge of the canyon.

Some follow a Google Street View screenshot of June 2015 near number 7 that a player sent for reference (PHOTO; its white house is in
svid_white_house.py). guess: the look of all the others, drawn by size and number after the manner of those: whitewashed
walls, low roofs of old slate, some sheets of wine red. Outlines are those of OpenStreetMap (© OpenStreetMap contributors, ODbL).
"""
import math
import random

from sight_kit import outline
from skoro_rows import (ASH, BEIGE, BLUE, COTTAGE, CREAM, GARAGE, GREEN, GREY, HIPPED, OLD_SLATE, PALE, PEACH, RED_BRICK,
                        SAND, SHED,
                        SILICATE, SLATE, TILE, TWO, VILLA, WHITE, WINE, ZINC)

LIME, CRIMSON = 'plaster_worn__ebe9e2', 'roof_metal_tile__952b42'
MAIN, UPPER, LOWER = 95850459, 807903424, 193513139        # the three ways of the street
# The generator moves an axis off the houses by a metre or two; for doors and fences the mapped line will do.
AXES = {way: tuple(outline(way)) for way in (MAIN, UPPER, LOWER)}

PHOTO = {
    800118557: {**COTTAGE, 'floors': [2.7], 'wall': LIME, 'trim': None, 'roof': 'roof_slate__8f877b', 'pitch': 26, 'add': ()},
    # the hipped house behind the green fence, with white surrounds and two thin chimneys
    800119469: {**HIPPED, 'floors': [2.9], 'wall': 'plaster_worn__b9ad9b', 'trim': LIME, 'roof': 'roof_slate__8d8373',
                'pitch': 40,
                'window': [1.05, 1.5], 'step': 2.4, 'socle': .4, 'chimneys': 2, 'door': 'side', 'add': ()},
    800121556: {**SHED, 'floors': [2.5], 'wall': 'plaster_worn__d8d2c4', 'roof': 'roof_seam__8d9698', 'pitch': 12,
                'window': [1.2, 1.2],
                'step': 2.0},
    513932015: {**COTTAGE, 'floors': [2.9], 'wall': LIME, 'trim': None, 'roof': CRIMSON, 'pitch': 30, 'add': ()},
    # far behind: yellow walls under a crimson roof
    800119336: {**TWO, 'floors': [2.8, 2.6], 'wall': 'plaster_worn__e3c777', 'roof': CRIMSON, 'kind': 'hip', 'pitch': 34,
                'belt': False,
                'add': ('porch',)},
}


def guess(way):
    """A house nobody photographed: everything follows from its size and its number."""
    r, ring = random.Random(way), outline(way)
    n = len(ring)
    area = abs(sum(ring[k][0] * ring[(k + 1) % n][1] - ring[(k + 1) % n][0] * ring[k][1] for k in range(n))) / 2
    square = n == 4
    if area < 46:
        return {**SHED, 'wall': r.choice((SILICATE, RED_BRICK, LIME, 'plaster_worn__b3aa9b')), 'roof': r.choice((OLD_SLATE,
                SLATE, GREY)),
                'pitch': r.choice((12, 18, 24)), 'kind': 'gable' if square else 'hip'}
    look = {'wall': r.choice((LIME, LIME, LIME, CREAM, PALE, SAND, BLUE, PEACH, ASH, SILICATE)),
            'roof': r.choice((OLD_SLATE, OLD_SLATE, SLATE, SLATE, 'roof_slate__8d8373', WINE, CRIMSON, GREEN, ZINC, TILE)),
            'floors': [r.choice((2.7, 2.8, 2.9))], 'pitch': r.choice((28, 32, 36))}
    if area < 95:
        base = {**COTTAGE, 'add': ('attic',) if square else ()}
    elif area < 210:
        base = {**(COTTAGE if square and r.random() < .5 else HIPPED), 'floors': [3.0], 'chimneys': r.choice((1, 1, 2))}
        look.pop('floors')
    else:
        base = {**(VILLA if r.random() < .5 else TWO), 'wall': BEIGE}
        look.pop('floors')
    if not square:
        look['kind'] = 'hip'
    if look['wall'] == SILICATE:
        look['trim'] = None
    elif r.random() < .4:
        look['trim'] = WHITE
    return {**base, **look, 'socle': r.choice((.3, .4, .5))}


# assets: name -> (axis, houses)
GROUPS = {
    'svid-top-west': (MAIN, (800120260, 800122437, 800120247)),
    'svid-top-east': (MAIN, (800120191, 800119956, 800118523, 800118436, 800118949, 800120585, 800120554, 800119149)),
    'svid-bend-west': (MAIN, (800119912, 800122601, 800120823, 800119309, 800119336)),
    'svid-bend-east': (MAIN, (800119968, 800123090, 800118781, 800120263, 800119984)),
    'svid-photo': (MAIN, (800119469, 800121556, 800118557, 513932015, 800119666)),
    'svid-garden': (MAIN, (513932008, 800122616)),
    'svid-inner': (MAIN, (513932013, 513932009, 513932012, 513932011, 800121253, 800119265, 513932010, 513932026)),
    'svid-lane-east': (UPPER, (513932024, 513932025, 800120483, 513932107, 513932110, 513932022, 513932115, 800118533, 800120045,
                               800118586)),
    'svid-lane-west': (UPPER, (513932023, 513932113, 513932021, 513932112, 513932017, 800118901, 800121098)),
    'svid-down-west': (UPPER, (513932098, 513932101, 513932116, 513932137, 513932136, 800121993)),
    'svid-down-east': (LOWER, (513932102, 513932100, 800122824, 513932103, 800787219, 513932105, 800121388, 800122614, 800122548,
                               513932097, 800122046)),
}
HOUSES = {way: PHOTO.get(way) or guess(way) for _, members in GROUPS.values() for way in members}
HOUSES[800120263] = {**HIPPED, 'floors': [2.9], 'wall': LIME, 'roof': OLD_SLATE, 'pitch': 28}
HOUSES[800121388] = {**GARAGE, 'wall': SILICATE}
for way, wall in ((800120554, 0), (800118901, 1), (513932102, 1)):       # walls with room before the door
    HOUSES[way] = {**HOUSES[way], 'door_wall': wall}
assert all(math.isfinite(p[0]) for ring in AXES.values() for p in ring)
