"""A city may leave out the plates of houses whose number its data lacks; the others keep guessed numbers."""
import json
import re
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from shapely.geometry import box

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'generator'))
import city_site  # noqa: E402

STAGES = HERE.parent / 'generator/stages'
WORLD = HERE.parents[3] / 'world'


def number_of(tags, only_known):
    text = (STAGES / '08_town_houses.py').read_text(encoding='utf-8')
    body = text[text.index('def add_private_house('):text.index('def add_private_house_at(')]
    given = []
    scope = {'math': __import__('math'), 'city_site': SimpleNamespace(ONLY_KNOWN_NUMBERS=only_known, PLATE_SIGNS=city_site.PLATE_SIGNS),
             'add_private_house_at': lambda *args: given.append(args[5])}
    exec(body, scope)
    scope['add_private_house'](box(0, 0, 10, 8), 68, tags)
    return given[0]


def test_only_a_known_number_when_the_city_asks_for_it():
    assert number_of({}, False) == '69'
    assert number_of({}, True) == ''


def test_a_letter_and_a_fraction_only_when_the_city_asks_for_it():
    for text, whole, digits in (('27-Б', '27Б', '27'), ('31 Б/2', '31Б/2', '312'), ('26/1', '26/1', '261'), ('2б', '2Б', '2')):
        assert number_of({'addr:housenumber': text}, True) == whole
        assert number_of({'addr:housenumber': text}, False) == digits
    assert number_of({'addr:housenumber': 'б/н'}, True) == ''


def sign_cells(only_known):
    text = (STAGES / '21_street_furniture.py').read_text(encoding='utf-8')
    scope = {'city_site': SimpleNamespace(ONLY_KNOWN_NUMBERS=only_known, PLATE_SIGNS=city_site.PLATE_SIGNS)}
    exec(text[text.index('SIGN_UV = {'):text.index('def _font(')], scope)
    return scope['SIGN_UV']


def test_every_sign_of_a_plate_has_a_cell_of_its_own():
    usual, more = sign_cells(False), sign_cells(True)
    assert len(usual) == 31 and {k: more[k] for k in usual} == usual
    assert len(set(more.values())) == len(more) == 34 and max(row for _, row in more.values()) == 8
    assert (3, 7) not in more.values()     # the plates «direction of the main road»
    assert all(f'digit{sign}' in more for sign in city_site.PLATE_SIGNS)


def test_a_house_without_a_number_gets_no_plate():
    text = (STAGES / '28_plots.py').read_text(encoding='utf-8')
    calls = [m.start() for m in re.finditer(r"add_number_plate\(\w+, \w+, nx, nz, plot\['number'\]", text)]
    assert len(calls) == 2
    for at in calls:
        assert "if plot['number']:" in text[text.rindex('\n', 0, at - 200):at]


@pytest.mark.parametrize('key, value', [('onlyKnownNumbers', city_site.ONLY_KNOWN_NUMBERS), ('railsOffStreets', city_site.RAILS_OFF_STREETS)])
def test_kamianets_alone_asks_for_it(key, value):
    assert city_site.OKHTYRKA and value is False
    asking = [p.parent.parent.name for p in WORLD.glob('cities/*/map/site.json')
              if json.loads(p.read_text(encoding='utf-8')).get(key)]
    assert asking == ['kamianets']
