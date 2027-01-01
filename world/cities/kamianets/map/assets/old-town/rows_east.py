"""The east side of the Polish Market, from the north: 6, the hotel at 8, the ruin of 10, the corner house 12."""
from rows_upper import BARE

GREEN, PINK = 'plaster_worn__bfd9cd', 'plaster_worn__d79c90'
PEACH = 'plaster_worn__e6c9b1'

HOUSES = {
    475266435: {'photo': 'u_001, u_202', 'floors': [4.9, 3.85], 'base': 59.95, 'socle': .1, 'wall': 'plaster_worn__e8e0b8',
                'trim': None, 'roof': 'roof_metal_tile__a3231c', 'kind': 'gable', 'across': True, 'pitch': 43, 'overhang': .4,
                'step': 3.4, 'window': [1.0, 1.6], 'chimneys': 0,
                'by': {'w': BARE, 'n': {'plain': True, 'doors': {}}, 'e': {'plain': True, 'doors': {}}, 's': BARE}},
    193652297: {'photo': 'u_196, u_203, u_168', 'floors': [4.6, 3.75, 4.25], 'base': 60.0, 'socle': .4, 'wall': PEACH,
                'trim': None, 'roof': 'roof_metal_tile__3d2b2a', 'pitch': 20, 'overhang': .4,
                'step': 3.4, 'window': [1.2, 1.8], 'chimneys': 3, 'chimney': 'plaster_worn__d9d3c6',
                'by': {'w': BARE, 'n': BARE, 'e': {'plain': True, 'doors': {}}, 's': BARE}},
    193652290: {'photo': 'u_191, u_198, u_201, u_162', 'floors': [3.75, 3.5, 3.4], 'base': 60.0, 'socle': .55, 'wall': GREEN,
                'trim': None, 'roof': 'roof_slate__8c857d', 'pitch': 20, 'overhang': .5, 'step': 3.4, 'window': [1.05, 1.6],
                'chimneys': 3, 'chimney': 'plaster_worn__c9c0b2',
                'by': {'w': BARE, 's': BARE, 'n': BARE, 'e': {'plain': True, 'doors': {}}}},
}
RUIN = 193652280
# The map draws the hotel half as wide again as its photographs: its south wall goes 5 m north, the ruin gets the rest.
MOVED = {
    193652297: [((-6.1, 169.2), (-4.8, 164.4)), ((20.2, 175.7), (21.5, 170.9)), ((23.7, 176.6), (24.9, 171.8))],
    RUIN: [((-6.1, 169.2), (-4.8, 164.4)), ((20.2, 175.7), (21.5, 170.9))],
}
ROWS = [
    ('polskyi-rynok-6', 'Польський Ринок, 6 і готель', [475266435, 193652297]),
    ('polskyi-rynok-12', 'Польський Ринок, 12', [193652290]),
]
