# --- ground surface from OSM land cover and the terrain grid ---------------------------
# Every terrain triangle starts in the `terrain*` groups and is reclassified here into a
# ground material from open map data: mapped woodland becomes green_forest, farmland gets
# crop-row field shades and lawns/parks/urban open land get grass shades. No photographic
# ground is baked: the game ground is procedural everywhere.
import rock_walls

GROUND_DETAIL_M = 24.0
FIELD_SHADES = 4
GRASS_SHADES = 3
# field ground: crop rows along the region's longest spread, one texture tile square
FIELD_TEXTURE_PX = 256
FIELD_DETAIL_M = 48.0
FIELD_ROW_M = 2.4
FIELD_ROW_DEPTH = 0.11
material_colors = {}

# Linear RGB shades. Fields run from dark green to dry straw, lawns from meadow green to
# sun-dried grass; green_forest/green_cemetery are solid ground tones.
FIELD_COLORS = ((0.0463, 0.0729, 0.0328), (0.0820, 0.0905, 0.0461),
                (0.1064, 0.1087, 0.0508), (0.1540, 0.1418, 0.0809))
GRASS_COLORS = ((0.1519, 0.1563, 0.0950), (0.2013, 0.1846, 0.1100), (0.1613, 0.2046, 0.1635))
for _k, _rgb in enumerate(FIELD_COLORS):
    material_colors[f'ground_field_{_k}'] = list(_rgb)
for _k, _rgb in enumerate(GRASS_COLORS):
    material_colors[f'ground_grass_{_k}'] = list(_rgb)
if RELIEF['walls']:
    material_colors.update(rock_walls.COLORS)
for _name, _hex in material_paints.items():
    _rgb = [int(_hex[_k:_k + 2], 16) / 255 for _k in (0, 2, 4)]
    material_colors[_name] = [round(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4, 5) for v in _rgb]
material_colors['green_forest'] = [0.045, 0.078, 0.036]
material_colors['green_cemetery'] = [0.080, 0.104, 0.070]
material_colors['green_grass'] = [0.070, 0.100, 0.052]
material_colors['green_park'] = [0.058, 0.094, 0.048]


def srgb_to_linear(c):
    c = np.asarray(c, np.float64) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def ground_uvs(tri):
    return [(p[0] / GROUND_DETAIL_M, p[2] / GROUND_DETAIL_M) for p in tri]


# 1. All base terrain triangles, in the order they were generated (stage 31 maps grid slots).
ground_names = [name for name in groups if name.startswith('terrain')]
tri_refs = [(name, k) for name in ground_names for k in range(len(groups[name]))]
tri3 = np.array([groups[name][k] for name, k in tri_refs], np.float64).reshape(-1, 3, 3)
tri_xz = tri3[:, :, [0, 2]]
count = len(tri_refs)
weights = np.array([(1 / 3, 1 / 3, 1 / 3), (0.6, 0.2, 0.2), (0.2, 0.6, 0.2), (0.2, 0.2, 0.6),
                    (0.45, 0.45, 0.1), (0.1, 0.45, 0.45), (0.45, 0.1, 0.45)])
sample_xz = np.einsum('kv,nvc->nkc', weights, tri_xz)
sx, sz = sample_xz[..., 0], sample_xz[..., 1]
centroids = tri_xz.mean(axis=1)

_dummy_geom = Point(1e9, 1e9).buffer(0.1)


def _count_inside(polys, geometry=None):
    if geometry is None:
        geometry = unary_union(polys) if polys else _dummy_geom
    if geometry.is_empty:
        return np.zeros(count, np.int64)
    shapely.prepare(geometry)
    return shapely.intersects_xy(geometry, sx.ravel(), sz.ravel()).reshape(sx.shape).sum(axis=1)


# 2. Land-cover classes from the mapped polygons (OSM) and the open canopy height map,
# sampled inside each triangle.
forest_cov = ground_regions.canopy_coverage(forest_mask, tri_xz, HALF_X, HALF_Z, forest_step)
n_cemetery = _count_inside(surface_polys['cemetery'])
n_grass = _count_inside(surface_polys['grass'])
n_park = _count_inside(surface_polys['park'])
n_field = _count_inside(farmland_polys)
klass = np.full(count, 'grass', dtype='<U8')
klass[n_grass >= 5] = 'grass'
klass[n_park >= 5] = 'grass'
klass[n_field >= 5] = 'field'
klass[n_cemetery >= 5] = 'cemetery'
klass[forest_cov >= 0.5] = 'forest'
bare_rock = rock_walls.steep(tri3, RELIEF['walls'])


# 3. Deterministic low-frequency value noise so neighbouring triangles share a shade and
# fields/lawns read as coherent patches rather than per-triangle confetti.
def _hash01(ix, iz, seed):
    v = np.sin(ix * 127.1 + iz * 311.7 + seed * 74.7) * 43758.5453123
    return v - np.floor(v)


def _value_noise(x, z, scale, seed):
    fx, fz = x / scale, z / scale
    ix, iz = np.floor(fx), np.floor(fz)
    tx, tz = fx - ix, fz - iz
    tx = tx * tx * (3.0 - 2.0 * tx)
    tz = tz * tz * (3.0 - 2.0 * tz)
    a = _hash01(ix, iz, seed)
    b = _hash01(ix + 1.0, iz, seed)
    c = _hash01(ix, iz + 1.0, seed)
    d = _hash01(ix + 1.0, iz + 1.0, seed)
    return (a * (1.0 - tx) + b * tx) * (1.0 - tz) + (c * (1.0 - tx) + d * tx) * tz


field_shade = np.minimum((_value_noise(centroids[:, 0], centroids[:, 1], 170.0, 1.0)
                          * FIELD_SHADES).astype(np.int64), FIELD_SHADES - 1)
grass_shade = np.minimum((_value_noise(centroids[:, 0], centroids[:, 1], 115.0, 2.0)
                          * GRASS_SHADES).astype(np.int64), GRASS_SHADES - 1)
material_of = np.full(count, '', dtype=object)
for m in range(count):
    if bare_rock[m]:
        material_of[m] = 'cliff_rock'
    elif klass[m] == 'forest':
        material_of[m] = 'green_forest'
    elif klass[m] == 'cemetery':
        material_of[m] = 'green_cemetery'
    elif klass[m] == 'field':
        material_of[m] = f'ground_field_{field_shade[m]}'
    else:
        material_of[m] = f'ground_grass_{grass_shade[m]}'

# 4. Crop-row direction: edge-connected same-class regions share one principal axis, so
# neighbouring field triangles have continuous rows.
edge_u, edge_v = ground_regions.edge_pairs(tri_xz)
class_id = {'field': 0, 'grass': 1, 'forest': 2, 'cemetery': 3}
group = np.array([class_id[str(k)] for k in klass], np.int64)
region = ground_regions.grow_regions(edge_u, edge_v, np.zeros((count, 3)), group, 1.0, 2)
in_region = region >= 0
_, member, region_size = np.unique(region[in_region], return_inverse=True, return_counts=True)
regions = len(region_size)


def region_sum(values):
    return np.bincount(member, weights=values, minlength=regions)


cx_r, cz_r = centroids[in_region, 0], centroids[in_region, 1]
sum_x, sum_z = region_sum(cx_r), region_sum(cz_r)
sxx = region_sum(cx_r * cx_r) - sum_x * sum_x / region_size
szz = region_sum(cz_r * cz_r) - sum_z * sum_z / region_size
sxz = region_sum(cx_r * cz_r) - sum_x * sum_z / region_size
axis = 0.5 * np.arctan2(2.0 * sxz, sxx - szz)
r_axis = np.stack([np.cos(axis), np.sin(axis)], axis=1)
tri_axis = np.tile(np.array([[1.0, 0.0]]), (count, 1))
tri_axis[in_region] = r_axis[member]


def field_uvs(tri, axis_xy):
    dx, dz = axis_xy
    return [((p[0] * dx + p[2] * dz) / FIELD_DETAIL_M,
             (p[2] * dx - p[0] * dz) / FIELD_DETAIL_M) for p in tri]


# 5. Move every terrain triangle into its ground material (with matching UVs).
for m, (name, k) in enumerate(tri_refs):
    tri = groups[name][k]
    material = material_of[m]
    groups.setdefault(material, []).append(tri)
    group_uvs.setdefault(material, []).append(
        field_uvs(tri, tri_axis[m]) if material.startswith('ground_field_') else ground_uvs(tri))
for name in ground_names:
    groups.pop(name, None)
    group_uvs.pop(name, None)

# Grid slot -> candidate triangle index for the horizon colour pass (stage 31).
slot = ground_regions.cell_slots(tri_xz, HALF_X, HALF_Z, cell_x, cell_z, GRID)
on_grid = slot >= 0
candidate_of_slot = np.full(GRID * GRID * 2, -1, np.int64)
candidate_of_slot[slot[on_grid]] = np.nonzero(on_grid)[0]
mean_colour = np.zeros((count, 3), dtype=np.float64)
class_counts = {str(k): int((klass == k).sum()) for k in sorted(set(klass.tolist()))}

# 6. small seamless detail texture (shared by every ground material)
detail_rng = np.random.RandomState(4242)
freq = np.fft.fftfreq(128)[:, None] ** 2 + np.fft.rfftfreq(128)[None, :] ** 2
spectrum = (detail_rng.standard_normal(freq.shape) + 1j * detail_rng.standard_normal(freq.shape))
spectrum = spectrum / np.maximum(np.sqrt(freq), 1.0 / 128) ** 0.7
spectrum[0, 0] = 0
detail = np.fft.irfft2(spectrum, s=(128, 128))
detail = detail / detail.std()
# +-10 % plus a fine grain layer gives fields, lawns and forest floor visible texture.
detail = 0.86 + 0.085 * detail + 0.030 * detail_rng.standard_normal(detail.shape)
detail = np.clip(detail, 0.52, 1.0)
Image.fromarray(np.repeat((detail * 255).astype(np.uint8)[:, :, None], 3, axis=2)).save(ROOT / 'ground-detail.png')
# field ground multiplies its colour by crop rows: whole periods per tile, a random depth per row,
# stretched noise that fades the rows in places; the mean stays 0.86 like the noise above
field_rng = np.random.RandomState(911)
rows = int(round(FIELD_DETAIL_M / FIELD_ROW_M))
v = (np.arange(FIELD_TEXTURE_PX) + 0.5) / FIELD_TEXTURE_PX
furrow = (0.5 - 0.5 * np.cos(2 * np.pi * ((v * rows) % 1.0)))[:, None]  # ridge at the row edges, furrow in the middle
row_gain = field_rng.uniform(0.45, 1.0, rows)[np.floor(v * rows).astype(int)][:, None]
freq = np.fft.fftfreq(FIELD_TEXTURE_PX)[:, None] ** 2 + (np.fft.rfftfreq(FIELD_TEXTURE_PX)[None, :] / 4.0) ** 2
spectrum = field_rng.standard_normal(freq.shape) + 1j * field_rng.standard_normal(freq.shape)
spectrum = spectrum / np.maximum(np.sqrt(freq), 1.0 / FIELD_TEXTURE_PX) ** 0.7
spectrum[0, 0] = 0
streaks = np.fft.irfft2(spectrum, s=(FIELD_TEXTURE_PX, FIELD_TEXTURE_PX))
streaks = 0.5 + 0.25 * streaks / streaks.std()
field = 1.0 - FIELD_ROW_DEPTH * np.clip(furrow * row_gain * streaks, 0.0, 1.0) + 0.015 * field_rng.standard_normal(furrow.shape)
field *= 0.86 / field.mean()
Image.fromarray(np.repeat((np.clip(field, 0.5, 1.0) * 255).astype(np.uint8)[:, :, None], 3, axis=2)).save(ROOT / 'ground-detail-field.png')

ground_material_names = sorted([name for name in groups if name.startswith('ground_field_') or name.startswith('ground_grass_')]
                               + ['green_forest'])
print('ground regions', regions, '| triangles', class_counts,
      '| ground materials', {name: len(groups.get(name, [])) for name in ground_material_names}, flush=True)
print('forest edge', edge_pines, 'transition', transition_pines, 'canopy triangles', canopy_cells * 2,
      'emergent', emergent_pines, flush=True)
