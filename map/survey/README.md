# Poltava and Sumy survey packages in City

[Українська версія](README.uk.md)

Update both language versions in the same change whenever you edit this guide.

[World](../../world) owns the input manifests, committed OSM extracts,
intercity road profile and file hashes. [World Builder](../../tools/world-builder)
owns the generator. City loads the resulting packages as static files and pins the expected
World output manifests in [packages.sha256](packages.sha256). The City wrapper checks those
pins before rebuilding with `--check`.

## Play locally

Run `bun run dev` and open `http://localhost:41060/drive`. City downloads the published packages
pinned in `map.lock.json`. An offline launch needs the packages or their verified archives from
an earlier download.

When the player approaches a mapped exit, City loads the adjoining survey package in the same
session. To start in a car near an exit on Н-12, open `/drive?route=poltava&camera=third` or
`/drive?route=sumy&camera=third`. You can also use **M** to find either destination and go there
with your current vehicle. City uses road and bridge surfaces for physical support and stops
the car at an unloaded or unmapped section. Traffic and building collisions currently use the
Okhtyrka package. The build reads street names and railway lines from OSM for survey packages.
Tracks appear in the scene and on the detailed map. The railway pass writes
`rail-crossings.json` with OSM way and node IDs, crossing classification and vertical order.
Unresolved crossings are reported without creating a level crossing. City uses OSM settlement
outlines for destination signs and HUD hints wherever the extract has a matching boundary.

## Rebuild and publish

A City checkout includes both modules. Set `WORLD_BUILDER_ROOT` or `WORLD_ROOT` to override their paths.
Run the standard map command from City:

```sh
bun run map:build survey        # rebuild, verify and install both survey maps
bun run map:build poltava       # one destination and its corridor
bun run map:build sumy --check  # verify reproducibility against World
```

The build always runs the visual rules after verifying the driving geometry. It installs
the geometry and artwork together, refreshes the shared navigation atlas for installed registered
packages, and updates the City pins for the World output manifests.

For visual-only iteration on the cached package, run
`bun run map:build poltava --only=roads,vegetation`.
The rules are `land`, `roads`, `buildings`, `vegetation`, `fields`, `street` and `railways`.
`--only=all` refreshes the whole visual pass over the same geometry. A changed geometry
digest requires all visual rules to run again. The generated results live in `.survey/`
and are installed in `app/public`. Set `HEAVY_LOCK` to the machine's shared build lock
when it differs from the default workspace lock.

For a new target, add its manifest and pinned inputs to World, plus its geometry builder
and requirements to World Builder. The builder writes to `SURVEY_OUTPUT`. Use
`bun run map:build survey:<target>`; the visual rules are applied by the same entry point.

To enable driving to a new destination, register its package in
[survey-packages.json](../../app/src/app/survey-packages.json). Set its road label, approach pose,
seam edge and direction, and measured height offsets for the road and terrain. Build from the
same world origin and join the route to existing mapped roads. The build updates the navigation
atlas from the registered packages, and `bun run map:publish <target>` pins the package for
automatic download. The same streamer handles the new route in the game.

With both rebuilt packages installed in `app/public`, `bun run map:publish poltava sumy`
publishes only the survey packages and updates `map.lock.json`. New publications require
artwork generated from the exact geometry being published.
Keep the World output locks, City pins and both atlas files together when adopting a new build.
The map uses `app/src/app/corridor-atlas.json` immediately. Street labels load from the adjacent
`corridor-streets.json` as the player approaches the edge of Okhtyrka.
