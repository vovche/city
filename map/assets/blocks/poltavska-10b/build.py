#!/usr/bin/env python3
"""12-storey tiled panel block, Poltavska 10-Б (way/443075761): full model and tile LOD.

    python3 build.py            writes model.glb, model_lod.glb and their hashes into asset.json

Frame: +x to the north end of the long axis, +z the east face (the one on the owner's photo),
y = 0 the ground. The deck, the parapet and the two lift rooms follow the colliders the game
already has (drive.json, roof-rooms.json), so landing and the fire ladder stay as they were.
Deterministic, standard library only.
"""
import hashlib
import json
from pathlib import Path

from parts import (CONCRETE, DARK, FLOORS, GRID, METAL, RIB, SALMON, TILE, WOOD, air_conditioner,
                   chance, dish, floor_y, loggia, stack, window)
from shapes import Face, Mesh, write_glb

HERE = Path(__file__).resolve().parent
HALF_L, HALF_W = 33.78, 6.15
SETBACK = 0.6             # the north section stands back from the east face
ROOF = 36.44              # deck, m above the ground (the collider top is 36.7)
PARAPET = 36.85
CROWN = 37.5              # white blocks that step the roofline at the section ends
# The lift rooms of roof-rooms.json: x0, x1, z0, z1, top.
ROOMS = ((-17.8, -12.2, -2.0, 1.2, 39.04), (11.7, 17.3, -2.2, 1.0, 39.04))

# A section of the east face from its south end: what stands where, metres along it.
EAST_SOUTH = (('stack', 0.25, 3.7), ('rib', 3.95), ('window', 5.6, 1.5), ('window', 8.4, 1.4),
              ('stack', 10.0, 15.6), ('rib', 16.0), ('loggia', 16.5, 19.5), ('window', 21.2, 1.5),
              ('stack', 22.9, 29.3), ('rib', 29.7), ('window', 31.6, 1.4))
EAST_NORTH = (('rib', 0.3), ('window', 2.0, 1.4), ('stack', 3.6, 9.6), ('window', 11.5, 1.5),
              ('rib', 13.2), ('stack', 13.6, 17.2), ('loggia', 17.7, 20.7), ('window', 22.4, 1.5),
              ('rib', 24.0), ('stack', 24.4, 30.0), ('window', 31.8, 1.5))
# The west face (the entrances) is not on the photo: the same parts, more windows.
WEST = (('window', 2.2, 1.5), ('stack', 4.0, 9.8), ('rib', 10.2), ('window', 12.2, 1.4),
        ('window', 17.0, 1.2), ('window', 21.6, 1.4), ('rib', 23.6), ('stack', 24.0, 29.8),
        ('window', 31.8, 1.5))
DOOR_S = 17.0             # the entrance of a west section


def grid(face, length, holes):
    """White joints of the panels over the tiles."""
    edges = [0.0] + [edge for hole in holes for edge in hole] + [length]
    for floor in range(FLOORS + 1):
        y = floor_y(floor)
        for s0, s1 in zip(edges[::2], edges[1::2]):
            face.rect(GRID, s0, s1, y - 0.035, y + 0.035, 0.012)
    count = round(length / 3.3)
    for i in range(count + 1):
        s = min(length - 0.07, max(0.0, length * i / count - 0.035))
        if not any(a - 0.1 < s < b for a, b in holes):
            face.rect(GRID, s, s + 0.07, floor_y(0), ROOF, 0.014)


def section(face, length, plan, full, name, entrance=None):
    holes = [(item[1], item[2]) for item in plan if item[0] == 'loggia']
    edges = [0.0] + [edge for hole in holes for edge in hole] + [length]
    for s0, s1 in zip(edges[::2], edges[1::2]):
        face.rect(TILE, s0, s1, 0.0, ROOF)
        face.rect(CONCRETE, s0, s1, -0.6, floor_y(0), 0.08)
        face.flat(CONCRETE, s0, s1, floor_y(0), 0.0, 0.08)
    for s0, s1 in holes:
        face.rect(TILE, s0, s1, floor_y(FLOORS), ROOF)
        face.rect(CONCRETE, s0, s1, -0.6, floor_y(0), 0.08)
    grid(face, length, holes)
    for number, item in enumerate(plan):
        key = (name, number)
        kind, s = item[0], item[1]
        if kind == 'stack':
            stack(face, s, item[2], full, key)
        elif kind == 'loggia':
            loggia(face, s, item[2], full, key)
        elif kind == 'rib':
            face.block(RIB, s - 0.2, s + 0.2, 0.0, PARAPET, 0.0, 0.3, 'flrt')
        else:
            for floor in range(FLOORS):
                if entrance is not None and abs(s - entrance) < 0.1:
                    # Stair windows sit between the floors.
                    if floor:
                        window(face, s, floor_y(floor) - 0.3, item[2], 0.9, full, (key, floor))
                    continue
                y = floor_y(floor) + 0.85
                window(face, s, y, item[2], 1.45, full, (key, floor))
                if full and chance(key, floor, 'ac') < 0.13:
                    air_conditioner(face, s + item[2] / 2 + 0.35, y - 0.55)
                if full and chance(key, floor, 'dish') < 0.04:
                    dish(face, s - item[2] / 2 - 0.55, y + 0.5)
    if full:
        for i in range(int(length // 4.2)):
            face.rect(DARK, 2.0 + i * 4.2, 2.45 + i * 4.2, 0.55, 0.85, 0.085)
    if entrance is not None:
        face.rect(DARK, entrance - 1.0, entrance + 1.0, 0.0, 2.3, 0.1)
        face.rect(WOOD if full else METAL, entrance - 0.75, entrance + 0.75, 0.0, 2.15, 0.12)
        face.block(CONCRETE, entrance - 1.6, entrance + 1.6, 2.5, 2.7, 0.0, 1.5, 'flrtb')
    face.block(RIB, 0.0, length, ROOF, PARAPET, -0.25, 0.02, 'ft')
    face.rect(RIB, 0.0, length, ROOF, PARAPET, -0.25)


def end_wall(face, full, key):
    """A blank tiled end: the joints, a painted strip by the corner and peeled patches."""
    width = HALF_W * 2
    face.rect(TILE, 0.0, width, 0.0, ROOF)
    face.rect(CONCRETE, 0.0, width, -0.6, floor_y(0), 0.08)
    face.flat(CONCRETE, 0.0, width, floor_y(0), 0.0, 0.08)
    grid(face, width, [])
    for s0, s1 in ((0.0, 0.6), (width - 0.6, width)):
        face.rect(SALMON, s0, s1, floor_y(0), ROOF, 0.02)
    if full:
        for i in range(70):
            s = (0.05 if i % 2 else width - 0.55) + chance(key, i, 's') * 0.25
            y = floor_y(0) + chance(key, i, 'y') ** 1.3 * (ROOF - 3.0)
            face.rect(RIB, s, s + 0.08 + chance(key, i, 'w') * 0.22,
                      y, y + 0.12 + chance(key, i, 'h') * 0.6, 0.024 + i % 3 * 0.001)
    face.block(RIB, 0.0, width, ROOF, PARAPET, -0.25, 0.02, 'ft')
    face.rect(RIB, 0.0, width, ROOF, PARAPET, -0.25)


def roof(mesh, full):
    mesh.box('roof_felt__4a4844', -HALF_L, 0.0, ROOF - 0.1, ROOF, -HALF_W, HALF_W, 'Y')
    mesh.box('roof_felt__4a4844', 0.0, HALF_L, ROOF - 0.1, ROOF, -HALF_W, HALF_W - SETBACK, 'Y')
    for x0, x1 in ((-HALF_L, -HALF_L + 2.4), (-2.6, -0.02), (0.02, 2.2), (HALF_L - 3.0, HALF_L)):
        front = HALF_W if x1 <= 0 else HALF_W - SETBACK
        for z0, z1 in ((front - 0.45, front + 0.05), (-HALF_W - 0.05, -HALF_W + 0.45)):
            mesh.box(RIB, x0, x1, PARAPET - 0.1, CROWN, z0, z1)
    for x0, x1, z0, z1, top in ROOMS:
        mesh.box(RIB, x0, x1, ROOF, top - 0.15, z0, z1, 'xXzZ')
        mesh.box(CONCRETE, x0 - 0.15, x1 + 0.15, top - 0.15, top, z0 - 0.15, z1 + 0.15)
        mesh.box(DARK, x0 + 0.5, x0 + 1.4, ROOF, ROOF + 1.9, z1, z1 + 0.03, 'Z')
        if full:
            mesh.box(METAL, x1 - 0.5, x1 - 0.45, top, top + 1.8, z0 + 0.4, z0 + 0.45)
            mesh.box(METAL, x1 - 0.9, x1 - 0.05, top + 1.6, top + 1.64, z0 + 0.4, z0 + 0.44)


def block(full):
    mesh = Mesh()
    front = HALF_W - SETBACK
    east_south = Face(mesh, (-HALF_L, HALF_W), (1, 0), (0, 1))
    east_north = Face(mesh, (0.0, front), (1, 0), (0, 1))
    section(east_south, HALF_L, EAST_SOUTH, full, 'es')
    section(east_north, HALF_L, EAST_NORTH, full, 'en')
    # The step between the sections looks north.
    step = Face(mesh, (0.0, HALF_W), (0, -1), (1, 0))
    step.rect(TILE, 0.0, SETBACK, 0.0, ROOF)
    for name, start in (('wn', HALF_L), ('ws', 0.0)):
        west = Face(mesh, (start, -HALF_W), (-1, 0), (0, -1))
        section(west, HALF_L, WEST, full, name, DOOR_S)
    south = Face(mesh, (-HALF_L, -HALF_W), (0, 1), (-1, 0))
    end_wall(south, full, 'south')
    # The north end is as wide as the south one: the fire ladder stands on its middle.
    north = Face(mesh, (HALF_L, HALF_W), (0, -1), (1, 0))
    end_wall(north, full, 'north')
    roof(mesh, full)
    # The photo: dishes and air conditioners on the strips between the balconies.
    for s, floor in ((3.95, 8), (29.7, 3), (16.0, 6)):
        dish(east_south, s, floor_y(floor) + 1.8, 0.55)
    for s, floor in ((3.95, 2), (13.2, 9), (24.0, 1)):
        dish(east_north, s, floor_y(floor) + 1.2, 0.5)
    return mesh


def main():
    meta_path = HERE / 'asset.json'
    meta = json.loads(meta_path.read_text(encoding='utf-8'))
    for key, name, full in (('model', 'model.glb', True), ('lod', 'model_lod.glb', False)):
        mesh = block(full)
        write_glb(HERE / name, mesh)
        blob = (HERE / name).read_bytes()
        meta[key].update(sha256=hashlib.sha256(blob).hexdigest(), triangles=mesh.triangles())
        if key == 'lod':
            meta[key]['bytes'] = len(blob)
        else:
            meta['materials'] = sorted(mesh.groups)
        print(name, mesh.triangles(), 'triangles', len(blob), 'bytes')
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
