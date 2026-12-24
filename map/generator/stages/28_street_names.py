street_on_fence = 0
street_on_building = 0
street_on_post = 0
plot_fences = near_segments.NearSegments((None, side) for side in fence_segments)
for job in street_jobs:
    fence = plot_fences.nearest(job['x'], job['z'], 30.0)
    if fence is not None:
        _, _, px, pz, *_ = fence
        fence_base = terrain_at(px, pz, heights, cell_x, cell_z)
        add_street_quad(px, pz, job['nx'], job['nz'], job['name'], fence_base + 1.45)
        street_on_fence += 1
        continue
    # No plot fence within 20 m: hang the plate on the nearest building wall at the corner.
    wall = None
    job_point = Point(job['x'], job['z'])
    for poly in building_polys:
        if poly.area < 15.0:
            continue
        minx, minz, maxx, maxz = poly.bounds
        if job['x'] < minx - 30 or job['x'] > maxx + 30 or job['z'] < minz - 30 or job['z'] > maxz + 30:
            continue
        coords = list(poly.exterior.coords)[:-1]
        for index, a in enumerate(coords):
            b = coords[(index + 1) % len(coords)]
            ax, az = a
            bx, bz = b
            ex, ez = bx - ax, bz - az
            length2 = ex * ex + ez * ez
            if length2 < 1e-6:
                continue
            t = max(0.0, min(1.0, ((job['x'] - ax) * ex + (job['z'] - az) * ez) / length2))
            px, pz = ax + ex * t, az + ez * t
            distance = math.hypot(job['x'] - px, job['z'] - pz)
            if wall is None or distance < wall[0]:
                wall = (distance, px, pz)
    if wall is not None and wall[0] < 45.0:
        _, px, pz = wall
        nx, nz = job['x'] - px, job['z'] - pz
        length = math.hypot(nx, nz) or 1.0
        nx, nz = nx / length, nz / length
        wall_base = terrain_at(px, pz, heights, cell_x, cell_z)
        add_street_quad(px + nx * 0.06, pz + nz * 0.06, nx, nz, job['name'], wall_base + 2.35)
        street_on_building += 1
        continue
    # Last resort: a short corner fence return, never a bare pole.
    base = terrain_at(job['x'], job['z'], heights, cell_x, cell_z)
    along = (job['nz'], -job['nx'])
    ax = job['x'] - along[0] * 1.1
    az = job['z'] - along[1] * 1.1
    bx = job['x'] + along[0] * 1.1
    bz = job['z'] + along[1] * 1.1
    add_fence_side(ax, az, bx, bz, 'fence_metal', 'fence_metal', 0.06, 1.5)
    add_street_quad(job['x'], job['z'], job['nx'], job['nz'], job['name'], base + 1.45)
    street_on_post += 1
print('street sign mounts: fence', street_on_fence, 'building', street_on_building, 'return', street_on_post, flush=True)
print('front fences', fenced_plots, 'incl.', len(detailed_plots), 'detailed plots;', len(private_plots), 'private plots total', flush=True)
