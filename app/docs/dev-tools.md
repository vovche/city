# Debugging tools

Use one only when its answer helps with the current question.

| Question                                                              | Tool                                                                             |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| How does it look?                                                     | `bun run shots -- --mode drive` (options in `tools/shots.ts`), then open the PNG |
| Missing nodes, wrong transforms, materials, lights in the live scene? | Babylon Inspector: `?inspector=1`, or `?inspector=cli` + `bun run inspector`     |
| Shaders, GPU state, draw calls of one frame?                          | Spector: `bun run spector:capture -- --url 'http://localhost:41060/drive'`       |
| What makes a tile heavy?                                              | `bun run glb:breakdown <file.glb>`                                               |
| New or changed car model?                                             | `bun tools/cars/build.ts <folder with the original GLBs> [id…]` (needs ffmpeg)   |
| Frame time on routes through the city?                                | `bun run bench:city`, see [city-bench.md](city-bench.md)                         |
| New landmark models in the running town, before the map is rebuilt?   | `bun tools/landmarks/preview.ts <models> <map package> <new folder> [id,id…]`    |

The Inspector and Spector load only in dev or on request; the production bundle has neither.
`Alt+I` toggles the Inspector.

Headless screenshots use SwiftShader by default. Pass `--gpu` for Metal on macOS or OpenGL on Linux.
Benchmarks and route runs share these settings in `tools/city-chrome.ts`. Never add `--use-vulkan` as Chrome then presents
a stale canvas and the picture shows only the sky colour. `tests/unit/headless-gpu-flags.test.ts`
guards this. If a shot is blank, compare it with `gl.readPixels` inside a frame before debugging the scene.

## Landmark models in the game before the map is built

`tools/landmarks/preview.ts` makes a copy of the map package with new models at their real places:

```bash
bun tools/landmarks/preview.ts <models> public/okhtyrka ../../preview/okhtyrka museum,chapel
```

`<models>` holds `<group>/<id>/{model.glb,model_lod.glb,asset.json}`; without ids it takes all. The place
is what the map generator would choose: centre and long axis of the OSM outline, plus `placement.yaw`
of `asset.json`, on the ground of `drive.json`. In the tile the bodies that stand on the outline go, the
light model comes in as the node `hero_lod_<id>`; the full one goes to `heroes/` and `heroes.json`. Unchanged
files are hard links, so the copy is small and quick (25 s for 70 models), and only edited files are
written. Serve the copy as `/okhtyrka/` and open `/drive`.

- `__bell.heroes()` tells which full models are loaded and shown and how far they are.
- The printed `slope` is the fall of the ground along the walls. `under the highest ground` means that the
  socle of the model is too short for it: the uphill side is that deep in the earth.
- Yards, fences and paths still belong to the old building: only the map build moves them.
