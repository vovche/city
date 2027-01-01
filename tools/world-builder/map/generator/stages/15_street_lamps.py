MAIN_ROAD_KINDS = ('motorway', 'trunk', 'primary', 'secondary', 'tertiary')
LOCAL_ROAD_KINDS = ('residential', 'unclassified', 'living_street')
SIDEWALK_EXTRA = 2.2  # sidewalk width on main roads, m (1.6 m on local streets)

def way_side(rec, salt=0):
    """Deterministic +-1 side of a way (hash of the OSM id), stable across passes."""
    key = (int(rec.get('id') or 0) * 2654435761 + salt * 40503 + len(rec['pts']) * 97) & 0xffffffff
    key ^= key >> 15
    key = (key * 2246822519) & 0xffffffff
    return 1 if (key >> 17) & 1 else -1

def road_verge_offset(rec):
    """Distance from the centreline to a verge pole just behind the sidewalk."""
    extra = SIDEWALK_EXTRA if rec['kind'] in ('motorway', 'trunk', 'primary', 'secondary') else 1.6
    return rec.get('drawWidth', rec['width']) / 2 + extra + 0.35

# Street lamps: main streets are lit first (one arm every ~100 m), local streets
# keep a sparser ~150 m spacing; both passes are thinned evenly to a triangle cap.
lamp_sites = []
lamp_site_cells = {}

def gather_lamps(kinds, spacing, height, salt):
    found = []
    cells = {}
    for rec in way_records:
        if rec['kind'] not in kinds or len(rec['pts']) < 2:
            continue
        side = way_side(rec, salt)
        offset = side * road_verge_offset(rec)
        for x, z, tx, tz in props_kit.sample_offset_line(rec['pts'], spacing, offset):
            if blocked(x, z) or bare_front is not None and bare_front.contains(Point(x, z)):
                continue
            cell = (int(x // 5), int(z // 5))
            if any(math.hypot(x - px, z - pz) < 10.0
                   for ix in (cell[0] - 1, cell[0], cell[0] + 1)
                   for iz in (cell[1] - 1, cell[1], cell[1] + 1)
                   for px, pz in cells.get((ix, iz), ())):
                continue
            cells.setdefault(cell, []).append((x, z))
            found.append((x, z, tx, tz, side, height))
    return found

def thin_even(items, cap):
    if len(items) <= cap:
        return items
    stride = len(items) / cap
    return [items[int(k * stride)] for k in range(cap)]

lamps = 0
lamp_posts = []   # drawn by 29_a_gate_ways.py, once the gates are known
lamp_candidates = (thin_even(gather_lamps(MAIN_ROAD_KINDS, 100, 6.8, 11), 600)
                   + thin_even(gather_lamps(LOCAL_ROAD_KINDS, 150, 6.0, 23), 300))
if OLD_QUARTERS:                      # lanterns, closer together, in the old quarters
    material_paints[old_streets.LANTERN_IRON] = old_streets.LANTERN_IRON.rsplit('__', 1)[1]
    _inside = lambda x, z: any(quarter.contains(Point(x, z)) for quarter, _ in OLD_QUARTERS)
    _modelled = [Polygon(place['ring']) for place in city_site.MODELLED_LANTERNS]
    lamp_candidates = [c for c in lamp_candidates if not _inside(*c[:2])]
    for x, z, tx, tz, side, height in gather_lamps((*MAIN_ROAD_KINDS, *LOCAL_ROAD_KINDS), OLD_LAMP_SPACING_M, 4.4, 37):
        if _inside(x, z) and not any(place.contains(Point(x, z)) for place in _modelled):
            old_streets.lantern(add_triangle, x, z, terrain_at(x, z, heights, cell_x, cell_z), tx, tz)
            lamp_sites.append((x, z))
            lamp_site_cells.setdefault((int(x // 5), int(z // 5)), []).append((x, z))
            lamps += 1
for x, z, tx, tz, side, height in lamp_candidates:
    lamp_posts.append((x, z, tx, tz, side, height))
    lamp_sites.append((x, z))
    lamp_site_cells.setdefault((int(x // 5), int(z // 5)), []).append((x, z))
    lamps += 1

trees = 0
def add_octa(material, cx, base, cz, rx, ry, cy):
    center = base + cy
    top = (cx, center + ry, cz)
    bottom = (cx, center - ry, cz)
    eq = [
        (cx + rx, center, cz), (cx, center, cz + rx),
        (cx - rx, center, cz), (cx, center, cz - rx),
    ]
    for i in range(4):
        add_triangle(material, eq[i], eq[(i + 1) % 4], top)
        add_triangle(material, bottom, eq[(i + 1) % 4], eq[i])
