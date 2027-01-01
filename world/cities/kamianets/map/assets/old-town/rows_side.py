"""Ordinary houses along Zarvanska, Tatarska and Starobulvarna: what the edges of other photographs show of them."""
from rows_upper import BARE

YARD = {'plain': True, 'doors': {}}
ALL = {side: BARE for side in 'nesw'}                      # every wall is drawn by the module of the house

HOUSES = {
    274538695: {'photo': 'x_012, x_023, x_003, w_191', 'floors': [3.55], 'base': 43.4, 'socle': .25,
                'wall': 'plaster_worn__d6cfc8',
                'trim': None, 'roof': 'roof_slate__6c6b66', 'pitch': 25, 'step': 3.6, 'window': [1.0, 1.3], 'chimneys': 0,
                'by': {'s': BARE, 'w': BARE, 'e': YARD, 'n': YARD}},
    274560616: {'photo': 'x_024, x_012', 'floors': [3.6, 3.4], 'base': 44.3, 'socle': .5, 'wall': 'plaster_worn__c99a88',
                'trim': None, 'roof': 'roof_tin__6c7479', 'pitch': 30, 'step': 3.4, 'window': [1.05, 1.7], 'chimneys': 0,
                'by': ALL},
    800120265: {'photo': 'w_208', 'floors': [3.7, 3.6], 'base': 51.6, 'socle': .3, 'wall': 'brick_old__b98d70', 'trim': None,
                'roof': 'roof_metal_tile__8d6350', 'pitch': 30, 'step': 3.9, 'window': [1.05, 1.7], 'chimneys': 0,
                'by': {'w': BARE, 'n': YARD, 'e': YARD, 's': {**YARD, 'blind': True}}},
    274540420: {'photo': 'w_199', 'floors': [2.9, 3.3], 'base': 48.0, 'socle': .4, 'wall': 'plaster_worn__dcbf90', 'trim': None,
                'roof': 'roof_metal_tile__4d423f', 'pitch': 32, 'step': 4.0, 'window': [1.0, 1.4], 'chimneys': 0,
                'by': {'n': BARE, 'e': BARE, 's': YARD, 'w': YARD}},
    274540423: {'photo': 'w_178, w_211, w_272', 'floors': [3.9], 'base': 48.4, 'socle': .5, 'wall': 'plaster_worn__cdb29d',
                'trim': None,
                'roof': 'roof_slate__706e6b', 'pitch': 27, 'step': 3.4, 'window': [1.0, 1.7], 'chimneys': 0, 'by': ALL},
    218450230: {'photo': 'w_105, w_194', 'floors': [3.05, 3.15], 'base': 52.6, 'socle': .5, 'wall': 'plaster_worn__bca488',
                'trim': None,
                'roof': 'roof_slate__7f7e79', 'pitch': 25, 'step': 3.7, 'window': [1.15, 1.45], 'chimneys': 0,
                'socleMat': 'plaster_worn__77766f', 'by': {'n': BARE, 'e': YARD, 's': YARD, 'w': YARD}},
    218450223: {'photo': 's_124, w_106, w_195, x_054', 'floors': [4.0], 'base': 51.6, 'socle': .5, 'wall': 'stone_rubble__a09b95',
                'trim': None, 'roof': 'roof_slate__6c6a66', 'pitch': 24, 'step': 3.4, 'window': [.95, 1.8], 'chimneys': 0,
                'by': ALL},
    218450228: {'photo': 's_124, x_054', 'floors': [3.5, 3.55], 'base': 52.4, 'socle': .55, 'wall': 'plaster_worn__aaa39f',
                'trim': None,
                'roof': 'roof_slate__71706e', 'pitch': 22, 'overhang': .4, 'step': 3.7, 'window': [1.2, 1.55], 'chimneys': 0,
                'by': {'w': BARE, 'n': BARE, 'e': YARD, 's': YARD}},
    274562420: {'photo': 's_109', 'floors': [4.9], 'base': 50.8, 'socle': .5, 'wall': 'plaster_worn__e0c0a6', 'trim': None,
                'roof': 'roof_metal_tile__755548', 'pitch': 32, 'step': 3.6, 'window': [1.1, 1.6], 'chimneys': 0,
                'socleMat': 'stone_rubble__b0a791', 'by': {'e': BARE, 's': BARE, 'n': YARD, 'w': YARD}},
}
ROWS = [
    ('zarvanska-1', 'Зарванська, 1', [274538695]),
    ('zarvanska-4', 'Зарванська, 4', [274560616]),
    ('zarvanska-7-1', 'Зарванська, 7/1', [800120265]),
    ('tatarska-8', 'Татарська, 8', [274540420]),
    ('tatarska-11', 'Татарська, 11', [274540423]),
    ('tatarska-12', 'Татарська, 12', [218450230]),
    ('tatarska-15', 'Татарська, 15, міська лазня', [218450223]),
    ('tatarska-17', 'Татарська, 17', [218450228]),
    ('starobulvarna-8', 'Старобульварна, 8', [274562420]),
]
