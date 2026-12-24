# People assets — sources and licenses

All human body meshes, clothing, hair, eyes, skin detail maps and locomotion clips used by the
client are built offline from public-domain (CC0 1.0 Universal) sources. All characters are
fictional, generic and child-friendly; no real people, names or likenesses are involved.

## MakeHuman hm08 base mesh and MPFB2 macro targets (CC0)

- Project: MakeHuman Community / MPFB2 — <https://github.com/makehumancommunity/mpfb2>
  (commit `2323214`), `src/mpfb/data/` (hm08 base mesh, macrodetail targets, `game_engine` rig).
- License: CC0 1.0 Universal (see `LICENSE.ASSETS.md` in the repository).
- Used for: the 28 baked body variants (women, men, teen girls/boys, girls/boys, elderly women/men),
  the shared 23-joint MakeHuman `game_engine` skeleton subset and skin weights.

## MakeHuman system assets (CC0)

- Pack: `makehuman_system_assets_cc0.zip` from
  <https://files2.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip>
- License: CC0 1.0 Universal (asset metadata stored in the pack).
- Used for:
  - skin diffuse maps (neutralized to tintable 512 px WebP detail maps):
    `young_caucasian_female`, `middleage_caucasian_male`, `old_caucasian_male`;
  - eyes `low-poly` + `brown_eye.png` (256 px WebP);
  - eyebrows `eyebrow001`;
  - clothes: `female_casualsuit01`, `female_casualsuit02`, `female_elegantsuit01`,
    `female_sportsuit01`, `male_casualsuit02`, `male_casualsuit03`, `male_casualsuit04`,
    `male_casualsuit05`, `male_casualsuit06`, `male_elegantsuit01`, `male_worksuit01`,
    `shoes01`–`shoes06`, `fedora01` (cap style);
  - hair: `short04`, `short01`, `long01`, `bob02`, `ponytail01`, `braid01`.

## Innerscene «Locomotion collection — Sam 3D Person, Animated» (CC0)

- Source: <https://www.innerscene.com/tools/library/3d-parts/locomotion-collection-sam-3d-person-animated-dc23800f>
  (file `locomotion-collection-sam-3d-person-animated.glb`, SHA-256
  `288af86ec0581d78bb8dc495e036736adfc35f8c7c11dc6a0d6b538ad2c0d7b7`).
- License: CC0 1.0 Universal (public domain; page metadata `license: CC0-1.0`).
- Used for: the `idle` (`Idle_Standing`), `walk` (`Walk_Relaxed`) and `run` (`Run`) loops,
  retargeted offline to the 23-joint MakeHuman rig as compact keyframe deltas
  (`src/render/avatars/people-clips.ts`). No Innerscene mesh or texture is shipped.

## Derived files in this folder

- `bodies/body-00.glb` … `body-27.glb` — near skinned bodies (one limb/clothing mesh plus seven
  hair-style meshes each, 23 joints, no embedded textures, ≤ ~4k visible triangles).
- `crowd/crowd.bin`, `crowd/crowd-near.bin` — the passers-by: three levels of detail of every body
  (packed from `bodies/`) with hair, hats, clothes, things to carry and dogs modelled in code by
  `tools/people/crowd/`. Rebuild with `bun tools/people/crowd/bake.ts`; needs no Blender.
- `tex/*.webp` — tintable 512 px (eye 256 px) WebP detail maps derived from the system assets.
- `manifest.json` — variant table generated from `tools/people/variants.py`.

Rebuild tools live in `tools/people/` (`prepare_textures.py`, `build_bodies.py`,
`extract_clips.py`, `write_manifest.py`); they require only Blender 5.3 with MPFB2 2.0.18 and
the CC0 source packs.
