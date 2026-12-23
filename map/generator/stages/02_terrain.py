# --- terrain -----------------------------------------------------------------
Z = 15

def tile_index(lon, lat, z=Z):
    n = 2 ** z
    x = (lon + 180.0) / 360.0 * n
    y = (1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * n
    return x, y

def tile_url(x, y):
    return f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png'

_TILES = {}
def get_tile(x, y):
    if (x, y) in _TILES:
        return _TILES[(x, y)]
    path = DEM / f'{x}_{y}.png'
    if not path.exists():
        for attempt in range(3):
            try:
                res = requests.get(tile_url(x, y), timeout=60, headers={'User-Agent': 'bell-okhtyrka/0.1'})
                if res.ok:
                    path.write_bytes(res.content)
                    break
            except Exception:
                time.sleep(1)
    if not path.exists():
        return None
    image = Image.open(path).convert('RGB')
    tile = np.asarray(image, dtype=np.float32)
    _TILES[(x, y)] = tile
    return tile

def elevation(lon, lat):
    px, py = tile_index(lon, lat)
    tx, ty = int(math.floor(px)), int(math.floor(py))
    fx, fy = (px - tx) * 256.0 - 0.5, (py - ty) * 256.0 - 0.5
    ix, iy = int(math.floor(fx)), int(math.floor(fy))
    def sample(txx, tyy, sx, sy):
        tile = get_tile(txx, tyy)
        if tile is None:
            return None
        sx = min(max(sx, 0), 255); sy = min(max(sy, 0), 255)
        r, g, b = tile[int(sy), int(sx)]
        return float(r) * 256.0 + float(g) + float(b) / 256.0 - 32768.0
    x0, y0 = ix, iy
    x1, y1 = ix + 1, iy + 1
    values = [sample(tx, ty, x0, y0), sample(tx, ty, x1, y0), sample(tx, ty, x0, y1), sample(tx, ty, x1, y1)]
    if any(v is None for v in values):
        return 0.0
    v00, v10, v01, v11 = values
    wx, wy = fx - ix, fy - iy
    return (v00 * (1 - wx) + v10 * wx) * (1 - wy) + (v01 * (1 - wx) + v11 * wx) * wy

def build_terrain():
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
