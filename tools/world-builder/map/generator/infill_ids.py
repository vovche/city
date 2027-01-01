"""Permanent identities for private houses, independent of candidate traversal and filtering."""
import hashlib
import json
from pathlib import Path

import city_site
from world_paths import WORLD_MAP

BASE = WORLD_MAP / 'measured/infill-base.json'
BASE_SHA256 = '38a1bd1c818e38c59698843f686c958c9848d20a9935f825c6337cfde9ae3a23'
REGISTRY = {'version': 1, 'base': 'M53', 'sha256': BASE_SHA256}


def load_base():
    if not city_site.OKHTYRKA:
        return []   # numbered ids exist only where houses were numbered before M53
    raw = BASE.read_bytes()
    if hashlib.sha256(raw).hexdigest() != BASE_SHA256:
        raise SystemExit(f'{BASE}: unexpected base, refusing to remap legacy infill ids')
    data = json.loads(raw)
    if data['version'] != REGISTRY['version'] or data['base'] != REGISTRY['base']:
        raise SystemExit(f'{BASE}: unsupported registry version')
    return data['rows']


def new_id(way, side, x_mm, z_mm):
    """Lossless decimal encoding. The suffix is an opaque string, not a JS number.

    A sign, the absolute way id, one side digit, and two fixed-width biased coordinates.
    No allocation counter, cross-session hash collisions or overlap with M53 numbers.
    """
    if not (-10_000_000 <= x_mm < 10_000_000 and -10_000_000 <= z_mm < 10_000_000):
        raise SystemExit(f'infill on way {way}: site outside the registry grid')
    return (f'infill/{1 if way > 0 else 2}{abs(way)}{int(side > 0)}'
            f'{x_mm + 10_000_000:08d}{z_mm + 10_000_000:08d}')


class InfillIds:
    def __init__(self, rows):
        self.legacy = {}
        self.claimed = set()
        for number, way, side, x, z in rows:
            key = way, side, x, z
            if key in self.legacy or number != len(self.legacy) + 1 or side not in (-1, 1) or not way:
                raise SystemExit(f'infill/{number}: ambiguous base row {key}')
            self.legacy[key] = f'infill/{number}'

    def claim(self, way, side, x, z):
        """Bind before applying any alignment, removal, movement, or material override."""
        if type(way) is not int or not way or side not in (-1, 1):
            raise SystemExit(f'infill: invalid source way {way}, side {side}')
        key = way, side, round(x * 1000), round(z * 1000)
        ref = self.legacy.get(key) or new_id(*key)
        if ref in self.claimed:
            raise SystemExit(f'{ref}: ambiguous infill site {key}')
        self.claimed.add(ref)
        return ref

    def validate(self, edits, other_targets):
        missing = edits.keys() - self.claimed - other_targets
        if missing:
            raise SystemExit('building edits: absent or non-editable target(s): ' + ', '.join(sorted(missing)))
