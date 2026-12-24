"""Every thing of the library: who builds it, how it takes a hit and the paints it comes in.

`feel`: soft = the car goes through (washing, flowers), light = flies away, firm = falls over, solid = the map gives it
a wall in drive.json. The first of `paints` is the paint of the model, the others are chosen by the seed.
"""
from kit import paint
from thing_kit import BLUE, BROWN, GREEN, MINT, RUST, WHITE, YELLOW, metal, wood
import large_things
import play_things
import stops_kiosks
import street_things
import yard_buildings
import yard_things

FEELS = {
    'solid': 'shed_a shed_b shed_c outhouse greenhouse cellar well woodpile log_heap kiosk_a kiosk_b bus_stop_a bus_stop_b bin_shelter transformer_box '
             'gas_box garage_box water_tower phone_mast water_pump kvass_barrel tennis_table planter hay_bale haystack boat',
    'firm': 'summer_shower table_yard arbour swing slide sandbox climbing_arch climbing_wall carousel pullup_bars carpet_frame drying_rack '
            'notice_board stop_sign',
    'light': 'kennel barrel wheelbarrow beehives scarecrow compost seesaw swan_bed flower_bed bench_a bench_b bench_c bin_a bin_b bin_c bicycle '
             'bicycle_rack cafe_table',
    'soft': 'flower_bed_round',
}
# Solid parts x0, z0, x1, z1 where they are not simply the whole model: one may step into a stop.
SOLID = {
    'bus_stop_a': (-1.8, .5, 1.8, .75), 'bus_stop_b': (-2.1, .75, 2.1, 1.05), 'bin_shelter': (-2.6, -.4, 2.6, 1.0), 'water_tower': (-1.2, -1.2, 1.2, 1.2),
    'phone_mast': (-1.0, -1.2, 1.4, 1.2), 'kiosk_a': (-1.3, -1.1, 1.3, 1.05), 'kiosk_b': (-1.1, -1.0, 1.1, .95), 'gas_box': (-.5, -.27, .5, .27),
    'cellar': (-1.1, -1.1, 1.1, 1.9), 'well': (-.6, -.6, .6, .6), 'shed_b': (-2.2, -1.5, 2.2, 1.5),
}
PAINTS = {
    'shed_b': [wood(GREEN), BROWN, BLUE, '#8a7f70'], 'shed_c': [wood(BLUE), GREEN, BROWN, '#9a8c78'], 'outhouse': [wood(GREEN), BROWN, BLUE, '#8a7f70'],
    'summer_shower': [metal(BLUE), GREEN, '#8d9294'], 'well': [wood(BLUE), GREEN, BROWN, '#c9a640'], 'table_yard': [wood(GREEN), BLUE, BROWN, '#a3957c'],
    'swing': [metal(BLUE), GREEN, '#a8473a'], 'climbing_wall': [metal(GREEN), BLUE, '#a8473a'], 'pullup_bars': [metal(GREEN), BLUE, YELLOW],
    'carpet_frame': [metal(GREEN), BLUE, RUST], 'drying_rack': [metal(BLUE), GREEN, '#8d9294'],
    'bench_a': [wood(GREEN), BLUE, YELLOW, BROWN, WHITE], 'bench_b': [wood(BROWN), GREEN, BLUE, '#8a7f70'],
    'bin_a': [metal(GREEN), BLUE, '#5a6063'], 'bin_b': [metal(GREEN), BLUE, YELLOW, '#8d9294'], 'bin_shelter': [paint('metal_profiled', GREEN), BLUE, '#8d9294', '#7a4a3a'],
    'kiosk_b': [paint('wood_siding', '#5f7f78'), '#8c6f4e', '#6f7f95'], 'bus_stop_a': [metal(BLUE), GREEN, '#6d7477'], 'notice_board': [wood(BLUE), GREEN, BROWN],
    'bicycle': [metal(BLUE), GREEN, '#a8473a', '#2f3335'], 'water_pump': [metal(BLUE), GREEN, '#8d9294'], 'boat': [wood(BLUE), GREEN, '#8a7f70'],
    'garage_box': [paint('metal_painted', RUST), '#5f7562', '#8a8f8c', '#56718a'], 'kennel': [wood('#a08a68'), MINT, '#7ba5c0'],
    'transformer_box': [metal('#7f9086'), '#8d9294', '#a9a184'], 'barrel': [paint('plaster_smooth', '#3f6fae'), '#50735a', '#3a3d40'],
}

BUILD = {**yard_buildings.THINGS, **yard_things.THINGS, **stops_kiosks.THINGS, **play_things.THINGS, **street_things.THINGS, **large_things.THINGS}
FEEL = {name: feel for feel, names in FEELS.items() for name in names.split()}
CATALOG = {name: {'build': build, 'feel': FEEL[name], 'paints': PAINTS.get(name), 'solid': SOLID.get(name)} for name, build in sorted(BUILD.items())}
