# --- faces of the mapped cliffs, over the steep terrain cells that carry them ----------------
_walks = unary_union([walk.strip(0.4) for walk in canyon_walks])      # a stair cuts through the rock
_taken = prep(unary_union([road_union_infill, building_union.buffer(1.0), _walks,
                           *(Polygon(item['ring']) for item in city_site.BARE)])) if RELIEF['walls'] else None
shapely.prepare(_walks)
for _wall in RELIEF['walls']:
    for _material, _tri in rock_walls.face(
            _wall, lambda x, z: terrain_at(x, z, heights, cell_x, cell_z), HALF_X, lambda x, z: _taken.intersects(Point(x, z)),
            rock_walls.UNBROKEN if _wall['id'] in city_site.UNBROKEN_CLIFFS else rock_walls.GENTLE):
        if not canyon_walks or not shapely.intersects_xy(_walks, *zip(*[(p[0], p[2]) for p in _tri])).any():
            add_triangle(_material, *_tri)

# --- where the city and the coarse land round it differ in height, rock closes the gap ---------
if RELIEF['walls']:
    for _tri in rock_walls.rim(_relief['edges'], heights, HALF_X):
        add_triangle('cliff_rock', *_tri)
group_uvs.pop('cliff_rock', None)   # the game lays rock by position; the terrain part alone had UVs
