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

The Inspector and Spector load only in dev or on request; the production bundle has neither.
`Alt+I` toggles the Inspector.

Headless screenshots: SwiftShader by default, `--gpu` for the real card
(`--enable-gpu --use-angle=gl --ignore-gpu-blocklist`). Never add `--use-vulkan`: Chrome then presents
a stale canvas and the picture shows only the sky colour. `tests/unit/headless-gpu-flags.test.ts`
guards this. If a shot is blank, compare it with `gl.readPixels` inside a frame before debugging the scene.
