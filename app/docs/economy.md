# Money, food and the English test

All numbers are named constants in `src/game/economy.ts` and `src/game/quiz.ts`. The state (money,
hunger, bag, tests of the day) is one `localStorage` record, `bell.economy`.

| Thing        | Now                                                                                                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start        | 200 ₴, full stomach                                                                                                                                                                       |
| Rental       | bicycle 5 ₴ + 1 ₴/min, scooter 10 ₴ + 2 ₴/min; the fee covers the first minute; no money, no ride; a ride that runs out of money goes on                                                  |
| Hunger       | full to empty in 18 min of play; warning at 30 %, pulsing at 10 % (`ui/hunger-alert.ts`, shown on phones and in the minimal HUD too); then −0.5 health/s until WASTED; 50 % after respawn |
| Clock stops  | menus and panels, map, free camera, editor, replay, hidden tab; a quarter speed in the police cell                                                                                        |
| Small help   | 25 ₴ per 5 min of play, so nobody is stuck                                                                                                                                                |
| English test | mark 12: 300 ₴, 10–11: 220 ₴, 7–9: 120 ₴, lower: nothing; the same topic the same day pays 100, 50, 25, then 0 %                                                                          |
| Food         | `FOODS` in `economy.ts`; 8 slots in the bag (I)                                                                                                                                           |

## Vending machines

`src/drive/vending-spots.json` (377 machines, about one per 500 m of built-up land, one 44 m from the
start), written by `bun tools/vending/place.ts` from the built map. Run it again after a map rebuild.
They are drawn within 150 m as thin instances and are not solid.

## Test

Classroom №4 (англійська мова, ground floor) of the school in Vysoke; G inside it. Topics are the
files in `src/game/quiz-topics/`: `forms` maps a person to the word, `items` are sentences with one
`___`. Add a file and list it in `TOPICS` (`quiz.ts`) and the grammar table of
`tests/unit/quiz.test.ts`. Every sentence must admit only one word of its table.

## Food in the hands

Clips `eat_bite`, `eat_bowl`, `drink` come from Humans (`build/eating.py`) in `moves.bin`; the items are
drawn by `src/render/food-props.ts` at the wrists. Replays keep them (`meal`, `mealS` of the hero).

The street models `kiosk_a` (ХЛІБ) and `kiosk_b` (КАВА) register their serving windows as
the map loads in `page-things.ts`. Use G at the window. Bread, buns and sandwiches are sold at
the bakery. Coffee, water and uzvar are sold at the coffee booth. They share the vending machine
checkout and bag. Eating from the bag also restores half the item's food points as health,
rounded up, capped at 100. An unconscious player cannot be revived this way.

Meal grips use the posed wrist rotation and translation. `meal-contact.ts` adjusts the elbow and
shoulder for the lips of each body and the bowl in the opposite hand. Rebuild moves from the
Humans full models and `build/boarding.py` with `tools/people/humans/export.py`.
