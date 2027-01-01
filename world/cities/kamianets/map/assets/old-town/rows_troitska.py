"""Troitska and Zarvanska. Unseen courtyard elevations and roof pitches are a guess."""

import math

from town_kit import GLASS, PALE, Frame
from old_walls import sashes

WALNUT = 'wood_planks__60372b'
WHITE, CREAM = 'plaster_worn__e9e5da', 'plaster_worn__e6e2d8'
ZINC, SLATE, TILE = 'roof_tin__85898a', 'roof_slate__838582', 'roof_metal_tile__983d30'
PINK, MINT = 'plaster_worn__e0b0a8', 'plaster_worn__8fcdb8'
RUBBLE = 'stone_rubble__7d7668'
CELLS = {'floors': [3.45, 4.3], 'base': 52.8, 'socle': 0, 'wall': 'blank', 'socleMat': 'blank', 'trim': None, 'roof': 'roof_slate__a3a29c',
         'pitch': 22, 'step': 3.4, 'window': [1.06, 1.72], 'blind': True, 'chimneys': 0, 'by': {'n': {'plain': True}}}
DOVHA = {'floors': [4.2], 'wall': 'plaster_worn__ebe5d8', 'trim': WHITE, 'roof': TILE, 'kind': 'gable', 'overhang': .22,
         'step': 3.1, 'window': [1.1, 1.65], 'cornice': .35, 'dormers': 3, 'chimneys': 2}

HOUSES = {
    82674981: {'photo': 't_000, t_011, cbell_025', 'floors': [4, 3.7, 3.6], 'base': 58.4, 'socle': .5,
               'wall': 'plaster_worn__dda98a',
               'ground': 'plaster_worn__cf8a72', 'trim': None, 'roof': 'roof_slate__a2a29c', 'pitch': 17, 'step': 3.3,
               'window': [1.05, 1.85], 'chimneys': 0, 'socleMat': 'plaster_worn__97604e',
               'blind': True,
               'by': {'s': {'plain': True}, 'e': {'plain': True}, 'n': {'plain': True, 'blind': False},
                      'w': {'plain': True, 'blind': False}}},
    274366878: {'photo': 'cbell_025, s_064', 'floors': [3.15, 2.75, 2.85], 'base': 58.6, 'socle': .15,
                'wall': 'plaster_worn__e3cc9a',
                'trim': None, 'roof': 'roof_tin__43393a', 'pitch': 20, 'step': 3.2, 'window': [1, 1.35], 'chimneys': 1,
                'blind': True,
                'by': {'s': {'plain': True}, 'w': {'plain': True}, 'n': {'plain': True, 'blind': False}}},
    274534614: {'photo': 'cbell_021, cbell_004', 'floors': [3.3, 3.5], 'base': 56.6, 'wall': 'plaster_worn__ab8468',
                'ground': 'plaster_worn__a5836d', 'trim': None, 'roof': SLATE, 'pitch': 26, 'step': 3.1,
                'socleMat': 'plaster_worn__5f636b', 'window': [1.1, 1.75], 'chimneys': 0,
                'by': {'n': {'blind': True, 'plain': True, 'ground': 'plaster_worn__ad4747'},
                       'e': {'blind': True, 'plain': True}, 'w': {'doors': {2: 'door'}, 'plain': True}}},
    82675001: {'photo': 't_008', 'floors': [4, 4.47], 'base': 56.33, 'wall': 'plaster_worn__e6d7b5',
               'ground': 'plaster_worn__b25961',
               'trim': None, 'roof': 'roof_slate__8f8f8a', 'pitch': 16, 'step': 3.2, 'window': [1.25, 2.25], 'chimneys': 2,
               'chimney': 'brick_red__9d4439', 'socleMat': 'stone_rubble__c0b59f', 'socle': .87,
               'by': {'w': {'blind': True, 'plain': True}}},
    274535331: {'photo': 's_110, t_010, t_012, t_081, tri_051', 'floors': [3.95, 4.25], 'base': 49.45,
                'wall': PINK, 'trim': WHITE,
                'roof': 'roof_slate__7b766d', 'pitch': 17, 'step': 3.5, 'window': [1.1, 1.85], 'chimneys': 0, 'blind': True,
                'by': {'s': {'blind': True, 'wall': RUBBLE, 'socleMat': RUBBLE, 'plain': True},
                       'e': {'blind': True, 'doors': {}}, 'n': {'blind': False, 'plain': True}}},
    82674973: {'photo': 'tri_051, t_007, t_010, t_012, s_110', 'floors': [4.4, 4.9], 'base': 48.95, 'socle': .95,
               'wall': PINK, 'blind': True, 'trim': None, 'roof': 'roof_tin__87908f', 'pitch': 19, 'overhang': .66, 'step': 3.1,
               'window': [1.16, 1.9], 'chimneys': 0, 'corners': False, 'by': {'s': {'blind': True, 'plain': True, 'doors': {}}}},
    82674984: {'photo': 'tri_051, t_013, t_014, t_082', 'floors': [3.45, 3.6, 3.7], 'base': 47.11, 'wall': 'plaster_worn__eceae2', 'trim': None,
               'roof': ZINC, 'pitch': 18, 'step': 3.2, 'window': [1, 1.72], 'chimneys': 0, 'blind': True, 'by': {'n': {'plain': True}}},
    82674970: {'photo': 't_075, t_090, t_082, t_076, tri_057, t_002', 'floors': [3.9, 4.65], 'base': 46.1, 'wall': 'plaster_worn__d9a44e',
               'trim': None, 'corners': False, 'roof': 'roof_slate__8a867c', 'pitch': 25, 'step': 3.1, 'window': [1.4, 1.9], 'chimneys': 0,
               'blind': True, 'by': {'w': {'plain': True}}},
    1561147529: {'photo': 't_076', 'floors': [3.6, 3.45], 'base': 44.12, 'wall': 'plaster_worn__b0694a',
                 'trim': None, 'roof': 'roof_slate__77756f', 'pitch': 23, 'chimneys': 0, 'step': 3.2, 'window': [1.14, 1.86],
                 'by': {'w': {'blind': True, 'plain': True, 'doors': {}}}},
    274541145: {'photo': 't_075, t_082, t_010', 'floors': [3.45, 3.4, 4.25], 'wall': 'plaster_worn__ecdcb0', 'ground': 'plaster_worn__cd8f5e',
                'trim': None, 'corners': False, 'roof': 'roof_metal_tile__5c3532', 'kind': 'gable', 'overhang': .18,
                'profile': [(0, 0), (1.95, 3.6), (8, 5.8)], 'step': 3.2, 'window': [1.1, 1.75], 'chimneys': 2, 'by': {'w': {'blind': True, 'plain': True, 'doors': {}}}},
    82674997: {**CELLS, 'photo': 't_084, t_097, t_101, s_121, tri_013, tri_039'},
    82675005: {**CELLS, 'photo': 'tri_030, tri_027, tri_035, tri_056', 'floors': [4.7], 'base': 50.6, 'roof': 'blank'},
    82675003: {'photo': 'tri_027, left edge: storeys, colour and attic; the rest is a guess', 'floors': [4.1, 3.9], 'wall': 'plaster_worn__c79f6c',
               'ground': 'plaster_worn__bb8f68', 'trim': 'plaster_worn__ddceb0', 'roof': ZINC, 'pitch': 21, 'step': 3.4,
               'window': [1.18, 1.85], 'belt': True, 'cornice': .6, 'chimneys': 3, 'by': {'w': {'doors': {3: 'door', 9: 'door'}}}},
    343681928: {'photo': 'guess', 'floors': [3.4], 'wall': 'stone_rubble__b1a08a', 'trim': WHITE,
                'roof': SLATE, 'pitch': 27, 'step': 3.3, 'window': [1.1, 1.55],
                'chimneys': 1, 'cornice': .35, 'by': {'s': {'doors': {1: 'door'}}, 'w': {'plain': True}}},
    274562422: {**DOVHA, 'photo': 'manner of its neighbour, guess', 'profile': [(0, 0), (.15, .1), (1.2, 2.9), (4.9, 4.8)], 'base': 42.0,
                'by': {'s': {'doors': {0: 'door'}}, 'w': {'blind': True, 'plain': True, 'cornice': 0, 'socleMat': 'plaster_worn__ebe5d8'},
                       'n': {'plain': True}}},
    274562406: {**DOVHA, 'photo': 't_091: the south gable', 'profile': [(0, 0), (.15, .1), (1.3, 3.2), (6.3, 5.9)], 'base': 40.05,
                'by': {'e': {'doors': {3: 'door'}}, 's': {'blind': True, 'plain': True, 'cornice': 0, 'socleMat': 'plaster_worn__ebe5d8'},
                       'n': {'plain': True}}},
    218450232: {'photo': 'guess', 'floors': [3.45, 3.4], 'wall': 'plaster_worn__e3d6b8',
                'trim': WHITE, 'roof': ZINC, 'pitch': 24, 'step': 3.2, 'window': [1.1, 1.65], 'belt': True,
                'cornice': .4, 'chimneys': 2, 'by': {'e': {'doors': {3: 'door'}}}},
    218450229: {'photo': 's_110: the roof with its dormers and the cream wall', 'floors': [3.55, 3.45], 'wall': 'plaster_worn__ece0bd',
                'trim': WHITE, 'roof': 'roof_metal_tile__8c2f2b', 'overhang': .4, 'step': 3.25,
                'profile': [(0, 0), (.4, .28), (1.35, 2.75), (4.2, 3.95)],
                'window': [1.12, 1.65], 'belt': True, 'cornice': .42, 'chimneys': 0, 'by': {}},
    800787206: {'photo': 'guess: the house south of the cathedral square', 'floors': [3.3, 3.1], 'wall': 'plaster_worn__e6d7b4',
                'trim': WHITE, 'roof': 'roof_clay_tile__93523c', 'pitch': 30, 'step': 3.3, 'window': [1.0, 1.55], 'belt': True,
                'cornice': .4, 'chimneys': 2, 'by': {}},
    800123883: {'photo': 'guess: the wing behind it', 'floors': [3.3, 3.1], 'wall': 'plaster_worn__e0d2b4', 'trim': WHITE,
                'roof': 'roof_clay_tile__93523c', 'pitch': 30, 'step': 3.4, 'window': [1.0, 1.5], 'cornice': .35, 'chimneys': 2,
                'by': {}},
}

JOINED = {}
LOW = {343681928}
ROWS = [
    ('troitska-2', 'Троїцька, 2 і Татарська, 23', [82674981, 274366878]),
    ('tatarska-18', 'Татарська, 18', [274534614]),
    ('cathedral-yard', 'Будинки біля кафедрального костелу', [800787206, 800123883]),
    ('troitska-1', 'Троїцька, 1', [82675001]),
    ('petropavlivska-2', 'Петропавлівська, 2 і сусідня кам’яниця', [274535331, 82674973]),
    ('zarvanska-8', 'Зарванська, 8', [82674984]),
    ('zarvanska-5', 'Зарванська, 5, 5А і 5Б', [82674970, 1561147529, 274541145]),
    ('basilian-cells', 'Келії василіян, Зарванська, 10А', [82674997, 82675005]),
    ('zarvanska-7', 'Зарванська, 7 і кам’яниця біля церкви', [82675003, 343681928]),
    ('dovha-2', 'Довга, 2/2', [274562422, 274562406]),
    ('troitska-yards', 'Двори Троїцької', [218450232, 218450229]),
]

def frames(ring):
    """Wall frames in the order of the saved OSM outline."""
    return [Frame(a, b) for a, b in zip(ring, ring[1:] + ring[:1])]


def clear_wall(m, f, floor, eave, solid=False):
    """Replace a blind generator panel including its projecting stone foot."""
    def on_wall(tri):
        for (x, y, z), _, _ in tri:
            u, v = x - f.c[0], z - f.c[1]
            o = u * f.n[0] + v * f.n[1]
            if abs(u * f.d[0] + v * f.d[1]) > f.length / 2 + .001 or y > eave + .001:
                return False
            if abs(o) > .001 and (abs(o - .06) > .001 or y > floor + .001):
                return False
        return True
    for tris in m.groups.values():
        tris[:] = [t for t in tris if not on_wall(t)]
    if solid:
        m.solids.remove(next(r for r in m.solids if math.dist(r[:2], f.at(-f.length / 2, .25)) < .01))


def axes(f, count):
    step = (f.length - 2 * min(1.1, f.length * .16)) / count
    return [(k - (count - 1) / 2) * step for k in range(count)]


def panel(m, f, mat, low, high, holes):
    """Set the joinery behind the plaster reveal."""
    f.wall(m, mat, -f.length / 2, f.length / 2, low, high, holes=holes)
    if m.full:
        for h in holes:
            if h.back == GLASS:
                sashes(m, f.at, h, WALNUT)


def stain(m):
    """The generator's white sashes are dark wood here."""
    if m.full:
        m.groups.setdefault(WALNUT, []).extend(m.groups.pop('wood_planks__e2ddd0', []))


def stacks(m, f, top, mat, places):
    for s, depth in places:
        f.block(m, mat, s - .64, s + .64, top - 4, top + .92, -depth - .39, -depth + .39)
        f.block(m, PALE, s - .72, s + .72, top + .92, top + 1.08, -depth - .46, -depth + .46)


def deepen(m, foot):
    """Allow for a dip between the generator's quarter-wall height samples."""
    for tris in m.groups.values():
        for i, tri in enumerate(tris):
            if any(abs(p[1] - foot) < .0001 for p, _, _ in tri):
                tris[i] = tuple(((x, y - .08 if abs(y - foot) < .0001 else y, z), n, uv) for (x, y, z), n, uv in tri)
    for solid in m.solids:
        if solid[-2] == round(foot, 2):
            solid[-2] -= .08
