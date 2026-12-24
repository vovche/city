# Tree generator

Grows the library in `app/public/assets/trees/`. Needs Python 3.12 with numpy and Pillow, and bun.

```bash
python atlas.py <work>                 # leaf pictures out of leaves/ (in the repository)
python barks.py <scans> <work>         # bark pictures; needs the CC0 scans listed in barks.py
python build.py <work> [3 3.1 ...]     # grows all trees, or one species or variant
python check_levels.py <work>          # cover and light at the switches, seen from other sides than levels.py
bun pack.ts <work> <out>               # the files the game loads; compares them with the raw trees
python glb.py <work> 3.1.0 linden.glb  # linden, second variant, near level, for a model viewer
```

| File                                             | What                                                                  |
| ------------------------------------------------ | --------------------------------------------------------------------- |
| `species.py`                                     | how every species grows: change trees here                            |
| `skeleton.py`, `engines.py`                      | wood: trunk, limbs, twigs; spruce, thuja and pollard have own engines |
| `foliage.py`                                     | leaf cards, their normals, how much sky each place in the crown sees  |
| `levels.py`                                      | middle and low level, matched with the finer one in cover and colour  |
| `check_levels.py`                                | measures the match from sides that `levels.py` never saw              |
| `judge.py`, `judge_light.py`, `raster.ts`        | draws a tree in the light of the game, without GPU and browser        |
| `atlas*.py`, `twig_cards.py`, `cluster_cards.py` | the leaf pictures                                                     |
| `records.py`, `pack.ts`                          | the files; read by `src/render/forest/tree-format.ts`                 |

Same input, same bytes. `mesh.py` (tube) and `foliage.py` (draw) do the same arithmetic as
`tree-unfold.ts`: change both together, `pack.ts` stops when they differ.
`judge_light.py` copies the leaf light of `src/render/forest/leaf-light.ts`.
