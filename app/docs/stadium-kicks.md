# Five shots at the goal

Українською: [stadium-kicks.uk.md](stadium-kicks.uk.md)

The first round of the plan «У дев’ятку» in [city-activities.uk.md](city-activities.uk.md). A ball lies on
the pitch of the stadium «Нафтовик», ⚽ on the map. G or the button «Удари» beside it opens the rules and the
personal record. Five balls, one goal, no keeper and no clock. A goal is 1 point, a goal in the yellow target
2 more, 15 at most. The record is kept in `bell.stadium-kicks`; only a full round counts.
By winter there is no ball: a rink with [hockey](hockey.md) stands on the pitch.

Aim with the mouse, the arrows or a finger. Kick: hold Space, the mouse button or «Удар», and let go. The
strength runs up and down; on the green the ball goes exactly where the player looks, a weaker kick goes
lower and a stronger one higher. The dots show only the beginning of the way.

| File                                           | Holds                                                 |
| ---------------------------------------------- | ----------------------------------------------------- |
| `src/game/goal-shot.ts`                        | the goal of the map, the flight, woodwork, net, goals |
| `src/game/five-shots.ts`                       | the five places, targets, strength, points, texts     |
| `src/app/stadium-kicks.ts`                     | the round in the running game                         |
| `src/app/stadium-aim.ts`                       | the aim, the held button and its strength             |
| `src/app/stadium-stance.ts`                    | where the kicker and the eye stand                    |
| `src/render/stadium-ball.ts`                   | the ball, the targets, the beginning of the way       |
| `src/render/city/goal-nets.ts`                 | the net of a goal with an open mouth                  |
| `src/ui/kicks-hud.ts`, `src/ui/kicks-panel.ts` | the score and the strength; the windows               |

## What counts

It is a goal when the whole ball has passed the whole painted line and came in through the mouth. Off a post
and in counts, the net from outside does not. The flight has its own steps of 1/480 s, so the result does not
depend on the frame rate, and the strength is the time the button was held, not a number of frames.

The goal is read from its collider row in `drive.json`: the outer corners of the row are the posts. A map
without it has no ball. Only the north goal is played: `24_sports_grounds.py` puts the south one askew
(`sports_goal(..., ux * sign, uz, ...)` turns only `ux`).

The map lays the net of a goal as a closed box of `fence_mesh`. `goal-nets.ts` opens its mouth when the tile
loads and draws the rest as threads with holes. Every goal of this size in the town looks so, not only this
one.

The round ends without a result when the player presses ✕, Esc or G, jumps away through the map, is knocked
down, is chased, or switches the scenario off. It does not start while wanted or with an order in hand. Other
players in a room do not see the ball.
