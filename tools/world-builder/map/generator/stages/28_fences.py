# --- private plots: fences, gates and house numbers --------------------------
FENCE_TYPES = [
    ('fence_wood', 'fence_wood_dark', 1.3, 'gate_wood'),
    ('fence_metal', 'fence_metal', 1.9, 'gate_metal'),
    ('fence_mesh', 'fence_green', 1.5, 'gate_green'),
    ('fence_brick', 'fence_brick', 1.3, 'gate_wood'),
    ('fence_concrete', 'fence_concrete', 1.8, 'gate_metal'),
    # WT-134, after refs/private-house: a green metal picket fence on a low concrete plinth with
    # solid green sheet gates (the photographed yard), a green corrugated sheet fence (the
    # neighbour in the same photo and the lane), both in the operator's "painted fence" green.
    ('fence_green', 'fence_green', 1.5, 'gate_green'),
    ('fence_sheet', 'fence_sheet', 1.9, 'gate_green'),
    # Painted blue boards: the third paint colour of the lane fences, by plot hash.
    ('fence_blue', 'fence_blue', 1.4, 'gate_green'),
]

# Street front: capital fence; between neighbours: a cheaper shared one.
# WT-134: the street-front mix after the references (green picket, sheet, wooden picket, mesh on
# a green frame; brick and concrete columns are the rare rest). ASSUMPTION: the shares are read off
# two photographs of one lane; the generator has no per-street source for them.
FRONT_FENCE_MIX = (
    ('fence_green', 24), ('fence_blue', 10), ('fence_wood', 19), ('fence_sheet', 20),
    ('fence_mesh', 16), ('fence_brick', 6), ('fence_concrete', 5),
)
FRONT_FENCES = [next(fence for fence in FENCE_TYPES if fence[0] == name) for name, _ in FRONT_FENCE_MIX]
CAPITAL_FENCES = FRONT_FENCES
# Concrete footing under the pickets and the mesh, metres; sheet fences stand on the ground.
# WT-134: a post inside a run of opaque sheeting or concrete shows nothing; the gate pillars stay.
OPAQUE_FENCES = {'fence_sheet', 'fence_concrete', 'fence_brick'}
FENCE_PLINTH = {'fence_green': 0.3}   # concrete footing only under the green picket fence
SIMPLE_FENCE = FENCE_TYPES[0]

# Fence atlas strips (house_textures.py: 512 x 640, 5 strips of 128 px: boards, sheet, mesh,
# brick, concrete). Panels and posts of these materials are drawn with the atlas UVs; the flat
# materials of the same names stay for the non-plot fences, sports grounds and building trim.
# Strip index in fence-atlas.png (house_textures.FENCE_STRIP_ORDER) and the u tile length in
# metres. Every fence and gate is one material `fence_tex`: the strip rides in the v range, so a
# tile draws the whole fence kit in one primitive.
FENCE_STRIPS = {
    'fence_green': (0, 1.2), 'fence_blue': (1, 1.2), 'fence_wood': (2, 1.2), 'fence_wood_dark': (3, 1.2),
    'fence_sheet': (4, 1.2), 'gate_green': (4, 1.2), 'gate_metal': (5, 1.2),
    'fence_mesh': (6, 0.9), 'fence_brick': (7, 1.5), 'fence_concrete': (8, 1.6),
    'gate_wood': (3, 1.2),
}
FENCE_TEX = 'fence_tex'
FENCE_PANEL_TEX = {name: FENCE_TEX for name in FENCE_STRIPS}
FENCE_POST_TEX = {name: FENCE_TEX for name in (
    'fence_green', 'fence_blue', 'fence_wood', 'fence_wood_dark', 'fence_brick', 'fence_sheet',
    'fence_concrete', 'gate_green', 'gate_wood', 'gate_metal')}
FENCE_STRIP_PX = 128
FENCE_ATLAS_H = 1152


def fence_strip_v(material):
    strip = FENCE_STRIPS[material][0]
    hi = 1.0 - strip * FENCE_STRIP_PX / FENCE_ATLAS_H
    lo = 1.0 - (strip + 1) * FENCE_STRIP_PX / FENCE_ATLAS_H
    pad = 2.0 / FENCE_ATLAS_H
    return lo + pad, hi - pad


def pick_fence_from_mix(pick, mix):
    total = sum(weight for _, weight in mix)
    pick %= total
    for name, weight in mix:
        pick -= weight
        if pick < 0:
            return next(fence for fence in FENCE_TYPES if fence[0] == name)
    return FENCE_TYPES[0]


def front_fence_type(plot):
    # Hashed: the seeds of neighbours differ by a constant, and taken as they are they repeat one fence.
    return pick_fence_from_mix(int(house_hash(plot['seed'], 61) * 1e6), FRONT_FENCE_MIX)


# WT-106: street-front fence of a plot facing an overridden street: deterministic weighted pick.
def street_fence_type(plot, rec):
    mix = [(panel, max(1, round(weight * 1000))) for panel, weight in STREET_FENCE_MIX.get(rec['id'], ())] \
        if rec is not None else []
    if not mix:
        return None
    pick = int(hashlib.sha256(f"{plot['cx']:.1f}:{plot['cz']:.1f}:{rec['id']}".encode()).hexdigest(), 16)
    pick %= sum(weight for _, weight in mix)
    for panel, weight in mix:
        pick -= weight
        if pick < 0:
            return next(fence for fence in FENCE_TYPES if fence[0] == panel)
    return FENCE_TYPES[0]
shared_fence_keys = set()

def fence_key(a, b):
    cell = 0.75
    pa = (round(a[0] / cell), round(a[1] / cell))
    pb = (round(b[0] / cell), round(b[1] / cell))
    return tuple(sorted((pa, pb)))

def add_shared_side(x1, z1, x2, z2, panel, post, post_half, height):
    key = fence_key((x1, z1), (x2, z2))
    if key in shared_fence_keys:
        return
    shared_fence_keys.add(key)
    add_fence_side(x1, z1, x2, z2, panel, post, post_half, height, post_step=3)

def add_shared_boundary(x1, z1, x2, z2):
    """Side or back boundary between plots: the fence kit (texture, posts, a hash-picked type
    and height), one panel per side split only where the ground bows, so neighbours share it."""
    key = fence_key((x1, z1), (x2, z2))
    if key in shared_fence_keys:
        return
    shared_fence_keys.add(key)
    pick = int(hashlib.sha256(f'{x1:.1f}:{z1:.1f}:{x2:.1f}:{z2:.1f}'.encode()).hexdigest()[:8], 16)
    panel, post, base_h, _gate = pick_fence_from_mix(pick, FRONT_FENCE_MIX)
    post_half = 0.11 if panel == 'fence_brick' else 0.065
    plinth = 0.0   # side/back panels stand on the ground; the front fence keeps its footing
    height = base_h * (0.84 + 0.22 * house_hash(pick, 3))
    length = math.hypot(x2 - x1, z2 - z1)
    if length < 0.7:
        return
    mx, mz = (x1 + x2) / 2, (z1 + z2) / 2
    chord = (terrain_at(x1, z1, heights, cell_x, cell_z) + terrain_at(x2, z2, heights, cell_x, cell_z)) / 2
    if length > 6.0 and abs(terrain_at(mx, mz, heights, cell_x, cell_z) - chord) > 0.35:
        add_fence_panel(panel, x1, z1, mx, mz, height, plinth)
        add_fence_panel(panel, mx, mz, x2, z2, height, plinth)
        add_fence_post(post, mx, mz, height + 0.08, post_half)
    else:
        add_fence_panel(panel, x1, z1, x2, z2, height, plinth)
    # No corner posts here: the front fence posts stand at the street corners, and the back
    # panels meet on the plot line without one (keeps the dense tile under the tri budget).

def add_fence_panel(material, x1, z1, x2, z2, height, plinth=0.0, pattern=0):
    """pattern: number of the drawing on a leaf of a gate (gate_patterns.py), 0 for none."""
    y1 = terrain_at(x1, z1, heights, cell_x, cell_z) + 0.04
    y2 = terrain_at(x2, z2, heights, cell_x, cell_z) + 0.04
    if plinth:
        # WT-134: a concrete footing; the panel starts on top of it.
        add_triangle('fence_plinth', (x1, y1 - 0.3, z1), (x2, y2 - 0.3, z2), (x2, y2 + plinth, z2))
        add_triangle('fence_plinth', (x1, y1 - 0.3, z1), (x2, y2 + plinth, z2), (x1, y1 + plinth, z1))
    tex = FENCE_PANEL_TEX.get(material)
    if tex:
        strip, tile_u = FENCE_STRIPS[material]
        v0, v1 = fence_strip_v(material)
        length = math.hypot(x2 - x1, z2 - z1)
        u0, u1 = 0.0, length / tile_u
        if pattern and length >= gate_patterns.NARROWEST_M:
            u0, u1, foot, top = gate_patterns.leaf_uv(pattern, length, height)
            middle, strip_v = (v0 + v1) / 2, FENCE_STRIP_PX / FENCE_ATLAS_H
            v0, v1 = middle + (foot - 0.5) * strip_v, middle + (top - 0.5) * strip_v
        p0 = (x1, y1 + plinth, z1)
        p1 = (x2, y2 + plinth, z2)
        p2 = (x2, y2 + height, z2)
        p3 = (x1, y1 + height, z1)
        add_triangle_uv(tex, p0, p1, p2, ((u0, v0), (u1, v0), (u1, v1)))
        add_triangle_uv(tex, p0, p2, p3, ((u0, v0), (u1, v1), (u0, v1)))
    else:
        add_triangle(material, (x1, y1 + plinth, z1), (x2, y2 + plinth, z2), (x2, y2 + height, z2))
        add_triangle(material, (x1, y1 + plinth, z1), (x2, y2 + height, z2), (x1, y1 + height, z1))

placed_fence_posts = set()


def add_fence_post(material, x, z, height, half=0.07):
    # WT-73: a corner shared by two sides, or a side end next to a gate, gets one post.
    key = (round(x / 0.25), round(z / 0.25))   # one post per corner, whichever fence claims it
    if key in placed_fence_posts:
        return
    placed_fence_posts.add(key)
    y = terrain_at(x, z, heights, cell_x, cell_z) + 0.05
    tex = FENCE_POST_TEX.get(material)
    if tex:
        strip, tile_u = FENCE_STRIPS[material]
        v0, v1 = fence_strip_v(material)
        u0 = 0.02 if strip == 0 else 0.0
        u1 = u0 + max(0.05, 2 * half) / tile_u
        add_triangle_uv(tex, (x - half, y, z), (x + half, y, z), (x + half, y + height, z),
                        ((u0, v0), (u1, v0), (u1, v1)))
        add_triangle_uv(tex, (x - half, y, z), (x + half, y + height, z), (x - half, y + height, z),
                        ((u0, v0), (u1, v1), (u0, v1)))
        add_triangle_uv(tex, (x, y, z - half), (x, y, z + half), (x, y + height, z + half),
                        ((u0, v0), (u1, v0), (u1, v1)))
        add_triangle_uv(tex, (x, y, z - half), (x, y + height, z + half), (x, y + height, z - half),
                        ((u0, v0), (u1, v1), (u0, v1)))
    else:
        add_triangle(material, (x - half, y, z), (x + half, y, z), (x + half, y + height, z))
        add_triangle(material, (x - half, y, z), (x + half, y + height, z), (x - half, y + height, z))
        add_triangle(material, (x, y, z - half), (x, y, z + half), (x, y + height, z + half))
        add_triangle(material, (x, y, z - half), (x, y + height, z + half), (x, y + height, z - half))

FENCE_SPAN = 8.5        # WT-73: panel length; longer spans keep dense near tiles under the low budget
FENCE_FLAT_TOL = 0.12   # a span splits in two where the ground bows more than this


def add_fence_side(x1, z1, x2, z2, panel_material, post_material, post_half, height, post_step=1,
                  plinth=None):
    plinth = plinth or 0.0
    """Fence run: one flat panel per ~5 m span, a post at span starts and at the end.

    `post_step` keeps its old meaning in 2.6 m units, so a sparse shared fence stays
    sparse. A span whose ground deviates from the straight chord by more than
    FENCE_FLAT_TOL is cut into two panels so the fence still hugs the slope.
    """
    length = math.hypot(x2 - x1, z2 - z1)
    if length < 0.7:
        return
    count = max(1, int(math.ceil(length / FENCE_SPAN)))
    post_every = 2 if post_step <= 2 else int(math.ceil(post_step / 2.0))
    for i in range(count):
        t0 = i / count
        t1 = (i + 1) / count
        ax = x1 + (x2 - x1) * t0
        az = z1 + (z2 - z1) * t0
        bx = x1 + (x2 - x1) * t1
        bz = z1 + (z2 - z1) * t1
        mx, mz = (ax + bx) / 2, (az + bz) / 2
        chord = (terrain_at(ax, az, heights, cell_x, cell_z) + terrain_at(bx, bz, heights, cell_x, cell_z)) / 2
        if abs(terrain_at(mx, mz, heights, cell_x, cell_z) - chord) > FENCE_FLAT_TOL and length / count > 2.6:
            add_fence_panel(panel_material, ax, az, mx, mz, height, plinth)
            add_fence_panel(panel_material, mx, mz, bx, bz, height, plinth)
        else:
            add_fence_panel(panel_material, ax, az, bx, bz, height, plinth)
        if i % post_every == 0 and panel_material not in OPAQUE_FENCES:
            add_fence_post(post_material, ax, az, height + 0.08, post_half)
    if panel_material not in OPAQUE_FENCES:
        add_fence_post(post_material, x2, z2, height + 0.08, post_half)


# WT-112: fences drawn in the editor session (map/edits.md); same panels and posts as the plots.
for _fence in edit_fences:
    _panel, _post, _height, _gate = EDIT_FENCES[_fence['type']]
    _half = EDIT_FENCE_POSTS.get(_panel, 0.07)
    _pts = _fence['pts']
    for _a, _b in zip(_pts, _pts[1:]):
        add_fence_side(_a[0], _a[1], _b[0], _b[1], _panel, _post, _half, _fence['height'], post_step=2)


# Every wall and carriageway a fence must leave free: the outlines of buildings and the rows of the
# houses drawn as a plain box, which may stand out of their outline.
_boxes = [Polygon([(row[i], row[i + 1]) for i in (0, 2, 4, 6)])
          for row in drive_buildings if id(row) not in drive_row_footprints]
# Nor does a fence cross a path of the canyon or run under a foot bridge: whoever walks up there would
# stop at it, the game knows no height of a fence.
_walks_room = [LineString([p[:2] for p in rec['samples']]).buffer(rec['half_w'] + 0.4)
               for rec in bridge_records if rec['half_w'] < 2] if canyon_walks else []
_walks_room += [walk.strip(0.4) for walk in canyon_walks]
fence_obstacles = fence_runs.Obstacles(
    building_polys + asphalt_parts + [box for box in _boxes if box.is_valid] + _walks_room)


def add_fence_run(ground, a, b, *kit, **options):
    """add_fence_side without the pieces that would cross an obstacle of `ground`."""
    pieces = ground.clear(a, b)
    for (ax, az), (bx, bz) in pieces:
        add_fence_side(ax, az, bx, bz, *kit, **options)
    return pieces


SPORTS_FENCE_H_M = 1.1
SPORTS_FENCE_POST_M = 5.0      # a post and a new panel every so often
SPORTS_GATE_HALF_M = 1.5       # the open entrance


def add_sports_fence(cx, cz, ux, uz, half_len, half_wid):
    """Low mesh fence along the four sides of a ground, with an entrance towards the nearest road."""
    def at(a, b):
        return (cx + ux * a - uz * b, cz + uz * a + ux * b)

    def road_distance(side):
        (ax, az), (bx, bz) = side
        hit = nearest_road((ax + bx) / 2, (az + bz) / 2)
        return hit[0] if hit else math.inf

    ring = [at(-half_len, -half_wid), at(half_len, -half_wid), at(half_len, half_wid), at(-half_len, half_wid)]
    sides = list(zip(ring, ring[1:] + ring[:1]))
    entrance = min(sides, key=road_distance)
    for a, b in sides:
        length = math.dist(a, b)
        dx, dz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
        runs = [(a, b)]
        # Its pillars keep off roads and walls too: the entrance moves along the side to free ground.
        gate = fence_runs.place_opening(fence_obstacles.clear(a, b), a, 2 * SPORTS_GATE_HALF_M,
                                        length / 2 - SPORTS_GATE_HALF_M) if (a, b) == entrance else None
        if gate is not None:
            ga = (a[0] + dx * gate, a[1] + dz * gate)
            gb = (ga[0] + dx * 2 * SPORTS_GATE_HALF_M, ga[1] + dz * 2 * SPORTS_GATE_HALF_M)
            for x, z in (ga, gb):
                add_fence_post('gate_green', x, z, SPORTS_FENCE_H_M + 0.4, 0.15)
            runs = [(a, ga), (gb, b)]
        for start, end in runs:
            for (px, pz), (qx, qz) in fence_obstacles.clear(start, end):
                count = math.ceil(math.dist((px, pz), (qx, qz)) / SPORTS_FENCE_POST_M)
                for i in range(count):
                    s, t = i / count, (i + 1) / count
                    add_fence_side(px + (qx - px) * s, pz + (qz - pz) * s, px + (qx - px) * t, pz + (qz - pz) * t,
                                   'fence_mesh', 'fence_green', 0.06, SPORTS_FENCE_H_M)


for _ground_fence in sports_fences:
    add_sports_fence(*_ground_fence)
