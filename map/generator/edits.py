"""Editor sessions of the map: every file in map/edits/ is applied by the generator.

    python3 map/generator/edits.py add <okhtyrka.edits> <slug>    import a file saved in /build
    python3 map/generator/edits.py check                          merge everything, report conflicts

The editor saves the applied session plus the new changes. `add` compares the file with the session
of the package it was drawn on (`--base`, the local package by default), so map/edits/<slug>.json
gets only the new entries. Changed and removed entries are updated in the file that owns them, and
new ids that another file already took are renumbered. Format: map/edits.md.
"""
import argparse
import json
import os
import re
import sys
import zlib
from pathlib import Path

MAP = Path(__file__).resolve().parents[1]
EDITS = MAP / 'edits'
DEFAULT_BASE = MAP.parent / 'app/public/okhtyrka/edits.applied.json'
FORMAT = 'bell-okhtyrka.edits'
SECTIONS = ('buildings', 'added', 'fences', 'trees', 'roads', 'zones')
# Ids made in the editor: edit/<n>, f/<n>, t/<n>, r/<n>, z/<n>. r and z must stay below 100000.
OWN_ID = re.compile(r'^(edit|f|t|r|z)/(\d+)$')
ID_BLOCKS, ID_BLOCK = 990, 100


def _unique(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            raise ValueError(f'duplicate key "{key}"')
        out[key] = value
    return out


def read(path):
    try:
        doc = json.loads(Path(path).read_text(encoding='utf-8'), object_pairs_hook=_unique)
    except ValueError as error:
        raise ValueError(f'{Path(path).name}: {error}') from None
    if not isinstance(doc, dict) or doc.get('format') != FORMAT:
        raise ValueError(f'{Path(path).name}: expected format "{FORMAT}"')
    return doc


def session_files(root=EDITS):
    return sorted(Path(root).glob('*.json'))


def merge(files):
    """One session from all files; the same id in two files is a conflict, never "last one wins"."""
    owner, out = {}, {'format': FORMAT, 'version': 1}
    for path in files:
        doc = read(path)
        out['version'] = max(out['version'], doc.get('version', 1))
        for section in SECTIONS:
            for row in doc.get(section, []):
                key = (section, row.get('id'))
                if key in owner:
                    raise ValueError(f'{path.name} and {owner[key]} both have {row.get("id")}')
                owner[key] = path.name
                out.setdefault(section, []).append(row)
    return out


def session_bytes():
    """Bytes of the session to build with, or None.

    `OKHTYRKA_EDITS` names one session file instead of map/edits; empty means no session at all.
    A single file is used byte for byte: the package ships that copy as edits.applied.json.
    """
    chosen = os.environ.get('OKHTYRKA_EDITS')
    if chosen == '':
        return None
    if chosen:
        path = Path(chosen)
        return path.read_bytes() if path.exists() else None
    files = session_files()
    if len(files) < 2:
        return files[0].read_bytes() if files else None
    return (json.dumps(merge(files), ensure_ascii=False, indent=1) + '\n').encode('utf-8')


def _write(path, doc):
    path.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


def _rename(value, names):
    if isinstance(value, dict):
        return {key: _rename(item, names) for key, item in value.items()}
    if isinstance(value, list):
        return [_rename(item, names) for item in value]
    return names.get(value, value) if isinstance(value, str) else value


def _new_names(rows, slug, taken):
    """Ids for new rows whose own id is taken, from a block picked by the file name."""
    names = {}
    number = (zlib.crc32(slug.encode()) % ID_BLOCKS + 10) * ID_BLOCK
    for row in rows:
        match = OWN_ID.match(str(row.get('id')))
        if not match or row['id'] not in taken:
            continue
        while f'{match[1]}/{number}' in taken or f'{match[1]}/{number}' in names.values():
            number += 1
        names[row['id']] = f'{match[1]}/{number}'
    return names


def add(source, slug, base=None, root=EDITS):
    """Imports a saved session; returns (new, changed, removed) counts."""
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]*', slug):
        raise ValueError('the name must be lowercase latin letters, digits and dashes')
    root = Path(root)
    target = root / f'{slug}.json'
    if target.exists():
        raise ValueError(f'{target.name} already exists')
    saved = read(source)
    drawn_on = read(base) if base and Path(base).exists() else {}
    files = {path: read(path) for path in session_files(root)}
    owner = {(section, row['id']): (path, row) for path, doc in files.items()
             for section in SECTIONS for row in doc.get(section, [])}

    fresh, touched = {}, set()
    counts = {'new': 0, 'changed': 0, 'removed': 0}
    for section in SECTIONS:
        before = {row['id']: row for row in drawn_on.get(section, [])}
        after = {row['id']: row for row in saved.get(section, [])}
        for ident, row in after.items():
            if ident in before and row == before[ident]:
                continue
            held = owner.get((section, ident))
            if ident in before or (section == 'buildings' and held):
                if held is None:
                    raise ValueError(f'{ident} was removed from map/edits after this session was drawn')
                if held[1] != before.get(ident, held[1]) and held[1] != row:
                    raise ValueError(f'{ident} was also changed in {held[0].name}: merge by hand')
                held[1].clear()
                held[1].update(row)
                touched.add(held[0])
                counts['changed'] += 1
            else:
                fresh.setdefault(section, []).append(row)
                counts['new'] += 1
        for ident in before.keys() - after.keys():
            held = owner.get((section, ident))
            if held:
                files[held[0]][section].remove(held[1])
                touched.add(held[0])
                counts['removed'] += 1

    taken = {ident for _, ident in owner}
    names = _new_names([row for rows in fresh.values() for row in rows], slug, taken)
    for path in touched:
        _write(path, files[path])
    if fresh:
        doc = {'format': FORMAT, 'version': saved.get('version', 1)}
        if 'base' in saved:
            doc['base'] = saved['base']
        _write(target, {**doc, **_rename(fresh, names)})
    merge(session_files(root))
    return counts


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    commands = parser.add_subparsers(dest='command', required=True)
    commands.add_parser('check')
    adding = commands.add_parser('add')
    adding.add_argument('session')
    adding.add_argument('slug')
    adding.add_argument('--base', default=str(DEFAULT_BASE))
    args = parser.parse_args()
    try:
        if args.command == 'add':
            print(f'map/edits/{args.slug}.json:', add(args.session, args.slug, args.base))
        else:
            merged = merge(session_files())
            print('edits:', {name: len(merged[name]) for name in SECTIONS if name in merged} or 'none')
    except (ValueError, OSError) as error:
        sys.exit(f'map edits: {error}')


if __name__ == '__main__':
    main()
