"""The east side of Zarvanska Street between the monastery and the Polish Market: 13 with its plot wall, and 15."""
from rows_upper import BARE

YARD = {'plain': True, 'doors': {}}

HOUSES = {
    193652270: {'photo': 'w_071, w_072, w_148, w_204, w_000, w_073', 'floors': [2.7, 2.7], 'base': 55.0, 'socle': .1,
                'wall': 'plaster_worn__dcbd88', 'trim': None, 'roof': 'roof_seam__969ea1', 'pitch': 25, 'step': 3.4,
                'window': [1.0, 1.4], 'chimneys': 0, 'by': {'w': BARE, 'n': BARE, 'e': BARE, 's': BARE}},
    193652298: {'photo': 'w_034, w_073, w_145, w_150, w_159', 'floors': [3.85, 3.35], 'base': 55.85, 'socle': .2,
                'wall': 'plaster_old__a39c8c', 'trim': None, 'roof': 'roof_slate__7f7a72', 'pitch': 18, 'step': 3.6,
                'window': [1.0, 1.7], 'chimneys': 0, 'by': {'w': BARE, 'n': BARE, 'e': YARD, 's': {**YARD, 'blind': True}}},
}
ROWS = [
    ('zarvanska-13', 'Зарванська, 13, будинок Чорторийських', [193652270]),
    ('zarvanska-15', 'Зарванська, 15', [193652298]),
]
