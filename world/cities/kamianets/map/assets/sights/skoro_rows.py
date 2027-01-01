"""The houses of Pavla Skoropadskoho Street (once Suvorova) that no free photograph shows, one entry each.

guess: every look in this table. Outlines, house numbers and storeys, where they are tagged, are those of OpenStreetMap
(© OpenStreetMap contributors, ODbL). The manner follows the neighbours that photographs do show: number 69 (pale beige plaster,
white surrounds, wine-red sheet roof), the college, school 22; the rest are the usual private houses of a Podillian town.

`door`: 'front' on the street, 'side' in the yard; `door_bay`: which bay takes it; `add`: see
skoro_houses.EXTRAS.
"""
WHITE, CREAM = 'plaster_worn__e9e5da', 'plaster_worn__ece2c8'
WINE, TILE, OCHRE_TILE = 'roof_metal_tile__6b2b2d', 'roof_metal_tile__8d4031', 'roof_clay_tile__8a4a35'
SLATE, OLD_SLATE, ZINC, GREY, GREEN = ('roof_slate__8f8f89', 'roof_slate__7d7e78', 'roof_seam__85898a', 'roof_seam__6d7274',
                                       'roof_metal_tile__3f5a48')
BEIGE, SAND, PEACH, OCHRE = 'plaster_worn__e0cda4', 'plaster_worn__d9c49b', 'plaster_worn__e3bf9c', 'plaster_worn__d6b77f'
PALE, MINT, ROSE, BLUE, ASH = ('plaster_worn__e4dcc8', 'plaster_worn__b9c8b4', 'plaster_worn__d3aa9c', 'plaster_worn__b4c2cc',
                               'plaster_worn__c9c6bd')
SILICATE, RED_BRICK, SPLASH = 'brick_silicate__cfcabd', 'brick_red__99583f', 'plaster_worn__a8a297'
CONCRETE, DARK = 'stone_plinth__9c988e', 'plaster_worn__77706a'

VILLA = {'floors': [3.7], 'wall': BEIGE, 'trim': WHITE, 'roof': WINE, 'step': 2.6, 'window': [1.05, 1.8], 'cornice': .42,
         'pitch': 28, 'socle': .6, 'chimneys': 2, 'pipes': True, 'door': 'front', 'add': ('porch', 'gas', 'ledges')}
COTTAGE = {'floors': [3.0], 'wall': PALE, 'trim': WHITE, 'roof': SLATE, 'step': 2.9, 'window': [1.25, 1.4], 'cornice': .18,
           'pitch': 34, 'kind': 'gable', 'overhang': .5, 'socle': .55, 'socleMat': CONCRETE, 'chimneys': 1, 'door': 'side',
           'add': ('porch', 'gas', 'attic')}
HIPPED = {**COTTAGE, 'kind': 'hip', 'pitch': 30, 'add': ('porch', 'gas')}
TWO = {'floors': [3.1, 3.0], 'wall': SAND, 'trim': WHITE, 'roof': TILE, 'step': 3.1, 'window': [1.4, 1.5], 'cornice': .25,
       'pitch': 30, 'socle': .6, 'socleMat': CONCRETE, 'chimneys': 2, 'pipes': True, 'belt': True, 'door': 'side',
       'add': ('porch', 'gas')}
PUBLIC = {'floors': [3.6, 3.4], 'wall': PALE, 'trim': None, 'roof': ZINC, 'step': 3.3, 'window': [1.9, 1.9], 'cornice': .3,
          'pitch': 14, 'socle': .7, 'socleMat': CONCRETE, 'chimneys': 0, 'pipes': True, 'belt': True, 'door': 'front',
          'add': ('porch',)}
SHED = {'floors': [2.4], 'wall': SILICATE, 'trim': None, 'roof': OLD_SLATE, 'step': 3.4, 'window': [.8, .7], 'cornice': 0,
        'pitch': 22, 'kind': 'gable', 'overhang': .3, 'socle': .15, 'socleMat': CONCRETE, 'chimneys': 0,
        'door': 'side', 'add': ()}
GARAGE = {**SHED, 'floors': [2.7], 'wall': RED_BRICK, 'pitch': 14, 'roof': GREY, 'door': 'front', 'door_kind': 'gate'}

HOUSES = {
    # --- opposite the college: its hostel and workshops, by the size of the block ---
    348386605: {**PUBLIC, 'floors': [3.7, 3.4, 3.4], 'wall': BEIGE, 'trim': WHITE, 'window': [1.5, 1.95], 'roof': GREY,
                'pitch': 16, 'chimneys': 4, 'step': 3.2},
    348386403: {**TWO, 'wall': SILICATE, 'trim': None, 'roof': SLATE, 'pitch': 26, 'door': 'front', 'step': 2.9,
                'window': [1.5, 1.45], 'chimneys': 3, 'belt': False, 'balconies': (0, 6), 'kind': 'gable'},
    348386402: {**VILLA, 'floors': [3.4], 'wall': OCHRE, 'roof': SLATE, 'chimneys': 3, 'window': [1.1, 1.65]},
    1217761092: {**PUBLIC, 'wall': PEACH, 'trim': WHITE, 'roof': TILE, 'pitch': 24, 'window': [1.6, 1.7], 'chimneys': 1},
    # --- the east side below school 13 ---
    800121428: {**SHED, 'floors': [2.7], 'wall': 'metal_painted__d9dad4', 'roof': GREY, 'pitch': 8, 'door': 'front',
                'window': [1.5, 1.2], 'step': 2.4},
    800118402: {**TWO, 'wall': PEACH, 'roof': WINE, 'door': 'front', 'chimneys': 2, 'dormers': 2, 'heads': True},
    800118334: {**TWO, 'floors': [3.3, 3.1], 'wall': CREAM, 'ground': RED_BRICK, 'roof': GREY, 'pitch': 24, 'door': 'front',
                'window': [1.2, 1.65], 'step': 2.7, 'chimneys': 1},
    274781163: {**VILLA, 'floors': [3.3], 'wall': DARK, 'trim': None, 'roof': GREY, 'pitch': 18, 'chimneys': 1, 'step': 3.0,
                'window': [2.0, 1.9], 'socle': .3, 'cornice': .14, 'add': ('terrace',)},
    800120146: {**VILLA, 'wall': SAND, 'ground': None, 'roof': SLATE, 'chimneys': 3, 'arch': .28},
    800121866: SHED,
    285152299: {**HIPPED, 'wall': MINT, 'roof': GREEN, 'pitch': 36, 'dormers': 1},
    800120033: {**HIPPED, 'wall': PEACH, 'roof': OLD_SLATE},
    350428005: {**TWO, 'floors': [3.3, 3.1], 'wall': CREAM, 'roof': OCHRE_TILE, 'door': 'front', 'dormers': 3, 'chimneys': 3,
                'pitch': 34, 'socle': .8, 'socleMat': 'stone_rubble__9d9382', 'ironBalcony': True},
    # --- the island between the two streets, all but the shop itself ---
    350428031: {**COTTAGE, 'floors': [3.2], 'wall': 'plaster_worn__9b958a', 'trim': None, 'roof': WINE, 'pitch': 36, 'kind': 'hip'},
    350428224: {**HIPPED, 'floors': [3.2], 'wall': BEIGE, 'roof': WINE, 'pitch': 30, 'chimneys': 2, 'add': ('porch', 'gas')},
    800122002: {**COTTAGE, 'floors': [2.8], 'wall': ASH, 'roof': SLATE, 'add': ('attic',)},
    800827382: SHED,
    # the two bare grey houses up the street from the shop, small on its photograph (see skoro_kalyna.py)
    350428226: {**TWO, 'floors': [2.8, 2.6], 'wall': 'plaster_worn__a39d92', 'trim': None, 'belt': False, 'roof': GREY, 'pitch': 9,
                'kind': 'gable', 'window': [1.3, 1.3], 'step': 3.4, 'chimneys': 1, 'pipes': False, 'overhang': .5, 'add': ('porch',)},
    # --- the west side below special school 20 ---
    800123912: {**PUBLIC, 'wall': SILICATE, 'ground': PALE, 'roof': GREY, 'pitch': 9, 'window': [2.1, 1.8], 'step': 3.4},
    800118934: {**HIPPED, 'floors': [2.8], 'wall': BLUE, 'pitch': 36, 'add': ('gas',)},
    800120077: {**VILLA, 'wall': ROSE, 'roof': ZINC, 'heads': True},
    800118616: {**GARAGE, 'wall': SILICATE},
    800119807: {**HIPPED, 'wall': CREAM, 'roof': TILE, 'pitch': 38, 'dormers': 1, 'add': ('porch', 'gas')},
    800118520: SHED,
    800121296: {**GARAGE, 'floors': [2.6]},
    800120108: {**TWO, 'wall': SILICATE, 'trim': None, 'roof': SLATE, 'belt': False, 'balconies': (1,)},
    800122613: {**COTTAGE, 'floors': [2.8], 'wall': PALE, 'roof': OLD_SLATE},
    800120144: {**VILLA, 'wall': BEIGE, 'roof': TILE, 'arch': .2, 'chimneys': 3, 'door_bay': 1},
    800120371: {**PUBLIC, 'floors': [3.6, 3.5], 'wall': CREAM, 'trim': WHITE, 'roof': WINE, 'pitch': 20, 'window': [1.7, 1.95],
                'chimneys': 2},
    # --- down the east side ---
    800119958: {**HIPPED, 'wall': SAND, 'roof': GREEN, 'pitch': 32},
    800118900: {**COTTAGE, 'floors': [2.6], 'wall': SILICATE, 'trim': None, 'add': ()},
    800119920: {**COTTAGE, 'floors': [3.1], 'wall': RED_BRICK, 'trim': None, 'roof': GREY, 'pitch': 40, 'across': False},
    800119786: {**HIPPED, 'wall': BLUE, 'roof': SLATE},
    800120271: {**TWO, 'floors': [3.4, 3.2], 'wall': BEIGE, 'roof': WINE, 'door': 'front', 'chimneys': 3, 'heads': True,
                'window': [1.2, 1.7], 'step': 2.8},
    513932029: {**VILLA, 'wall': SAND, 'roof': WINE, 'chimneys': 4, 'arch': .3, 'door': 'front'},
    800122890: {**COTTAGE, 'floors': [2.7], 'wall': SPLASH, 'kind': 'hip', 'roof': OLD_SLATE, 'add': ()},
    513932030: {**VILLA, 'floors': [3.6], 'wall': OCHRE, 'roof': ZINC, 'chimneys': 2},
    513932041: {**COTTAGE, 'wall': CREAM, 'roof': TILE, 'pitch': 38, 'kind': 'gable'},
    513932042: {**HIPPED, 'wall': ROSE, 'roof': SLATE, 'floors': [3.2], 'chimneys': 2},
    513932043: {**COTTAGE, 'wall': MINT, 'roof': SLATE, 'pitch': 38},
    513932044: {**TWO, 'wall': PEACH, 'roof': GREY, 'kind': 'gable', 'pitch': 36, 'chimneys': 2,
                'add': ('porch', 'gas', 'attic')},
    800119805: {**HIPPED, 'wall': PALE, 'roof': WINE, 'pitch': 36, 'door_wall': 5},
    800119564: {**COTTAGE, 'wall': OCHRE, 'roof': OLD_SLATE, 'pitch': 40},
    513932055: {**VILLA, 'wall': BEIGE, 'roof': SLATE, 'chimneys': 3, 'door': 'side'},
    800123014: SHED,
    # --- down the west side to the church ---
    274781624: {**VILLA, 'wall': PALE, 'roof': WINE, 'chimneys': 2},
    800121945: SHED,
    800121707: {**GARAGE, 'wall': SILICATE},
    800121505: {**SHED, 'pitch': 16},
    800119565: {**COTTAGE, 'wall': SAND, 'roof': TILE, 'pitch': 38, 'floors': [3.1]},
    800120052: {**TWO, 'wall': RED_BRICK, 'trim': None, 'belt': False, 'roof': GREY, 'kind': 'gable', 'add': ('porch', 'attic')},
    800120237: {**VILLA, 'wall': CREAM, 'roof': SLATE, 'chimneys': 3},
    800123239: {**COTTAGE, 'floors': [2.8], 'kind': 'hip', 'wall': ASH, 'add': ()},
    800118421: SHED,
    513932028: {**VILLA, 'wall': ROSE, 'roof': WINE, 'chimneys': 4, 'arch': .3},
    800121598: {**GARAGE, 'roof': OLD_SLATE},
    800120309: {**TWO, 'floors': [3.5, 3.2], 'wall': BEIGE, 'roof': WINE, 'window': [1.15, 1.7], 'step': 2.7, 'door': 'front',
                'chimneys': 3, 'heads': True},
    800118376: {**COTTAGE, 'floors': [2.7], 'wall': SILICATE, 'trim': None, 'add': ()},
    800120607: SHED,
    274362957: {**PUBLIC, 'floors': [3.8, 3.7], 'wall': OCHRE, 'trim': WHITE, 'roof': ZINC, 'pitch': 22, 'window': [1.25, 2.0],
                'step': 2.9, 'chimneys': 5, 'heads': True, 'cornice': .5, 'pilasters': (-.44, .44)},
}

GROUPS = {
    'skoro-hostel': ('The block opposite the college', (348386605,)),
    'skoro-upper': ('Houses below the college', (348386402, 348386403, 1217761092)),
    'skoro-18': ('Skoropadskoho 18', (274781624,)),
    'skoro-school-side': ('Houses below school 13', (800118334, 800118402, 274781163, 800121428)),
    'skoro-25': ('Skoropadskoho 25 to 29', (285152299, 800120146, 800121866, 800120033, 350428005)),
    'skoro-public': ('The large block below special school 20', (800123912,)),
    'skoro-island': ('Houses round the shop', (350428224, 350428031, 350428226, 800122002, 800827382)),
    'skoro-west': ('Houses opposite the shop', (800119807, 800118934, 800120077, 800118616, 800118520, 800121296)),
    'skoro-42': ('Skoropadskoho 42 and its neighbours', (800122613, 800120108, 800120144)),
    'skoro-44': ('Skoropadskoho 44', (800120371,)),
    'skoro-middle': ('Houses opposite number 44', (800119920, 800119958, 800118900, 800119786)),
    'skoro-corner': ('Houses at the crossing', (800119565, 800121945, 800121707, 800121505, 800120052)),
    'skoro-46': ('Skoropadskoho 46 and the house opposite', (800120237, 800120271, 800123239, 800118421)),
    'skoro-45': ('Skoropadskoho 45 to 49', (513932029, 800122890, 513932030, 513932028, 800121598)),
    'skoro-lower': ('Houses before number 52', (513932041, 800120309, 800118376, 800120607, 513932042, 513932043, 513932044)),
    'skoro-52': ('Skoropadskoho 52, a faculty of the university', (274362957,)),
    'skoro-63': ('Skoropadskoho 63 and its neighbours', (800119564, 800119805, 513932055, 800123014)),
}
