"""Tree heights and land cover round Kamianets-Podilskyi, read as windows of public rasters.

    python fetch_land.py --world world/cities/kamianets

inputs/kamianets-chm-v2.npz   Meta & WRI canopy height v2, CC BY 4.0
inputs/land-cover.png         ESA WorldCover 2021 v200, CC BY 4.0: classes on the square of the far land
"""
import argparse
import json
import math
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image

COVER = ('https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/'
         'ESA_WorldCover_10m_2021_v200_N48E024_Map.tif')
CANOPY = 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/{}.tif'
SIDE_PX = 2048


def quadkey(lat, lon, level=9):
    n = 2 ** level
    x = int((lon + 180) / 360 * n)
    y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    return ''.join(str((x >> k & 1) + 2 * (y >> k & 1)) for k in range(level - 1, -1, -1))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--world', required=True, type=Path)
    world = parser.parse_args().world.resolve()
    os.environ['WORLD_ROOT'] = str(world)
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.windows import from_bounds

    import fetch_meta_canopy

    site = json.loads((world / 'map/site.json').read_text(encoding='utf-8'))
    m_lon = 111320.0 * math.cos(math.radians(site['lat0']))
    inputs = world / 'map/inputs'

    def bounds(reach):
        return (site['lon0'] - reach / m_lon, site['lat0'] - reach / 110574.0,
                site['lon0'] + reach / m_lon, site['lat0'] + reach / 110574.0)

    west, south, east, north = bounds(site['farHalfM'])
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', AWS_NO_SIGN_REQUEST='YES', GDAL_HTTP_TIMEOUT='60'):
        with rasterio.open('/vsicurl/' + COVER) as source:
            window = from_bounds(west, south, east, north, source.transform)
            cover = source.read(1, window=window, out_shape=(SIDE_PX, SIDE_PX), resampling=Resampling.nearest)
    Image.fromarray(cover).save(inputs / 'land-cover.png', optimize=True)
    print('land cover', {int(k): int(v) for k, v in zip(*np.unique(cover, return_counts=True))})

    west, south, east, north = bounds(site['halfM'] + 40)
    out = inputs / 'kamianets-chm-v2.npz'
    print(fetch_meta_canopy.fetch_meta_canopy(
        out, url=CANOPY.format(quadkey(site['lat0'], site['lon0'])),
        lat_min=south, lat_max=north, lon_min=west, lon_max=east))
    fetch_meta_canopy.crop_path_for(out).unlink(missing_ok=True)
