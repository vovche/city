import bpy, json, math, os, struct
from pathlib import Path
from mathutils import Vector
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import nb3_sites

ROOT = Path(os.environ.get('OKHTYRKA_WORK', '/tmp/okhtyrka'))
data = json.loads((ROOT / 'data.json').read_text())

COLORS = {
    'terrain': (0.10, 0.16, 0.06),
    'terrain_slope': (0.14, 0.15, 0.055),
    'terrain_steep': (0.19, 0.145, 0.07),
    # WT-134: the operator's palette (refs/private-house) — terracotta #A65E46, light silicate
    # #D5CFC2, grey slate #6E7275, painted fence #2F6B55 — converted from sRGB to linear.
    'house_brick_red': (0.381, 0.112, 0.061),
    'house_brick_white': (0.667, 0.624, 0.539),
    'house_facade_tex': (0.667, 0.624, 0.539),
    'house_trim_red': (0.381, 0.112, 0.061),
    'house_trim_roof': (0.10, 0.11, 0.12),
    'house_plinth': (0.42, 0.41, 0.38),
    'fence_plinth': (0.42, 0.41, 0.38),
    'house_trim_blue': (0.05, 0.16, 0.45),
    'house_timber': (0.13, 0.12, 0.10),
    'gas_pipe': (0.85, 0.58, 0.04),
    'firewood': (0.30, 0.19, 0.10),
    'window_greenhouse': (0.42, 0.50, 0.44),
    # Texture-backed walls from build_brick_textures.py. The flat colour is only the
    # fallback for a work directory where the PNGs have not been generated yet.
    'brick_red_tex': (0.45, 0.20, 0.14),
    'brick_white_tex': (0.78, 0.76, 0.70),
    'panel_gray_tex': (0.70, 0.71, 0.70),
    # Blocks-realism: per-building tint variants share the base tile image
    # (TEXTURE_IMAGES below) and differ only by the MULTIPLY tint in
    # textured_material(), so neighbouring blocks stop reading as one slab.
    'brick_red_tex_b': (0.40, 0.17, 0.12),
    'brick_red_tex_c': (0.48, 0.20, 0.12),
    'brick_white_tex_b': (0.72, 0.70, 0.64),
    'panel_gray_tex_b': (0.66, 0.68, 0.70),
    'panel_gray_tex_c': (0.64, 0.62, 0.56),
    # Dark red-brown plinth band and pale patched panel on blind ends;
    # painted boarding of enclosed balconies (references show all three).
    'block_plinth': (0.30, 0.18, 0.14),
    'panel_patch': (0.66, 0.64, 0.59),
    'balcony_board': (0.34, 0.29, 0.23),
    'roof_slate': (0.156, 0.168, 0.178),
    'roof_slate_dark': (0.10, 0.11, 0.12),
    'window_frame': (0.92, 0.91, 0.87),
    # Glass is a light blue-grey, not a void: at city distance a near-black pane reads as a hole.
    'window_glass': (0.20, 0.27, 0.34),
    'door_wood': (0.28, 0.15, 0.07),
    'foundation': (0.42, 0.41, 0.38),
    'chimney_brick': (0.40, 0.13, 0.07),
    'chimney_cap': (0.42, 0.41, 0.38),
    'metal_antenna': (0.55, 0.56, 0.57),
    'metal_trim': (0.36, 0.38, 0.40),
    'house_path': (0.33, 0.30, 0.24),
    'roof_ridge': (0.09, 0.095, 0.105),
    # Fallback flat colours for the texture-backed roofs and fences (used only when the
    # house_textures.py images are missing from the work directory).
    'roof_slate_tex': (0.166, 0.172, 0.166),
    'roof_metal_red': (0.26, 0.07, 0.045),
    'roof_metal_brown': (0.17, 0.09, 0.05),
    'roof_metal_green': (0.07, 0.13, 0.07),
    'roof_metal_blue': (0.06, 0.11, 0.24),
    'fence_green': (0.0284, 0.147, 0.0906),
    'gate_green': (0.0284, 0.147, 0.0906),
    'fence_sheet': (0.035, 0.12, 0.075),
    'fence_wood': (0.48, 0.34, 0.18),
    'fence_wood_dark': (0.30, 0.20, 0.10),
    'fence_metal': (0.42, 0.47, 0.50),
    'fence_blue': (0.10, 0.30, 0.62),
    'fence_mesh': (0.20, 0.23, 0.23),
    'fence_tex': (0.20, 0.34, 0.26),
    'fence_brick': (0.44, 0.20, 0.13),
    'fence_concrete': (0.68, 0.66, 0.60),
    'gate_wood': (0.36, 0.24, 0.12),
    'gate_metal': (0.28, 0.31, 0.33),
    'plate_blue': (0.10, 0.24, 0.44),
    'tree_birch': (0.80, 0.78, 0.70),
    'tree_canopy_c': (0.09, 0.22, 0.06),
    'tree_canopy_d': (0.14, 0.28, 0.07),
    'tree_canopy_e': (0.11, 0.24, 0.05),
    'building_house': (0.40, 0.28, 0.15),
    'building_residential': (0.32, 0.23, 0.12),
    'building_apartments': (0.24, 0.24, 0.23),
    'building_school': (0.44, 0.32, 0.10),
    # School buildings carry their own pastel plaster; solid walls, no texture map.
    'school_blue': (0.58, 0.72, 0.80),
    'school_turquoise': (0.24, 0.62, 0.58),
    'building_commercial': (0.33, 0.22, 0.16),
    'building_industrial': (0.20, 0.19, 0.17),
    'building_church': (0.55, 0.53, 0.46),
    'building_garage': (0.18, 0.18, 0.17),
    'building_default': (0.34, 0.27, 0.18),
    'roof_flat': (0.17, 0.165, 0.16),
    'roof_red': (0.26, 0.07, 0.045),
    'roof_brown': (0.17, 0.09, 0.05),
    'roof_gray': (0.13, 0.13, 0.13),
    'roof_green': (0.07, 0.13, 0.07),
    'roof_metal': (0.30, 0.33, 0.34),
    'sidewalk': (0.30, 0.285, 0.255),
    'road_marking': (0.58, 0.58, 0.54),
    'lamp_pole': (0.16, 0.16, 0.17),
    'lamp_head': (0.42, 0.39, 0.30),
    'tree_trunk': (0.10, 0.07, 0.04),
    'tree_canopy_a': (0.045, 0.13, 0.035),
    'tree_canopy_b': (0.065, 0.17, 0.05),
    'road_major': (0.040, 0.043, 0.048),
    'road_gravel': (0.25, 0.22, 0.17),
    'road_dirt': (0.20, 0.16, 0.11),
    'road_concrete': (0.38, 0.37, 0.34),
    'road_minor': (0.070, 0.074, 0.082),
    'road_service': (0.112, 0.106, 0.096),
    'asphalt_plain': (0.042, 0.045, 0.049),
    'yard_asphalt': (0.090, 0.087, 0.080),
    'shoulder_dirt': (0.078, 0.066, 0.055),
    'path': (0.18, 0.15, 0.10),
    'water': (0.015, 0.08, 0.16),
    # river valley overlay (river_valley.py): meadow/bank/path/prop fallbacks; ground_flowers,
    # path_river_* and river_wood/river_atlas carry the river_* maps from TEXTURE_IMAGES.
    'green_meadow_a': (0.0296, 0.0612, 0.0194),
    'green_meadow_b': (0.0194, 0.0452, 0.016),
    'green_meadow_c': (0.0395, 0.0648, 0.0222),
    'green_lawn': (0.0482, 0.0887, 0.0262),
    'ground_wet_bank': (0.0545, 0.0452, 0.0273),
    'ground_sand': (0.1384, 0.117, 0.0648),
    'ground_flowers': (0.0296, 0.0612, 0.0194),
    'path_river_dirt': (0.15, 0.0976, 0.0497),
    'path_river_gravel': (0.1384, 0.107, 0.0685),
    'river_wood': (0.2159, 0.1441, 0.0844),
    'river_atlas': (0.0343, 0.0612, 0.0232),
    'pier_post': (0.0612, 0.0395, 0.0232),
    'bench_metal': (0.0482, 0.0513, 0.0482),
    'bin_dark': (0.0343, 0.0482, 0.0369),
    'green_forest': (0.045, 0.078, 0.036),
    'green_grass': (0.070, 0.100, 0.052),
    'green_park': (0.058, 0.094, 0.048),
    'green_cemetery': (0.080, 0.104, 0.070),
    'ground_residential': (0.086, 0.108, 0.068),
    'ground_industrial': (0.092, 0.088, 0.074),
    'sign_pole': (0.30, 0.31, 0.32),
    'traffic_pole': (0.30, 0.31, 0.32),
    'traffic_body': (0.06, 0.06, 0.07),
    'traffic_red': (0.45, 0.03, 0.03),
    'rail_signal_red': (0.45, 0.03, 0.03),
    'traffic_amber': (0.50, 0.30, 0.02),
    'traffic_green': (0.05, 0.50, 0.15),
    'bump_yellow': (0.62, 0.48, 0.08),
    'bump_black': (0.06, 0.06, 0.06),
    'bridge_concrete': (0.42, 0.42, 0.40),
    'bridge_pier': (0.33, 0.33, 0.32),
    'rail_ballast': (0.18, 0.17, 0.16),
    'rail_sleeper': (0.12, 0.09, 0.06),
    'rail_metal': (0.45, 0.46, 0.48),
    'train_body': (0.10, 0.28, 0.16),
    'train_loco': (0.46, 0.10, 0.08),
    'train_freight': (0.28, 0.18, 0.10),
    'train_roof': (0.22, 0.23, 0.24),
    'train_window': (0.05, 0.08, 0.12),
    'train_stripe': (0.82, 0.78, 0.62),
    'train_wheel': (0.06, 0.06, 0.07),
    'landmark_plaster': (0.78, 0.70, 0.55),
    'landmark_rose': (0.82, 0.55, 0.52),
    'landmark_brick': (0.47, 0.21, 0.13),
    'landmark_trim': (0.89, 0.86, 0.78),
    'grave_stone': (0.50, 0.49, 0.45),
    'grave_marble': (0.78, 0.77, 0.72),
    'grave_granite': (0.035, 0.038, 0.045),
    'grave_metal': (0.10, 0.11, 0.13),
    'grave_green': (0.035, 0.10, 0.065),
    'grave_photo': (0.012, 0.013, 0.016),
    'grave_mound': (0.045, 0.060, 0.030),
    'landmark_stone': (0.55, 0.53, 0.48),
    'landmark_roof': (0.16, 0.28, 0.22),
    'landmark_roof_dark': (0.12, 0.14, 0.15),
    'landmark_glass': (0.20, 0.27, 0.34),
    'landmark_clock': (0.93, 0.91, 0.83),
    'balcony_slab': (0.62, 0.62, 0.58),
    'balcony_rail': (0.17, 0.19, 0.21),
    'balcony_wood': (0.44, 0.31, 0.19),
    'roof_cap': (0.15, 0.15, 0.16),
    'awning_red': (0.52, 0.09, 0.07),
    'awning_green': (0.09, 0.32, 0.16),
    'awning_blue': (0.08, 0.18, 0.38),
    'awning_cream': (0.72, 0.64, 0.48),
    'shop_sign': (0.92, 0.90, 0.82),
    'facade_trim': (0.86, 0.84, 0.79),
    'car_white': (0.82, 0.82, 0.80),
    'car_silver': (0.55, 0.57, 0.58),
    'car_dark': (0.11, 0.12, 0.14),
    'car_red': (0.45, 0.08, 0.06),
    'car_blue': (0.07, 0.15, 0.35),
    'car_green': (0.10, 0.26, 0.14),
    # Realism props: warm beige and dark brown paints for the parked-car set.
    'car_beige': (0.60, 0.55, 0.42),
    'car_brown': (0.27, 0.14, 0.075),
    'car_glass': (0.20, 0.27, 0.34),
    'car_tyre': (0.04, 0.04, 0.045),
    'car_light': (0.86, 0.78, 0.42),
    'car_light_red': (0.52, 0.05, 0.05),
    'station_concrete': (0.58, 0.57, 0.53),
    'station_roof': (0.20, 0.28, 0.24),
    'church_wall': (0.86, 0.82, 0.72),
    'church_roof': (0.22, 0.32, 0.28),
    'church_gold': (0.72, 0.58, 0.16),
    'bus_shelter': (0.24, 0.27, 0.29),
    'bus_glass': (0.20, 0.27, 0.34),
    # Realism props: utility poles and overhead wires.
    'pole_concrete': (0.46, 0.45, 0.42),
    'pole_wood': (0.04, 0.025, 0.014),
    'wire': (0.02, 0.02, 0.022),
    # Panel-9 hero asset pilot (assets/panel9/**): flat base colours exported by
    # assets/panel9/build_panel9.py. The GLB carries no procedural node trees;
    # the material names are kept plain so asset.json lists them verbatim.
    'concrete': (0.36, 0.345, 0.31),
    'seam': (0.50, 0.49, 0.46),
    'patch': (0.46, 0.46, 0.44),
    'plinth': (0.24, 0.23, 0.21),
    'roof': (0.08, 0.08, 0.08),
    'flashing': (0.55, 0.57, 0.58),
    'pvc': (0.70, 0.70, 0.68),
    'wood_old': (0.17, 0.14, 0.11),
    'glass': (0.05, 0.065, 0.075),
    'interior': (0.035, 0.032, 0.03),
    'curtain_beige': (0.62, 0.52, 0.38),
    'curtain_white': (0.80, 0.79, 0.76),
    'curtain_brown': (0.36, 0.22, 0.14),
    'balcony_panel': (0.42, 0.42, 0.40),
    'siding_white': (0.66, 0.66, 0.64),
    'siding_beige': (0.60, 0.52, 0.38),
    'metal_dark': (0.10, 0.10, 0.10),
    'metal_rust': (0.24, 0.12, 0.07),
    'gas_yellow': (0.80, 0.62, 0.10),
    'door_metal': (0.30, 0.31, 0.32),
    'ac_white': (0.88, 0.88, 0.86),
    'brick': (0.45, 0.20, 0.13),
    'vent_dark': (0.03, 0.03, 0.03),
    'step_concrete': (0.33, 0.32, 0.30),
    'grille': (0.12, 0.12, 0.12),
    # School hero assets (assets/schools/**): flat base colours exported by the vendored
    # build_sites.py (prefix school_) and build_school3.py (prefix lyceum_). The prefixes keep
    # school materials from reusing unrelated world/panel-9 materials with the same short name.
    'lyceum_band_w': (0.7, 0.69, 0.65),
    'lyceum_brick_w': (0.8, 0.78, 0.71),
    'lyceum_canopy_white': (0.86, 0.86, 0.84),
    'lyceum_curtain_beige': (0.66, 0.56, 0.4),
    'lyceum_dome': (0.82, 0.84, 0.82),
    'lyceum_door_brown': (0.28, 0.17, 0.1),
    'lyceum_flashing_w': (0.72, 0.73, 0.72),
    'lyceum_galv': (0.5, 0.52, 0.53),
    'lyceum_glass': (0.05, 0.065, 0.075),
    'lyceum_green_paint': (0.02, 0.11, 0.065),
    'lyceum_lambrequin': (0.72, 0.6, 0.42),
    'lyceum_louvre': (0.18, 0.18, 0.18),
    'lyceum_meander': (0.86, 0.87, 0.83),
    'lyceum_metal_dark': (0.08, 0.08, 0.08),
    'lyceum_plant': (0.1, 0.28, 0.07),
    'lyceum_pot': (0.45, 0.2, 0.1),
    'lyceum_pvc': (0.86, 0.86, 0.84),
    'lyceum_rail': (0.55, 0.56, 0.57),
    'lyceum_rail_green': (0.04, 0.24, 0.13),
    'lyceum_roof': (0.07, 0.07, 0.07),
    'lyceum_roof_patch': (0.12, 0.12, 0.115),
    'lyceum_sill_white': (0.75, 0.75, 0.72),
    'lyceum_step': (0.34, 0.33, 0.31),
    'lyceum_tulle': (0.88, 0.88, 0.86),
    'lyceum_wall_blue': (0.38, 0.47, 0.56),
    'lyceum_wall_cream': (0.62, 0.56, 0.42),
    'lyceum_wall_mint': (0.42, 0.55, 0.45),
    'school_ac_white': (0.88, 0.88, 0.86),
    'school_alu': (0.42, 0.43, 0.44),
    'school_alu_comp': (0.2, 0.33, 0.55),
    'school_band': (0.42, 0.41, 0.38),
    'school_bell_red': (0.6, 0.04, 0.03),
    'school_blind': (0.72, 0.7, 0.62),
    'school_brick': (0.56, 0.54, 0.49),
    'school_cam_white': (0.85, 0.85, 0.85),
    'school_ceiling': (0.75, 0.75, 0.72),
    'school_column_white': (0.78, 0.77, 0.73),
    'school_curtain_beige': (0.66, 0.56, 0.4),
    'school_curtain_white': (0.82, 0.81, 0.78),
    'school_door_metal': (0.3, 0.24, 0.18),
    'school_galv': (0.5, 0.52, 0.53),
    'school_glass': (0.05, 0.065, 0.075),
    'school_glass_frost': (0.42, 0.45, 0.45),
    'school_glassblock': (0.45, 0.55, 0.52),
    'school_granite': (0.3, 0.24, 0.22),
    'school_letters': (0.8, 0.62, 0.16),
    'school_lobby_floor': (0.3, 0.22, 0.18),
    'school_lobby_wall': (0.55, 0.52, 0.45),
    'school_m_blue': (0.04, 0.13, 0.38),
    'school_m_blue_d': (0.03, 0.08, 0.24),
    'school_m_blue_l': (0.1, 0.3, 0.6),
    'school_m_green': (0.08, 0.33, 0.1),
    'school_m_grey': (0.33, 0.33, 0.34),
    'school_m_orange': (0.78, 0.3, 0.05),
    'school_m_red': (0.55, 0.06, 0.04),
    'school_m_white': (0.82, 0.8, 0.73),
    'school_m_yellow': (0.86, 0.64, 0.07),
    'school_metal_dark': (0.08, 0.08, 0.08),
    'school_mortar': (0.4, 0.39, 0.37),
    'school_plant': (0.1, 0.28, 0.07),
    'school_plaster': (0.66, 0.47, 0.31),
    'school_plaster_trim': (0.78, 0.76, 0.7),
    'school_plinth': (0.22, 0.21, 0.2),
    'school_pot': (0.45, 0.2, 0.1),
    'school_pvc': (0.8, 0.8, 0.78),
    'school_rail': (0.55, 0.56, 0.57),
    'school_roof': (0.07, 0.07, 0.07),
    'school_roof_patch': (0.12, 0.12, 0.115),
    'school_roof_red': (0.42, 0.09, 0.05),
    'school_sign_blue': (0.05, 0.16, 0.42),
    'school_sign_green': (0.05, 0.45, 0.15),
    'school_sill_white': (0.75, 0.75, 0.72),
    'school_step': (0.34, 0.33, 0.31),
    'school_vent_dark': (0.03, 0.03, 0.03),
    'school_wall_blue': (0.38, 0.47, 0.56),
    'school_wall_cream': (0.62, 0.56, 0.42),
    'school_wall_mint': (0.42, 0.55, 0.45),
    'school_wood_white': (0.6, 0.6, 0.56),
}
EMISSIVE = {
    'rail_signal_red': (0.85, 0.015, 0.015),
    'traffic_green': (0.10, 0.75, 0.25),
}

def surf(roughness, metallic=0.0, specular=None, ior=None, coat=None):
    """One SURFACE row: (roughness, metallic, specular, ior, clearcoat)."""
    return (roughness, metallic, specular, ior, coat)

# Per-material surface response. Before this every material kept the Blender defaults
# (0.85 / metallic 0), so glass, chrome and gloss paint all read like plaster.
SURFACE = {
    # Glass: sharp reflection with dielectric Fresnel, IOR 1.5 is window glass. The light
    # base colour and 0.08 roughness keep panes reading as pale blue glass at city distance.
    'window_glass': surf(0.08, 0.05, specular=0.8, ior=1.5),
    'window_greenhouse': surf(0.15, 0.05, specular=0.7, ior=1.5),
    'car_glass': surf(0.08, 0.05, specular=0.8, ior=1.5),
    'landmark_glass': surf(0.08, 0.05, specular=0.8, ior=1.5),
    'bus_glass': surf(0.08, 0.05, specular=0.8, ior=1.5),
    'train_window': surf(0.18, specular=0.6, ior=1.5),
    # Window frames in painted timber / PVC: satin, not gloss.
    'window_frame': surf(0.55),
    # Galvanised / painted steel: rails, poles, gates and lamp lenses.
    'rail_metal': surf(0.42, 0.85),
    'lamp_pole': surf(0.50, 0.80),
    'traffic_pole': surf(0.50, 0.80),
    'sign_pole': surf(0.48, 0.80),
    'gate_metal': surf(0.45, 0.85),
    'gate_green': surf(0.45, 0.3),
    'fence_metal': surf(0.45, 0.80),
    'fence_blue': surf(0.45, 0.80),
    'car_light': surf(0.35, 0.75),
    'car_light_red': surf(0.35, 0.75),
    'train_wheel': surf(0.55, 0.90),
    # Car paint: metallic flake plus a thin clearcoat.
    'car_white': surf(0.40, 0.30, specular=0.5, coat=0.3),
    'car_silver': surf(0.38, 0.35, specular=0.5, coat=0.3),
    'car_dark': surf(0.35, 0.35, specular=0.5, coat=0.3),
    'car_red': surf(0.42, 0.30, specular=0.5, coat=0.3),
    'car_blue': surf(0.42, 0.30, specular=0.5, coat=0.3),
    'car_green': surf(0.42, 0.30, specular=0.5, coat=0.3),
    'car_beige': surf(0.42, 0.30, specular=0.5, coat=0.3),
    'car_brown': surf(0.42, 0.30, specular=0.5, coat=0.3),
    # Overhead utility poles and wires: matte concrete, rough timber, dark cable.
    'pole_concrete': surf(0.92),
    'pole_wood': surf(0.95),
    'wire': surf(0.65, 0.25),
    # Gilded church domes.
    'church_gold': surf(0.25, 0.90),
    # Walls: brick, plaster, concrete, stone.
    'house_brick_red': surf(0.95),
    'house_facade_tex': surf(0.92),
    'house_trim_red': surf(0.95),
    'house_trim_roof': surf(0.90),
    'house_plinth': surf(0.95),
    'fence_plinth': surf(0.95),
    'house_trim_blue': surf(0.9),
    'house_timber': surf(0.95),
    'gas_pipe': surf(0.5),
    'firewood': surf(0.95),
    'house_brick_white': surf(0.92),
    # Texture-backed masonry: brick reads fully matte, concrete panels slightly less so.
    'brick_red_tex': surf(0.95),
    'brick_white_tex': surf(0.95),
    'panel_gray_tex': surf(0.90),
    'brick_red_tex_b': surf(0.95),
    'brick_red_tex_c': surf(0.95),
    'brick_white_tex_b': surf(0.95),
    'panel_gray_tex_b': surf(0.90),
    'panel_gray_tex_c': surf(0.90),
    'block_plinth': surf(0.95),
    'panel_patch': surf(0.92),
    'balcony_board': surf(0.90),
    'foundation': surf(0.95),
    'chimney_brick': surf(0.95),
    'fence_brick': surf(0.95),
    'roof_slate_tex': surf(0.95),
    'roof_metal_red': surf(0.42, 0.45),
    'roof_metal_brown': surf(0.42, 0.45),
    'roof_metal_green': surf(0.42, 0.45),
    'roof_metal_blue': surf(0.42, 0.45),
    'roof_ridge': surf(0.85),
    'chimney_cap': surf(0.95),
    'metal_antenna': surf(0.40, 0.75),
    'metal_trim': surf(0.45, 0.70),
    'house_path': surf(0.97),
    'fence_tex': surf(0.72),
    'fence_concrete': surf(0.95),
    'fence_green': surf(0.5, 0.25),
    'fence_sheet': surf(0.5, 0.25),
    'building_house': surf(0.93),
    'building_residential': surf(0.92),
    'building_apartments': surf(0.93),
    'building_school': surf(0.92),
    'building_commercial': surf(0.93),
    'building_industrial': surf(0.95),
    'building_church': surf(0.93),
    'building_garage': surf(0.94),
    'building_default': surf(0.93),
    # School plaster facades: fully matte tinted render.
    'school_blue': surf(0.92, 0.0),
    'school_turquoise': surf(0.92, 0.0),
    'landmark_plaster': surf(0.92),
    'landmark_rose': surf(0.92, 0.0),
    'landmark_brick': surf(0.95),
    'landmark_trim': surf(0.90),
    'landmark_stone': surf(0.93),
    'church_wall': surf(0.93),
    'station_concrete': surf(0.95),
    'balcony_slab': surf(0.95),
    'balcony_wood': surf(0.88),
    'roof_cap': surf(0.85),
    'bridge_concrete': surf(0.95),
    'bridge_pier': surf(0.95),
    # Roofs: slate, tile, bitumen, metal sheeting.
    'roof_slate': surf(0.90),
    'roof_slate_dark': surf(0.90),
    'roof_flat': surf(0.92),
    'roof_red': surf(0.92),
    'roof_brown': surf(0.93),
    'roof_gray': surf(0.90),
    'roof_green': surf(0.92),
    # Profiled steel sheet roofing: painted, slightly reflective.
    'roof_metal': surf(0.45, 0.6),
    'landmark_roof': surf(0.90),
    'landmark_roof_dark': surf(0.90),
    'church_roof': surf(0.90),
    'station_roof': surf(0.90),
    # Roads, paths, markings.
    'road_major': surf(0.95),
    'road_minor': surf(0.95),
    'road_service': surf(0.95),
    'road_gravel': surf(0.97),
    'road_dirt': surf(0.97),
    'road_concrete': surf(0.95),
    'asphalt_plain': surf(0.95),
    'yard_asphalt': surf(0.95),
    'shoulder_dirt': surf(0.96),
    'sidewalk': surf(0.93),
    'path': surf(0.96),
    'green_meadow_a': surf(0.96), 'green_meadow_b': surf(0.96), 'green_meadow_c': surf(0.96),
    'green_lawn': surf(0.95), 'ground_wet_bank': surf(0.78), 'ground_sand': surf(0.95),
    'ground_flowers': surf(0.96), 'path_river_dirt': surf(0.96), 'path_river_gravel': surf(0.96),
    'river_wood': surf(0.88), 'river_atlas': surf(0.90), 'pier_post': surf(0.85),
    'bench_metal': surf(0.55), 'bin_dark': surf(0.85),
    'road_marking': surf(0.90),
    # Sign faces and enamel plates.
    'sign_face': surf(0.40),
    'plate_blue': surf(0.40),
}

def apply_surface(bsdf, name):
    """Override Principled sockets from SURFACE; names with no row keep the factory defaults."""
    params = SURFACE.get(name)
    if not params:
        return
    roughness, metallic, specular, ior, coat = params
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    # Socket names differ between Blender 3.x and 4.x; only set what this build exposes.
    for keys, value in (
        (('Specular IOR Level', 'Specular'), specular),
        (('IOR',), ior),
        (('Coat Weight', 'Clearcoat'), coat),
    ):
        if value is None:
            continue
        for key in keys:
            socket = bsdf.inputs.get(key)
            if socket is not None:
                socket.default_value = value
                break

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'

# OKH-G4 (D2/D3/D4): surfaces that only ever face the sky. Their triangles are re-wound upward
# (see `upward_triangle`) and the materials are exported single-sided, so backface culling halves
# the fragments instead of hiding the wrong winding. Walls and thin cards stay double-sided until
# their winding is verified.
UPWARD_PREFIXES = ('terrain', 'ground_', 'green_', 'sidewalk', 'road_', 'path', 'water',
                   'roof_', 'house_trim_roof', 'house_path', 'church_roof', 'landmark_roof', 'station_roof')

def is_upward_material(name):
    return name.startswith(UPWARD_PREFIXES)

def upward_triangle(tri, uv=None):
    """Return (tri, uv) wound so the geometric normal points up (+y in data coordinates).
    Near-vertical triangles (|ny| < 5 % of the normal length) are left alone."""
    (ax, ay, az), (bx, by, bz), (cx, cy, cz) = tri
    nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay)
    ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az)
    nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    length = math.sqrt(nx * nx + ny * ny + nz * nz)
    if length < 1e-12 or ny >= -0.05 * length:
        return tri, uv
    return (tri[0], tri[2], tri[1]), (None if uv is None else (uv[0], uv[2], uv[1]))

def material(name):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    color = data.get('materialColors', {}).get(name) or COLORS.get(name, (0.6, 0.6, 0.6))
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = is_upward_material(name)
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.85
    bsdf.inputs['Metallic'].default_value = 0.0
    apply_surface(bsdf, name)
    if name in EMISSIVE:
        bsdf.inputs['Emission Color'].default_value = (*EMISSIVE[name], 1.0)
        bsdf.inputs['Emission Strength'].default_value = 1.5
    elif name.startswith('tree_canopy'):
        # The proxy canopy is also seen from below; a little self-light keeps the underside
        # from reading as a black ceiling in the deep forest.
        bsdf.inputs['Emission Color'].default_value = (*color, 1.0)
        bsdf.inputs['Emission Strength'].default_value = 0.18
    if name.startswith('ground_field_'):
        detail_material(mat, bsdf, color, 'ground-detail-field.png')
    elif name.startswith('green_meadow_') or name == 'green_lawn':
        detail_material(mat, bsdf, color, 'ground-detail-meadow.png')
    elif name.startswith(('ground_', 'green_')):
        detail_material(mat, bsdf, color, 'ground-detail.png')
    elif name in ('road_major', 'road_minor', 'road_service', 'road_sett', 'asphalt_plain', 'yard_asphalt'):
        detail_material(mat, bsdf, color, 'ground-asphalt.png')
    elif name in ('sidewalk', 'sidewalk_pavers'):
        detail_material(mat, bsdf, color, 'ground-paving.png')
    elif name in ('shoulder_dirt', 'road_dirt', 'road_gravel', 'path'):
        detail_material(mat, bsdf, color, 'ground-dirt.png')
    elif name == 'road_marking':
        detail_material(mat, bsdf, color, 'ground-marking.png')
    return mat

def detail_material(mat, bsdf, color, file):
    """Base colour x a seamless detail texture, so ground is not flat: noise on a 24 m grid, crop
    rows on a 48 m grid rotated per field (build_data.py writes both)."""
    path = ROOT / file
    if not path.exists():
        return
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    image = bpy.data.images.load(str(path), check_existing=True)
    image.pack()
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = image
    tex.interpolation = 'Linear'
    tex.extension = 'REPEAT'
    mix = nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1.0
    mix.inputs['B'].default_value = (*(min(1.0, c / 0.86) for c in color), 1.0)  # texture mean is 0.86
    links.new(tex.outputs['Color'], mix.inputs['A'])
    links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])

# Wall maps are UV tiles in metres (build_data.py: brick 2.4 x 1.2 m, panel 3 x 3 m), so
# every texture material relies on REPEAT instead of clamping at the tile border.
TEXTURE_IMAGES = {
    'sign_face': 'sign-atlas.png',
    'street_face': 'street-atlas.png',
    # WT-73: build_data.py writes q85 JPEG twins of the opaque wall textures.
    'house_facade_tex': 'house-facades.png',     # build_house_facades.py, WT-134
    # Private-sector realism: roof and fence textures from house_textures.py (build_data.py bakes them).
    'roof_slate_tex': 'roof-slate.png',
    'roof_metal_red': 'roof-metal-red.png',
    'roof_metal_brown': 'roof-metal-brown.png',
    'roof_metal_green': 'roof-metal-green.png',
    'roof_metal_blue': 'roof-metal-blue.png',
    'fence_tex': 'fence-atlas.png',
    'brick_red_tex': 'brick-red.jpg' if (ROOT / 'brick-red.jpg').exists() else 'brick-red.png',
    'brick_white_tex': 'brick-white.jpg' if (ROOT / 'brick-white.jpg').exists() else 'brick-white.png',
    # OKH-G2: the q85 JPEG twin of panel-gray raises seam_ratio to 1.39/1.45 (> 1.15); PNG is 0.96/0.97.
    'panel_gray_tex': 'panel-gray.png' if (ROOT / 'panel-gray.png').exists() else 'panel-gray.jpg',
    # Tint variants reuse the base tile; the tint itself lives in textured_material.
    'brick_red_tex_b': 'brick-red.jpg' if (ROOT / 'brick-red.jpg').exists() else 'brick-red.png',
    'brick_red_tex_c': 'brick-red.jpg' if (ROOT / 'brick-red.jpg').exists() else 'brick-red.png',
    'brick_white_tex_b': 'brick-white.jpg' if (ROOT / 'brick-white.jpg').exists() else 'brick-white.png',
    'panel_gray_tex_b': 'panel-gray.png' if (ROOT / 'panel-gray.png').exists() else 'panel-gray.jpg',
    'panel_gray_tex_c': 'panel-gray.png' if (ROOT / 'panel-gray.png').exists() else 'panel-gray.jpg',
    # River valley (river_valley.py / river_atlas.py): full-colour ground/wood maps and the
    # alpha card atlas (river_atlas is alphaMode MASK, patched below like sign_face).
    'ground_flowers': 'ground-detail-flowers.png',
    'path_river_gravel': 'ground-detail-path-gravel.png',
    'path_river_dirt': 'ground-detail-path-dirt.png',
    'river_wood': 'river-wood.png',
    'river_atlas': 'river-atlas.png',
}
# Generated alongside the private facade atlas. OKH-G2 (D7): the M49 sheet crops of brick-red,
# brick-white and panel-gray are not tileable (seam ratio 1.5-4.8 vs the 1.15 gate), so these
# three keep the seamless build_brick_textures.py maps chosen above; materials/*.jpg only
# replaces the keys in SHEET_CROP_TEXTURES.
SHEET_CROP_TEXTURES = ()
for key in SHEET_CROP_TEXTURES:
    sample = Path('materials') / (key.removesuffix('_tex').replace('_', '-') + '.jpg')
    if (ROOT / sample).exists():
        TEXTURE_IMAGES[key] = str(sample)
if (ROOT / 'kit-atlas.png').exists():
    TEXTURE_IMAGES['kit_atlas'] = 'kit-atlas.png'

ATLAS_CLAMP = ('sign_face', 'river_atlas')

def textured_material(name):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    image_path = ROOT / TEXTURE_IMAGES[name]
    if not image_path.exists():
        return material(name)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = name not in ('kit_atlas', 'river_atlas', 'river_wood')
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = 0.9
    bsdf.inputs['Metallic'].default_value = 0.0
    apply_surface(bsdf, name)  # brick/panel walls set 0.95 / 0.90 from SURFACE
    image = bpy.data.images.load(str(image_path), check_existing=True)
    image.pack()
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = image
    tex.interpolation = 'Linear'
    # D37: atlases never tile; CLAMP (glTF CLAMP_TO_EDGE) keeps neighbouring cells from leaking.
    # sign_face has no Alpha link: it makes the exporter see the texture twice ("More than one
    # shader node tex image") and loses the sampler. The alpha rides in the PNG and the
    # post-export patch below sets alphaMode MASK.
    tex.extension = 'EXTEND' if name in ATLAS_CLAMP else 'REPEAT'
    tex.location = (-320, 240)
    # Blocks-realism: tint variants multiply the shared tile by a per-variant
    # colour (same trick as detail_material for the ground), so one texture
    # serves three wall tones without extra images or triangles.
    tint = TEXTURE_TINTS.get(name)
    if tint:
        mix = nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0
        mix.inputs['B'].default_value = (*tint, 1.0)
        mix.location = (-80, 240)
        links.new(tex.outputs['Color'], mix.inputs['A'])
        links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
    else:
        links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


TEXTURE_TINTS = {
    'brick_red_tex_b': (0.90, 0.86, 0.85),
    'brick_red_tex_c': (1.0, 0.94, 0.88),
    'brick_white_tex_b': (0.94, 0.93, 0.90),
    'panel_gray_tex_b': (0.95, 0.97, 1.0),
    'panel_gray_tex_c': (0.92, 0.89, 0.84),
}

triangles_count = 0
for group in nb3_sites.partition(data['groups'], data.get('nb3Ranges', {})):
    name = group['material']
    tris = group['triangles']
    verts = []
    faces = []
    group_uvs = group.get('uvs')
    upward = is_upward_material(name)
    for index, tri in enumerate(tris):
        if upward:
            tri, flipped_uv = upward_triangle(tri, group_uvs[index] if group_uvs else None)
            if group_uvs:
                group_uvs[index] = flipped_uv
        base = len(verts)
        for x, y, z in tri:
            verts.append((x, -z, y))
        faces.append((base, base + 1, base + 2))
    mesh = bpy.data.meshes.new(f'static/okhtyrka/{name}')
    mesh.from_pydata(verts, [], faces)
    mesh.validate()
    mesh.update()
    uvs = group.get('uvs')
    if uvs:
        uv_layer = mesh.uv_layers.new(name='UVMap')
        for polygon_index, poly in enumerate(mesh.polygons):
            for local_index, loop_index in enumerate(poly.loop_indices):
                u, v = uvs[polygon_index][local_index]
                uv_layer.data[loop_index].uv = (u, v)
        mesh.uv_layers.active = uv_layer
        mesh.update()
    for poly in mesh.polygons:
        poly.use_smooth = False
    obj = bpy.data.objects.new(f'static/okhtyrka/{name}', mesh)
    # Extras avoid Blender name truncation and automatic numeric suffixes.
    if 'site' in group:
        obj['nb3Site'] = group['site']
    scene.collection.objects.link(obj)
    obj.data.materials.append(textured_material(name) if name in TEXTURE_IMAGES else material(name))
    triangles_count += len(tris)

bpy.ops.object.select_all(action='SELECT')
out = ROOT / 'okhtyrka.glb'
bpy.ops.export_scene.gltf(
    filepath=str(out),
    export_format='GLB',
    use_selection=True,
    export_yup=True,
    export_apply=True,
    export_extras=True,
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_cameras=False,
    export_lights=False,
    export_animations=False,
)
ALPHA_MASK = ('sign_face', 'fence_tex', 'river_atlas')

def patch_sign_alpha(path):
    raw = path.read_bytes()
    magic, version, total = struct.unpack_from('<III', raw, 0)
    offset = 12
    chunks = []
    while offset < len(raw):
        length, kind = struct.unpack_from('<II', raw, offset)
        data = raw[offset + 8:offset + 8 + length]
        chunks.append((kind, data))
        offset += 8 + length
    json_index = next(i for i, (kind, _) in enumerate(chunks) if kind == 0x4E4F534A)
    doc = json.loads(chunks[json_index][1].decode().rstrip(' \0'))
    changed = False
    for mat in doc.get('materials', []):
        if mat.get('name') in ALPHA_MASK and (
                mat.get('alphaMode') != 'MASK'
                or mat.get('alphaCutoff') != (0.4 if mat.get('name') == 'fence_tex' else 0.5)):
            mat['alphaMode'] = 'MASK'
            # The chain-link lattice keeps ~54 % wire coverage so mip levels stay visible; the
            # other fence strips are fully opaque in the atlas alpha channel.
            mat['alphaCutoff'] = 0.4 if mat.get('name') == 'fence_tex' else 0.5
            changed = True
    if not changed:
        return
    encoded = json.dumps(doc, separators=(',', ':')).encode()
    encoded += b' ' * ((-len(encoded)) % 4)
    chunks[json_index] = (0x4E4F534A, encoded)
    out_bytes = bytearray()
    out_bytes += struct.pack('<III', magic, version, 0)
    for kind, data in chunks:
        out_bytes += struct.pack('<II', len(data), kind)
        out_bytes += data
    struct.pack_into('<I', out_bytes, 8, len(out_bytes))
    path.write_bytes(out_bytes)

patch_sign_alpha(out)
print(json.dumps({'glb': str(out), 'bytes': out.stat().st_size, 'triangles': triangles_count}))
