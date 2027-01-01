"""Tatarska Street below the cathedral, Hospitalna behind the Armenian Market, and the Franciscan corner of Kuznechna."""
from rows_upper import BARE

YARD = {'plain': True, 'doors': {}}

HOUSES = {
    274540427: {'photo': 'w_108, w_199', 'floors': [4.9], 'base': 45.2, 'socle': .5, 'wall': 'plaster_worn__bcc6dc', 'trim': None,
                'roof': 'roof_slate__696661', 'pitch': 27, 'overhang': .5, 'step': 3.6, 'window': [1.05, 2.0], 'chimneys': 0,
                'by': {'e': BARE, 's': BARE, 'n': BARE, 'w': YARD}},
    274540414: {'photo': 'w_105, w_194', 'floors': [6.3], 'base': 50.45, 'socle': .5, 'wall': 'plaster_worn__aa9d8b',
                'trim': None, 'roof': 'roof_tin__54463f', 'pitch': 15, 'overhang': .45, 'step': 3.6,
                'window': [1.1, 1.85], 'chimneys': 0,
                'by': {'e': BARE, 'n': BARE, 's': YARD, 'w': YARD}},
    274540417: {'photo': 'w_106, w_195', 'floors': [4.0, 4.3], 'base': 50.0, 'socle': .5, 'wall': 'plaster_worn__c26a55',
                'trim': None, 'roof': 'roof_metal_tile__332f2e', 'pitch': 41, 'step': 3.4, 'window': [1.0, 1.85], 'chimneys': 0,
                'by': {'w': BARE, 'n': BARE, 'e': YARD, 's': YARD}},
    274560615: {'photo': 'w_112, b_001, w_202', 'floors': [5.6], 'base': 52.1, 'socle': .5, 'wall': 'stone_rubble__97948a',
                'trim': None, 'roof': 'roof_clay_tile__8a5340', 'pitch': 27, 'step': 4.5, 'window': [1.1, 1.9], 'chimneys': 0,
                'socleMat': 'stone_rubble__97948a', 'by': {'n': BARE, 'w': BARE, 's': YARD, 'e': YARD}},
    234868828: {'photo': 'w_202, right edge', 'floors': [3.6, 4.0], 'base': 48.5, 'socle': .5, 'wall': 'brick_old__c98563',
                'trim': None, 'roof': 'roof_seam__4a3530', 'profile': [(0, 0), (1.25, 2.7), (7, 3.9)], 'overhang': .3,
                'step': 3.6, 'window': [1.15, 1.9], 'chimneys': 1, 'by': {'e': BARE, 'n': YARD, 's': YARD, 'w': YARD}},
    193652306: {'photo': 'w_227, w_229, b_067, b_112, b_116, s_043, s_132', 'floors': [3.9, 4.0, 4.0],
                'base': 56.65, 'socle': .4, 'wall': 'plaster_worn__d3d3bd', 'trim': None,
                'roof': 'roof_tin__7a463c', 'pitch': 17, 'step': 3.7,
                'window': [1.5, 1.9], 'chimneys': 0, 'by': {'n': BARE, 's': YARD, 'e': YARD, 'w': BARE}},
    193661527: {'photo': 'w_089, w_090, w_122', 'floors': [3.4, 3.55], 'base': 47.55, 'socle': .4, 'wall': 'plaster_worn__cf8c80',
                'trim': None, 'roof': 'roof_slate__686763', 'pitch': 20, 'overhang': .45, 'step': 3.2, 'window': [1.1, 1.8],
                'chimneys': 3, 'by': {'s': BARE, 'w': BARE, 'e': YARD, 'n': YARD}},
    274565379: {'photo': 'w_182', 'floors': [3.35, 3.5], 'base': 45.15, 'socle': .3, 'wall': 'plaster_worn__d3d6dd', 'trim': None,
                'roof': 'roof_slate__63696c', 'kind': 'gable', 'pitch': 24, 'overhang': .5, 'step': 3.4, 'window': [1.0, 1.4],
                'chimneys': 0, 'by': {'n': BARE, 'e': BARE, 's': YARD, 'w': YARD}},
}
ROWS = [
    ('tatarska-6', 'Татарська, 6', [274540427]),
    ('tatarska-10', 'Татарська, 10', [274540414]),
    ('tatarska-13', 'Татарська, 13', [274540417]),
    ('frantsyskanska-4', 'Францисканська, 4', [274560615]),
    ('kuznechna-6', 'Кузнечна, 6', [234868828]),
    ('virmenskyi-rynok-6', 'Вірменський Ринок, 6', [193652306]),
    ('hospitalna-3', 'Госпітальна, 3', [193661527]),
    ('hospitalna-4', 'Госпітальна, 4', [274565379]),
]
