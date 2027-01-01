"""Houses behind the streets that photographs show only from afar: over the canyon by the bridge, a shed off Tatarska.

The modules draw them whole (bastion_kit.fresh); the rules here give the generator something to stand on.
"""
from rows_upper import BARE

SHELL = {'trim': None, 'pitch': 20, 'step': 3.0, 'window': [1.0, 1.2], 'chimneys': 0, 'cornice': 0,
         'by': {side: BARE for side in 'nesw'}}

HOUSES = {
    274562443: {'photo': 't_004, x_012', 'floors': [3.05, 3.05], 'base': 39.5, 'wall': 'plaster_worn__e6e0d5',
                'roof': 'roof_metal_tile__983d30', **SHELL},
    800120175: {'photo': 't_004', 'floors': [4.0], 'base': 46.6, 'wall': 'brick_old__b98a68',
                'roof': 'roof_clay_tile__a5694c', **SHELL},
    800121975: {'photo': 't_004', 'floors': [4.0], 'base': 46.0, 'wall': 'brick_old__b98a68',
                'roof': 'roof_clay_tile__a5694c', **SHELL},
    274565491: {'photo': 'Commons, view from the lookout terrace (2014); t_004', 'floors': [3.9, 3.1], 'base': 46.5,
                'wall': 'plaster_worn__cf7f4c', 'roof': 'roof_metal_tile__7c2f30', **SHELL},
    800121837: {'photo': 'Commons, view from the lookout terrace (2014)', 'floors': [2.7], 'base': 45.4,
                'wall': 'plaster_worn__9a9a95', 'roof': 'roof_metal_tile__7c2f30', **SHELL},
    800123483: {'photo': 's_124, cbell_004', 'floors': [1.5], 'base': 53.1, 'wall': 'plaster_worn__c6c1ba',
                'roof': 'roof_slate__65635a', **SHELL},
}
ROWS = [
    ('dovha-white', 'Довга, білий будинок біля Новопланівського мосту', [274562443]),
    ('dovha-brick', 'Довга, цегляний будинок над каньйоном', [800120175]),
    ('dovha-terrace', 'Довга, цегляна недобудова з терасою над каньйоном', [800121975]),
    ('dovha-villa', 'Особняк із червоним дахом над каньйоном', [274565491]),
    ('dovha-villa-shed', 'Сірий сарай під черепицею біля особняка', [800121837]),
    ('tatarska-shed', 'Татарська, довгий сарай за будинком 17', [800123483]),
]
