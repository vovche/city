# Buses

City and intercity buses that the player rides.

| Part                                    | Where                                                       |
| --------------------------------------- | ----------------------------------------------------------- |
| Stops and routes (hand written)         | `tools/bus/plan.ts`                                         |
| Built network: stop signs, driven loops | `src/bus/routes.json`, written by `bun tools/bus/routes.ts` |
| Timetable, seats, rules (pure)          | `src/bus/`                                                  |
| Buses in the world, the player aboard   | `src/app/buses.ts`, `src/app/bus-ride.ts`                   |
| Models                                  | `src/render/bus-*.ts`                                       |

Run the route tool again after the streets of `drive.json` change.

A settlement has at most 2 stops (village), 3 (district centre) or 4 (regional centre); the tool and
the unit test refuse more.

A bus is a pure function of the clock (`Date.now()`), route and number (`timetable.ts`): buses out
of sight cost nothing, and the ridden one cannot vanish.

## What multiplayer has to share

The buses need nothing but clocks that agree (take the room server's time in `busTime`). For each
passenger send `Passenger` (`src/bus/ride.ts`): route, bus number, place. `freePlace` and
`otherPlace` already take the set of places others have.

## Limits

Buses do not avoid one another or the traffic. Where routes share a street, another bus is not drawn
inside the ridden one. Traffic keeps off the nearest bus only.
