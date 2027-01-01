"""The plain houses along the way from the Castle Bridge to the Polish Market, one entry each.

`by`: walls by the side they look at (n, e, s, w); the rest are the rules of old_houses.py.
`photo`: what the look rests on; 'guess' where no free photograph shows the house.
"""
import rows_boulevard
import rows_corner
import rows_east
import rows_market_back
import rows_piatnytska
import rows_side
import rows_square
import rows_tatarska
import rows_troitska
import rows_upper
import rows_zarvanska

WHITE, BRICK_RED, RUBBLE = 'plaster_worn__e9e5da', 'brick_old__bd8560', 'stone_rubble__a59c88'
RED_TILE, BROWN_TILE, ZINC, DARK_ROOF = 'roof_metal_tile__8f3a2c', 'roof_clay_tile__6a4030', 'roof_tin__878b8c', 'roof_tin__4a4e52'
BLACK_WOOD = 'wood_planks__3e2c22'
MANSARD = {'kind': 'mansard'}

CLEAR = {**rows_upper.BARE, 'belt': False, 'cornice': 0}            # a front that a module of its own draws in full

HOUSES = {
    # --- the north side of the square, from the west ---
    82674988: {'photo': 'b_145, b_078; b_135 for the west side', 'floors': [3.8, 3.8], 'wall': 'plaster_worn__d58674', 'trim': WHITE,
               'roof': 'roof_slate__a3a49b', 'pitch': 24, 'step': 3.1, 'window': [1.35, 1.8], 'belt': True, 'cornice': .46, 'chimneys': 0,
               'by': {'s': rows_upper.BARE, 'w': {'doors': {4: 'door', 12: 'gate'}}}},
    274366873: {'photo': 'b_137, b_145, b_101', 'floors': [3.6, 3.4], 'wall': 'plaster_worn__e4c670', 'ground': 'plaster_worn__d2825a',
                'trim': WHITE, 'roof': RED_TILE, **MANSARD, 'overhang': 0, 'step': 2.6, 'window': [1.1, 1.55], 'belt': True,
                'cornice': .4, 'chimneys': 0, 'by': {'s': rows_upper.BARE}},
    800120106: {'photo': 'b_101, b_136, b_091', 'floors': [3.5, 3.3], 'wall': 'plaster_worn__d3d4d4', 'ground': 'plaster_worn__d6d7d7',
                'trim': WHITE, 'roof': RED_TILE, 'pitch': 32, 'step': 3.0, 'window': [1.0, 1.5], 'belt': True, 'cornice': .4,
                'chimneys': 1, 'by': {'s': rows_upper.BARE}},
    274366868: {'photo': 'b_072, b_091, b_074', 'floors': [3.5, 3.2], 'base': 58.5, 'wall': 'plaster_worn__e4e4e1', 'trim': WHITE,
                'ground': 'plaster_worn__474c52', 'roof': 'roof_clay_tile__7d4030', 'pitch': 40, 'step': 3.0, 'window': [1.0, 1.5],
                'belt': True, 'cornice': .4, 'chimneys': 1, 'by': {'s': rows_upper.BARE}},
    274366871: {'photo': 'b_072, b_079, b_138', 'floors': [3.4, 4.3], 'base': 58.5, 'wall': 'plaster_worn__d98873',
                'ground': RUBBLE, 'trim': WHITE, 'roof': DARK_ROOF, 'kind': 'gable', 'pitch': 48, 'overhang': 0, 'step': 3.0, 'window': [1.1, 1.75],
                'belt': True, 'cornice': .35, 'chimneys': 1, 'by': {'s': rows_upper.BARE}},
    274366876: {'photo': 'b_072, b_074, b_138', 'floors': [3.4, 3.9, 3.25], 'base': 58.5, 'wall': 'plaster_worn__85888a', 'ground': RUBBLE,
                'trim': WHITE, 'roof': DARK_ROOF, 'pitch': 24, 'step': 2.8, 'window': [1.05, 1.7], 'belt': True, 'cornice': .45,
                'chimneys': 0, 'by': {'s': rows_upper.BARE}},
    274366875: {'photo': 'b_085, b_120', 'floors': [3.75, 4.0, 3.15], 'wall': 'plaster_worn__eed58d', 'ground': 'plaster_worn__e2b64f',
                'trim': 'plaster_worn__f0e6c4', 'roof': RED_TILE, 'pitch': 42, 'overhang': .64, 'step': 2.7, 'window': [1.05, 1.75], 'arch': .5,
                'storeys': {'2': {'arch': 0, 'window': [1.0, 1.4]}}, 'belt': True, 'cornice': .45, 'chimneys': 0,
                'by': {'s': rows_upper.BARE, 'e': rows_upper.BARE}},
    # --- Starobulvarna Street ---
    82591708: {'photo': 'Polskyi Rynok 14 and 16 (2016, 2017, 2021)', 'floors': [3.75, 4.6, 4.3], 'base': 59.0, 'wall': 'plaster_worn__e0c99d',
               'ground': 'plaster_worn__dbb87f', 'trim': WHITE, 'roof': 'roof_tin__5c6266', 'pitch': 17, 'step': 3.25,
               'window': [1.2, 1.9], 'belt': True, 'cornice': .7, 'chimneys': 3, 'chimney': WHITE,
               'by': {'e': {**rows_upper.BARE, 'belt': False, 'cornice': 0}, 's': {**rows_upper.BARE, 'belt': False, 'cornice': 0}}},
    234868829: {'photo': 'Polskyi Rynok 14, 16-A (2016, 2017)', 'floors': [4.2, 4.2], 'base': 59.0, 'socle': .2, 'wall': 'plaster_worn__c9bfa6',
                'ground': 'plaster_worn__d2c5a0', 'trim': WHITE, 'roof': 'roof_metal_tile__7f2a2b', 'profile': [(0, 0), (.95, 2.0), (4, 2.9)],
                'overhang': .08, 'step': 3.4, 'window': [1.1, 1.8], 'belt': True, 'cornice': .5, 'chimneys': 0,
                'by': {'e': {**rows_upper.BARE, 'belt': False, 'cornice': 0},
                       'n': {**rows_upper.BARE, 'belt': False, 'cornice': 0}}},
    82674987: {'photo': 'the former seminary, Polskyi Rynok 18 (2016, 2017)', 'floors': [3.0, 4.1, 4.1], 'wall': 'plaster_worn__e6e2d6',
               'trim': WHITE, 'socleMat': 'plaster_worn__8a4038', 'socle': .85, 'roof': ZINC, 'pitch': 22, 'step': 3.4, 'window': [1.15, 1.8],
               'belt': True, 'cornice': .55, 'chimneys': 5, 'chimney': WHITE,
               'by': {'e': {**rows_upper.BARE, 'belt': False, 'cornice': 0}, 's': {**rows_upper.BARE, 'belt': False, 'cornice': 0}}},
    193652295: {'photo': 'Dominikanska 2 (2016, 2023, 2024): armenian_north.py', 'floors': [3.6, 3.3], 'wall': 'plaster_worn__f0e3bd',
                'ground': 'plaster_worn__e8c08c', 'trim': WHITE, 'roof': 'roof_metal_tile__43372f', 'pitch': 46, 'overhang': .12, 'step': 3.4,
                'window': [1.05, 1.45], 'belt': True, 'cornice': .45, 'chimneys': 2, 'chimney': WHITE,
                'by': {'s': CLEAR, 'e': CLEAR, 'n': {'plain': True, 'doors': {}}, 'w': {'plain': True, 'doors': {}}}},
    802046437: {'photo': 'guess: behind the wall of Dominikanska 2', 'floors': [2.7], 'wall': RUBBLE, 'trim': None, 'roof': 'roof_metal_tile__8a4a32',
                'pitch': 12, 'step': 4.0, 'window': [.9, .9], 'socle': .1, 'cornice': 0, 'chimneys': 0, 'by': {}},
    # --- the Armenian Market round the junction ---
    193652278: {'photo': 'Virmenskyi Rynok 1, unfinished (2016)', 'floors': [3.7, 3.5, 3.4], 'wall': BRICK_RED, 'trim': None, 'roof': 'roof_metal_tile__a8472f',
                'pitch': 34, 'dormers': 4, 'step': 3.5, 'window': [1.35, 1.9], 'cornice': .2, 'chimneys': 2, 'chimney': WHITE, 'by': {}},
    193652308: {'photo': 'Virmenskyi Rynok 3 (2016, 2017): armenian_north.py', 'floors': [3.75, 3.5], 'base': 59.15, 'socle': .45,
                'wall': 'plaster_worn__e4e2dc', 'trim': WHITE, 'socleMat': 'plaster_worn__97989b', 'roof': ZINC, 'pitch': 22, 'step': 2.7,
                'window': [1.1, 1.8], 'belt': True, 'cornice': .5, 'chimneys': 2,
                'by': {'s': CLEAR, 'e': CLEAR, 'w': {'blind': True, 'plain': True, 'wall': 'plaster_worn__cbc3b5'}, 'n': {'plain': True}}},
    193652309: {'photo': 'Virmenskyi Rynok 4, the consistory (2012 to 2024): consistory_front.py', 'floors': [4.0, 5.4], 'base': 56.3, 'socle': .45,
                'wall': 'plaster_worn__dccfa6', 'trim': WHITE, 'roof': ZINC, 'pitch': 18, 'step': 3.1, 'window': [1.1, 1.75], 'belt': True,
                'cornice': .6, 'chimneys': 0, 'by': {'n': CLEAR, 'w': CLEAR, 'e': CLEAR, 's': {'plain': True, 'doors': {}}}},
    193661524: {'photo': 'Hospitalna 1: a low brick house with a dark hipped roof far behind the consistory (2024); the rest is a guess',
                'floors': [3.4, 3.2], 'wall': 'brick_old__a0705a', 'trim': None, 'roof': 'roof_tin__5a4438', 'pitch': 24, 'step': 3.3,
                'window': [1.05, 1.5], 'cornice': .25, 'chimneys': 3, 'by': {'n': {'doors': {1: 'door'}}}},
    193652264: {'photo': 'Virmenskyi Rynok 5, the district court (2012, 2021, 2025, 2026): court_front.py', 'floors': [4.75, 5.35, 4.3],
                'base': 59.9, 'socle': .45, 'wall': 'plaster_worn__e9e3d2', 'trim': WHITE, 'socleMat': 'plaster_worn__b8a27c',
                'roof': 'roof_tin__9ea2a3', 'pitch': 14, 'overhang': -.45, 'step': 3.3, 'window': [1.35, 2.2], 'arch': .65, 'belt': True,
                'cornice': .8, 'chimneys': 4, 'chimney': WHITE,
                'by': {'s': CLEAR, 'w': CLEAR, 'e': {'plain': True, 'doors': {}}, 'n': {'plain': True, 'doors': {}}}},
    # --- Zamkova Street ---
    193661528: {'photo': 'the inn beside the church (Saint Josaphat 2018, 2020)', 'floors': [3.4], 'wall': BLACK_WOOD, 'trim': None, 'roof': RED_TILE,
                'pitch': 17, 'step': 3.2, 'window': [1.6, 1.4], 'socle': .3, 'chimneys': 1, 'overhang': .9, 'by': {'n': {'doors': {4: 'door'}}, 'w': {'doors': {}}}},
    193661504: {'photo': 'Zamkova 1, the monastery behind the church (2016)', 'floors': [3.6, 3.4], 'wall': RUBBLE, 'storeys': {'1': {'wall': 'plaster_worn__cdc4ae'}},
                'trim': None, 'roof': DARK_ROOF, 'pitch': 26, 'step': 3.6, 'window': [1.0, 1.3], 'cornice': .3, 'chimneys': 2, 'by': {}},
    274565502: {'photo': 'red brick beside the bastion (Armenian bastion 2018)', 'floors': [3.6, 3.4], 'wall': 'brick_old__ad7f5f', 'trim': None,
                'roof': 'roof_slate__8b8b86', 'pitch': 24, 'step': 3.4, 'window': [1.05, 1.6], 'arch': .15, 'cornice': .3, 'chimneys': 2, 'by': {}},
    193661505: {'photo': 'the casemate over the canyon (2019)', 'floors': [4.6], 'wall': RUBBLE, 'trim': None, 'roof': 'roof_metal_tile__8f4a38',
                'pitch': 16, 'step': 5.5, 'window': [.9, .8], 'arch': .4, 'cornice': 0, 'chimneys': 1, 'by': {}},
}

# Outlines that are one house in life: its porch is mapped as a building of its own.
JOINED = {193661528: [800123336]}

# Sheds: the house they lean on keeps its windows over them.
LOW = {802046437}

# A model of its own for every short row that is seen together: (id, name, houses).
ROWS = [
    ('rynok-north-west', 'Польський Ринок, північний бік', [82674988, 274366873, 800120106]),
    ('rynok-north-middle', 'Польський Ринок, північний бік, будинок зі щипцем', [274366868, 274366871, 274366876]),
    ('rynok-north-east', 'Польський Ринок, північний бік, ріг Зарванської', [274366875]),
    ('starobulvarna-14', 'Польський Ринок, 14 і 16', [82591708]),
    ('starobulvarna-16a', 'Польський Ринок, 16-А', [234868829]),
    ('seminary', 'Колишня католицька семінарія', [82674987]),
    ('dominikanska-2', 'Домініканська, 2', [193652295, 802046437]),
    ('virmenskyi-1-3', 'Вірменський Ринок, 1 і 3', [193652278, 193652308]),
    ('consistory', 'Духовна консисторія', [193652309, 193661524]),
    ('district-court', 'Окружний суд', [193652264]),
    ('zamkova-inn', 'Корчма й монастир біля Тринітарського костелу', [193661528, 193661504]),
    ('casemate', 'Каземат і цегляний будинок біля бастіону', [193661505, 274565502]),
]

HOUSES.update(rows_troitska.HOUSES)
HOUSES.update(rows_upper.HOUSES)
HOUSES.update(rows_east.HOUSES)
HOUSES.update(rows_piatnytska.HOUSES)
HOUSES.update(rows_tatarska.HOUSES)
HOUSES.update(rows_side.HOUSES)
HOUSES.update(rows_zarvanska.HOUSES)
HOUSES.update(rows_square.HOUSES)
HOUSES.update(rows_market_back.HOUSES)
HOUSES.update(rows_boulevard.HOUSES)
HOUSES.update(rows_corner.HOUSES)
JOINED.update(rows_troitska.JOINED)
LOW |= rows_troitska.LOW | {rows_east.RUIN}
ROWS += rows_troitska.ROWS + rows_upper.ROWS + rows_east.ROWS + rows_piatnytska.ROWS + rows_tatarska.ROWS
ROWS += rows_zarvanska.ROWS
ROWS += rows_side.ROWS
ROWS += rows_square.ROWS
ROWS += rows_market_back.ROWS
ROWS += rows_boulevard.ROWS
ROWS += rows_corner.ROWS
