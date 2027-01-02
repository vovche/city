# Winter hockey

Українською: [hockey.uk.md](hockey.uk.md)

While it is winter ([season](../AGENTS.md)) an ice rink stands on the pitch of the stadium «Нафтовик» and a
recorded hockey match is played on it; by summer the football is back. «Хуртовина» in blue meets «Снігурі» in
red. A match starts every hour and a half by UTC and lasts 86 minutes: three periods of 20 minutes of play
with the real pauses, two breaks, a machine that renews the ice. By the rink the strip at the top shows the
score and the clock; «Повтор» and «Гол» show a moment again, Esc goes back. The five shots
([stadium-kicks.md](stadium-kicks.md)) wait for the summer: the rink lies where the ball would.

`?season=winter` shows it at any time of the year, `?season=winter&hockey=goal` opens the first goal at once.

| File                                                             | Holds                                                              |
| ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| `public/hockey/`                                                 | the match: bodies at 10 Hz, the puck at 30 Hz, clock, actions      |
| `tools/hockey/pack.py`                                           | makes these files from the open data                               |
| `src/game/hockey.ts`, `src/game/hockey-rota.ts`                  | reading the record; who is on the ice, the bench, in the box       |
| `src/app/stadium-replay.ts`                                      | picks the football or the hockey by the season, also while it runs |
| `src/app/hockey-match.ts`, `src/app/hockey-team.ts`              | the running match; everybody drawn as one crowd                    |
| `src/app/hockey-director.ts`, `src/app/match-stage.ts`           | moments and cameras; what the football and the hockey share        |
| `src/app/hockey-audio.ts`, `src/app/hockey-walls.ts`             | the sounds, made on the spot; the boards stop walkers and cars     |
| `src/render/hockey/rink*.ts`, `ice-sheet.ts`, `ice-things.ts`    | the ice, boards, benches, lamps; the puck, snow, the machine       |
| `src/render/hockey/*gear*.ts`                                    | sweaters, trousers, pads, helmets, sticks as geometry of the crowd |
| `src/render/hockey/stride.ts`, `stick-play.ts`, `keeper-pose.ts` | skating; passes and shots; the goalkeeper                          |
| `src/render/hockey/ice-motion.ts`, `ice-pose.ts`, `ice-rig.ts`   | what somebody does now, as a pose, as joints                       |
| `src/render/hockey/off-ice.ts`                                   | the ways to the bench, the box and the cabin; sitting              |

## What is real and what is made up

Real: the game of 15 November 2024 from the Big Data Cup 2025 by Stathletes, without names of teams and
people. From it come the ways of the players and the puck, shots, passes, saves, goals (3:2), penalties, shifts and
the clock of the periods.

Made up: the names, colours and crests of the teams, the officials and their ways, the numbers of the
goalkeepers, the height of the puck, the body movements. The data is taken from the broadcast, so players out
of the picture are missing in it: the packer fills such gaps by the last known speed and the place in the
formation, and keeps the puck on the stick of who leads it. The pauses between the periods are shorter than real.

The terms of the data are in [THIRD_PARTY.md](../../THIRD_PARTY.md).

## Coordinates

Metres from the middle of the rink: `x` along the ice, `z` across it to the benches and the main stand, `yaw = 0`
looks along `z`. The stadium mesh turns them into the town (`StadiumBuild.point`). The hosts attack `+x` in the
first and the third period (`attackOf`).

To pack the match again, from `app/`:

```bash
uv run --with numpy python tools/hockey/pack.py FOLDER
```
