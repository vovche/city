"""Zarvanska above Troitska Square and the House of Trades on the Armenian Market. Yard sides and roof pitches are a guess."""
ORANGE, OCHRE, BLUE = 'plaster_worn__c5714e', 'plaster_worn__cdb083', 'plaster_worn__c3d8de'
SLATE = 'roof_slate__7f7a74'
BARE = {'blind': True, 'plain': True, 'doors': {}}

HOUSES = {
    1332727721: {'photo': 's_087, s_088, s_090', 'floors': [3.25, 4.2], 'base': 54.05, 'socle': .55,
                 'wall': 'plaster_worn__c08a6c',
                 'trim': None, 'roof': SLATE, 'pitch': 20, 'overhang': .62, 'step': 3.1, 'window': [1.1, 1.8], 'chimneys': 1,
                 'by': {'e': BARE, 's': BARE, 'n': {'plain': True}, 'w': {'plain': True}}},
    1332727723: {'photo': 's_086, s_087, s_090', 'floors': [3.45, 3.5], 'base': 53.45, 'socle': .45,
                 'wall': 'plaster_worn__c9b48f',
                 'trim': None, 'roof': SLATE, 'pitch': 19, 'overhang': .5, 'step': 3.2, 'window': [1.05, 1.7], 'chimneys': 2,
                 'by': {'e': BARE, 'n': {'plain': True}, 's': {'plain': True}, 'w': {'plain': True}}},
    1332727722: {'photo': 'w_158, w_147, w_167, w_184', 'floors': [3.85, 3.2], 'base': 52.6, 'socle': .45,
                 'wall': 'plaster_worn__bd6a5c', 'ground': 'plaster_worn__d99a48', 'trim': None, 'roof': SLATE,
                 'kind': 'gable', 'across': True, 'pitch': 21, 'overhang': .4, 'step': 3.4, 'window': [.95, 1.5], 'chimneys': 1,
                 'by': {'e': BARE, 'n': BARE, 's': {'plain': True, 'doors': {}}, 'w': {'plain': True, 'doors': {}}}},
    193661500: {'photo': 's_047', 'floors': [3.7, 3.75, 3.6], 'base': 57.35, 'socle': .75, 'wall': BLUE,
                'socleMat': 'plaster_worn__8d9296',
                'trim': None, 'roof': SLATE, 'pitch': 15, 'overhang': .55, 'step': 2.65, 'window': [1.05, 1.85],
                'chimneys': 2,
                'by': {'n': BARE, 'e': {'plain': True}, 's': {'plain': True}, 'w': {'plain': True}}},
    193652285: {'photo': 's_144, z_014, z_016, z_020', 'floors': [3.2, 2.9], 'socle': 2.45, 'wall': 'plaster_worn__cfae84', 'trim': None,
                'roof': 'roof_tin__4a4a49', 'kind': 'gable', 'across': True, 'pitch': 22, 'overhang': .75, 'step': 3.4,
                'window': [.95, 1.35], 'chimneys': 0,
                'by': {'n': BARE, 'w': BARE, 'e': {'plain': True, 'doors': {}}, 's': {'plain': True, 'doors': {}}}},
}
ROWS = [
    ('zarvanska-16', 'Зарванська, 16, 14 і 14-А', [1332727721, 1332727723, 1332727722]),
    ('virmenskyi-rynok-8', 'Вірменський Ринок, 8', [193661500]),
    ('polskyi-rynok-3', 'Польський Ринок, 3', [193652285]),
]
