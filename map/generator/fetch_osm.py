"""Fetch the Okhtyrka OSM extract used by build_data.py (Overpass, ODbL)."""
import json
import os
from pathlib import Path

import requests

ROOT = Path(os.environ.get('OKHTYRKA_WORK', '/tmp/okhtyrka'))
ROOT.mkdir(parents=True, exist_ok=True)
BBOX = '50.268,34.845,50.358,34.972'
QUERY = f'''[out:json][timeout:180];
(
  way["building"]({BBOX});
  relation["building"]({BBOX});
  way["highway"]({BBOX});
  way["waterway"]({BBOX});
  way["natural"="water"]({BBOX});
  relation["natural"="water"]({BBOX});
  way["landuse"~"residential|industrial|forest|grass|meadow|cemetery|retail|commercial|farmland"]({BBOX});
  way["leisure"~"park|pitch|garden|playground|sports_centre"]({BBOX});
  node["highway"~"traffic_signals|crossing|give_way|stop"]({BBOX});
  node["crossing"]({BBOX});
  node["traffic_calming"]({BBOX});
  way["footway"="crossing"]({BBOX});
  way["highway"="footway"]["footway"="crossing"]({BBOX});
  way["amenity"~"school|kindergarten|college"]({BBOX});
  relation["amenity"~"school|kindergarten|college"]({BBOX});
  node["amenity"~"school|kindergarten"]({BBOX});
  way["railway"~"rail|light_rail|narrow_gauge|disused|abandoned"]({BBOX});
  node["railway"~"station|halt|stop|junction|level_crossing|crossing"]({BBOX});
  way["railway"="platform"]({BBOX});
  way["public_transport"="platform"]({BBOX});
  node["public_transport"="station"]({BBOX});
  way["building"="train_station"]({BBOX});
  node["highway"="bus_stop"]({BBOX});
  node["amenity"~"place_of_worship|hospital|police|fire_station|townhall|library|post_office|bank|pharmacy|cafe|restaurant|fuel|cinema|community_centre|bus_station"]({BBOX});
);
out geom;'''

for url in ('https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'):
    try:
        response = requests.post(
            url,
            data={'data': QUERY},
            timeout=240,
            headers={'User-Agent': 'bell-okhtyrka-experiment/0.1'},
        )
        if response.ok and response.content[:1] == b'{':
            (ROOT / 'osm.json').write_bytes(response.content)
            print(json.dumps({'url': url, 'bytes': len(response.content), 'out': str(ROOT / 'osm.json')}))
            break
    except Exception as error:  # noqa: BLE001
        print(url, error)
else:
    raise SystemExit('Overpass did not return JSON; retry later or use another mirror')
