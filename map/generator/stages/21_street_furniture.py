# --- street furniture: crossings, lights, signs, school safety -----------------
SIGN_ATLAS = ROOT / 'sign-atlas.png'
ATLAS_COLS, ATLAS_ROWS, ATLAS_CELL = 4, 8, 256
SIGN_GUTTER_PX = 2
FONT_PATH = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
atlas = Image.new('RGBA', (ATLAS_COLS * ATLAS_CELL, ATLAS_ROWS * ATLAS_CELL), (0, 0, 0, 0))
ad = ImageDraw.Draw(atlas)
SIGN_UV = {
    '50': (0, 0), '30': (1, 0), 'children': (2, 0), 'crossing': (3, 0),
    'give_way': (0, 1), 'stop': (1, 1), 'main': (2, 1), 'no_entry': (3, 1),
    'station': (0, 2), 'bus': (1, 2), 'hospital': (2, 2), 'police': (3, 2),
    'fire': (0, 3), 'bank': (1, 3), 'pharmacy': (2, 3), 'cafe': (3, 3),
    'digit0': (0, 4), 'digit1': (1, 4), 'digit2': (2, 4), 'digit3': (3, 4),
    'digit4': (0, 5), 'digit5': (1, 5), 'digit6': (2, 5), 'digit7': (3, 5),
    'digit8': (0, 6), 'digit9': (1, 6),
    'rail_approach_1': (2, 6), 'rail_approach_2': (3, 6), 'rail_approach_3': (0, 7),
}

def _font(size):
    return ImageFont.truetype(FONT_PATH, size)

def _cell(col, row):
    return col * ATLAS_CELL, row * ATLAS_CELL

def _circle_sign(col, row, text):
    x0, y0 = _cell(col, row)
    cx, cy = x0 + 128, y0 + 128
    ad.ellipse([cx - 120, cy - 120, cx + 120, cy + 120], fill=(201, 35, 42, 255))
    ad.ellipse([cx - 92, cy - 92, cx + 92, cy + 92], fill=(248, 246, 240, 255))
    ad.text((cx, cy), text, font=_font(116), fill=(22, 22, 22, 255), anchor='mm')

def _children_sign(col, row):
    x0, y0 = _cell(col, row)
    cx = x0 + 128
    ad.polygon([(cx, y0 + 14), (x0 + 10, y0 + 232), (x0 + 246, y0 + 232)], fill=(201, 35, 42, 255))
    ad.polygon([(cx, y0 + 50), (x0 + 44, y0 + 208), (x0 + 212, y0 + 208)], fill=(248, 246, 240, 255))

    def figure(fx, fy, scale):
        ink = (24, 24, 24, 255)
        ad.ellipse([fx - 10 * scale, fy - 54 * scale, fx + 10 * scale, fy - 34 * scale], fill=ink)
        ad.line([(fx, fy - 32 * scale), (fx - 3 * scale, fy + 6 * scale)], fill=ink, width=int(9 * scale))
        ad.line([(fx - 1 * scale, fy - 20 * scale), (fx + 17 * scale, fy - 4 * scale)], fill=ink, width=int(7 * scale))
        ad.line([(fx - 1 * scale, fy - 20 * scale), (fx - 19 * scale, fy - 4 * scale)], fill=ink, width=int(7 * scale))
        ad.line([(fx - 3 * scale, fy + 6 * scale), (fx + 13 * scale, fy + 36 * scale)], fill=ink, width=int(9 * scale))
        ad.line([(fx - 3 * scale, fy + 6 * scale), (fx - 20 * scale, fy + 34 * scale)], fill=ink, width=int(9 * scale))

    figure(cx - 28, y0 + 166, 1.0)
    figure(cx + 28, y0 + 158, 1.05)

def _crossing_sign(col, row):
    x0, y0 = _cell(col, row)
    ad.rounded_rectangle([x0 + 8, y0 + 8, x0 + 248, y0 + 248], radius=22, fill=(20, 86, 164, 255))
    ad.polygon([(x0 + 128, y0 + 32), (x0 + 30, y0 + 220), (x0 + 226, y0 + 220)], fill=(248, 246, 240, 255))
    ink = (24, 24, 24, 255)
    for i in range(4):
        ad.rectangle([x0 + 76 + i * 26, y0 + 190, x0 + 76 + i * 26 + 13, y0 + 208], fill=ink)
    ad.ellipse([x0 + 118, y0 + 88, x0 + 138, y0 + 108], fill=ink)
    ad.line([(x0 + 128, y0 + 108), (x0 + 128, y0 + 158)], fill=ink, width=10)
    ad.line([(x0 + 128, y0 + 158), (x0 + 107, y0 + 190)], fill=ink, width=9)
    ad.line([(x0 + 128, y0 + 158), (x0 + 149, y0 + 190)], fill=ink, width=9)
    ad.line([(x0 + 128, y0 + 122), (x0 + 104, y0 + 144)], fill=ink, width=8)
    ad.line([(x0 + 128, y0 + 122), (x0 + 152, y0 + 144)], fill=ink, width=8)

def _give_way_sign(col, row):
    x0, y0 = _cell(col, row)
    ad.polygon([(x0 + 10, y0 + 28), (x0 + 246, y0 + 28), (x0 + 128, y0 + 238)], fill=(201, 35, 42, 255))
    ad.polygon([(x0 + 46, y0 + 54), (x0 + 210, y0 + 54), (x0 + 128, y0 + 196)], fill=(248, 246, 240, 255))

def _octagon(cx, cy, radius):
    return [
        (cx + radius * math.cos(math.pi / 8 + i * math.pi / 4),
         cy + radius * math.sin(math.pi / 8 + i * math.pi / 4))
        for i in range(8)
    ]

def _stop_sign(col, row):
    x0, y0 = _cell(col, row)
    cx, cy = x0 + 128, y0 + 128
    ad.polygon(_octagon(cx, cy, 120), fill=(201, 35, 42, 255))
    ad.text((cx, cy), 'STOP', font=_font(58), fill=(248, 246, 240, 255), anchor='mm')

def _main_road_sign(col, row):
    x0, y0 = _cell(col, row)
    cx, cy = x0 + 128, y0 + 128
    ad.polygon([(cx, cy - 120), (cx + 120, cy), (cx, cy + 120), (cx - 120, cy)], fill=(248, 246, 240, 255))
    ad.polygon([(cx, cy - 96), (cx + 96, cy), (cx, cy + 96), (cx - 96, cy)], fill=(240, 196, 42, 255))

def _no_entry_sign(col, row):
    x0, y0 = _cell(col, row)
    cx, cy = x0 + 128, y0 + 128
    ad.ellipse([cx - 118, cy - 118, cx + 118, cy + 118], fill=(201, 35, 42, 255))
    ad.rectangle([cx - 82, cy - 18, cx + 82, cy + 18], fill=(248, 246, 240, 255))

def _station_sign(col, row):
    x0, y0 = _cell(col, row)
    ad.rounded_rectangle([x0 + 8, y0 + 8, x0 + 248, y0 + 248], radius=20, fill=(20, 86, 164, 255))
    ink = (248, 246, 240, 255)
    # train front
    ad.rounded_rectangle([x0 + 48, y0 + 38, x0 + 208, y0 + 160], radius=16, fill=ink)
    ad.rectangle([x0 + 66, y0 + 58, x0 + 190, y0 + 104], fill=(20, 86, 164, 255))
    ad.rectangle([x0 + 72, y0 + 116, x0 + 96, y0 + 134], fill=ink)
    ad.rectangle([x0 + 160, y0 + 116, x0 + 184, y0 + 134], fill=ink)
    ad.rectangle([x0 + 44, y0 + 160, x0 + 212, y0 + 172], fill=(30, 30, 30, 255))
    ad.text((x0 + 128, y0 + 205), 'ВОКЗАЛ', font=_font(40), fill=ink, anchor='mm')

def _bus_sign(col, row):
    x0, y0 = _cell(col, row)
    ad.rounded_rectangle([x0 + 8, y0 + 8, x0 + 248, y0 + 248], radius=20, fill=(20, 86, 164, 255))
    ink = (248, 246, 240, 255)
    ad.rounded_rectangle([x0 + 32, y0 + 40, x0 + 224, y0 + 164], radius=16, fill=ink)
    ad.rectangle([x0 + 46, y0 + 56, x0 + 210, y0 + 108], fill=(20, 86, 164, 255))
    ad.rectangle([x0 + 58, y0 + 70, x0 + 90, y0 + 94], fill=ink)
    ad.rectangle([x0 + 106, y0 + 70, x0 + 138, y0 + 94], fill=ink)
    ad.rectangle([x0 + 154, y0 + 70, x0 + 186, y0 + 94], fill=ink)
    for cx in (x0 + 72, x0 + 184):
        ad.ellipse([cx - 16, y0 + 156, cx + 16, y0 + 188], fill=(30, 30, 30, 255))
        ad.ellipse([cx - 7, y0 + 165, cx + 7, y0 + 179], fill=ink)
    ad.text((x0 + 128, y0 + 218), 'ЗУПИНКА', font=_font(34), fill=ink, anchor='mm')

def _hospital_sign(col, row):
    x0, y0 = _cell(col, row)
    ad.rounded_rectangle([x0 + 8, y0 + 8, x0 + 248, y0 + 248], radius=20, fill=(248, 246, 240, 255))
    ad.rectangle([x0 + 8, y0 + 8, x0 + 248, y0 + 34], fill=(20, 86, 164, 255))
    ad.rectangle([x0 + 105, y0 + 66, x0 + 151, y0 + 210], fill=(201, 35, 42, 255))
    ad.rectangle([x0 + 66, y0 + 105, x0 + 190, y0 + 151], fill=(201, 35, 42, 255))
    ad.text((x0 + 128, y0 + 220), 'ЛІКАРНЯ', font=_font(30), fill=(30, 30, 30, 255), anchor='mm')

def _police_sign(col, row):
    x0, y0 = _cell(col, row)
    ad.rounded_rectangle([x0 + 8, y0 + 8, x0 + 248, y0 + 248], radius=20, fill=(20, 86, 164, 255))
    ad.text((x0 + 128, y0 + 112), 'ПОЛІЦІЯ', font=_font(42), fill=(248, 246, 240, 255), anchor='mm')
    ad.text((x0 + 128, y0 + 180), '102', font=_font(50), fill=(248, 246, 240, 255), anchor='mm')

def _fire_sign(col, row):
    x0, y0 = _cell(col, row)
    ad.rounded_rectangle([x0 + 8, y0 + 8, x0 + 248, y0 + 248], radius=20, fill=(178, 32, 34, 255))
    ad.text((x0 + 128, y0 + 96), 'ПОЖЕЖНА', font=_font(36), fill=(248, 246, 240, 255), anchor='mm')
    ad.text((x0 + 128, y0 + 165), '101', font=_font(52), fill=(248, 246, 240, 255), anchor='mm')

def _bank_sign(col, row):
    x0, y0 = _cell(col, row)
    ad.rounded_rectangle([x0 + 8, y0 + 8, x0 + 248, y0 + 248], radius=20, fill=(16, 64, 120, 255))
    ad.text((x0 + 128, y0 + 128), 'БАНК', font=_font(64), fill=(248, 246, 240, 255), anchor='mm')

def _pharmacy_sign(col, row):
    x0, y0 = _cell(col, row)
    ad.rounded_rectangle([x0 + 8, y0 + 8, x0 + 248, y0 + 248], radius=20, fill=(22, 122, 66, 255))
    ad.rectangle([x0 + 108, y0 + 52, x0 + 148, y0 + 180], fill=(248, 246, 240, 255))
    ad.rectangle([x0 + 64, y0 + 96, x0 + 192, y0 + 136], fill=(248, 246, 240, 255))
    ad.text((x0 + 128, y0 + 214), 'АПТЕКА', font=_font(32), fill=(248, 246, 240, 255), anchor='mm')

def _cafe_sign(col, row):
    x0, y0 = _cell(col, row)
    ad.rounded_rectangle([x0 + 8, y0 + 8, x0 + 248, y0 + 248], radius=20, fill=(108, 68, 38, 255))
    ink = (248, 246, 240, 255)
    ad.rounded_rectangle([x0 + 62, y0 + 78, x0 + 174, y0 + 172], radius=16, fill=ink)
    ad.ellipse([x0 + 166, y0 + 104, x0 + 218, y0 + 156], fill=(108, 68, 38, 255))
    ad.ellipse([x0 + 174, y0 + 112, x0 + 210, y0 + 148], fill=ink)
    ad.rectangle([x0 + 56, y0 + 172, x0 + 190, y0 + 184], fill=ink)
    ad.text((x0 + 128, y0 + 216), 'КАФЕ', font=_font(38), fill=ink, anchor='mm')

_circle_sign(0, 0, '50')
_circle_sign(1, 0, '30')
_children_sign(2, 0)
_crossing_sign(3, 0)
_give_way_sign(0, 1)
_stop_sign(1, 1)
_main_road_sign(2, 1)
_no_entry_sign(3, 1)
_station_sign(0, 2)
_bus_sign(1, 2)
_hospital_sign(2, 2)
_police_sign(3, 2)
_fire_sign(0, 3)
_bank_sign(1, 3)
_pharmacy_sign(2, 3)
_cafe_sign(3, 3)
for digit in range(10):
    col = digit % 4
    row = 4 + digit // 4
    x0, y0 = _cell(col, row)
    ad.text((x0 + 128, y0 + 128), str(digit), font=_font(210), fill=(248, 246, 240, 255), anchor='mm')
for bars in (1, 2, 3):
    x0, y0 = _cell(*SIGN_UV[f'rail_approach_{bars}'])
    red = (201, 35, 42, 255)
    white = (248, 246, 240, 255)
    ink = (22, 22, 22, 255)
    if bars == 3:
        ad.polygon([(x0 + 128, y0 + 4), (x0 + 5, y0 + 212), (x0 + 251, y0 + 212)], fill=red)
        ad.polygon([(x0 + 128, y0 + 45), (x0 + 40, y0 + 191), (x0 + 216, y0 + 191)], fill=white)
        for bx in (94, 162):
            ad.rectangle([x0 + bx, y0 + 146, x0 + bx + 6, y0 + 174], fill=ink)
        for yy in (149, 161):
            ad.rectangle([x0 + 83, y0 + yy, x0 + 179, y0 + yy + 5], fill=ink)
        for xx in range(85, 177, 16):
            ad.rectangle([x0 + xx, y0 + 149, x0 + xx + 5, y0 + 166], fill=ink)
    top = 216 if bars == 3 else 8
    ad.rectangle([x0 + 77, y0 + top, x0 + 179, y0 + 248], fill=white)
    for index in range(bars):
        yy = y0 + (219 + index * 6 if bars == 3 else 140 + index * 65 - (bars - 1) * 46)
        thickness = 3 if bars == 3 else 20
        slant = 8 if bars == 3 else 64
        ad.polygon([(x0 + 78, yy + slant), (x0 + 178, yy),
                    (x0 + 178, yy + thickness), (x0 + 78, yy + slant + thickness)], fill=red)
atlas.save(SIGN_ATLAS, optimize=True)

# Street-name atlas: one 512x96 cell per unique named road.
STREET_COLS = 4
STREET_NAMES = sorted({record['name'] for record in way_records if record.get('name')}
                      | {'КНЕЖА'})  # the cinema sign quad is emitted below the landmark loop
STREET_ROWS = max(1, (len(STREET_NAMES) + STREET_COLS - 1) // STREET_COLS)
STREET_CELL_W, STREET_CELL_H = 256, 48   # WT-73: was 512 x 96; a 1.45 m sign is still ~176 px/m
STREET_UV = {}
street_atlas = Image.new('RGBA', (STREET_COLS * STREET_CELL_W, STREET_ROWS * STREET_CELL_H), (0, 0, 0, 0))
street_draw = ImageDraw.Draw(street_atlas)
for index, street_name in enumerate(STREET_NAMES):
    col = index % STREET_COLS
    row = index // STREET_COLS
    x0 = col * STREET_CELL_W
    y0 = row * STREET_CELL_H
    street_draw.rounded_rectangle([x0 + 2, y0 + 2, x0 + STREET_CELL_W - 3, y0 + STREET_CELL_H - 3],
                                  radius=6, fill=(24, 58, 95, 255))
    street_draw.rectangle([x0 + 5, y0 + 5, x0 + STREET_CELL_W - 6, y0 + STREET_CELL_H - 6],
                          outline=(240, 240, 230, 255), width=2)
    font_size = 22
    while font_size > 10:
        font = _font(font_size)
        if street_draw.textlength(street_name, font=font) <= STREET_CELL_W - 22:
            break
        font_size -= 1
    street_draw.text((x0 + STREET_CELL_W / 2, y0 + STREET_CELL_H / 2), street_name,
                     font=_font(font_size), fill=(248, 246, 240, 255), anchor='mm')
    STREET_UV[street_name] = (col, row)
street_atlas.save(ROOT / 'street-atlas.png', optimize=True)
# WT-73: the three opaque wall textures (512 px, ~320 KB PNG each) travel in every tile that
# uses them. Ship them as q85 JPEG (what tile_world's texture lever does only on overflow);
# build_glb prefers the .jpg when it exists.
for _stem in ('brick-red', 'brick-white', 'panel-gray'):
    _png = ROOT / f'{_stem}.png'
    if _png.exists():
        Image.open(_png).convert('RGB').save(ROOT / f'{_stem}.jpg', 'JPEG', quality=85, optimize=True)
street_uvs = []

def add_street_quad(x, z, nx, nz, name, y, width=1.45, height=0.3):
    if name not in STREET_UV:
        return
    col, row = STREET_UV[name]
    u0 = col / STREET_COLS
    u1 = (col + 1) / STREET_COLS
    v0 = 1 - (row + 1) / STREET_ROWS
    v1 = 1 - row / STREET_ROWS
    rx, rz = nz, -nx
    half_w = width / 2
    half_h = height / 2
    bl = (x - rx * half_w, y - half_h, z - rz * half_w)
    br = (x + rx * half_w, y - half_h, z + rz * half_w)
    tr = (x + rx * half_w, y + half_h, z + rz * half_w)
    tl = (x - rx * half_w, y + half_h, z - rz * half_w)
    groups.setdefault('street_face', []).extend([(bl, br, tr), (bl, tr, tl)])
    street_uvs.extend([
        [(u0, v0), (u1, v0), (u1, v1)],
        [(u0, v0), (u1, v1), (u0, v1)],
    ])
print('streets', len(STREET_NAMES), 'atlas rows', STREET_ROWS, flush=True)

sign_face_uvs = []
sign_positions = []
stats = {'signs': 0, 'crossings': 0, 'lights': 0, 'bumps': 0}

def _sign_box(kind):
    col, row = SIGN_UV[kind]
    # D37: a 2 px gutter inside every atlas cell, so CLAMP + bilinear/mips never sample a neighbour.
    gu, gv = SIGN_GUTTER_PX / (ATLAS_COLS * ATLAS_CELL), SIGN_GUTTER_PX / (ATLAS_ROWS * ATLAS_CELL)
    u0, u1 = col / ATLAS_COLS + gu, (col + 1) / ATLAS_COLS - gu
    v0, v1 = 1 - (row + 1) / ATLAS_ROWS + gv, 1 - row / ATLAS_ROWS - gv
    return u0, u1, v0, v1

def add_sign(x, z, nx, nz, kind, size=0.85):
    for sx, sz in sign_positions:
        if abs(sx - x) < 2.0 and abs(sz - z) < 2.0:
            return False
    base = terrain_at(x, z, heights, cell_x, cell_z)
    # Sink the pole: the DEM grid and terrain mesh differ by up to ~0.4 m on slopes.
    add_box('sign_pole', x, base - 0.45, z, 0.09, 2.5, 0.09)
    half = size / 2
    y0, y1 = base + 2.35 - half, base + 2.35 + half
    rx, rz = nz, -nx
    bl = (x - rx * half, y0, z - rz * half)
    br = (x + rx * half, y0, z + rz * half)
    tr = (x + rx * half, y1, z + rz * half)
    tl = (x - rx * half, y1, z - rz * half)
    u0, u1, v0, v1 = _sign_box(kind)
    groups.setdefault('sign_face', []).extend([(bl, br, tr), (bl, tr, tl)])
    sign_face_uvs.extend([
        [(u0, v0), (u1, v0), (u1, v1)],
        [(u0, v0), (u1, v1), (u0, v1)],
    ])
    sign_positions.append((x, z))
    stats['signs'] += 1
    return True

def add_vertical_quad(material, x, z, nx, nz, width, height, y_center, offset=0.0):
    rx, rz = nz, -nx
    px, pz = x + nx * offset, z + nz * offset
    half = width / 2
    y0, y1 = y_center - height / 2, y_center + height / 2
    bl = (px - rx * half, y0, pz - rz * half)
    br = (px + rx * half, y0, pz + rz * half)
    tr = (px + rx * half, y1, pz + rz * half)
    tl = (px - rx * half, y1, pz - rz * half)
    add_triangle(material, bl, br, tr)
    add_triangle(material, bl, tr, tl)

light_positions = []

def add_traffic_light(x, z, nx, nz):
    if any(math.hypot(x - lx, z - lz) < 2.5 for lx, lz in light_positions):
        return
    base = terrain_at(x, z, heights, cell_x, cell_z)
    add_box('traffic_pole', x, base, z, 0.14, 3.45, 0.14)
    add_vertical_quad('traffic_body', x, z, nx, nz, 0.44, 1.12, base + 3.02, 0.02)
    add_vertical_quad('traffic_body', x, z, -nx, -nz, 0.42, 1.08, base + 3.02, -0.04)
    for material, level in (('traffic_red', 3.36), ('traffic_amber', 3.04), ('traffic_green', 2.72)):
        add_vertical_quad(material, x, z, nx, nz, 0.2, 0.2, base + level, 0.05)
    light_positions.append((x, z))
    stats['lights'] += 1

SIGNAL_KINDS = {'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'pedestrian', 'primary_link', 'secondary_link', 'trunk_link'}

def signal_directions(x, z):
    found = []
    for rec in way_records:
        if rec['kind'] not in SIGNAL_KINDS or rec['kind'] in ('service', 'pedestrian', 'living_street'):
            continue
        pts = rec['pts']
        for i in range(len(pts) - 1):
            ax, az = pts[i]
            bx, bz = pts[i + 1]
            ex, ez = bx - ax, bz - az
            length2 = ex * ex + ez * ez
            if length2 < 1e-6:
                continue
            t = max(0.0, min(1.0, ((x - ax) * ex + (z - az) * ez) / length2))
            px, pz = ax + ex * t, az + ez * t
            dist = math.hypot(x - px, z - pz)
            if dist < 22:
                inv = 1.0 / math.sqrt(length2)
                found.append((dist, ex * inv, ez * inv, rec['width']))
    found.sort(key=lambda item: item[0])
    dirs = []
    for item in found:
        if all(abs(item[1] * ux + item[2] * uz) < 0.82 for _, ux, uz, _ in dirs):
            dirs.append(item)
            if len(dirs) == 2:
                break
    return dirs

def paint_plane(triangle):
    (ax, ay, az), (bx, by, bz), (cx, cy, cz) = triangle
    det = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
    slope_x = ((by - ay) * (cz - az) - (cy - ay) * (bz - az)) / det
    slope_z = ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / det
    return tuple(round(v, 9) for v in (slope_x, slope_z, ay - slope_x * ax - slope_z * az))


def higher_paint_surface(overlap, plane, other_plane):
    sx, sz, h = (b - a for a, b in zip(plane, other_plane))
    x0, z0, x1, z1 = overlap.bounds
    if min(sx * x0, sx * x1) + min(sz * z0, sz * z1) + h >= 0:
        return overlap
    if max(sx * x0, sx * x1) + max(sz * z0, sz * z1) + h <= 0:
        return Polygon()
    # Clip to the side of the intersection line where the other plane is higher.
    norm = math.hypot(sx, sz)
    nx, nz = sx / norm, sz / norm
    mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
    dist = (sx * mx + sz * mz + h) / norm
    bx, bz = mx - dist * nx, mz - dist * nz
    radius = 2 * math.hypot(x1 - x0, z1 - z0)
    tx, tz = -nz * radius, nx * radius
    dx, dz = nx * radius, nz * radius
    return overlap.intersection(Polygon([
        (bx - tx, bz - tz), (bx + tx, bz + tz),
        (bx + tx + dx, bz + tz + dz), (bx - tx + dx, bz - tz + dz),
    ]))


def visible_paint_surfaces(area):
    area = area.difference(roundabout_island_mask)
    by_surface = {}
    for index in paint_surface_tree.query(area, predicate='intersects'):
        plane, accepts_paint, footprint = paint_surfaces[index]
        by_surface.setdefault((plane, accepts_paint), []).append(footprint)
    patches = [(plane, accepts_paint, area.intersection(unary_union(footprints)))
               for (plane, accepts_paint), footprints in by_surface.items()]
    surfaces = []
    for plane, accepts_paint, visible in patches:
        if not accepts_paint:
            continue
        for other_plane, other_accepts_paint, footprint in patches:
            if plane == other_plane and other_accepts_paint:
                continue
            overlap = visible.intersection(footprint)
            if overlap.area > 0:
                visible = visible.difference(higher_paint_surface(overlap, plane, other_plane))
        if visible.area > 0:
            surfaces.append((plane, visible))
    return surfaces


def drape_road_paint(piece, plane):
    sx, sz, h = plane
    for triangle in triangulate_geometry(piece):
        points = [(x, sx * x + sz * z + h + 0.012, z) for x, z in triangle]
        add_oriented('road_marking', *points)


def add_zebra(cx, cz, dx, dz, width):
    rx, rz = -dz, dx
    half_length = 2.1
    hx, hz = dx * half_length, dz * half_length

    def stripe_bounds(px, pz, w):
        return Polygon([
            (px - hx - rx * w, pz - hz - rz * w),
            (px + hx - rx * w, pz + hz - rz * w),
            (px + hx + rx * w, pz + hz + rz * w),
            (px - hx + rx * w, pz - hz + rz * w),
        ])

    crossing = stripe_bounds(cx, cz, width / 2)
    surfaces = visible_paint_surfaces(crossing)
    count = max(3, int(width / 1.05))
    step = width / count
    painted = False
    for i in range(count):
        off = -width / 2 + step * (i + 0.5)
        px, pz = cx + rx * off, cz + rz * off
        stripe = stripe_bounds(px, pz, min(0.26, step * 0.3))
        for plane, footprint in surfaces:
            piece = stripe.intersection(footprint)
            if piece.area > 0:
                drape_road_paint(piece, plane)
                painted = True
    stats['crossings'] += int(painted)
    return crossing

def add_speed_bump(cx, cz, dx, dz, width):
    base = terrain_at(cx, cz, heights, cell_x, cell_z)
    rx, rz = -dz, dx
    half_len = 1.65
    half_w = max(2.4, width / 2 - 0.55)
    # Yellow base top, then black bands across the width.
    a = (cx - dx * half_len - rx * half_w, base + 0.235, cz - dz * half_len - rz * half_w)
    b = (cx + dx * half_len - rx * half_w, base + 0.235, cz + dz * half_len - rz * half_w)
    c = (cx + dx * half_len + rx * half_w, base + 0.235, cz + dz * half_len + rz * half_w)
    d = (cx - dx * half_len + rx * half_w, base + 0.235, cz - dz * half_len + rz * half_w)
    add_oriented('bump_yellow', a, b, c)
    add_oriented('bump_yellow', a, c, d)
    bands = max(2, int((half_w * 2) / 0.9))
    for i in range(0, bands, 2):
        off0 = -half_w + (half_w * 2) * i / bands
        off1 = -half_w + (half_w * 2) * (i + 1) / bands
        p0 = (cx - dx * half_len + rx * off0, base + 0.24, cz - dz * half_len + rz * off0)
        p1 = (cx + dx * half_len + rx * off0, base + 0.24, cz + dz * half_len + rz * off0)
        p2 = (cx + dx * half_len + rx * off1, base + 0.24, cz + dz * half_len + rz * off1)
        p3 = (cx - dx * half_len + rx * off1, base + 0.24, cz - dz * half_len + rz * off1)
        add_oriented('bump_black', p0, p1, p2)
        add_oriented('bump_black', p0, p2, p3)
    add_vertical_quad('bump_black', cx - dx * half_len, cz - dz * half_len, -dx, -dz, half_w * 2, 0.12, base + 0.175)
    add_vertical_quad('bump_black', cx + dx * half_len, cz + dz * half_len, dx, dz, half_w * 2, 0.12, base + 0.175)
    drive_bumps.append([round(cx, 2), round(cz, 2), round(half_len, 2), round(half_w, 2), round(math.atan2(dz, dx), 4)])
    stats['bumps'] += 1

SESSION_ROAD_REFS = {way_id: ref for ref, way_id in edit_roads_new}


def road_ref(way_id):
    """Contract id of a highway way for `drive.json roadIds` (WT-136)."""
    if way_id in SESSION_ROAD_REFS:
        return SESSION_ROAD_REFS[way_id]
    return f'osm/{way_id}' if isinstance(way_id, int) else None


DRIVE_KINDS = {'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'pedestrian'}
CLASS_RANK = {'primary': 0, 'secondary': 1, 'tertiary': 2, 'residential': 3, 'unclassified': 4, 'living_street': 5, 'pedestrian': 6}

def nearest_road(x, z, kinds=DRIVE_KINDS, max_dist=250.0, records=None):
    best = None
    for rec in (records if records is not None else way_records):
        if rec['kind'] not in kinds:
            continue
        pts = rec['pts']
        for i in range(len(pts) - 1):
            ax, az = pts[i]
            bx, bz = pts[i + 1]
            ex, ez = bx - ax, bz - az
            length2 = ex * ex + ez * ez
            if length2 < 1e-6:
                continue
            t = max(0.0, min(1.0, ((x - ax) * ex + (z - az) * ez) / length2))
            px, pz = ax + ex * t, az + ez * t
            dist = math.hypot(x - px, z - pz)
            if dist < max_dist and (best is None or dist < best[0]):
                inv = 1.0 / math.sqrt(length2)
                best = (dist, rec, px, pz, ex * inv, ez * inv, i)
    return best


def nearest_named_road(x, z, substring, max_dist=250.0):
    """Nearest road whose OSM name contains `substring` (WT-65 landmark aiming).

    Returns the same tuple as `nearest_road`: `(distance, record, px, pz, ex, ez,
    segment)`. Unnamed ways never match and the comparison ignores case, so
    `'Незалежності'` finds `вулиця Незалежності`, never a lane or a yard path.
    """
    needle = (substring or '').strip().lower()
    if not needle:
        return None
    matches = [rec for rec in way_records if needle in (rec.get('name') or '').lower()]
    if not matches:
        return None
    return nearest_road(x, z, max_dist=max_dist, records=matches)
