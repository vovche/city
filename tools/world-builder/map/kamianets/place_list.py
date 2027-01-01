"""What the boards of cafes, hotels, pharmacies, banks and offices say, for sign_list.py.

Every row comes from the OpenStreetMap input. A place without a name says what it is. No logos and no
colours of real companies: the look follows the trade.
"""
import json
from pathlib import Path

# (key, value) of the map -> emblem and the word for a place that has no name there
PLACES = {
    ('amenity', 'cafe'): ('cup', "КАВ'ЯРНЯ"), ('amenity', 'restaurant'): ('fork', 'РЕСТОРАН'), ('amenity', 'bar'): ('mug', 'БАР'),
    ('amenity', 'fast_food'): ('burger', 'ЇЖА'), ('amenity', 'pharmacy'): ('cross', 'АПТЕКА'), ('amenity', 'bank'): ('bank', 'БАНК'),
    ('amenity', 'bureau_de_change'): ('coins', 'ОБМІН ВАЛЮТ'), ('amenity', 'post_office'): ('envelope', 'ПОШТА'),
    ('amenity', 'cinema'): ('film', 'КІНОТЕАТР'), ('amenity', 'community_centre'): ('mask', 'БУДИНОК КУЛЬТУРИ'),
    ('amenity', 'dentist'): ('tooth', 'СТОМАТОЛОГІЯ'), ('amenity', 'clinic'): ('heart', 'ПОЛІКЛІНІКА'), ('amenity', 'hospital'): ('heart', 'ЛІКАРНЯ'),
    ('amenity', 'library'): ('book', 'БІБЛІОТЕКА'), ('amenity', 'police'): ('shield', 'ПОЛІЦІЯ'), ('amenity', 'courthouse'): ('scales', 'СУД'),
    ('amenity', 'fire_station'): ('flame', 'ПОЖЕЖНА ЧАСТИНА'), ('amenity', 'townhall'): ('hall', 'РАДА'), ('amenity', 'toilets'): ('people', 'ТУАЛЕТ'),
    ('amenity', 'university'): ('cap', 'УНІВЕРСИТЕТ'), ('amenity', 'college'): ('cap', 'КОЛЕДЖ'), ('amenity', 'kindergarten'): ('blocks', 'ДИТЯЧИЙ САДОК'),
    ('tourism', 'hotel'): ('bed', 'ГОТЕЛЬ'), ('tourism', 'hostel'): ('bed', 'ХОСТЕЛ'), ('tourism', 'motel'): ('bed', 'МОТЕЛЬ'),
    ('tourism', 'guest_house'): ('bed', 'ГОСТЬОВИЙ ДІМ'), ('tourism', 'museum'): ('vase', 'МУЗЕЙ'), ('tourism', 'information'): ('info', 'ДОВІДКА'),
    ('leisure', 'sauna'): ('steam', 'САУНА'), ('craft', 'tailor'): ('note', 'МАЙСТЕРНЯ'), ('craft', 'electrician'): ('plug', 'ЕЛЕКТРИК'),
    ('office', 'it'): ('screen', "КОМП'ЮТЕРИ"), ('office', 'company'): ('case', 'ОФІС'), ('office', 'employment_agency'): ('case', 'ЦЕНТР ЗАЙНЯТОСТІ'),
    ('office', 'notary'): ('pencil', 'НОТАРІУС'), ('office', 'translator'): ('pencil', 'ПЕРЕКЛАДИ'),
}
# Names too long for a board, spelt with a stray letter or in another way than the place next door.
WORDS = {
    'way/681749532': 'Пожежна частина № 5', 'node/12529526070': 'Дитячий центр «Мудрик»', 'node/7883297288': 'monobank',
    'node/4207617589': 'Аптека D.S.', 'node/9079578204': 'Аптека оптових цін', 'node/10588818005': 'А-Банк', 'node/7918633986': 'ПриватБанк',
    'node/10588814906': 'ПриватБанк', 'node/5588073621': 'LOFT 26', 'node/1352458549': 'Лондон', 'node/7918595286': 'Клеопатра',
    'node/5594875870': 'Міськрайонний суд', 'node/4836752921': 'Кредит Агріколь',
    'node/1385753585': 'Інтернет-кафе', 'node/7918633985': 'Музична майстерня', 'node/13175618195': 'Електрик 220 В',
    'node/14016971677': 'Від Русі до України', 'node/10588814905': 'ПриватБанк', 'node/2049546612': 'Валідол', 'node/5540966332': 'Укрексімбанк',
    'way/193652289': 'Поліція', 'way/346848766': 'Поліція', 'way/193652306': 'Районна рада', 'way/193661503': 'Пожежна частина',
    'node/14378464928': 'Адмірал: переклади', 'node/14378464929': 'Адмірал: переклади', 'node/8022169186': 'Просто паста',
}
EMBLEMS = {
    **dict.fromkeys(('node/3042817966', 'node/4834711424', 'node/5599819690', 'node/13904046805'), 'pizza'),
    **dict.fromkeys(('node/6792675087', 'node/14178020401'), 'fork'), 'node/7062614685': 'bread', 'node/14018775206': 'bread', 'node/4209504089': 'cake', 'node/1385753585': 'screen',
}
# The branches of Nova Poshta that stand on the map: number, house and door (map/post-offices.json).
OFFICES = Path(__file__).resolve().parents[4] / 'world/cities/kamianets/map/post-offices.json'
POST = {row['osm']: row for row in json.loads(OFFICES.read_text(encoding='utf-8'))['novaPoshta'] if 'osm' in row}
# Grounds and houses that carry the name of an institution: the house of the board, its words, the trade.
# Not way/124506265 (Haharina 47): on photographs it has only small plaques by its door.
HOUSES = {
    'way/274362957': ('Економічний факультет', 'university'), 'way/103475121': ('Фізико-математичний факультет', 'university'),
    'way/103475110': ('Педагогічний факультет', 'university'),
    'way/339419411': (None, 'university'),
    'way/274497156': ('Індустріальний коледж', 'college'), 'way/274499194': ('Коледж харчової промисловості', 'college'), 'way/337926274': (None, 'college'),
    'way/234868827': (None, 'kindergarten'), 'way/349492410': (None, 'kindergarten'), 'way/337467229': (None, 'kindergarten'),
    'way/349504409': ('Дитячий садок «Дзвіночок»', 'kindergarten'), 'way/348288096': (None, 'hospital'), 'way/346914723': ('Дитяча поліклініка', 'clinic'),
    'way/193652279': ('Mini Hotel', 'hotel'), 'way/337926039': ('Гала', 'hotel'),
    'way/475266435': ('Подільські Товтри', 'park'), 'way/800120257': ('Лісове господарство', 'park'),
}
# Places whose board hangs on another house than the nearest one: seen on open photographs.
HOUSE_OF = {'node/13016548801': 'way/193652292'}
# On houses modelled from photographs: the board only, no door of ours.
MODELLED = {'node/14120361557', 'node/1384209841', 'node/3042816958', 'node/13016548801', 'way/274541273', 'node/3042935015'}
# Shops of today in houses that stand here as they were in 2015: the supermarket "Фуршет" and the shopping
# centre at Lesi Ukrainky 30 (assets/sights) have their own boards.
LATER = {'way/337464398', 'node/9430357854', 'node/12002624049', 'node/1720418018'}
LEFT_OUT = {
    # Its name is on the mosaic of its model.
    'node/1346762490',
    # Banks that closed years ago but are still on the map.
    'node/1385753325', 'node/1385753366',
    # Twice on the map: the fire station, LOFT 26, Stara Rus.
    'node/5832506387', 'node/5600006421', 'node/4371328056',
    # Branches of Nova Poshta that moved: No. 2 to Pryvokzalna 28/3, No. 8 to Kniaziv Koriatovychiv 25/11.
    'node/4550936060', 'node/4550935472',
    # Came later than 2015 to a house that stands as it was then (LATER).
    'node/7760307634',
    # No house within 6 m on the map, and nothing tells whether a kiosk stands there.
    'node/2412940347', 'node/4322718089', 'node/4366487493', 'node/4550935724', 'node/4790621122', 'node/4834717321', 'node/5594790021',
    'node/5594998623', 'node/8021667186', 'node/8024772085', 'node/8881020617', 'node/11283345804', 'node/12999636964',
    'node/13479116775',
    # Rooms of a bigger house, not places of their own.
    'node/8024765285', 'node/2791053477',
    # In houses modelled from photographs that show no such board (assets/old-town, assets/old-castle and others).
    'way/82591715', 'way/103475048', 'way/103475063', 'way/218450223', 'way/218450224', 'way/274533217', 'way/346799652', 'way/349493231',
    'node/1384209787', 'node/1814748085', 'node/1814748120', 'node/1814748214', 'node/1814748242', 'node/2792460571', 'node/2792740926',
    'node/2794516554', 'node/3042816957', 'node/3042817363', 'node/4209377227', 'node/4274981189', 'node/4349741891', 'node/5593995224',
    'node/5594286999', 'node/5594571021', 'node/5594790322', 'node/5594790421', 'node/6032755563', 'node/6844893027',
    'node/8022371185', 'node/8023228185', 'node/8729014778', 'node/8914773508', 'node/11239888392', 'node/11967931999', 'node/13935196078',
    'node/13935570591', 'node/13935733735', 'node/13935739874',
    'way/337924033', 'node/8024237985',
}
# Institutions have a plaque of one look, businesses a board of their own.
PLAQUE = {'heart': ['#e9f1ef', '#15504f', '#3d9a93'], 'blocks': ['#f6e7b4', '#7a3514', '#d9772b'], 'vase': ['#4a2f22', '#f7e8c8', '#cfa15a'],
          'parcel': ['#c4231f', '#ffffff', '#ffffff'],
          'people': ['#24506b', '#ffffff', '#a9d3e6'], 'leaf': ['#23472c', '#f3efd8', '#a9c26a'], 'flame': ['#8c1f1a', '#ffffff', '#f0b95a'],
          **dict.fromkeys(('cap', 'shield', 'scales', 'hall', 'book', 'mask'), ['#1d3f72', '#ffffff', '#e7c25a'])}
GREEN = [['#12633c', '#ffffff', '#8fdcae'], ['#eef6ee', '#12633c', '#2f9b5c'], ['#0d4f45', '#f1fff6', '#75c9a4']]
FACES = {'cup': ('lobster', 'comfortaa', 'philosopher'), 'fork': ('philosopher', 'lobster', 'ptserif'), 'mug': ('oswald', 'russo'), 'pizza': ('lobster', 'rubik'),
         'burger': ('rubik', 'russo'), 'bed': ('philosopher', 'ptserif'), 'cross': ('montserrat', 'rubik'), 'bank': ('montserrat', 'rubik', 'oswald')}
PARK = ('leaf', 'ОФІС')


def trade(tags):
    """The first tag of an element that makes it a place with a board."""
    return next(((key, tags[key]) for key in ('amenity', 'tourism', 'leisure', 'craft', 'office') if (key, tags.get(key)) in PLACES), None)


def places(elements):
    """(osm, words or None, kind, emblem, word of the kind, house or None) of every place with a board."""
    rows = []
    for element in sorted(elements, key=lambda e: e['id']):
        tags, osm = element.get('tags') or {}, f"{element['type']}/{element['id']}"
        found = trade(tags)
        # Grounds without a house of their own are in HOUSES; a relation here is always such ground.
        if not found or 'shop' in tags or osm in LEFT_OUT or osm in HOUSES or (element['type'] != 'node' and 'building' not in tags):
            continue
        emblem, word = PLACES[found]
        if osm in POST:
            rows.append((osm, f"НОВА ПОШТА № {POST[osm]['number']}", found[1], 'parcel', word, POST[osm]['house']))
            continue
        rows.append((osm, WORDS.get(osm) or tags.get('name') or tags.get('name:uk'), found[1], EMBLEMS.get(osm, emblem), word, HOUSE_OF.get(osm)))
    for house, (text, kind) in HOUSES.items():
        emblem, word = PARK if kind == 'park' else next(v for (_, value), v in PLACES.items() if value == kind)
        rows.append((house, text, kind, emblem, word, None))
    return rows
