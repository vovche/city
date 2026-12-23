# --- central footprint grading ------------------------------------------------------------
# Daylight review: walls stand on the lowest terrain under their footprint, so on the 33 m DEM
# slope the uphill wall of a long central building was buried by the whole rise (up to 4.8 m).
# Two steps for the central non-private buildings (GRADE_RADIUS_M, GRADE_MIN_AREA):
# 1. Grading. Where the rise under the walls exceeds GRADE_TARGET_M, the terrain grid around the
#    footprint is graded like a building terrace: nodes move (least squares, smooth membrane)
#    until the rise is GRADE_TARGET_M, and no other building's rise grows past its old value or
#    its own allowance. Roads, sidewalks and every building drape onto the graded grid.
#    Carved river banks and asset landmark sites keep their nodes.
# 2. Plinth. footprint_base() stands such a building up to GRADE_PLINTH_M above its lowest
#    ground, so at most GRADE_BURY_M of the uphill wall is buried; the downhill side shows a
#    plinth of at most GRADE_PLINTH_M (walls already reach 0.4 m below the base).
GRADE_CENTRE = (430.0, 700.0)
GRADE_RADIUS_M = 900.0
GRADE_BURY_M = 0.6         # uphill wall burial left after the plinth lift
GRADE_PLINTH_M = 0.6       # most a central building stands above its lowest ground
GRADE_TARGET_M = GRADE_BURY_M + GRADE_PLINTH_M   # rise the grading aims for (and triggers at)
GRADE_HOUSE_M = 0.6        # allowance for buildings without the plinth lift
GRADE_FOOT_M = 0.3         # a lifted wall reaches this far below its lowest ground
GRADE_MIN_AREA = 150.0     # m2; private houses, garages and sheds are not targets
GRADE_MAX_SHIFT_M = 2.0    # no node moves further
GRADE_ROUNDS = 12          # greedy passes over the targets
GRADE_ACCEPT_M = GRADE_TARGET_M + 0.15   # rise a kept target must reach
GRADE_SKIP_KINDS = {'garage', 'garages', 'shed', 'roof', 'hut', 'kiosk', 'carport',
                    'greenhouse', 'construction', 'ruins', 'container'}


def footprint_key(poly):
    return tuple((round(x, 2), round(z, 2)) for x, z in poly.exterior.coords)


def perimeter_points(poly, step=2.0):
    coords = list(poly.exterior.coords)
    points = []
    for (ax, az), (bx, bz) in zip(coords, coords[1:]):
        n = max(1, int(math.hypot(bx - ax, bz - az) / step))
        points.extend((ax + (bx - ax) * k / n, az + (bz - az) * k / n) for k in range(n))
    return points


def grade_footprints():
    landmark_ids = {record['osmId'] for record in assets.load_assets()}
    cx0, cz0 = GRADE_CENTRE
    # The same WT-129 river setback the building pass applies: such footprints are never built.
    setback = prep(unary_union([body['poly'] for body in water_bodies if body['kind'] == 'river'])
                   .buffer(50.0))

    def cell_of(x, z):
        gx, gz = (x + HALF_X) / cell_x, (z + HALF_Z) / cell_z
        ix = min(max(int(gx), 0), GRID - 1); iz = min(max(int(gz), 0), GRID - 1)
        fx = min(max(gx - ix, 0), 1); fz = min(max(gz - iz, 0), 1)
        # Same split as terrain_at: weights of the rendered triangle's three nodes.
        if fz <= fx:
            return ((iz, ix), 1 - fx), ((iz, ix + 1), fx - fz), ((iz + 1, ix + 1), fz)
        return ((iz, ix), 1 - fz), ((iz + 1, ix), fz - fx), ((iz + 1, ix + 1), fx)

    sites = []   # (key, samples [(weights)], node set, target, landmark)
    for element in osm['elements']:
        tags = element.get('tags') or {}
        if 'building' not in tags:
            continue
        if element['type'] == 'way':
            rings = [way_points(element.get('geometry'))]
        elif element['type'] == 'relation':
            rings = relation_outers(element)
        else:
            continue
        for ring in rings:
            poly = polygon_from(ring)
            if poly is None or poly.is_empty:
                continue
            c = poly.centroid
            dist = math.hypot(c.x - cx0, c.y - cz0)
            if dist > GRADE_RADIUS_M + 300.0:
                continue
            landmark = element['type'] == 'way' and element['id'] in landmark_ids
            if not landmark and setback.intersects(poly):
                continue
            outline = poly.buffer(8.0) if landmark else poly
            samples = [cell_of(x, z) for x, z in perimeter_points(outline)]
            nodes = {node for sample in samples for node, _ in sample}
            target = (not landmark and dist <= GRADE_RADIUS_M and poly.area >= GRADE_MIN_AREA
                      and tags.get('building') not in GRADE_SKIP_KINDS)
            if target:
                GRADE_LIFT_KEYS.add(footprint_key(poly))
            sites.append((f"{element['type']}/{element['id']}", samples, nodes, target, landmark))
    # Microsoft houses join after this pass; they are neighbours to protect, never targets.
    for name in ('microsoft-additions.json',) if MICROSOFT else ():
        path = MEASURED / name
        for ident, record in sorted(json.loads(path.read_text(encoding='utf-8')).items()):
            poly = Polygon([xy(lon, lat) for lon, lat in record['ring']])
            if not poly.is_valid:
                poly = poly.buffer(0)
            if poly.geom_type != 'Polygon' or poly.is_empty:
                continue
            c = poly.centroid
            if math.hypot(c.x - cx0, c.y - cz0) > GRADE_RADIUS_M + 300.0:
                continue
            samples = [cell_of(x, z) for x, z in perimeter_points(poly)]
            nodes = {node for sample in samples for node, _ in sample}
            sites.append((ident, samples, nodes, False, False))

    def heights_of(samples, shift=None):
        out = []
        for sample in samples:
            h = 0.0
            for (iz, ix), w in sample:
                h += w * (heights[iz][ix] + (shift.get((iz, ix), 0.0) if shift else 0.0))
            out.append(h)
        return out

    rise0 = []
    for _, samples, _, _, _ in sites:
        g = heights_of(samples)
        rise0.append(max(g) - min(g))
    targets = [i for i, site in enumerate(sites) if site[3] and rise0[i] > GRADE_TARGET_M]
    fixed = set()
    for _, _, nodes, _, landmark in sites:
        if landmark:
            fixed.update(nodes)
    for iz in range(GRID + 1):
        for ix in range(GRID + 1):
            if heights[iz][ix] != base_heights[iz][ix]:
                fixed.update((iz + dz, ix + dx) for dz in (-1, 0, 1) for dx in (-1, 0, 1))
    by_node = {}
    for i, (_, _, nodes, _, landmark) in enumerate(sites):
        if not landmark:
            for node in nodes:
                by_node.setdefault(node, []).append(i)
    allowance = [GRADE_TARGET_M if site[3] else GRADE_HOUSE_M for site in sites]
    shift = {}

    def rise(i, trial=None):
        g = []
        for sample in sites[i][1]:
            h = 0.0
            for node, w in sample:
                d = trial.get(node) if trial is not None and node in trial else shift.get(node, 0.0)
                h += w * (heights[node[0]][node[1]] + d)
            g.append(h)
        return max(g) - min(g), (max(g) + min(g)) / 2

    # Greedy and monotone: a target pulls the free nodes under its walls toward its middle level;
    # the move is halved until no other building's rise exceeds max(its current rise, allowance).
    for _ in range(GRADE_ROUNDS):
        changed = False
        for i in targets:
            r, mid = rise(i)
            if r <= GRADE_TARGET_M + 0.01:
                continue
            # First the target alone, then together with the buildings that blocked it: the
            # shared terrace compresses every member's slope, its edge cells take the rise.
            members = [i]
            for _attempt in range(3):
                nodes = sorted({n for j in members for n in sites[j][2] if n not in fixed})
                if not nodes:
                    break
                g_lo = min(rise(j)[1] - rise(j)[0] / 2 for j in members)
                g_hi = max(rise(j)[1] + rise(j)[0] / 2 for j in members)
                mid = (g_lo + g_hi) / 2
                k = min(1.0, GRADE_TARGET_M / max(rise(j)[0] for j in members))
                others = sorted({j for n in nodes for j in by_node.get(n, ())} - {i})
                limits = {j: max(min(rise(j)[0], rise0[j]), allowance[j]) + 0.005 for j in others}
                step = 1.0
                blockers = set()
                while step >= 1 / 16:
                    trial = {}
                    for node in nodes:
                        h = heights[node[0]][node[1]] + shift.get(node, 0.0)
                        d = shift.get(node, 0.0) + (mid - h) * (1 - k) * step
                        trial[node] = min(max(d, -GRADE_MAX_SHIFT_M), GRADE_MAX_SHIFT_M)
                    bad = [j for j in others if rise(j, trial)[0] > limits[j]]
                    if step == 1.0:
                        blockers = set(bad)
                    if rise(i, trial)[0] < r - 0.02 and not bad:
                        shift.update(trial)
                        changed = True
                        break
                    step /= 2
                else:
                    if blockers - set(members):
                        members = sorted(set(members) | blockers)
                        continue
                break
        if not changed:
            break
    shift = {node: round(d, 3) for node, d in shift.items() if abs(d) >= 0.005}
    report = []
    for i in targets:
        free = sum(1 for n in sites[i][2] if n not in fixed)
        report.append((sites[i][0], round(rise0[i], 2), round(rise(i)[0], 2), f'{free}/{len(sites[i][2])}'))
    worse = [(sites[j][0], round(rise0[j], 2), round(rise(j)[0], 2)) for j in range(len(sites))
             if not sites[j][4] and rise(j)[0] > max(rise0[j], allowance[j]) + 0.02]
    for (iz, ix), d in shift.items():
        heights[iz][ix] += d
    left = [row for row in report if row[2] > GRADE_ACCEPT_M]
    print('footprint grading: targets', len(targets), 'reached', len(targets) - len(left),
          'left above', GRADE_ACCEPT_M, len(left), 'others worse', len(worse), 'nodes moved', len(shift),
          'max shift', round(max((abs(d) for d in shift.values()), default=0.0), 2), flush=True)
    for row in report:
        print('  graded' if row[2] <= GRADE_ACCEPT_M else '  left', *row, flush=True)
    for row in worse:
        print('  worse', *row, flush=True)
    return shift


def footprint_base(poly):
    """(wall base, collider row base, wall foot) for a building footprint."""
    base = surface_height(poly, heights, cell_x, cell_z)
    if poly.geom_type != 'Polygon' or footprint_key(poly) not in GRADE_LIFT_KEYS:
        return base, base, base - 0.4
    ground = [terrain_at(x, z, heights, cell_x, cell_z) for x, z in perimeter_points(poly)]
    low = min(min(ground), base)
    lift = min(max(max(ground) - low - GRADE_BURY_M, 0.0), GRADE_PLINTH_M)
    wall_base = max(base, low + lift)
    return wall_base, base, min(wall_base - 0.4, low - GRADE_FOOT_M)


GRADE_LIFT_KEYS = set()
graded_nodes = grade_footprints()
