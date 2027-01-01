"""Houses along Starobulvarna Street that photographs show from the road; their modules draw them (bastion_kit.fresh)."""
from rows_market_back import SHELL

HOUSES = {
    170317496: {'photo': 'Commons, Starobulvarna 2 (2014 to 2018)', 'floors': [3.8, 4.6], 'wall': 'plaster_worn__e3cbc3',
                'roof': 'roof_clay_tile__a84a34', **SHELL},
    170317511: {'photo': 'Commons, Starobulvarna 6 (2016 to 2018)', 'floors': [3.75, 3.7], 'wall': 'plaster_worn__e6c7a2',
                'roof': 'roof_metal_tile__9c4a38', **SHELL},
    274562424: {'photo': 'Commons, Starobulvarna 4 (2016, 2017)', 'floors': [3.3, 3.5], 'wall': 'brick_old__b98a70',
                'roof': 'roof_metal_tile__4a3b37', **SHELL},
    800123525: {'photo': 'Commons, Starobulvarna 4 (2016, 2017)', 'floors': [2.6], 'wall': 'wood_planks__6b4029',
                'roof': 'roof_clay_tile__702c30', **SHELL},
    82674957: {'photo': 'Commons, Starobulvarna 6 and 8 (2016, 2017)', 'floors': [3.7, 3.5, 3.5], 'wall': 'brick_old__a4563c',
               'roof': 'roof_metal_tile__6e3330', **SHELL},
}
ROWS = [
    ('starobulvarna-2', 'Старобульварна, 2, готель на розі', [170317496]),
    ('starobulvarna-4', 'Старобульварна, 6 за табличкою на будинку', [170317511]),
    ('starobulvarna-house-4', 'Старобульварна, 4, будинок із кав\'ярнею', [274562424]),
    ('starobulvarna-pavilion', 'Старобульварна, дерев\'яний павільйон', [800123525]),
    ('starobulvarna-6', 'Цегляна будівля за Старобульварною, 6 і 8', [82674957]),
]
