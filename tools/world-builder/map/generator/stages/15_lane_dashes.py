def add_box(material, cx, base, cz, sx, sy, sz, bottom=True, top=True):
    """Axis-aligned box; WT-73: trunks and posts skip the faces on the ground / inside a crown."""
    x0, x1 = cx - sx / 2, cx + sx / 2
    z0, z1 = cz - sz / 2, cz + sz / 2
    y0, y1 = base, base + sy
    if bottom:
        add_triangle(material, (x0, y0, z0), (x1, y0, z0), (x1, y0, z1))
        add_triangle(material, (x0, y0, z0), (x1, y0, z1), (x0, y0, z1))
    add_triangle(material, (x0, y0, z0), (x0, y1, z0), (x1, y1, z0))
    add_triangle(material, (x0, y0, z0), (x1, y1, z0), (x1, y0, z0))
    add_triangle(material, (x1, y0, z1), (x0, y0, z1), (x0, y1, z1))
    add_triangle(material, (x1, y0, z1), (x0, y1, z1), (x1, y1, z1))
    if top:
        add_triangle(material, (x0, y1, z0), (x1, y1, z0), (x1, y1, z1))
        add_triangle(material, (x0, y1, z0), (x1, y1, z1), (x0, y1, z1))
    add_triangle(material, (x0, y0, z0), (x0, y0, z1), (x0, y1, z1))
    add_triangle(material, (x0, y0, z0), (x0, y1, z1), (x0, y1, z0))
    add_triangle(material, (x1, y0, z1), (x1, y0, z0), (x1, y1, z0))
    add_triangle(material, (x1, y0, z1), (x1, y1, z0), (x1, y1, z1))

def add_cone(material, cx, base, cz, radius, height, sides=6, rotation=0.0, lean=(0.0, 0.0)):
    apex = (cx + lean[0], base + height, cz + lean[1])
    for i in range(sides):
        a = rotation + 2 * math.pi * i / sides
        b = rotation + 2 * math.pi * (i + 1) / sides
        p = (cx + radius * math.cos(a), base, cz + radius * math.sin(a))
        q = (cx + radius * math.cos(b), base, cz + radius * math.sin(b))
        add_triangle(material, p, q, apex)

def along_line(pts, spacing, offset):
    result = []
    distance = 0.0
    next_at = spacing * 0.5
    for i in range(len(pts) - 1):
        ax, az = pts[i]; bx, bz = pts[i + 1]
        length = math.hypot(bx - ax, bz - az)
        if length < 0.01:
            continue
        dx, dz = (bx - ax) / length, (bz - az) / length
        while next_at <= distance + length:
            t = next_at - distance
            x, z = ax + dx * t, az + dz * t
            result.append((x - dz * offset, z + dx * offset))
            next_at += spacing
        distance += length
    return result

# A centre line needs asphalt under it, and it stops where a road of the same rank or a greater one crosses.
MARKING_RANK = {'motorway': 0, 'trunk': 0, 'primary': 1, 'secondary': 2, 'tertiary': 3}
_marked = [(MARKING_RANK[rec['kind']], rec['name'] or rec['id'],
            LineString(rec['pts']).buffer(rec['drawWidth'] / 2, cap_style=2))
           for rec in way_records if rec['kind'] in MARKING_KINDS]
_marked_tree = STRtree([strip for _, _, strip in _marked])


def crosses_greater_road(record, x, z):
    own = MARKING_RANK[record['kind']], record['name'] or record['id']
    return any(_marked[int(i)][0] <= own[0] and _marked[int(i)][1] != own[1]
               for i in _marked_tree.query(Point(x, z), predicate='intersects'))


markings = 0
lane_dashes = []
for record, (kind, pts, width) in zip(way_records, road_segments):
    if kind not in MARKING_KINDS or record['surface'] in ('road_dirt', 'road_gravel') or in_old_quarter(pts):   # no paint on cobbles
        continue
    for i in range(len(pts) - 1):
        ax, az = pts[i]; bx, bz = pts[i + 1]
        length = math.hypot(bx - ax, bz - az)
        if length < 4:
            continue
        dx, dz = (bx - ax) / length, (bz - az) / length
        step = 14.0
        for start in np.arange(1.5, length - 2.0, step):
            end = min(start + 4.2, length - 0.5)
            if crosses_greater_road(record, ax + dx * (start + end) / 2, az + dz * (start + end) / 2):
                continue
            half = 0.11
            p1 = (ax + dx * start - dz * half, az + dz * start + dx * half)
            p2 = (ax + dx * start + dz * half, az + dz * start - dx * half)
            p3 = (ax + dx * end + dz * half, az + dz * end - dx * half)
            p4 = (ax + dx * end - dz * half, az + dz * end + dx * half)
            y = terrain_at((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, heights, cell_x, cell_z) + 0.32
            add_oriented('road_marking', (p1[0], y, p1[1]), (p2[0], y, p2[1]), (p3[0], y, p3[1]))
            add_oriented('road_marking', (p1[0], y, p1[1]), (p3[0], y, p3[1]), (p4[0], y, p4[1]))
            lane_dashes.append((Polygon([p1, p2, p3, p4]), groups['road_marking'][-2:]))
            markings += 1
