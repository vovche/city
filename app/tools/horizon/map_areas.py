"""Areas of OpenStreetMap and crowns of trees as shares of the cells of a square picture."""
import math

import numpy as np
from PIL import Image, ImageDraw

CELLS = 2048
LAT0, LON0 = 50.3115386, 34.8868923
M_LAT, M_LON = 110574.0, 111320.0 * math.cos(math.radians(LAT0))
# Crown radius at scale 1, by species of trees.json, m.
CROWN_M = (2.0, 3.4, 1.3, 2.5, 3.0, 3.4)


def axes(half):
    c = (np.arange(CELLS) + 0.5) * (2 * half / CELLS) - half
    return np.meshgrid(c, c)


def rings_of(element):
    """Closed outer and inner rings of a way or relation, whose members may be pieces of a ring."""
    if element['type'] == 'way':
        return [('outer', element.get('geometry') or [])]
    rings = []
    for role in ('outer', 'inner'):
        pieces = [
            [(p['lon'], p['lat']) for p in m['geometry'] if p]
            for m in element.get('members', [])
            if m.get('role') == role and m.get('geometry')
        ]
        while pieces:
            ring = pieces.pop()
            grown = True
            while grown and ring[0] != ring[-1]:
                grown = False
                for i, piece in enumerate(pieces):
                    if piece[0] == ring[-1] or piece[-1] == ring[-1]:
                        ring += (piece if piece[0] == ring[-1] else piece[::-1])[1:]
                        pieces.pop(i)
                        grown = True
                        break
            rings.append((role, [{'lon': a, 'lat': b} for a, b in ring]))
    return rings


def mapped(elements, half, wanted):
    """Share of every cell covered by the areas whose tags pass `wanted`."""
    fine = CELLS * 2
    picture = Image.new('L', (fine, fine))
    draw = ImageDraw.Draw(picture)
    scale = fine / (2 * half)
    for element in elements:
        if not wanted(element.get('tags') or {}):
            continue
        for role, ring in sorted(rings_of(element), key=lambda r: r[0] != 'outer'):
            if len(ring) > 2:
                draw.polygon(
                    [
                        (
                            ((p['lon'] - LON0) * M_LON + half) * scale,
                            ((LAT0 - p['lat']) * M_LAT + half) * scale,
                        )
                        for p in ring
                    ],
                    fill=255 if role == 'outer' else 0,
                )
    return np.asarray(picture.resize((CELLS, CELLS), Image.BOX)).astype(np.float32) / 255


def crowns(trees, half):
    """Share of every cell under the crowns of single trees."""
    fine = CELLS * 2
    picture = Image.new('L', (fine, fine))
    draw = ImageDraw.Draw(picture)
    scale = fine / (2 * half)
    for x, _, z, size, species, _ in trees:
        r = CROWN_M[species] * size * scale
        if r < 0.5 or abs(x) > half or abs(z) > half:
            continue
        u, v = (x + half) * scale, (z + half) * scale
        draw.ellipse((u - r, v - r, u + r, v + r), fill=255)
    return np.asarray(picture.resize((CELLS, CELLS), Image.BOX)).astype(np.float32) / 255
