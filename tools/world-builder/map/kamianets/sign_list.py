"""What the signs of Kamianets say: every `shop` of the OpenStreetMap input, the schools and the places of
place_list.py, one line each.

    python sign_list.py --world world/cities/kamianets      -> map/signs/signs.json

The words are the `name` of the shop; a shop without one says what it sells. No logos: the look of a
board is chosen here by the kind of the shop. sign_sheets.ts paints the boards and adds their place on
the sheets; signs.py hangs them on the walls.
"""
import argparse
import json
import re
from pathlib import Path

import place_list

# kind of shop -> emblem and the word for a shop that has no name on the map
KINDS = {
    'convenience': ('basket', 'ПРОДУКТИ'), 'supermarket': ('basket', 'ПРОДУКТИ'), 'kiosk': ('basket', 'КІОСК'),
    'department_store': ('bag', 'УНІВЕРМАГ'), 'variety_store': ('bag', 'ТОВАРИ ДЛЯ ДОМУ'), 'mobile_phone': ('phone', "ЗВ'ЯЗОК"),
    'jewelry': ('gem', 'ЮВЕЛІРНІ ВИРОБИ'), 'clothes': ('hanger', 'ОДЯГ'), 'shoes': ('shoe', 'ВЗУТТЯ'),
    'alcohol': ('bottle', 'НАПОЇ'), 'wine': ('bottle', 'ВИНО'), 'tobacco': ('pipe', 'ТЮТЮН'), 'tobacco;alcohol': ('pipe', 'ТЮТЮН'),
    'hairdresser': ('scissors', 'ПЕРУКАРНЯ'), 'electronics': ('plug', 'ТЕХНІКА'), 'electrical': ('lamp', 'ЕЛЕКТРОТОВАРИ'),
    'furniture': ('sofa', 'МЕБЛІ'), 'gift': ('gift', 'СУВЕНІРИ'), 'car_parts': ('wheel', 'АВТОЗАПЧАСТИНИ'),
    'car_repair': ('wheel', 'АВТОСЕРВІС'), 'bicycle': ('bicycle', 'ВЕЛОСИПЕДИ'), 'stationery': ('pencil', 'КАНЦТОВАРИ'),
    'chemist': ('drop', 'ПОБУТОВА ХІМІЯ'), 'cosmetics': ('drop', 'КОСМЕТИКА'), 'bakery': ('bread', 'ХЛІБ'),
    'pastry': ('cake', 'КОНДИТЕРСЬКА'), 'confectionery': ('cake', 'СОЛОДОЩІ'), 'hardware': ('wrench', 'ІНСТРУМЕНТИ'),
    'doityourself': ('wrench', 'ГОСПТОВАРИ'), 'optician': ('glasses', 'ОПТИКА'), 'pawnbroker': ('coins', 'ЛОМБАРД'),
    'outdoor': ('tent', 'ТУРИЗМ'), 'kitchen': ('pot', 'КУХНІ'), 'travel_agency': ('compass', 'ТУРИ'),
    'newsagent': ('paper', 'ПРЕСА'), 'cheese': ('cheese', 'СИРИ'), 'weapons': ('target', 'МИСЛИВЕЦЬ'), 'massage': ('drop', 'МАСАЖ'),
    'musical_instrument': ('note', 'МУЗИКА'), 'florist': ('flower', 'КВІТИ'), 'tattoo': ('pencil', 'ТАТУ'),
    'outpost': ('bag', 'ВИДАЧА ЗАМОВЛЕНЬ'), 'ticket': ('ticket', 'КВИТКИ'),
    'mall': ('bag', 'ТОРГОВИЙ ЦЕНТР'), 'yes': ('bag', 'КРАМНИЦЯ'), 'sports': ('bicycle', 'СПОРТТОВАРИ'),
    'dry_cleaning': ('hanger', 'ХІМЧИСТКА'), 'toys': ('gift', 'ІГРАШКИ'), 'butcher': ('basket', "М'ЯСО"),
    'tiles': ('wrench', 'КЕРАМІЧНА ПЛИТКА'), 'photo': ('film', 'ФОТО'), 'beauty': ('drop', 'САЛОН КРАСИ'),
    'deli': ('basket', 'КУЛІНАРІЯ'), 'frozen_food': ('basket', 'ЗАМОРОЖЕНІ ПРОДУКТИ'), 'dairy': ('cheese', 'МОЛОЧНІ ПРОДУКТИ'),
    'pet': ('basket', 'ЗООТОВАРИ'), 'car': ('wheel', 'АВТОСАЛОН'),
}
# Names as they are written on the map, but too long for a board or spelt with a stray letter.
WORDS = {
    2049546603: 'Вілен', 5136890722: 'Булка', 7918595385: 'Лоск', 7918595485: 'Нуга Бест', 8922280029: 'VeAn Tattoo',
    7918642685: 'Гастроном «Центральний»', 13822002401: 'Turbotica', 13967376974: 'Техномаркет', 9256614572: 'Скарбниця',
    14304504605: 'Продукти «Ірина»', 5682910822: 'Металобаза',
}
# Shops inside the Old Castle face its court (map metres), not the path below the walls; Pid Bramoiu, not the slope behind it.
TOWARD = {13935121650: [-820, 345], 1814748235: [-460, 348]}
# Shops whose point lies behind trees or in the yard: the board hangs where the street sees it.
AT = {2049546601: [1119.0, -785.5], 5678343629: [1235.6, 542.2]}
# The ticket office is a kiosk of the castle model, turned another way than its outline on the map:
# left and right end of its front in map metres, foot of the board, its height. The two street kiosks
# (assets/kiosks) carry theirs on the roof band. Schools with a canopy
# before the door have the board over it. No. 9 has it on the ribs of the street side: a house stands
# 4 m before its door. Post office No. 11 has it between the two balconies of its house. The restaurant at
# Ohiienka 59 is in the middle of the western wall: trees hide that wall, but 10 m to the south a photograph shows no board.
FIXED = {
    14120361557: {'front': [[-41.85, 88.91], [-44.95, 103.41]], 'foot': 62.3, 'height': 0.5},
    585396827: {'front': [[-742.87, 371.48], [-739.6, 372.43]], 'foot': 39.74, 'height': 0.36},
    2681413559: {'front': [[694.1, 209.0], [694.1, 205.4]], 'foot': 76.4, 'height': 0.55},
    'node/8111375725': {'front': [[918.52, -59.85], [918.89, -65.84]], 'foot': 82.0, 'height': 0.72},
    5097084521: {'front': [[667.1, -1094.0], [671.1, -1094.0]], 'foot': 104.06, 'height': 0.55},
    2794490463: {'front': [[-357.02, -696.99], [-356.24, -700.1]], 'foot': 56.98, 'height': 0.4},
    'way/274377143': {'front': [[1047.25, -77.78], [1040.25, -77.86]], 'foot': 83.47, 'height': 0.6},
    'way/348920527': {'front': [[939.55, 1071.77], [933.85, 1067.71]], 'foot': 109.66, 'height': 0.6},
    'way/274499795': {'front': [[-281.71, -787.13], [-288.7, -786.78]], 'foot': 62.4, 'height': 0.6},
    'way/345899408': {'front': [[475.88, 568.7], [476.29, 561.71]], 'foot': 82.24, 'height': 0.6},
    'relation/2615551': {'front': [[840.93, -644.82], [847.32, -645.08]], 'foot': 86.75, 'height': 0.85},
    'way/103475055': {'front': [[485.56, -275.4], [485.54, -268.4]], 'foot': 68.98, 'height': 0.48},
    'way/274497156': {'front': [[-261.66, -1045.4], [-259.89, -1051.97]], 'foot': 78.42, 'height': 0.62},
    'way/274781163': {'front': [[-358.43, -691.46], [-356.86, -697.66]], 'foot': 56.98, 'height': 0.46},
    'way/274362957': {'front': [[-592.0, -168.69], [-594.42, -162.33]], 'foot': 51.32, 'height': 0.6},
}
# Boards seen on open photographs (Commons, 2016 and 2024): colours only, the lettering is ours.
SEEN = {9363952080: ['#f3ecda', '#a87f2c', '#c9a352'], 5594790124: ['#ead9a8', '#b0261d', '#b0261d'],
        274497156: ['#d8a92e', '#5f6b93', '#b98318']}
# Schools: house on the map -> (name on the map, shortened; where its main door is, map metres, when known)
# The board of No. 14 is on the wing nearest to the street: trees hide its door from there.
SCHOOLS = {
    'way/193652307': ('Школа № 1', [27.1, 80.4]), 'way/274377143': ('Гімназія № 2', [1043.7, -77.8]), 'way/348920527': ('Навчально-виховний комплекс № 3', [936.7, 1069.7]),
    'way/347993370': ('Школа № 5', [696.4, 460.7]), 'way/103475055': ('Школа № 8', [484.8, -272.6]), 'relation/2615551': ('Навчально-виховний комплекс № 9', [839.4, -596.2]),
    'way/274499795': ('Школа № 13', [-285.2, -787.0]), 'way/345905373': ('Ліцей № 14', [1050.0, -1160.0]), 'way/194271674': ("Кам'янець-Подільський ліцей", [735.3, -620.0]),
    'way/274500306': ('Спеціальна школа', [-397.0, -693.6]), 'way/345899408': ('Спортивна школа', [476.1, 565.2]),
}
SCHOOL_LOOK = {'named': True, 'kind': 'school', 'emblem': 'book', 'face': 'ptserif', 'board': '#1d3f72', 'ink': '#ffffff', 'trim': '#e7c25a'}
# Boards: [ground, letters, trim]. Neighbours of one trade differ by the number of the shop.
WARM = [['#7d2323', '#fff4dc', '#e0b04e'], ['#f3e6cb', '#7a2016', '#a33b27'], ['#c4571d', '#fff8e8', '#ffdc8a'], ['#5a3a22', '#ffe9c0', '#d79a4a']]
FRESH = [['#1f5c3a', '#fff9e3', '#e9c64f'], ['#f4f1e2', '#1d6238', '#4c9a55'], ['#a5211e', '#fff7e4', '#ffd05a'], ['#e9a92c', '#3a2210', '#7c3f12']]
COOL = [['#17406f', '#ffffff', '#74b6e0'], ['#eef2f4', '#173b63', '#3676ad'], ['#22313d', '#f3f6f7', '#e58b2a'], ['#0f5b66', '#f4fffb', '#8fd6c8']]
FINE = [['#231f2c', '#f1d9a0', '#c69a4c'], ['#f2ebe3', '#46263c', '#9b6a86'], ['#4c1f3a', '#fbe6ee', '#d9a2ba'], ['#143c3b', '#f3e6c3', '#c8a65a']]
PALETTES = {
    **dict.fromkeys(('basket', 'cheese', 'flower', 'bag'), FRESH), **dict.fromkeys(('bread', 'cake', 'pipe', 'bottle', 'sofa', 'gift', 'pot'), WARM),
    **dict.fromkeys(('gem', 'hanger', 'shoe', 'scissors', 'drop', 'note', 'ticket', 'bed'), FINE),
    **dict.fromkeys(('cup', 'fork', 'mug', 'pizza', 'burger'), WARM), 'cross': place_list.GREEN,
}
FACES = {
    'basket': ('russo', 'rubik', 'lobster'), 'bread': ('lobster', 'philosopher'), 'cake': ('lobster', 'comfortaa'), 'gem': ('philosopher', 'ptserif'),
    'hanger': ('comfortaa', 'philosopher'), 'gift': ('lobster', 'ptserif'), 'bottle': ('oswald', 'ptserif'), 'pipe': ('ptserif', 'oswald'),
    'flower': ('lobster',), 'scissors': ('comfortaa', 'lobster'), 'drop': ('comfortaa', 'montserrat'), 'sofa': ('montserrat', 'philosopher'),
    'cheese': ('lobster',), 'ticket': ('ptserif',), **place_list.FACES,
}
SANS = ('montserrat', 'russo', 'rubik', 'oswald')
CAPITALS = {'russo', 'oswald', 'montserrat', 'rubik'}


def words(element):
    tags = element['tags']
    text = WORDS.get(element['id']) or tags.get('name') or tags.get('name:uk')
    if not text:
        return KINDS[tags['shop']][1], False
    return clean(text), True


def clean(text):
    return re.sub(r'"([^"]*)"', r'«\1»', text.strip())


def look(text, named, emblem, number):
    """Letters and colours. One name, one look: the branches of a chain hang out the same board."""
    seed = sum(ord(c) * (i + 3) for i, c in enumerate(text)) if named else number
    faces, palette = FACES.get(emblem, SANS), PALETTES.get(emblem, COOL)
    face = faces[seed // 7 % len(faces)]
    board, ink, trim = SEEN.get(number) or palette[seed % len(palette)]
    return {'text': text.upper().replace('№', '№ ').replace('№  ', '№ ') if face in CAPITALS else text, 'named': named, 'emblem': emblem,
            'face': face, 'board': board, 'ink': ink, 'trim': trim}


def signs(elements):
    rows = []
    for element in sorted((e for e in elements if 'shop' in (e.get('tags') or {})), key=lambda e: e['id']):
        number, kind = element['id'], element['tags']['shop']
        if f"{element['type']}/{number}" in place_list.LATER:
            continue
        text, named = words(element)
        rows.append({'osm': f"{element['type']}/{number}", 'kind': kind, **look(text, named, KINDS[kind][0], number),
                     **({'toward': TOWARD[number]} if number in TOWARD else {}), **({'at': AT[number]} if number in AT else {}), **({'fixed': FIXED[number]} if number in FIXED else {})})
    for house, (text, door) in SCHOOLS.items():
        rows.append({'osm': house, 'text': text, **SCHOOL_LOOK, **({'at': door} if door else {}),
                     **({'fixed': FIXED[house]} if house in FIXED else {})})
    # After the older boards: whoever comes first takes the better wall.
    for osm, name, kind, emblem, word, house in place_list.places(elements):
        number = int(osm.split('/')[1])
        row = {'osm': osm, 'kind': kind, **look(clean(name or word), bool(name), emblem, number), **({'toward': TOWARD[number]} if number in TOWARD else {})}
        if emblem in place_list.PLAQUE:
            board, ink, trim = SEEN.get(number) or place_list.PLAQUE[emblem]
            row.update(text=clean(name or word), face='russo' if emblem == 'parcel' else 'ptserif', board=board, ink=ink, trim=trim)
        if office := place_list.POST.get(osm):
            row.update(office=office['number'], at=office['door'], **({'fixed': FIXED[number]} if number in FIXED else {}))
        rows.append({**row, **({'house': house} if house else {}), **({'modelled': True} if osm in place_list.MODELLED else {}),
                     **({'fixed': FIXED[osm]} if osm in FIXED else {})})
    return rows


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--world', required=True, type=Path)
    place = parser.parse_args().world / 'map'
    listed = signs(json.loads((place / 'inputs/osm.json').read_text(encoding='utf-8'))['elements'])
    (place / 'signs').mkdir(exist_ok=True)
    (place / 'signs/signs.json').write_text(json.dumps({'signs': listed}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f"signs: {len(listed)}, {sum(r['named'] for r in listed)} with a name")
