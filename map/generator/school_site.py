"""Placement of the Vysoke school (a real building near Okhtyrka, OSM way 1550342455).

The outer region build reads these constants to flatten a pad, clear generic footprints and trees
inside it, embed a low-poly LOD node into the region tile and add collision boxes. The full model is
map/assets/region/heroes/school-vysoke.glb, already in the hero frame.

Transform: model glTF coordinates (lx, ly, lz), metres, are scaled by SCALE, rotated
in the ground plane by SITE_YAW (OSM footprint long axis) and anchored so the school
building footprint centre lands on SITE_CENTER. Vertical: local school ground is at
GROUND_Y (the yard/spawn level); world terrain at the site is the flattened site_base, so a
hero-local vertex has y = (ly - GROUND_Y) * SCALE above the hero root at (SITE_X, site_base,
SITE_Z).
"""
import math

HERO_ID = 'school-vysoke'
LOD_NODE = f'hero_lod_{HERO_ID}'
OSM_WAY_ID = 1550342455
USER_LAT = 50.285008
USER_LON = 35.031707

# Local Okhtyrka frame (same origin as build_data.py / build_region.py).
SITE_X = 10285.498121931114
SITE_Z = 2920.398074563543
SITE_YAW_DEG = 17.0140671912092
SITE_YAW = math.radians(SITE_YAW_DEG)
COS_YAW = math.cos(SITE_YAW)
SIN_YAW = math.sin(SITE_YAW)
SCALE = 0.78
ANCHOR_X = -14.05  # centre of the school-shell building footprint in model glTF coords
ANCHOR_Z = -15.70
GROUND_Y = -1.50

# School-world campus yard rectangle (glTF x,z); generic map buildings/trees inside are cleared.
YARD_X0, YARD_Z0, YARD_X1, YARD_Z1 = -60.0, -70.0, 60.0, 40.0
# School-shell building bbox (glTF x,z), used for the LOD boxes and the collision rows.
WINGS = (
    # x0, x1, z0, z1, y0, y1
    (-43.8, 26.5, -3.9, 13.4, -1.7, 11.2),   # main south wing, 3 storeys
    (-5.0, 18.5, -45.2, -3.9, -1.7, 8.6),    # north gym wing
)


def school_to_world(lx, lz):
    """School-world glTF (x,z) -> Okhtyrka local (x,z)."""
    dx = (lx - ANCHOR_X) * SCALE
    dz = (lz - ANCHOR_Z) * SCALE
    return (SITE_X + COS_YAW * dx - SIN_YAW * dz,
            SITE_Z + SIN_YAW * dx + COS_YAW * dz)


def world_to_school(wx, wz):
    """Okhtyrka local (x,z) -> model glTF (x,z)."""
    dx = wx - SITE_X
    dz = wz - SITE_Z
    return ((COS_YAW * dx + SIN_YAW * dz) / SCALE + ANCHOR_X,
            (-SIN_YAW * dx + COS_YAW * dz) / SCALE + ANCHOR_Z)


def in_yard(wx, wz, margin=0.0):
    lx, lz = world_to_school(wx, wz)
    return (YARD_X0 - margin <= lx <= YARD_X1 + margin
            and YARD_Z0 - margin <= lz <= YARD_Z1 + margin)


def school_to_hero(lx, ly, lz):
    """School-world glTF -> hero-local glTF frame (root placed at SITE_X, site_base, SITE_Z)."""
    wx, wz = school_to_world(lx, lz)
    return (wx - SITE_X, (ly - GROUND_Y) * SCALE, wz - SITE_Z)


def world_y(ly, site_base):
    return site_base + (ly - GROUND_Y) * SCALE


def collision_boxes(site_base):
    """Drive collision OBB rows for the two school wings, in Okhtyrka local coords."""
    rows = []
    for x0, x1, z0, z1, _y0, y1 in WINGS:
        corners = [school_to_world(lx, lz)
                   for lx, lz in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]
        row = []
        for x, z in corners:
            row.extend((round(x, 1), round(z, 1)))
        row.extend((round(site_base + 0.05, 2), round(world_y(y1, site_base), 2)))
        rows.append(row)
    return rows
