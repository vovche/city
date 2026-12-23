"""Offline body pipeline: MPFB2 CC0 MakeHuman assets -> compact per-variant GLBs.

Run inside Blender:
  blender -b --python tools/people/build_bodies.py -- <mh_system_dir> <out_dir> [ids...]
Writes bodies/body-XX.glb (one skinned mesh + 7 hair meshes, 23-joint rig),
crowd/crowd-XXa.glb and crowd-XXb.glb (single-material vertex-colour LOD),
plus manifest.json and people-variants.ts. No textures are embedded; the
renderer applies the tintable WebP maps from public/people/tex.
"""
import sys, os, math, json, importlib
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from variants import HAIR_ASSETS, VARIANTS, HAIR_COLORS  # noqa: E402
from rig_bones import KEEP_BONES  # noqa: E402

KEEP_SET = set(KEEP_BONES)
FINGER_PREFIXES = ("index_", "middle_", "pinky_", "ring_", "thumb_")

TRI_BUDGET = {"body": 1500, "outfit": 1800, "shoes": 210, "hair": 140, "crowd": 300}
# Protocol palettes (keep in sync with @bell/protocol APPEARANCE_* arrays; offline input only).
SHIRTS = ["#2b6cb0", "#e53e3e", "#ed8936", "#ecc94b", "#38a169", "#319795",
          "#805ad5", "#d53f8c", "#edf2f7", "#1a202c"]
PANTS = ["#2d3748", "#2b6cb0", "#4a5568", "#744210", "#276749", "#9c4221", "#e2c9a2", "#111111"]
SKINS = ["#f2c89b", "#ffe0bd", "#e8b08a", "#c68642", "#8d5524", "#5c3a21"]
SHOES_COLOR = "#20242b"


def dynamic_import(suffix, key):
    for name in sys.modules:
        if name.endswith(suffix):
            return getattr(importlib.import_module(name), key)
    raise RuntimeError(f"MPFB module {suffix} not loaded")


def srgb_hex_to_linear(hex_color):
    h = hex_color.lstrip("#")
    rgb = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]


def tri_count(mesh):
    return sum(len(p.vertices) - 2 for p in mesh.polygons)


def decimate(obj, target_tris):
    mesh = obj.data
    tris = tri_count(mesh)
    if tris <= target_tris:
        return
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if obj.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    ratio = max(0.005, (target_tris / tris) * 0.97)
    mod = obj.modifiers.new("dec", 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    # A single pass can miss the target by a few percent; one extra pass is cheap.
    tris = tri_count(obj.data)
    if tris > int(target_tris * 1.12):
        ratio = max(0.005, (target_tris / tris) * 0.95)
        mod = obj.modifiers.new("dec2", 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)


def convert_to_baked(obj):
    for mod in list(obj.modifiers):
        if mod.type == 'SUBSURF':
            obj.modifiers.remove(mod)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target='MESH')
    return bpy.context.view_layer.objects.active or obj


def add_armature(obj, rig):
    for mod in list(obj.modifiers):
        if mod.type == 'ARMATURE':
            obj.modifiers.remove(mod)
    mod = obj.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig
    obj.parent = rig
    obj.matrix_parent_inverse = rig.matrix_world.inverted()


def make_material(name, roughness=0.85):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf is not None:
            bsdf.inputs["Base Color"].default_value = (1, 1, 1, 1)
            bsdf.inputs["Roughness"].default_value = roughness
            if "Metallic" in bsdf.inputs:
                bsdf.inputs["Metallic"].default_value = 0.0
    return mat


def set_single_material(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.material_index = 0


def prune_weights(obj):
    """Collapse finger weights into hands and keep only the 23 shared joints."""
    group_names = [g.name for g in obj.vertex_groups]
    remap = {}
    for gi, name in enumerate(group_names):
        if name in KEEP_SET:
            remap[gi] = name
        elif name.startswith(FINGER_PREFIXES):
            remap[gi] = "hand_l" if name.endswith("_l") else "hand_r"
    weights = []
    for v in obj.data.vertices:
        acc = {}
        for ge in v.groups:
            target = remap.get(ge.group)
            if target:
                acc[target] = acc.get(target, 0.0) + ge.weight
        total = sum(acc.values())
        if total <= 1e-8:
            coeff = v.co
            if coeff.z > 0.82:
                acc = {"head": 1.0}
            elif coeff.z > 0.55:
                acc = {"spine_02": 1.0}
            else:
                acc = {"pelvis": 1.0}
            total = 1.0
        weights.append([(k, w / total) for k, w in acc.items() if w > 1e-4])
    obj.vertex_groups.clear()
    groups = {name: obj.vertex_groups.new(name=name) for name in KEEP_BONES}
    for vi, entries in enumerate(weights):
        for name, w in entries:
            groups[name].add([vi], w, 'REPLACE')


def prune_rig(rig):
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for eb in list(rig.data.edit_bones):
        if eb.name not in KEEP_SET:
            rig.data.edit_bones.remove(eb)
    bpy.ops.object.mode_set(mode='OBJECT')


def split_outfit(obj, outfit, body, mats):
    """MakeHuman outfits are shells: the lowest connected shell is trousers, the rest are top."""
    mesh = obj.data
    parent = list(range(len(mesh.vertices)))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for edge in mesh.edges:
        a, b = find(edge.vertices[0]), find(edge.vertices[1])
        if a != b:
            parent[b] = a
    comps = {}
    for poly in mesh.polygons:
        comps.setdefault(find(poly.vertices[0]), []).append(poly)
    stats = []
    for root, polys in comps.items():
        zs = [mesh.vertices[v].co.z for poly in polys for v in poly.vertices]
        stats.append({
            "root": root, "zmin": min(zs), "zmean": sum(zs) / len(zs),
            "size": len(polys),
        })
    significant = [s for s in stats if s["size"] >= 80]
    if not significant:
        significant = stats
    bottom = min(significant, key=lambda s: s["zmin"])
    tops = [s for s in significant if s is not bottom]
    top_mean = sum(s["zmean"] for s in tops) / len(tops) if tops else bottom["zmean"] + 0.3
    shirt = make_material(f"shirt:{outfit}")
    pants = make_material(f"pants:{outfit}")
    mats[f"shirt:{outfit}"] = shirt
    mats[f"pants:{outfit}"] = pants
    mesh.materials.clear()
    mesh.materials.append(shirt)
    mesh.materials.append(pants)
    for s in stats:
        if s is bottom:
            use_pants = True
        elif s in tops:
            use_pants = False
        else:
            use_pants = abs(s["zmean"] - bottom["zmean"]) <= abs(s["zmean"] - top_mean)
        for poly in comps[s["root"]]:
            poly.material_index = 1 if use_pants else 0


def export_glb(objs, rig, path, vertex_colors=False):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objs:
        obj.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    kwargs = dict(
        filepath=str(path), export_format='GLB', use_selection=True,
        export_yup=True, export_apply=False, export_animations=False,
        export_skins=True, export_normals=True, export_texcoords=True,
        export_materials='EXPORT', export_tangents=False, export_extras=False,
        export_vertex_color='ACTIVE' if vertex_colors else 'NONE',
        export_all_vertex_colors=bool(vertex_colors),
    )
    bpy.ops.export_scene.gltf(**kwargs)


def crowd_color_for_slot(slot, variant, look):
    palette = variant["npc"] if look == "a" else variant["alt"]
    hair_name = variant["hairColor"] if look == "a" else variant["alt"]["hair"]
    if slot == "skin":
        return srgb_hex_to_linear(SKINS[palette["skin"]])
    if slot.startswith("shirt:"):
        return srgb_hex_to_linear(SHIRTS[palette["shirt"]])
    if slot.startswith("pants:"):
        return srgb_hex_to_linear(PANTS[palette["pants"]])
    if slot == "shoes":
        return srgb_hex_to_linear(SHOES_COLOR)
    if slot == "eye":
        return [0.82, 0.81, 0.78]
    if slot == "brow":
        return srgb_hex_to_linear(HAIR_COLORS[hair_name])
    if slot == "hair:fedora":
        return srgb_hex_to_linear(SHIRTS[palette["shirt"]])
    if slot.startswith("hair:"):
        return srgb_hex_to_linear(HAIR_COLORS[hair_name])
    return [0.8, 0.8, 0.8]


def bake_crowd(body, hair_src, rig, variant, look, crowd_mat, out_path):
    crowd = body.copy()
    crowd.data = body.data.copy()
    bpy.context.scene.collection.objects.link(crowd)
    hair_copy = hair_src.copy()
    hair_copy.data = hair_src.data.copy()
    bpy.context.scene.collection.objects.link(hair_copy)
    add_armature(crowd, rig)
    add_armature(hair_copy, rig)
    bpy.ops.object.select_all(action='DESELECT')
    crowd.select_set(True)
    hair_copy.select_set(True)
    bpy.context.view_layer.objects.active = crowd
    bpy.ops.object.join()
    # Per-vertex baked palette colour from the material slot of each face.
    slots = [s.material.name if s.material else "" for s in crowd.material_slots]
    colors = [crowd_color_for_slot(name, variant, look) for name in slots]
    attr = crowd.data.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='POINT')
    for poly in crowd.data.polygons:
        c = colors[poly.material_index] if poly.material_index < len(colors) else [0.8, 0.8, 0.8]
        for vi in poly.vertices:
            attr.data[vi].color = (c[0], c[1], c[2], 1.0)
    decimate(crowd, TRI_BUDGET["crowd"])
    crowd.data.materials.clear()
    crowd.data.materials.append(crowd_mat)
    for poly in crowd.data.polygons:
        poly.material_index = 0
    crowd.data.color_attributes.active_color = crowd.data.color_attributes.get("Col")
    crowd.name = f"crowd-{look}"
    export_glb([crowd], rig, out_path, vertex_colors=True)
    tris = tri_count(crowd.data)
    bpy.data.objects.remove(crowd, do_unlink=True)
    return tris


def make_crowd_material():
    mat = bpy.data.materials.new("crowd")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.9
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Col"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def build_variant(idx, variant, assets_dir, out_dir):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    HumanService = dynamic_import("mpfb.services.humanservice", "HumanService")
    macro = {
        "gender": variant["gender"], "age": variant["age"], "muscle": variant["muscle"],
        "weight": variant["weight"], "height": variant["height"],
        "proportions": variant["proportions"], "cupsize": variant["cupsize"],
        "firmness": variant["firmness"], "race": variant["race"],
    }
    base = HumanService.create_human(
        mask_helpers=True, detailed_helpers=True, extra_vertex_groups=False,
        feet_on_ground=True, scale=0.1, macro_detail_dict=macro,
    )
    rig = HumanService.add_builtin_rig(base, "game_engine")
    hair_dirs = []
    for name, subdir, rel in HAIR_ASSETS:
        if name is None:
            continue
        obj = HumanService.add_mhclo_asset(str(assets_dir / rel), base, asset_type="Hair")
        hair_dirs.append((name, obj))
    outfit_obj = HumanService.add_mhclo_asset(
        str(assets_dir / "clothes" / variant["outfit"] / f"{variant['outfit']}.mhclo"),
        base, asset_type="Clothes")
    shoes_obj = HumanService.add_mhclo_asset(
        str(assets_dir / "clothes" / variant["shoes"] / f"{variant['shoes']}.mhclo"),
        base, asset_type="Clothes")
    eyes_obj = HumanService.add_mhclo_asset(
        str(assets_dir / "eyes/low-poly/low-poly.mhclo"), base, asset_type="Eyes")
    brow_obj = HumanService.add_mhclo_asset(
        str(assets_dir / "eyebrows/eyebrow001/eyebrow001.mhclo"), base, asset_type="Eyebrows")
    # Bake all shape keys/modifiers to plain rest geometry, then rig it again.
    base = convert_to_baked(base)
    for obj in [outfit_obj, shoes_obj, eyes_obj, brow_obj] + [o for _, o in hair_dirs]:
        convert_to_baked(obj)
    all_meshes = [base, outfit_obj, shoes_obj, eyes_obj, brow_obj] + [o for _, o in hair_dirs]
    for obj in all_meshes:
        add_armature(obj, rig)
    mats = {}
    mats["skin"] = make_material("skin")
    mats["eye"] = make_material("eye", 0.35)
    mats["brow"] = make_material("brow")
    mats["shoes"] = make_material("shoes", 0.7)
    set_single_material(base, mats["skin"])
    set_single_material(eyes_obj, mats["eye"])
    set_single_material(brow_obj, mats["brow"])
    set_single_material(shoes_obj, mats["shoes"])
    split_outfit(outfit_obj, variant["outfit"], base, mats)
    decimate(base, TRI_BUDGET["body"])
    decimate(outfit_obj, TRI_BUDGET["outfit"])
    decimate(shoes_obj, TRI_BUDGET["shoes"])
    hair_objs = {}
    for name, obj in hair_dirs:
        mat = make_material(f"hair:{name}", 0.75)
        mats[f"hair:{name}"] = mat
        set_single_material(obj, mat)
        decimate(obj, TRI_BUDGET["hair"])
        obj.name = f"hair-{name}"
        hair_objs[name] = obj
    prune_rig(rig)
    for obj in all_meshes:
        prune_weights(obj)
    # Join body + clothes + shoes + eyes + brows into one multi-material skinned mesh.
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [outfit_obj, shoes_obj, eyes_obj, brow_obj]:
        obj.select_set(True)
    base.select_set(True)
    bpy.context.view_layer.objects.active = base
    bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    body.name = f"body-{idx:02d}"
    add_armature(body, rig)
    hair_list = list(hair_objs.values())
    near_tris = tri_count(body.data)
    near_visible = near_tris + max(tri_count(o.data) for o in hair_list)
    body_min = min(v.co.z for v in body.data.vertices)
    body_max = max(v.co.z for v in body.data.vertices)
    rel_dir = Path(out_dir)
    (rel_dir / "bodies").mkdir(parents=True, exist_ok=True)
    (rel_dir / "crowd").mkdir(parents=True, exist_ok=True)
    export_glb([body] + hair_list, rig, rel_dir / "bodies" / f"body-{idx:02d}.glb")
    crowd_mat = make_crowd_material()
    style_names = [n for n, _ in hair_dirs if n is not None]
    # Select the configured default hair style (or first if none configured).
    wanted = HAIR_ASSETS[variant["hairStyle"]][0]
    hair_src = hair_objs.get(wanted, hair_list[0])
    crowd_tris = {}
    for look in ("a", "b"):
        crowd_tris[look] = bake_crowd(
            body, hair_src, rig, variant, look, crowd_mat,
            rel_dir / "crowd" / f"crowd-{idx:02d}{look}.glb")
    print(f"VARIANT {idx:02d} {variant['category']} body={tri_count(body.data)} "
          f"hair={tri_count(hair_list[0].data)} visible={near_visible} "
          f"crowd={crowd_tris} height={body_max - body_min:.3f}", flush=True)
    return {
        "id": idx, "category": variant["category"], "gender": variant["gender"],
        "heightM": round(body_max - body_min, 3), "nearTris": near_tris,
        "hairStyles": style_names, "defaultHairStyle": variant["hairStyle"],
        "defaultHairColor": variant["hairColor"], "npc": variant["npc"],
        "alt": variant["alt"], "outfit": variant["outfit"],
    }


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    assets_dir = Path(argv[0])
    out_dir = Path(argv[1])
    ids = [int(x) for x in argv[2:]] if len(argv) > 2 else list(range(len(VARIANTS)))
    manifest = []
    for idx in ids:
        manifest.append(build_variant(idx, VARIANTS[idx], assets_dir, out_dir))
    if len(ids) == len(VARIANTS):
        (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n")
    print("BUILD DONE", len(manifest), flush=True)


if __name__ == "__main__":
    main()
