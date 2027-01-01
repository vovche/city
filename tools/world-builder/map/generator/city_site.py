"""What differs between the cities of this generator: `map/site.json` of a city's world folder.

Without that file every value is Okhtyrka's. A key of the file replaces the default whole.
"""
import json

from world_paths import WORLD_MAP

_FILE = WORLD_MAP / 'site.json'
_SITE = json.loads(_FILE.read_text(encoding='utf-8')) if _FILE.exists() else {}

OKHTYRKA = not _SITE
ID = _SITE.get('id', 'okhtyrka')
LAT0 = _SITE.get('lat0', 50.3115386)
LON0 = _SITE.get('lon0', 34.8868923)
HALF_M = float(_SITE.get('halfM', 4600.0))   # the city spans -HALF_M..HALF_M on x and z
GRID = _SITE.get('grid', 280)                # terrain cells along a side
FAR_HALF_M = float(_SITE.get('farHalfM', 15640.0))    # the coarse land round the city ends here
FAR_CELL_M = float(_SITE.get('farCellM', 920 / 7))
GRADE_CENTRE = tuple(_SITE.get('gradeCentre', (430.0, 700.0)))
GRADE_RADIUS_M = float(_SITE.get('gradeRadiusM', 900.0))
# Ground under a river stays low up to `channelM` from its edge, then rises over `bankRiseM`.
RIVER = _SITE.get('river', {
    'depthM': 4.0, 'widthM': 14.0, 'channelM': 22.0, 'bankRiseM': 24.0, 'setbackM': 50.0})
MICROSOFT = _SITE.get('microsoft', True)     # houses measured from the Microsoft footprints
ONLY_KNOWN_NUMBERS = _SITE.get('onlyKnownNumbers', False)   # no plate on a house whose number the data lacks
PLATE_SIGNS = '0123456789АБ/'                # what such a plate can show: letters stand in the ninth row of the atlas of signs
RAILS_OFF_STREETS = _SITE.get('railsOffStreets', False)     # a foot bridge that ends in a street has no railing on its asphalt, and a road bridge no curb
INFILL = _SITE.get('infill', True)           # invented private houses between the mapped ones
CANOPY_TREES = _SITE.get('canopyTrees', False)   # a tree under every top of the canopy height map
SPAWN = tuple(_SITE.get('spawn', (573.9, 356.9, -0.312)))   # x, z, yaw
PLACES = _SITE.get('places')                 # landmarks of world.json; None: Okhtyrka's list
RELIEF = _SITE.get('relief', False)          # heights come from relief.py, not straight from the model
BASE_M = _SITE.get('baseM')                  # metres over the sea of height zero; None: the lowest ground of the map
BRIDGES = _SITE.get('bridges', [])           # decks from rim to rim: {wayIds, ...}
LOW_BRIDGES = {way for item in BRIDGES if item.get('low') for way in item['wayIds']}    # from bank to bank
THICKETS = _SITE.get('thickets', [])         # bushes known from photographs (thickets.py)
BARE = _SITE.get('bare', [])                 # rings without the plants of the canopy map and guessed road signs
UNBROKEN_CLIFFS = _SITE.get('unbrokenCliffs', [])     # cliffs (OSM ways) whose lowest bed has no gaps: rock_walls.py
CLEARINGS = _SITE.get('clearings', [])       # no plants and graves of the generator there: clearings.py
CLIFF_THICKETS = _SITE.get('cliffThickets', False)   # and those above and below every cliff
TREES = _SITE.get('trees', [])               # single known trees: {x, z, species, heightM}
WATERS = _SITE.get('waters', [])             # ponds and brooks known from photographs: relief.add_waters
PADS = _SITE.get('pads', [])                 # ground levelled by hand: relief_pads.py
OLD_TOWN = _SITE.get('oldTown', [])          # {ring, maxFloors}: quarters built by old_houses.py
OLD_TOWN_LOOKS = _SITE.get('oldTownLooks', {})   # {surface: surface of this city}, 'peeling': the paint of short yard walls
MODELLED_LANTERNS = _SITE.get('modelledLanterns', [])   # {ring}: places whose lanterns stand in a model
