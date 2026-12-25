# Performance baselines

Reports are recorded on real hardware with the production build and the pinned map package. Keep
the JSON next to the release it describes; compare future runs against it with the same command,
map, Chrome and machine class.

## v0.1.6

Raw report: [v0.1.6.json](v0.1.6.json)

- Release: `v0.1.6` (`dd229d6`), pages renderer by default, map `map-20261224165356`
  (`map.lock.json`), quality `high`, viewport 1280 × 720.
- Machine: Intel Core Ultra 7 258V (8 cores), 30.4 GiB RAM, Intel Graphics (LNL) via Mesa/ANGLE,
  Chrome 159.0.8154.112, headless with real GPU (`--headless-gpu`).
- Command (from `app/`):
  `bun run bench:city -- --headless-gpu --settle 30 --seconds 8 --json <report> --out <shots>`
- Run: five straight routes, 8 s each, 30 s settle after teleport.

| Route     | Frames |     p50 |      p95 |     p99 |      max | Draw calls | Tiles | Errors |
| --------- | -----: | ------: | -------: | ------: | -------: | ---------: | ----: | -----: |
| center    |    481 | 16.7 ms |  16.8 ms | 16.8 ms |  16.8 ms |         10 |    84 |      0 |
| station   |    446 | 16.7 ms |  16.8 ms | 33.3 ms | 383.4 ms |          9 |    78 |      0 |
| panel     |    480 | 16.7 ms |  16.8 ms | 16.8 ms |  33.4 ms |          9 |    89 |      0 |
| cathedral |    474 | 16.7 ms | 16.74 ms | 33.3 ms |  33.4 ms |          9 |    85 |      0 |
| edge      |    481 | 16.7 ms |  16.8 ms | 16.8 ms |  16.8 ms |          9 |    85 |      0 |

- Load: first interactive `readyMs = 14 983`, `worldCompleteMs = 16 946`.
- No page, console, request or WebGL errors in any route.
- Single-frame spikes (`station` max 383 ms, others ≤33 ms) are cold/hitch events; p95 is the
  steady-state guard and must stay ≤ baseline +3% in future architecture steps.

### Working tree after v0.1.6: helicopter + Vysoke site foundation

Raw report: [v0.1.6-heli-site.json](v0.1.6-heli-site.json) (same machine, map and command).

| Route     |     p50 |      p95 |     p99 |     max | Errors |
| --------- | ------: | -------: | ------: | ------: | -----: |
| center    | 16.7 ms |  16.7 ms | 16.8 ms | 16.8 ms |      0 |
| station   | 16.7 ms | 16.72 ms | 16.8 ms | 50.0 ms |      0 |
| panel     | 16.7 ms |  16.7 ms | 16.8 ms | 16.8 ms |      0 |
| cathedral | 16.7 ms |  16.7 ms | 16.8 ms | 16.8 ms |      0 |
| edge      | 16.7 ms |  16.7 ms | 16.8 ms | 16.8 ms |      0 |

`readyMs = 15 438`, `worldCompleteMs = 17 236`; p95 and p99 are at or below baseline on all
routes. The parked helicopter and helipad add ~9 draw calls and ~2k triangles only when they are
in view near the start park; the Vysoke school site loads nothing until the player is within 280 m
of it and is not loaded by the city routes above.

### Working tree after v0.1.6: people from Humans

Raw report: [v0.1.6-people.json](v0.1.6-people.json) (same machine, map and command; a clean v0.1.6 build ran
right before it). p95 is 16.7 ms and p99 16.8 ms on all five routes, v0.1.6 gave 16.7–16.8 / 16.8; the only longer
frame is one of 33.4 ms in `center`. `readyMs = 12 452` (v0.1.6: 13 049). No errors.

With a fixed camera, the median p95 of the forced-readback cost of three loads each: 60 people 11.0 ms (v0.1.6:
11.4), the player in view 11.1 ms (10.5). Single loads differ by 1–3 ms, so neither difference is certain.
The triangles in `stats()` count the whole index buffer of the crowd and of the player, not what is drawn.

### Working tree after v0.1.6: all of it together

Raw report: [v0.1.6-all.json](v0.1.6-all.json) (same machine and command; map rebuilt with the raised
highway, plus the school, the new people and the helicopter). p50/p95 16.7 ms (`edge` p95 16.8), p99
16.8 ms and no errors on all five routes, longest frame 33.3 ms (`center`). `readyMs = 13 330`,
`worldCompleteMs = 16 271`. Draw calls peak at 18–20 on `center` and `panel` (baseline 9–10).
The routes stay in town: the highway outside the city is not measured by them.

See [world-scale.md](../world-scale.md) for the guardrails and
[city-bench.md](../city-bench.md) for the benchmark format.
