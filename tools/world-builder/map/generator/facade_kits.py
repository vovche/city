"""Validate Okhtyrka kit recipes and optionally draw a procedural atlas preview."""

import argparse
import ast
from hashlib import sha256
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
PREVIEW = Path('/tmp/okhtyrka/facade-atlas.png')
COUNTS = {
    'shell': 6, 'roof': 5, 'facade': 12, 'window': 8, 'door': 4,
    'porch': 3, 'chimney': 2, 'fence': 5, 'gate': 3, 'tree': 5,
    'pole': 2, 'shelter': 2, 'bin': 2, 'car': 3,
}


def select_id(recipe_version, building_id, slot, eligible_ids):
    """Select from a pool already filtered for geometric and semantic fit."""
    ids = sorted(set(eligible_ids))
    if not ids:
        return None
    key = json.dumps(
        [recipe_version, building_id, slot], ensure_ascii=False, separators=(',', ':')
    ).encode('utf-8')
    index = int.from_bytes(sha256(key).digest()[:8], 'big') % len(ids)
    return ids[index]


def exporter_colors():
    # Read the fallback palette without initializing Blender or loading city data.
    module = ast.parse((HERE / 'build_glb.py').read_text(encoding='utf-8'))
    for node in module.body:
        if isinstance(node, ast.Assign) and any(
            isinstance(target, ast.Name) and target.id == 'COLORS' for target in node.targets
        ):
            return ast.literal_eval(node.value)
    raise ValueError('build_glb.py has no COLORS mapping')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate(data, colors):
    require(data['schema_version'] == 1 and data['recipe_version'] and data['schema'],
            'missing schema description or unsupported schema/recipe version')
    atlas = data['atlas']
    require(atlas == dict(size_px=2048, grid=8, gutter_px=8, origin='top-left',
                          order='row-major'), 'unexpected atlas layout')
    selection = data['selection']
    require(selection['algorithm'] == 'sha256-json-utf8-first8-be-modulo' and
            selection['inputs'] == ['recipe_version', 'building_id', 'slot'] and
            selection['rules'], 'invalid selection contract')
    groups = data['items']
    require(groups.keys() == COUNTS.keys() == data['lod'].keys(), 'incorrect categories')
    ids = set()
    cells = set()
    for slot, count in COUNTS.items():
        lod = data['lod'][slot]
        require(lod.keys() == {'LOD0', 'LOD1', 'LOD2'} and all(lod.values()),
                f'{slot}: invalid LOD mapping')
        require(len(groups[slot]) == count, f'{slot}: expected {count} items')
        for item in groups[slot]:
            item_id = item['id']
            require(re.fullmatch(fr'{slot}\.[a-z0-9]+(?:-[a-z0-9]+)*', item_id)
                    and item_id not in ids, f'{item_id}: invalid or duplicate ID')
            ids.add(item_id)
            cell = item['atlas_slot']
            require(type(cell) is int and 0 <= cell < atlas['grid'] ** 2 and cell not in cells,
                    f'{item_id}: invalid or duplicate atlas cell')
            cells.add(cell)
            require(item['materials'] and set(item['materials']) <= colors.keys(),
                    f'{item_id}: unknown or missing exporter material')
            require(item['params'] and item['provenance'] and item['license'],
                    f'{item_id}: missing parameters, provenance or license')
    require('roof.l-gable' in ids, 'missing L-shaped roof')
    for item in groups['facade']:
        params = item['params']
        require(params['pattern'] and len(params['palette']) == 2 and all(
            re.fullmatch(r'#[A-Fa-f0-9]{6}', color) for color in params['palette']
        ), f'{item["id"]}: invalid palette or pattern')
        require(params['window'].startswith('window.') and params['window'] in ids,
                f'{item["id"]}: unknown window')
    for item in groups['gate']:
        fences = item['params']['fences']
        require(fences and all(f.startswith('fence.') and f in ids for f in fences),
                f'{item["id"]}: unknown fence')


def render_preview(data, colors):
    from PIL import Image, ImageDraw

    cell = 96
    grid = data['atlas']['grid']
    image = Image.new('RGB', (cell * grid, cell * grid), '#202226')
    draw = ImageDraw.Draw(image)
    for items in data['items'].values():
        for item in items:
            row, col = divmod(item['atlas_slot'], grid)
            x, y = col * cell, row * cell
            palette = item['params'].get('palette')
            if palette is None:
                # Blender fallback values are linear RGB. Approximate display gamma.
                palette = [tuple(round(channel ** (1 / 2.2) * 255) for channel in colors[name])
                           for name in item['materials']]
            for index, color in enumerate(palette):
                left = x + 4 + index * 88 // len(palette)
                right = x + 3 + (index + 1) * 88 // len(palette)
                draw.rectangle((left, y + 4, right, y + 65), fill=color)
            slot, name = item['id'].split('.')
            draw.text((x + 4, y + 67), slot, fill='#BFC4C8')
            draw.text((x + 4, y + 79), name, fill='white')
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    image.save(PREVIEW)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    from world_paths import shared

    parser.add_argument('--registry', type=Path, default=shared('sources/kits.json'))
    parser.add_argument('--preview', action='store_true', help=f'write {PREVIEW} (requires Pillow)')
    args = parser.parse_args()
    try:
        data = json.loads(args.registry.read_text(encoding='utf-8'))
        colors = exporter_colors()
        validate(data, colors)
        if args.preview:
            render_preview(data, colors)
    except (OSError, ValueError, KeyError, TypeError, AttributeError, ImportError) as exc:
        parser.exit(1, f'facade_kits: {exc}\n')
    print(f'{data["recipe_version"]}: {sum(COUNTS.values())} items')
    for slot, items in data['items'].items():
        print(f'  {slot}: {len(items)}')
    if args.preview:
        print(PREVIEW)


if __name__ == '__main__':
    main()
