# The race under the bridge

Ukrainian: [air-race.uk.md](air-race.uk.md)

A hang glider race in Kamianets-Podilskyi: off the cliff over the Smotrych, under the Strimka Lan bridge and down the
canyon to the finish. The 🪂 button or F starts it on foot. Scenario `airRace`, for `city=kamianets` only.

- **Rules** in `src/game/air-race.ts`: the gates of `COURSE` in metres along the bridge and west of it. Only
  between the slanted legs and below the girders is under the bridge; over the deck or beside the legs the race
  is void. A missed ring adds 3 s. The clock follows the steps of the game, so a slow phone is not punished.
- **Bridge** in `src/drive/strimka-lan.ts`: the girders, legs and columns one can hit. The map has no colliders
  for them, so the numbers repeat `site.json` and `viaducts.py`; a test compares the legs with `site.json`.
- **Rivals** fly by the same laws as the player (`stepGlider`); their flights are computed beforehand.
- **After a crash** in the race the spare parachute opens: the player is whole, «Ще раз» returns to the cliff.
- Outside the race the glider lies on the same cliff and flies freely (G).
