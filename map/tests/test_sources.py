"""map/sources and map/edits: file per item, stable ids, conflicts are errors."""
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import edits  # noqa: E402
import sources  # noqa: E402


def put(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value), encoding='utf-8')
    return path


def session(**sections):
    return {'format': edits.FORMAT, 'version': 2, **sections}


def test_repository_sources_and_edits_are_valid():
    for kind in sources.REQUIRED:
        sources.entries(kind)
    edits.merge(edits.session_files())


def test_new_item_gets_a_stable_id_from_its_file_name(tmp_path):
    put(tmp_path / 'roads/my-lane.json', {'kind': 'service', 'points': []})
    first = sources.entries('roads', tmp_path)[0]['osmId']
    put(tmp_path / 'roads/another.json', {'kind': 'service', 'points': []})
    ids = {item['osmId'] for item in sources.entries('roads', tmp_path)}
    assert first < -sources.GENERATED_ID0 and first in ids and len(ids) == 2


@pytest.mark.parametrize('kind, item', [('roads', {'kind': 'service'}), ('no-infill', {'id': 'a', 'poly': []}),
                                        ('road-exceptions', {'x': 1, 'z': 2, 'radius': 3})])
def test_missing_field_names_the_file(tmp_path, kind, item):
    put(tmp_path / kind / 'bad.json', item)
    with pytest.raises(ValueError, match='bad.json'):
        sources.entries(kind, tmp_path)


def test_same_id_twice_is_refused(tmp_path):
    for name in 'ab':
        put(tmp_path / f'areas/{name}.json', {'id': -5, 'tags': {}, 'geometry': []})
    with pytest.raises(ValueError, match='already used by a.json'):
        sources.entries('areas', tmp_path)


def test_parallel_sessions_merge_and_clashing_new_ids_are_renumbered(tmp_path):
    root = tmp_path / 'edits'
    root.mkdir()
    base = put(tmp_path / 'base.json', session())
    one = put(tmp_path / 'one.json', session(trees=[{'id': 't/1', 'x': 1}]))
    two = put(tmp_path / 'two.json', session(trees=[{'id': 't/1', 'x': 2}], buildings=[{'id': 'osm/7', 'dx': 1}]))
    assert edits.add(one, 'park', base, root) == {'new': 1, 'changed': 0, 'removed': 0}
    assert edits.add(two, 'yard', base, root)['new'] == 2
    merged = edits.merge(edits.session_files(root))
    assert [tree['x'] for tree in merged['trees']] == [1, 2]
    assert len({tree['id'] for tree in merged['trees']}) == 2


def test_change_goes_to_the_owning_file_and_a_stale_change_is_refused(tmp_path):
    root = tmp_path / 'edits'
    put(root / 'park.json', session(trees=[{'id': 't/1', 'x': 1}, {'id': 't/2', 'x': 5}]))
    base = put(tmp_path / 'base.json', session(trees=[{'id': 't/1', 'x': 1}, {'id': 't/2', 'x': 5}]))
    changed = put(tmp_path / 'changed.json', session(trees=[{'id': 't/1', 'x': 9}]))
    assert edits.add(changed, 'fix', base, root) == {'new': 0, 'changed': 1, 'removed': 1}
    assert not (root / 'fix.json').exists()
    assert edits.read(root / 'park.json')['trees'] == [{'id': 't/1', 'x': 9}]
    late = put(tmp_path / 'late.json', session(trees=[{'id': 't/1', 'x': 3}, {'id': 't/2', 'x': 5}]))
    with pytest.raises(ValueError, match='t/1'):
        edits.add(late, 'late', base, root)


def test_same_id_in_two_files_is_a_conflict(tmp_path):
    for name in 'ab':
        put(tmp_path / f'{name}.json', session(buildings=[{'id': 'osm/1', 'remove': True}]))
    with pytest.raises(ValueError, match='osm/1'):
        edits.merge(edits.session_files(tmp_path))
