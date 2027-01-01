"""Piatnytska Street from the Dominican church to the Armenian Market, and the houses at both ends of it."""
from piatnytska_east import BRICK, MINT, PEEL, SLATE, TIN
from piatnytska_ends import CLAY, DUN, GRASS, MUSTARD, OLD_RED, PISTACHIO, RED_TILE, STEEL, SUN
from piatnytska_kit import TILE
from piatnytska_west import GREEN, OLIVE, ORANGE, ROSE
from rows_upper import BARE

YARD = {'plain': True, 'doors': {}}

HOUSES = {
    193652296: {'photo': 'u_069, u_132, u_134', 'floors': [3.5, 3.4], 'socle': .55, 'wall': BRICK, 'trim': None, 'roof': SLATE,
                'pitch': 20, 'step': 3.4, 'window': [1.0, 1.6], 'chimneys': 0, 'by': {'w': BARE, 'n': YARD, 'e': YARD,
                        's': YARD}},
    193652284: {'photo': 'u_069, u_076, u_078', 'floors': [3.6, 3.5], 'socle': .5, 'wall': 'plaster_worn__e0c493',
                'trim': 'plaster_worn__ece5d4', 'roof': SLATE, 'kind': 'gable', 'pitch': 27, 'step': 3.3, 'window': [1.15, 1.9],
                'belt': True, 'cornice': .45, 'chimneys': 3,
                'by': {'w': {'bays': 11, 'doors': {4: 'door', 9: 'door'}}, 'e': YARD, 's': BARE, 'n': BARE}},
    193661501: {'photo': 'u_138, u_183, u_144', 'floors': [3.2, 3.35], 'socle': .3, 'wall': PEEL, 'trim': None, 'roof': SLATE,
                'kind': 'gable', 'across': True, 'pitch': 23, 'step': 3.4, 'window': [1.0, 1.5], 'chimneys': 0,
                'by': {'w': BARE, 'n': BARE, 'e': YARD, 's': YARD}},
    193661517: {'photo': 'u_140, u_185, u_077', 'floors': [4.0, 4.1], 'socle': .95, 'wall': MINT, 'trim': None, 'roof': TIN,
                'kind': 'gable', 'across': True, 'pitch': 24, 'step': 3.4, 'window': [1.05, 1.7], 'chimneys': 0,
                'by': {'w': BARE, 's': BARE, 'e': YARD, 'n': YARD}},
    193652302: {'photo': 'u_145, u_160, u_173, u_072', 'floors': [3.3, 3.1], 'socle': .5, 'wall': GREEN, 'trim': None,
            'roof': TILE,
                'pitch': 47, 'step': 3.4, 'window': [.95, 1.6], 'chimneys': 0,
                'by': {'e': BARE, 'n': BARE, 's': BARE, 'w': YARD}},
    193652279: {'photo': 'u_186, u_141, u_078, u_160', 'floors': [3.3, 3.1], 'socle': .8, 'wall': OLIVE, 'trim': None,
            'roof': TILE,
                'pitch': 42, 'overhang': .6, 'step': 3.4, 'window': [1.0, 1.5], 'chimneys': 1,
                'by': {'e': BARE, 'n': BARE, 's': YARD, 'w': YARD}},
    193652283: {'photo': 'u_070, u_139, u_184', 'floors': [3.3], 'socle': .5, 'wall': ORANGE, 'trim': None, 'roof': TILE,
                'pitch': 50, 'overhang': .5, 'step': 3.4, 'window': [1.0, 1.4], 'chimneys': 0,
                'by': {'e': BARE, 'n': BARE, 's': YARD, 'w': YARD}},
    193652286: {'photo': 'u_076, u_077, u_144', 'floors': [3.35, 3.2], 'socle': .6, 'wall': ROSE, 'trim': None, 'roof': TILE,
                'pitch': 27, 'overhang': .9, 'step': 3.4, 'window': [1.0, 1.6], 'chimneys': 2,
                'by': {'e': BARE, 'n': BARE, 's': BARE, 'w': YARD}},
    193652266: {'photo': 'u_079, u_080', 'floors': [3.45, 3.3], 'socle': .6, 'wall': MUSTARD, 'trim': None, 'roof': RED_TILE,
                'pitch': 36, 'overhang': .75, 'step': 3.3, 'window': [1.05, 1.6], 'chimneys': 3,
                'by': {'w': BARE, 'n': BARE, 'e': YARD, 's': YARD}},
    193652275: {'photo': 'u_121, u_137, u_161, u_178, u_182', 'floors': [3.35, 3.3], 'socle': .45, 'wall': SUN, 'trim': None,
                'roof': OLD_RED, 'profile': [[0, 0], [2.6, 1.75], [2.75, 2.2], [5, 3.9]], 'overhang': .45, 'step': 3.4,
                'window': [1.0, 1.6], 'chimneys': 0, 'by': {'s': BARE, 'e': BARE, 'w': YARD, 'n': YARD}},
    193661529: {'photo': 'u_163, u_165, u_177, u_162, u_121', 'floors': [3.6, 3.9], 'socle': .5, 'wall': GRASS, 'trim': None,
                'roof': CLAY, 'profile': [[0, 0], [.25, .15], [1.1, 1.95], [1.2, 2.2], [5.5, 6.0]], 'overhang': .4, 'step': 3.4,
                'window': [1.2, 1.9], 'chimneys': 0, 'by': {'w': BARE, 's': BARE, 'e': BARE, 'n': YARD}},
    193652303: {'photo': 'u_064, u_065, u_122', 'floors': [3.6, 3.6], 'socle': .9, 'wall': DUN, 'trim': None, 'roof': STEEL,
                'pitch': 27, 'overhang': .35, 'step': 3.4, 'window': [1.05, 1.7], 'chimneys': 0,
                'by': {'s': BARE, 'e': BARE, 'w': YARD, 'n': YARD}},
}
ROWS = [
    ('piatnytska-1', "П'ятницька, 1 і 3", [193652296, 193652284]),
    ('piatnytska-5', "П'ятницька, 5 і 7", [193661501, 193661517]),
    ('piatnytska-10', "П'ятницька, 10 і 8", [193652302, 193652279]),
    ('piatnytska-6', "П'ятницька, 6 і 8", [193652283, 193652286]),
    ('piatnytska-corner', "Ріг П'ятницької біля Домініканського костелу", [193652266]),
    ('piatnytska-2', "П'ятницька, 2", [193652275]),
    ('piatnytska-11', "П'ятницька, 11, картинна галерея", [193661529]),
    ('virmenskyi-rynok-7', 'Вірменський Ринок, 7', [193652303]),
]
