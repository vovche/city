# Scenarios

Українською: [scenarios.uk.md](scenarios.uk.md)

A scenario is a part of the game the player can switch: the police, the taxi, hunger. The menu tab
«Сценарії» is drawn from one list, `SCENARIOS` in `src/scenarios/scenarios.ts`. Graphics, physics and
sound are settings, not scenarios.

## Adding one

1. Add an entry to `SCENARIOS`; its place in the list is its place in the menu.
2. In the code of the scenario read `s.scenarios.<id>` and start nothing while it is false.
3. If something can be under way, end it in `stop` or in your own `update`.

| Field         | Meaning                                                                                |
| ------------- | -------------------------------------------------------------------------------------- |
| `id`          | Also the key of the saved choice in `bell.preferences`. Never rename or reuse one      |
| `title`       | Ukrainian name in the menu                                                             |
| `description` | One or two short sentences a child understands; the menu search finds them too         |
| `on`          | Whether it is on until the player chooses                                              |
| `needs`       | Another scenario it cannot work without. While that one is off, this one waits with it |
| `town`        | The only town that has it: the menu of another one does not show it                    |
| `stop(s)`     | Called once when it goes off in a running game, also when the one it `needs` goes off  |

The row, the saved choice, «Скинути всі налаштування» and `s.scenarios` follow from the entry. There is no
hook for switching on: `update` sees the new value in the next frame. The start screen reads the list
without the engine, so import engine code there only as a type and reach the game through `s`.

## Switching off in the middle

The player may do it at any moment, so `stop` leaves them free to move: no `s.stage`, no owned keyboard,
no borrowed camera, no client in the car. What was earned stays. Test it from the middle of the scenario.
