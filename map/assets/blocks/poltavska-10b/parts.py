"""What hangs on the walls of the block: windows, balconies, loggias, air conditioners, dishes.

Every function takes a `Face` and `full`: False is the light version that stays in the map tile.
"""
import hashlib
import math

PLINTH = 1.5              # m, grey concrete base
FLOOR = 2.8               # m
FLOORS = 12

TILE = 'panel_tile__764236'
GRID = 'plain__d6d2ca'
SALMON = 'plaster_worn__9e5245'
SALMON_OLD = 'plaster_worn__946058'
RIB = 'plaster_worn__d2cec6'
CONCRETE = 'panel_concrete__8e8c86'
WHITE = 'plain__e6e6e0'
WOOD = 'wood_planks__6a4a36'
METAL = 'metal_painted__3c3c3e'
AC = 'metal_painted__dcdcd6'
DARK = 'plain__2a2624'
CURTAINS = ('plain__e4ded0', 'plain__c9b9a0', 'plain__b8c4c0', 'plain__d8cfd4')
CLOTHES = ('plain__d8e0d0', 'plain__b04038', 'plain__4a6890', 'plain__e8e4d8')
GLASS = {True: 'glass__2a343c', False: 'window_glass'}


def chance(*key):
    """A stable number 0..1 of a place."""
    return int.from_bytes(hashlib.sha256(repr(key).encode()).digest()[:4], 'big') / 2 ** 32


def floor_y(floor):
    return PLINTH + floor * FLOOR


def window(face, s, y, width, height, full, key, o=0.0):
    """A pane with its foot at `y`, centred at `s`, in a white or brown frame."""
    frame = WOOD if chance(key, 'frame') < 0.14 else WHITE
    s0, s1 = s - width / 2, s + width / 2
    if not full:
        face.rect(GLASS[full], s0, s1, y, y + height, o + 0.03)
        return
    face.block(frame, s0 - 0.07, s1 + 0.07, y - 0.07, y + height + 0.07, o, o + 0.04)
    face.rect(GLASS[full], s0, s1, y, y + height, o + 0.05)
    sashes = 3 if width > 1.7 else 2
    for i in range(1, sashes):
        x = s0 + width * i / sashes
        face.rect(frame, x - 0.03, x + 0.03, y, y + height, o + 0.06)
    face.rect(frame, s0, s1, y + height * 0.7, y + height * 0.7 + 0.05, o + 0.062)
    face.block(AC, s0 - 0.1, s1 + 0.1, y - 0.12, y - 0.07, o, o + 0.14, 'flrt')
    if chance(key, 'curtain') < 0.45:
        colour = CURTAINS[int(chance(key, 'cloth') * len(CURTAINS))]
        left = chance(key, 'side') < 0.5
        a = s0 + 0.04 if left else s1 - width * 0.4
        face.rect(colour, a, a + width * 0.36, y + 0.04, y + height * 0.68, o + 0.056)


def _glazing(face, s0, s1, y0, y1, o0, o1, kind, full, key):
    """The glazed part of a balcony: a front and two sides standing at `o1`."""
    frame = WOOD if kind == 'wood' else WHITE
    glass = GLASS[full]
    face.rect(glass, s0 + 0.04, s1 - 0.04, y0, y1, o1 - 0.02)
    face.side(glass, s0 + 0.02, y0, y1, o0, o1 - 0.04, -1)
    face.side(glass, s1 - 0.02, y0, y1, o0, o1 - 0.04, 1)
    face.block(frame, s0, s1, y1, y1 + 0.12, o0, o1 + 0.03, 'flrt' if full else 'ft')
    if not full:
        return
    step = {'white': 0.75, 'wood': 0.55, 'old': 0.42, 'blank': 0.9}[kind]
    count = max(2, round((s1 - s0) / step))
    for i in range(count + 1):
        x = s0 + (s1 - s0 - 0.07) * i / count
        face.rect(frame, x, x + (0.07 if i in (0, count) else 0.05), y0, y1, o1)
    face.rect(frame, s0, s1, y0, y0 + 0.06, o1 + 0.005)
    high = 0.68 if kind != 'old' else 0.5
    face.rect(frame, s0, s1, y0 + (y1 - y0) * high, y0 + (y1 - y0) * high + 0.05, o1 + 0.007)
    for s, facing in ((s0, -1), (s1, 1)):
        for o in (o0 + 0.02, (o0 + o1) / 2, o1 - 0.06):
            face.side(frame, s, y0, y1, o, o + 0.06, facing)
    if kind == 'blank':
        face.rect(WHITE, s0 + 0.05, s1 - 0.05, y0 + 0.05, y1 - 0.05, o1 - 0.01)
    elif chance(key, 'curtain') < 0.55:
        colour = CURTAINS[int(chance(key, 'cloth') * len(CURTAINS))]
        a = s0 + 0.1 + chance(key, 'at') * (s1 - s0) * 0.4
        face.rect(colour, a, a + (s1 - s0) * 0.45, y0 + 0.08, y1 - 0.08, o1 - 0.012)


def balcony(face, s0, s1, floor, depth, full, key):
    """One protruding balcony: a painted sheet parapet and usually glazing over it."""
    y = floor_y(floor) - 0.12
    paint = SALMON_OLD if chance(key, 'paint') < 0.3 else SALMON
    pick = chance(key, 'kind')
    kind = ('open' if pick < 0.12 else 'wood' if pick < 0.27 else 'old' if pick < 0.42
            else 'blank' if pick < 0.5 else 'white')
    face.block(paint, s0, s1, y, y + 1.14, 0.0, depth, 'flr')
    if full:
        face.flat(CONCRETE, s0, s1, y, 0.0, depth, up=False)
        face.flat(CONCRETE, s0, s1, y + 1.14, 0.0, depth)
    if kind == 'open':
        door = s0 + (s1 - s0) * 0.3
        window(face, door, y + 0.2, 0.8, 2.1, full, (key, 'door'))
        window(face, s0 + (s1 - s0) * 0.68, y + 0.95, (s1 - s0) * 0.34, 1.35, full, (key, 'win'))
        if full:
            face.block(METAL, s0, s1, y + 1.3, y + 1.34, depth - 0.05, depth, 'ftb')
    else:
        _glazing(face, s0, s1, y + 1.14, y + 2.42, 0.0, depth, kind, full, key)
    if not full:
        return
    face.rect(GRID, s0, s1, y + 0.02, y + 0.1, depth + 0.006)
    if chance(key, 'line') < 0.13:
        for s in (s0 + 0.15, s1 - 0.2):
            face.block(METAL, s, s + 0.04, y + 1.55, y + 1.59, depth, depth + 0.55, 'flrtb')
        face.rect(METAL, s0 + 0.15, s1 - 0.16, y + 1.56, y + 1.575, depth + 0.53)
        if chance(key, 'wash') < 0.45:
            x = s0 + 0.25
            for i in range(3):
                width = 0.3 + chance(key, 'wide', i) * 0.45
                if x + width > s1 - 0.2:
                    break
                cloth = CLOTHES[int(chance(key, 'colour', i) * len(CLOTHES))]
                drop = 0.4 + chance(key, 'drop', i) * 0.5
                face.rect(cloth, x, x + width, y + 1.56 - drop, y + 1.56, depth + 0.54)
                x += width + 0.08


def stack(face, s0, s1, full, key, floors=FLOORS):
    """A column of balconies, two flats side by side, the second one a step shallower."""
    wide = s1 - s0
    for floor in range(floors):
        # The ground floor of a few flats never got a balcony.
        if floor == 0 and chance(key, 'ground') < 0.25:
            window(face, (s0 + s1) / 2, floor_y(0) + 0.85, 1.5, 1.4, full, (key, 0))
            continue
        if wide > 4.0:
            middle = s0 + wide * 0.5
            balcony(face, s0, middle, floor, 0.95, full, (key, floor, 0))
            balcony(face, middle, s1, floor, 0.7, full, (key, floor, 1))
        else:
            balcony(face, s0, s0 + wide * 0.55, floor, 0.9, full, (key, floor, 0))
            balcony(face, s0 + wide * 0.55, s1, floor, 0.66, full, (key, floor, 1))


def loggia(face, s0, s1, full, key, deep=1.1):
    """A column of recessed loggias; the wall leaves this strip open."""
    face.rect(TILE, s0, s1, 0.0, floor_y(0))
    for floor in range(FLOORS):
        y0, y1 = floor_y(floor), floor_y(floor + 1)
        face.rect(CONCRETE, s0, s1, y0, y1, -deep)
        face.side(RIB, s0, y0, y1, -deep, 0.0, 1)
        face.side(RIB, s1, y0, y1, -deep, 0.0, -1)
        face.flat(CONCRETE, s0, s1, y0 + 0.02, -deep, 0.0)
        face.block(CONCRETE, s0, s1, y1 - 0.16, y1, -deep, 0.02, 'fb')
        face.rect(SALMON, s0, s1, y0 - 0.1, y0 + 1.05, 0.05)
        face.flat(CONCRETE, s0, s1, y0 + 1.05, -0.08, 0.05)
        window(face, s0 + 0.7, y0 + 0.05, 0.8, 2.15, full, (key, floor, 'door'), -deep)
        window(face, s1 - 0.95, y0 + 0.9, 1.3, 1.3, full, (key, floor, 'win'), -deep)
        if chance(key, floor, 'glazed') < 0.4:
            face.rect(GLASS[full], s0 + 0.03, s1 - 0.03, y0 + 1.07, y1 - 0.18, 0.0)
            if full:
                for i in range(1, 4):
                    x = s0 + (s1 - s0) * i / 4
                    face.rect(WHITE, x - 0.03, x + 0.03, y0 + 1.07, y1 - 0.18, 0.02)


def air_conditioner(face, s, y):
    face.block(AC, s - 0.42, s + 0.42, y, y + 0.55, 0.05, 0.34, 'flrtb')
    face.rect(DARK, s - 0.3, s + 0.1, y + 0.08, y + 0.47, 0.345)
    face.rect(METAL, s - 0.45, s + 0.45, y - 0.05, y, 0.36)


def dish(face, s, y, radius=0.42):
    """A white satellite dish on a short arm, turned a little aside."""
    face.block(METAL, s - 0.03, s + 0.03, y - 0.03, y + 0.03, 0.0, 0.36, 'lrtb')
    points = [face.at(s + math.cos(a) * radius, y + math.sin(a) * radius,
                      0.36 + math.cos(a) * radius * 0.35)
              for a in (i * math.tau / 12 for i in range(12))]
    centre = face.at(s, y, 0.34)
    normal = (face.out[0] - face.right[0] * 0.35, 0.0, face.out[1] - face.right[1] * 0.35)
    for i in range(0, 12, 2):
        face.mesh.quad(AC, centre, points[i], points[i + 1], points[(i + 2) % 12], normal)
