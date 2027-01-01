"""Buildings without a number round the market by the town hall and along Zamkova Street down to the Castle Bridge.

None is a plain house: the modules draw them whole (bastion_kit.fresh) and the rules here only give the generator
something to stand on. `y_`: the sixth set of photographs.
"""
from rows_upper import BARE

ALL = {side: BARE for side in 'nesw'}
SHELL = {'trim': None, 'pitch': 20, 'step': 3.0, 'window': [1.0, 1.2], 'chimneys': 0, 'cornice': 0, 'by': ALL}
STONE = {**SHELL, 'wall': 'stone_rubble__968f80', 'roof': 'roof_clay_tile__9a6248'}

HOUSES = {
    800123511: {'photo': 'y_001, y_006, y_005, y_002, y_003, y_008, y_009, y_000', 'floors': [3.5], **STONE},
    800122658: {'photo': 'y_006, y_001, y_002', 'floors': [2.5], **STONE},
    800122642: {'photo': 'y_001, y_006, y_002', 'floors': [2.5], **STONE},
    800122632: {'photo': 'y_001, y_002', 'floors': [2.5], **STONE},
    800121848: {'photo': 'y_006, y_001, y_003', 'floors': [2.5], **STONE},
    170317498: {'photo': 'z9_009, z9_010', 'floors': [2.4], **STONE},
    800122143: {'photo': 'y_011, y_004, y_001, y_006', 'floors': [3.0], **STONE},
    800123531: {'photo': 'y_010, y_011, y_007', 'floors': [2.8], **STONE},
    585399101: {'photo': 'jos_011, x_041', 'floors': [2.4], **STONE},
    800122587: {'photo': 'domm_075', 'floors': [2.4], **STONE},
}
ROWS = [
    ('zamkova-1a', 'Замкова, 1-А, каземат-лабораторія', [800123511]),
    ('zamkova-pavilion', 'Замкова, павільйон над казематом', [800122658]),
    ('zamkova-terrace-west', 'Замкова, тераса біля каземату, західна', [800122642]),
    ('zamkova-terrace-edge', 'Замкова, тераса біля мосту', [800122632]),
    ('zamkova-terrace-south', 'Замкова, тераса біля каземату, південна', [800121848]),
    ('zamkova-terrace-tiled', 'Замкова, черепична тераса під бастіоном', [170317498]),
    ('zamkova-bastion', 'Замкова, тераса під кам’яним бастіоном', [800122143]),
    ('bastion-pavilion', 'Скляний павільйон біля Вірменського бастіону', [800123531]),
    ('zamkova-toll-booth', 'Замкова, будка платного в’їзду', [585399101]),
    ('starobulvarna-stand', 'Старобульварна, дерев’яна ятка під черепицею', [800122587]),
]
