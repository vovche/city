"""Houses by the two market squares that photographs show whole; their modules draw them (bastion_kit.fresh)."""
from rows_market_back import SHELL

HOUSES = {
    800123831: {'photo': 'z_014, z_016, z_017, z_019', 'floors': [3.25, 3.35], 'wall': 'plaster_worn__a2cc88',
                'roof': 'roof_metal_tile__5a3035', **SHELL},
    124339661: {'photo': 'domm_075', 'floors': [4.55, 3.05], 'wall': 'plaster_worn__dbb490', 'roof': 'roof_metal_tile__6e3330',
                **SHELL},
    800120439: {'photo': 'st 126', 'floors': [2.5], 'wall': 'stone_rubble__a58d66',
                'roof': 'roof_clay_tile__7c4d40', **SHELL},
    193652292: {'photo': 'st 21, 27, 28, 61, domm_075', 'floors': [3.95, 3.75], 'wall': 'plaster_worn__d6d8a4',
                'roof': 'roof_clay_tile__b4573a', **SHELL},
    193652299: {'photo': 'st 126, domm_075', 'floors': [2.7, 2.2], 'wall': 'plaster_worn__c39a3e',
                'roof': 'roof_metal_tile__33363a', **SHELL},
}
ROWS = [
    ('polskyi-rynok-3-8', 'Польський Ринок, 3/8', [800123831]),
    ('dominikanska-2b', 'Домініканська, 2-Б, ріг Старобульварної', [124339661]),
    ('starobulvarna-shed', 'Старобульварна, огорожа дворика й кам\'яна будівля за яткою', [800120439]),
    ('dominikanska-2a', 'Домініканська, 2-А, готель із галереями', [193652292]),
    ('dominikanska-guest', 'Старобульварна, дерев\'яний гостьовий дім і брама', [193652299]),
]
