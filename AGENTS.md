# city

Browser game «Місто-герой»: the city of Okhtyrka to drive and walk, fly over, and edit. Babylon.js,
static files; the game never depends on `server/`. Live address: https://city.lyshenko.com. Rated 14+: action-game conflict is fine, no gore,
no real people's names; child characters are never hurt.

| Folder     | What                                                                                    |
| ---------- | --------------------------------------------------------------------------------------- |
| `app/`     | the game and the map editor (Vite, TypeScript); rules in [app/AGENTS.md](app/AGENTS.md) |
| `map/`     | what the map is made of and the generator; [map/AGENTS.md](map/AGENTS.md)               |
| `server/`  | Cloudflare Worker, not deployed yet: anonymous statistics and rooms for friends          |
| `scripts/` | `dev`, `check`, map download and upload                                                 |
| `deploy/`  | release script and the Caddy site of the VPS; `deploy/fly/`: the copy on Fly.io         |

The built map (about 0.9 GB with the art library) is not in git: `map.lock.json` pins it, GitHub Releases hold it. Everything needed to rebuild it from source is in `map/inputs/` and `map/region-inputs/`.

## Task → where → how to verify

| Task                                                   | Where                                                             | Verify                                                       |
| ------------------------------------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------ |
| Move, delete, add houses, roads, trees, fences, zones  | draw in `/build`, save, `bun run map:edit <file> <name>`          | `bun run check`; the result shows after `map:build`          |
| Missing road, building, parking, street rule, sports   | one JSON file in `map/sources/<kind>/`                            | same                                                         |
| Landmark model                                         | `map/assets/<group>/<id>/` ([assets.md](map/assets.md), [CONTRIBUTING.md](CONTRIBUTING.md)) | `python3 map/generator/assets.py --check`                    |
| NB3 materials and models, photo wall tiles            | [map/art-sources.md](map/art-sources.md)                          | repack and compare with `map.lock.json`                      |
| How houses, roads, trees are generated                 | `map/generator/stages/NN_*.py`                                    | `bun run map:check`, then `map:build` and look               |
| Driving, walking, traffic, streaming                   | `app/src/drive`, `game`, `traffic`, `destruction`, `app`          | `bun run check`, then `/drive`                               |
| Look: materials, light, sky, LOD                       | `app/src/render`                                                  | `check` + a screenshot (`bun run --cwd app shots`), look     |
| Map editor                                             | `app/src/build` ([city-builder.md](app/docs/city-builder.md))     | `check` + `bun test ./tests/browser/city-builder.test.ts`    |
| Start screen, loading screen                           | `app/src/start`, `app/src/ui/overlay.ts`                          | `check` + `bun test ./tests/browser/modes.test.ts`           |
| Settings, Escape dashboard, HUD                        | `app/src/ui/dashboard`, `app/src/ui/hud-regions.ts`               | `check` + `bun test ./tests/browser/hud-layout.test.ts`      |
| Statistics: what is counted, the report `/stats`       | `app/src/stats`, `app/src/app/play-stats.ts`, `server/src`        | `bun run check`; nothing is sent while `STATS_URL` is empty  |
| Addresses, headers, release                            | `deploy/`, `app/vite.config.ts`                                   | `bun run deploy --dry-run`                                   |

Browser tests run in `app/`.

## Commands

```bash
bun run dev            # clean clone -> http://localhost:41060/ (installs, downloads the map, starts Vite)
bun run check          # format, types, unit tests, map sources; under 20 s; green before every commit
bun run test:browser   # headless Chrome; slow; after changes to boot, modes or the editor
bun run build && bun run preview   # production build on http://localhost:41061/
bun run map:build      # rebuild the map from map/ + map/inputs/ + map/region-inputs/ (needs uv and Blender 5.3)
bun run map:publish    # upload the local map, rewrite map.lock.json; then commit it
bun run map:status     # does the local map match map.lock.json?
bun run sources:pull   # originals of the generated art (1.9 GB), only to change it: map/art-sources.md
bun run deploy         # ship to the VPS; ONLY when the owner asks. --dry-run, --rollback
gh release create vX.Y.Z   # same, from GitHub Actions (.github/workflows/deploy.yml); ONLY when the owner asks
```

## Rules

- Heavy jobs (map build, browser tests, Blender, texture encoding) run one at a time per machine: agree on
  one lock file and wrap them in `flock <lock file> <command>`.
- Text for players is Ukrainian; code, comments and commits are English.
- A visible change needs a screenshot that you looked at.
- `map:publish`, `sources:publish` and `deploy` publish to the outside: only on the owner's word.
- A push to `main` puts the game on Fly.io (`.github/workflows/deploy-fly.yml`, setup in its header) once the
  repository variable `FLY_APP` exists. The VPS stays manual.
- Files stay under about 300 lines with one responsibility. History lives in git, not in documents.
