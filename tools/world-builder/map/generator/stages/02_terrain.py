# --- terrain -----------------------------------------------------------------
def elevation(lon, lat):
    return dem.elevation(DEM, lon, lat)

RELIEF = {'levels': {}, 'walls': []}
if city_site.RELIEF:
    _relief = np.load(ROOT / 'relief.npz')
    RELIEF = json.loads(str(_relief['meta']))


def build_terrain():
    if city_site.RELIEF:
        return (_relief['heights'].tolist(), 2 * HALF_X / GRID, 2 * HALF_Z / GRID, float(_relief['base']))
    cell_x = 2 * HALF_X / GRID
    cell_z = 2 * HALF_Z / GRID
    heights = []
    for iz in range(GRID + 1):
        row = []
        for ix in range(GRID + 1):
            lon, lat = lonlat(-HALF_X + ix * cell_x, -HALF_Z + iz * cell_z)
            row.append(elevation(lon, lat))
        heights.append(row)
    base = min(min(row) for row in heights)
    heights = [[h - base for h in row] for row in heights]
    return heights, cell_x, cell_z, base
