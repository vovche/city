# WT-65 Soviet typology: wall material follows the storey count, not the kit
# lottery. Non-private blocks only; `None` keeps the plain city-kit pick.
BLOCK_KINDS = {'apartments', 'residential', 'yes', 'dormitory'}
# Khrushchyovka row by school No. 3 on Pravdynskyi lane: white silicate brick.
# Batiuka corners (user, 2026-12-17): Batiuka 2 and 3 at Slobidska, Batiuka 7 at Shapovala.
WHITE_BRICK_BLOCKS = {'osm:way:184779855', 'osm:way:184779997',
                      'osm:way:189512031', 'osm:way:184779839', 'osm:way:189512010'}
# School No. 3 itself (Shevchenka 22): white brick, kit roof and windows kept.
WHITE_BRICK_SCHOOL = 'osm:way:362766748'
BRICK_TILE = (2.4, 1.2)
# Blocks photo tiles: the mirrored panel tile represents 6 x 6 m so its joints
# stay 3 m apart (build_block_photo_tiles.py); without photo tiles the
# procedural panel map is a 3 x 3 m tile and nothing changes.
def resolve_panel_tile():
    """One gate for the panel tile size: env and the staged texture report must agree.

    build_brick_textures.py writes brick-textures-report.json into OKHTYRKA_WORK with
    panel_tile_m [6.0, 6.0] exactly when --photo-dir supplied the photo panel tile.
    OKHTYRKA_BLOCK_PHOTO_TILES=1 demands that staged state; a staged photo tile with
    the env unset/0 is the symmetric mismatch (the old silent 1.5 m or 6 m joints).
    """
    env = os.environ.get('OKHTYRKA_BLOCK_PHOTO_TILES')
    if env not in (None, '', '0', '1'):
        raise SystemExit(
            f"OKHTYRKA_BLOCK_PHOTO_TILES={env!r}: use '1' (photo tiles) or '0' (procedural)")
    env_on = env == '1'
    report_path = ROOT / 'brick-textures-report.json'
    staged = None
    if report_path.exists():
        staged = json.loads(report_path.read_text(encoding='utf-8')).get('panel_tile_m')
    if env_on and staged != [6.0, 6.0]:
        raise SystemExit(
            'OKHTYRKA_BLOCK_PHOTO_TILES=1 but the staged brick textures do not carry '
            f'the 6x6 m photo panel tile (brick-textures-report.json panel_tile_m={staged!r}); '
            'rerun build_brick_textures.py --photo-dir <photo tiles> --check into OKHTYRKA_WORK')
    if not env_on and staged == [6.0, 6.0]:
        raise SystemExit(
            'the staged brick textures carry the 6x6 m photo panel tile but '
            'OKHTYRKA_BLOCK_PHOTO_TILES is not 1; export OKHTYRKA_BLOCK_PHOTO_TILES=1 '
            'or regenerate the procedural textures')
    return (6.0, 6.0) if env_on else (3.0, 3.0)


PANEL_TILE = resolve_panel_tile()


def block_tint_variant(base, building_id):
    """Blocks-realism: deterministic per-building tone of a shared wall tile."""
    idx = city_kits.stable_seed(str(building_id)) % 3
    if base == 'brick_white_tex':
        return 'brick_white_tex_b' if idx == 1 else base
    return (base, f'{base}_b', f'{base}_c')[idx]


def soviet_wall_style(kind, levels, building_id):
    """Facade/wall overrides for Soviet blocks (WT-65), or None to keep the kits.

    `levels >= 6` are grey concrete panels, a five-storey block is red brick and
    only the named exceptions and school No. 3 are white brick. The panel branch
    forces a flat roof; the school keeps whatever roof the kit selected.
    Blocks-realism: `blockDetail` switches on the reference-sheet details in
    `add_kit_building` (blind ends, section entrances with canopies, ridge
    stacks / flat-roof vents, parapet railing, fire ladder) and the wall
    texture picks a deterministic tint variant per building.
    """
    if building_id == WHITE_BRICK_SCHOOL:
        return {'facade': 'facade.white-lime', 'window': None,
                'wallTexture': 'brick_white_tex', 'wallTile': BRICK_TILE,
                'flatRoof': False}
    if kind not in BLOCK_KINDS:
        return None
    if levels >= 6:
        return {'facade': 'facade.grey-panel', 'window': 'window.triplet',
                'wallTexture': block_tint_variant('panel_gray_tex', building_id),
                'wallTile': PANEL_TILE, 'flatRoof': True, 'blockDetail': True}
    if levels == 5 and building_id in WHITE_BRICK_BLOCKS:
        return {'facade': 'facade.white-lime', 'window': 'window.double',
                'wallTexture': block_tint_variant('brick_white_tex', building_id),
                'wallTile': BRICK_TILE, 'flatRoof': True, 'blockDetail': True}
    if levels == 5:
        return {'facade': 'facade.red-brick', 'window': 'window.double',
                'wallTexture': block_tint_variant('brick_red_tex', building_id),
                'wallTile': BRICK_TILE,
                'flatRoof': False, 'hipBlock': True, 'blockDetail': True}
    return None


# WT-68: seven schools by photos. Keys are the OSM
# massing ids, `levels` also sets the eave when OSM has no height/levels tag:
#   four of the table entries are mapped only as `amenity=school` grounds, so their
#   styles live on the real school footprint inside the grounds:
#     No. 1  campus 398596046 -> building 184779915 (Перемоги, 2)
#     No. 8  campus 362766749 -> main 446902371 and wing 446902373 (Гоголя, 30а)
#     Gymnasium campus 398593001 -> building 398592909
#   No. 5 has no footprint in OSM, so campus 1112387195 itself is the massing.
# `wallMaterial` is a solid plaster colour, `wallTexture` tiles brick/panels in metres.
SCHOOL_STYLE = {
    # Ліцей No. 1: light blue classical facade, 2 storeys, slate hip roof.
    'osm:way:184779915': {'levels': 2, 'wallMaterial': 'school_blue',
                          'roofKind': 'hip', 'roofMat': 'roof_slate'},
    # Ліцей No. 4: red brick with white arches, 2 storeys, dark metal roof.
    'osm:way:218875337': {'levels': 2, 'wallTexture': 'brick_red_tex', 'wallTile': BRICK_TILE,
                          'roofKind': 'hip', 'roofMat': 'roof_slate_dark'},
    # ЗОШ No. 8: turquoise one-storey school with a slate hip roof.
    'osm:way:446902371': {'levels': 1, 'wallMaterial': 'school_turquoise',
                          'roofKind': 'hip', 'roofMat': 'roof_slate'},
    'osm:way:446902373': {'levels': 1, 'wallMaterial': 'school_turquoise',
                          'roofKind': 'hip', 'roofMat': 'roof_slate'},
    # ЗОШ No. 11: red brick, 2 storeys, dark metal roof.
    'osm:way:199421718': {'levels': 2, 'wallTexture': 'brick_red_tex', 'wallTile': BRICK_TILE,
                          'roofKind': 'hip', 'roofMat': 'roof_slate_dark'},
    # Гімназія: light brick, 2 storeys, slate hip roof.
    'osm:way:398592909': {'levels': 2, 'wallTexture': 'brick_white_tex', 'wallTile': BRICK_TILE,
                          'roofKind': 'hip', 'roofMat': 'roof_slate'},
    # ЗОШ No. 7 (closed), Shevchenka/Peremohy corner: an early-20th-century one-storey
    # red-brick school with a slate hip roof (user, 2026-12-17).
    'osm:way:202371930': {'levels': 1, 'wallTexture': 'brick_red_tex', 'wallTile': BRICK_TILE,
                          'roofKind': 'hip', 'roofMat': 'roof_slate'},
    # Ліцей No. 3: white brick, 3 storeys, flat roof.
    'osm:way:362766748': {'levels': 3, 'wallTexture': 'brick_white_tex', 'wallTile': BRICK_TILE,
                          'roofKind': 'flat', 'roofMat': 'roof_flat'},
}

# Buildings that get a bespoke landmark model instead of the generic/kit massing.
# Unique buildings are standalone assets (docs/assets.md): the model lives in assets/<kind>/<id>/,
# the generator only records the placement; map/generator/assets.py merge adds it to the world GLB.
ASSET_RECORDS = {record['osmId']: record for record in assets.load_assets()}
LANDMARK_IDS = set(ASSET_RECORDS)  # no bespoke recipe, no generic/kit massing
# Panel-9 pilot: assets that replace an existing procedural building but keep the
# same row in buildingIds/buildingAddresses/drive.buildings (byte-identical to the
# additions package: osm-mrr collider, drive.top from asset.json).
ASSET_KEEP_ROW_IDS = {osm_id for osm_id, record in ASSET_RECORDS.items()
                      if record['meta'].get('keepBuildingRow')}
landmark_pending = []
street_frontage = []

building_polys = []
block_polys = []   # multi-storey apartment footprints that get a yard apron / driveway
road_segments = []
green_polys = []
residential_polys = []
farmland_polys = []
surface_polys = {'grass': [], 'park': [], 'cemetery': []}
urban_land_polys = []
drive_buildings = []
# Footprint polygon per drive row (keyed by row object identity: the Microsoft-additions late block
# reorders the same row lists) so concave footprints can emit tight convex parts in drive.json.
drive_row_footprints = {}
building_ids = []   # WT-110: parallel to drive_buildings; None where a row is no editable building
other_edit_targets = set()
building_addresses = {}   # WT-114: id -> 'street house number' where the data has one


def append_drive_building(row, footprint=None):
    """Append a collision row; keep the polygon footprint for building parts."""
    drive_buildings.append(row)
    if footprint is not None:
        drive_row_footprints[id(row)] = footprint

drive_cars = []
kit_cottages = []
drive_streets = []
drive_bumps = []
drive_bridges = []
way_records = []
private_plots = []
buildings = 0
city_kits_built = 0
p0_kits_built = 0
plain_buildings = 0
school_yards = 0
# WT-68: part of the schools are mapped only as `amenity=school` grounds while the
# school itself is a separate unnamed footprint (#1 -> 184779915, Gymnasium ->
# 398592909, No. 8 -> 446902371/446902373). Such an area is a yard: modelling it
# would stack a second mass and a second drive collision over the same school.
SCHOOL_AMENITIES = {'school', 'kindergarten'}
SCHOOL_YARD_MIN_BUILDING = 300.0
school_footprint_points = None


def school_area_is_yard(poly):
    """True when an `amenity=school|kindergarten` area wraps a real building."""
    global school_footprint_points
    if school_footprint_points is None:
        school_footprint_points = []
        for element in osm['elements']:
            if element['type'] != 'way' or 'building' not in (element.get('tags') or {}):
                continue
            footprint = polygon_from(way_points(element.get('geometry')))
            if footprint is not None and footprint.area >= SCHOOL_YARD_MIN_BUILDING:
                school_footprint_points.append(footprint.representative_point())
    return any(poly.contains(point) for point in school_footprint_points)


for element in osm['elements']:
    tags = element.get('tags') or {}
    # Only real building footprints become masses. School grounds (`amenity=school` with no
    # `building`) are campuses, not buildings; modelling them produced giant flat slabs over
    # streets and neighbouring houses, so they are ignored until a real footprint is mapped.
    campus = False
    if 'building' not in tags:
        continue
    polys = []
    if element['type'] == 'way':
        poly = polygon_from(way_points(element.get('geometry')))
        if poly:
            polys.append(poly)
    elif element['type'] == 'relation':
        for ring in relation_outers(element):
            poly = polygon_from(ring)
            if poly:
                polys.append(poly)
    kind = tags.get('building') or ('school' if campus else 'yes')
    height = parse_height(tags, kind)
    material = BUILDING_MAT.get(kind, 'building_default')
    seed = int(element.get('id', 0))
    # WT-110: landmarks and kit records are assets with their own models and take no edit.
    building_id = None
    keep_row = element['type'] == 'way' and element['id'] in ASSET_KEEP_ROW_IDS
    editable = element['type'] == 'way' and (element['id'] not in LANDMARK_IDS or keep_row) \
        and f"osm:way:{element['id']}" not in KIT_RECORDS
    ref = tags.get('_editId') or f"osm/{element['id']}"
    edit = building_edits.get(ref) if editable and not keep_row else None
    if edit is not None:
        if ref in other_edit_targets or len(polys) != 1:
            edit_fail(f'{ref}: ambiguous building target')
        other_edit_targets.add(ref)
        if edit_is_removable(edit):
            print('edit: removed', ref, flush=True)
            continue
        polys = [apply_edit(poly, edit) for poly in polys]
        print('edits: moved', ref, flush=True)
    # WT-112: session colours win over the OSM/typology choice for every kind of building.
    if editable and edit is not None:
        if edit.get('wall'):
            tags['_wall'] = edit['wall']
        if edit.get('roof'):
            tags['_roof'] = edit['roof']
    if editable:
        building_id = ref
        street = ' '.join(str(tags.get('addr:street') or '').split())
        number = ' '.join(str(tags.get('addr:housenumber') or '').split())
        if street or number:
            building_addresses[ref] = ' '.join(part for part in (street, number) if part)
    first_row = len(drive_buildings)
    for poly in polys:
        # WT-129: checked after the edit is applied, so a building cannot be moved into the zone.
        # OKH-G1: landmarks are exempt, the setback used to drop the administration, Knezha and Portal.
        if element['id'] not in LANDMARK_IDS and (
                shapely.intersects_xy(river_limit, poly.centroid.x, poly.centroid.y) or river_limit.intersects(poly)):
            source = (ref if ref.startswith('edit/') else 'landmark' if element['id'] in LANDMARK_IDS
                      else 'kit' if f"osm:way:{element['id']}" in KIT_RECORDS else 'osm')
            river_skipped[source] = river_skipped.get(source, 0) + 1
            continue
        if campus and school_area_is_yard(poly):
            school_yards += 1
            continue
        building_polys.append(poly)
        if kind in BLOCK_KINDS and height >= 12.0 and poly.area >= 250.0:
            block_polys.append((poly, height))
        if element['id'] in LANDMARK_IDS:
            base_h = surface_height(poly, heights, cell_x, cell_z)
            if element['id'] in ASSET_KEEP_ROW_IDS:
                # Keep the additions drive row in its original position (osm-mrr
                # corners, same base, top = base + asset drive.top).
                record = ASSET_RECORDS[element['id']]
                # drive.top is the real main parapet height; rowTop keeps the additions
                # collider row byte-identical when the two differ (school campaign).
                top_h = base_h + record['driveRowTop']
                corners = list(poly.minimum_rotated_rectangle.exterior.coords)[:-1]
                if len(corners) >= 4:
                    append_drive_building(
                        [round(v, 2) for pair in corners[:4] for v in pair]
                        + [round(base_h, 2), round(top_h, 2)], poly)
            landmark_pending.append((element['id'], poly, base_h))
            buildings += 1
            continue
        if KIT_RECORDS:
            kit_key = f'osm:{element["type"]}:{element["id"]}'
            kit_record = KIT_RECORDS.get(kit_key)
            if kit_record is not None:
                add_kit_building(poly, kit_record, footing=footprint_base(poly))
                buildings += 1
                p0_kits_built += 1
                continue
        base_h = surface_height(poly, heights, cell_x, cell_z)
        top_h = base_h + height
        material = tags.get('_wall') or material
        rect = poly.minimum_rotated_rectangle
        private = is_private_house(poly, kind, height, tags)
        if private:
            # add_private_house/add_simple_house append their own drive collision; a second
            # OBB here would duplicate every private plot in drive.json.
            add_private_house(poly, base_h, seed, tags)
            buildings += 1
            continue
        if KIT_CITY and poly.geom_type == 'Polygon':
            coords = list(poly.exterior.coords)[:-1]
            if len(coords) >= 3:
                ring = [[round(x, 2), round(z, 2)] for x, z in coords]
                lengths = [math.hypot(ring[(i + 1) % len(ring)][0] - ring[i][0],
                                      ring[(i + 1) % len(ring)][1] - ring[i][1])
                           for i in range(len(ring))]
                levels_tag = tags.get('building:levels')
                if levels_tag:
                    try:
                        levels = max(1, int(round(float(str(levels_tag).split(';')[0]))))
                    except Exception:
                        levels = max(1, int(height // 3.0))
                else:
                    levels = max(1, int(height // 3.0))
                style_key = f'osm:{element["type"]}:{element["id"]}'
                school = SCHOOL_STYLE.get(style_key)
                if school is not None:
                    # WT-68: the photo storey count wins over a missing or generic tag.
                    levels = school['levels']
                    if not tags.get('height') and not tags.get('building:levels'):
                        height = levels * 3.0 + 0.5
                choice = city_kits.select_city_kits(
                    kind, levels, poly.area, max(lengths), min(lengths),
                    ring_concave(coords)
                    and poly.area / max(poly.convex_hull.area, 1e-6) < 0.94,
                    building_id)
                if choice is not None:
                    if school is not None:
                        # The roof form is part of the photo plan, so pick it before
                        # `build_record` so the ridge height matches `roofKinds`.
                        roof_pool = [kit for kit in city_kits.ROOF_KITS.get(school['roofKind'], ())
                                     if kit in KIT_ITEMS]
                        if roof_pool:
                            choice['roof'] = roof_pool[0]
                            choice['roof_kind'] = school['roofKind']
                    style = soviet_wall_style(kind, levels, style_key)
                    if style is not None:
                        # WT-65 typology wins over the kit lottery; every id below
                        # exists in kits.json, but keep the pick if the registry
                        # ever drops one.
                        if style['facade'] in KIT_ITEMS:
                            choice['facade'] = style['facade']
                        if style['window'] and style['window'] in KIT_ITEMS:
                            choice['window'] = style['window']
                        # WT-135 ASSUMPTION: five-storey red brick gets slate
                        # unless the source specifies a different form.
                        if (style.get('hipBlock') and 'roof.hip' in KIT_ITEMS
                                and tags.get('roof:shape', 'hipped') in ('hip', 'hipped')):
                            choice.update(roof='roof.hip', roof_kind='hip')
                        elif style['flatRoof'] and 'roof.flat' in KIT_ITEMS:
                            choice['roof'] = 'roof.flat'
                            choice['roof_kind'] = 'flat'
                    record = city_kits.build_record(style_key, ring, choice, kind, height)
                    if style and not school and kind in BLOCK_KINDS and levels >= 5:
                        record['blockDetail'] = bool(style.get('blockDetail'))
                        if style.get('hipBlock') and choice['roof_kind'] == 'hip':
                            record['blockChimneys'] = True
                            record['roofMat'] = 'roof_slate'
                        elif choice['roof_kind'] == 'flat':
                            record['parapet'] = True
                            record['overrun'] = levels >= 9
                    if edit is not None and edit.get('wall'):
                        record['wallMaterial'] = edit['wall']
                    if edit is not None and edit.get('roof') and choice.get('roof_kind') != 'flat':
                        record['roofMat'] = edit['roof']
                    if style is not None:
                        record['wallTexture'] = style['wallTexture']
                        record['wallTile'] = list(style['wallTile'])
                    if school is not None:
                        # WT-68: the photo material and roof win over the kit lottery.
                        # `wallMaterial` is a solid plaster colour without atlas UVs;
                        # brick/panel textures keep the WT-65 metre tiling.
                        if school.get('wallMaterial'):
                            record['wallMaterial'] = school['wallMaterial']
                        if school.get('wallTexture'):
                            record['wallTexture'] = school['wallTexture']
                            record['wallTile'] = list(school.get('wallTile') or BRICK_TILE)
                        if choice['roof_kind'] == school['roofKind']:
                            record['roofKind'] = school['roofKind']
                            if school.get('roofMat'):
                                record['roofMat'] = school['roofMat']
                        record['floors'] = school['levels']
                    openings = []
                    footing = footprint_base(poly)
                    add_kit_building(poly, record, openings, footing)
                    base_h = footing[0]
                    street_frontage.append({
                        'ring': ring,
                        'base': base_h,
                        'eave': base_h + height,
                        'floors': levels,
                        'kind': kind,
                        'seed': seed,
                        'cx': poly.centroid.x,
                        'cz': poly.centroid.y,
                        'openings': openings,
                        'blockStyle': style if (style and not school and kind in BLOCK_KINDS
                                                and levels >= 5) else None,
                    })
                    buildings += 1
                    city_kits_built += 1
                    continue
        if rect.geom_type == 'Polygon':
            corners = list(rect.exterior.coords)[:-1]
            if len(corners) >= 4:
                append_drive_building(
                    [round(v, 2) for pair in corners[:4] for v in pair]
                    + [round(base_h, 2), round(top_h, 2)], poly)
        # walls
        coords = list(poly.exterior.coords)[:-1]
        for i in range(len(coords)):
            ax, az = coords[i]; bx, bz = coords[(i + 1) % len(coords)]
            add_triangle(material, (ax, base_h - 0.4, az), (bx, base_h - 0.4, bz), (bx, top_h, bz))
            add_triangle(material, (ax, base_h - 0.4, az), (bx, top_h, bz), (ax, top_h, az))
        fill = poly.area / max(rect.area, 1e-6)
        aspect = 0.0
        if rect.geom_type == 'Polygon':
            rp = list(rect.exterior.coords)[:-1]
            if len(rp) == 4:
                side_a = math.hypot(rp[1][0] - rp[0][0], rp[1][1] - rp[0][1])
                side_b = math.hypot(rp[2][0] - rp[1][0], rp[2][1] - rp[1][1])
                aspect = max(side_a, side_b) / max(min(side_a, side_b), 1e-6)
        roof_mat = tags.get('_roof') or ROOF_MATERIALS[seed % len(ROOF_MATERIALS)]
        if kind in GABLE_KINDS and fill > 0.82 and aspect > 1.15 and height <= 9:
            rise = 1.8 if kind in ('house', 'detached', 'cabin', 'farm', 'barn') else 2.4
            gable_roof(poly, top_h, rise, roof_mat, material, seed)
        elif kind in FLAT_KINDS or fill <= 0.7:
            flat_roof(poly, top_h, tags.get('_roof') or 'roof_flat')
        else:
            rise = 2.0 if kind in GABLE_KINDS else 1.4
            pyramid_roof(poly, top_h, rise, roof_mat)
        buildings += 1
        plain_buildings += 1
    if edit is not None and len(drive_buildings) != first_row + 1:
        edit_fail(f'{ref}: edited building has no unique drive row')
    # WT-110: one row for the whole way; several rows (or none) stay unnamed.
    building_ids.extend([building_id if building_id and len(drive_buildings) == first_row + 1 else None]
                        * (len(drive_buildings) - first_row))

print('buildings', buildings, 'river setback skipped', river_skipped, flush=True)
if school_yards:
    print('school yards skipped', school_yards, flush=True)
if KIT_CITY or KIT_STAGE:
    print('city kits', city_kits_built, 'P0 kits', p0_kits_built,
          'plain buildings', plain_buildings, flush=True)

ROAD_WIDTH = {
    'motorway': 22, 'trunk': 21, 'primary': 18, 'secondary': 15, 'tertiary': 11,
    'residential': 7, 'unclassified': 7, 'service': 6, 'living_street': 7,
    'pedestrian': 6, 'footway': 3.0, 'path': 2.6, 'cycleway': 3.2, 'track': 4.0, 'steps': 3.0,
}
ROAD_MAT = {
    'motorway': 'road_major', 'trunk': 'road_major', 'primary': 'road_major',
    'secondary': 'road_minor', 'tertiary': 'road_minor', 'residential': 'road_minor',
    'unclassified': 'road_minor', 'service': 'road_service', 'living_street': 'road_minor',
    'pedestrian': 'road_service', 'footway': 'path', 'path': 'path', 'cycleway': 'path',
    'track': 'path', 'steps': 'path',
}
assert all(ROAD_MAT[_k] == _v for _k, _v in EDIT_ROAD_DEFAULT_SURFACE.items()), 'EDIT_ROAD_DEFAULT_SURFACE drifted from ROAD_MAT'

def road_material(tags, kind, pts):
    """Surface of an OSM road from its own tags and highway class (no photographic fallback)."""
    if tags.get('_material'):
        return tags['_material']
    if kind in ('footway', 'path', 'cycleway', 'steps', 'pedestrian'):
        return 'path'
    surface = str(tags.get('surface') or '').lower()
    if surface in ('dirt', 'earth', 'ground', 'grass', 'sand', 'mud', 'woodchips'):
        return 'road_dirt'
    if surface in ('gravel', 'compacted', 'pebblestone', 'fine_gravel'):
        return 'road_gravel'
    if surface in ('concrete', 'concrete:plates', 'paving_stones'):
        return 'road_concrete'
    if kind == 'track':
        return 'road_gravel' if surface in ('asphalt', 'paved', 'chipseal') else 'road_dirt'
    if kind == 'service':
        return 'road_service'
    return ROAD_MAT.get(kind, 'road_minor')

ROAD_LIFT = {
    'motorway': 0.20, 'trunk': 0.20, 'primary': 0.20, 'secondary': 0.17,
    'tertiary': 0.16, 'residential': 0.13, 'unclassified': 0.12, 'living_street': 0.12,
    'service': 0.10, 'pedestrian': 0.10, 'footway': 0.06, 'path': 0.05,
    'cycleway': 0.06, 'track': 0.05, 'steps': 0.05,
}
