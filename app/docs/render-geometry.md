# Render geometry checklist

Any code that rebuilds meshes (`merge` / `batch` / `convert`) must preserve the
renderability of its sources. Checking only counts or tints is not enough: every
property below decides whether the rebuilt mesh is actually drawn.

Example: merged batches built with `new Mesh()` (clockwise by default) while the glTF loader tags
counter-clockwise lose every outside face to `backFaceCulling`. Regression test:
`tests/unit/outdoor-batches.test.ts`; shared assertions: `tests/unit/geometry-helpers.ts`.

## Checklist

1. **Side orientation / winding preserved.** The rebuilt mesh uses the source
   `sideOrientation`; mixed orientations never share one batch (group by
   orientation, keep singletons unmerged). If lost: backface culling removes
   whole surfaces — F7 plaza.
2. **Normal direction preserved.** Normals stay unit-length, finite, and pointing
   the source way after the world transform is baked in. If lost: lighting
   inverts or goes black on the rebuilt surface.
3. **UV / UV2 / COLOR presence matches material needs.** A textured material
   needs its UV set on the rebuilt mesh; a tinted batch needs baked COLOR_0.
   Presence is per-batch, decided by the material, not by majority vote. If lost:
   sampling falls back to garbage or white — F7 notebook covers.
4. **Bounds refreshed.** Call `refreshBoundingInfo()` after writing vertices, so
   frustum culling sees the real bounds. If lost: the batch vanishes from some
   cameras while its draw call still runs.
5. **World matrix frozen for static batches.** `freezeWorldMatrix()` (+
   `doNotSyncBoundingInfo`) after baking world-space vertices. If lost: a later
   matrix update double-transforms the batch or needlessly recomputes bounds.
6. **Material flags carried.** `backFaceCulling`, `transparencyMode`,
   `alphaCutOff`, `useAlphaFromDiffuseTexture` (and the diffuse/bump textures)
   match the source family. If lost: cutout foliage renders opaque or
   transparent surfaces sort wrong.
7. **`isPickable = false` for effect meshes.** Camera collision and pointer rays
   must ignore flashes, bolts, blobs and labels. If lost: the camera collides
   with muzzle flashes and clicks hit effects. (Outdoor batches keep the default;
   the rule applies to meshes created for effects.)
8. **Source meshes disposed.** Removed sources are disposed once the batch owns
   their data, and the world lists point at the batches. If lost: duplicate
   geometry stays in memory and in the culling set.

## Repairs in the tile worker

`tile-repair.ts` mends decoded tiles in place, before anything is planned from them. The exporter
(`add_tiled_wall`) winds brick and panel blocks by their map outline, so about half of them are
inside out: those shells are turned and step back 0.14 m, because their windows were set out on the
wrong side too. Church domes get smooth normals. When the generator is fixed, blocks with outward
walls pass through unchanged and the repair can go.

## Testing

- Unit: snapshot each source through the production boundary (real NullEngine
  meshes) _before_ the rebuild, then `assertRebuiltMesh(snapshot, rebuilt)` for
  every source in every batch. Snapshot first — disposed sources cannot be read.
- Browser: artifact probes sample rendered pixels with tolerance bands, never
  exact equality (`tests/browser/classic-artifacts.test.ts`). Bands must
  numerically exclude the known-bad colors (green 152 vs grey 107 for the
  plaza; beige vs saturated cover for notebooks).
- Capture freshness: `classic-compare/manifest.json` pins the Babylon SHA.
  `bun tools/compare-classic.mjs --check-stale` fails when the manifest trails
  HEAD and render/export/world sources changed. Never cite stale PNGs.
