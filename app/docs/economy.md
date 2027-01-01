# Money, food and the English test

The main rates are in `src/game/economy.ts` and `src/game/quiz.ts`. The state (money,
hunger, bag, tests of the day) is one `localStorage` record, `bell.economy`.

| Thing        | Now                                                                                                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start        | 200 ₴, full stomach                                                                                                                                                                       |
| Rental       | bicycle 5 ₴ + 1 ₴/min, scooter 10 ₴ + 2 ₴/min; the fee covers the first minute; no money, no ride; a ride that runs out of money goes on                                                  |
| Hunger       | full to empty in 18 min of play; warning at 30 %, pulsing at 10 % (`ui/hunger-alert.ts`, shown on phones and in the minimal HUD too); then −0.5 health/s until WASTED; 50 % after respawn |
| Clock stops  | menus and panels, map, free camera, editor, replay, hidden tab; a quarter speed in the police cell                                                                                        |
| Small help   | 25 ₴ per 5 min of play, so nobody is stuck                                                                                                                                                |
| English test | mark 12: 300 ₴, 10–11: 220 ₴, 7–9: 120 ₴, lower: nothing; the same topic the same day pays 100, 50, 25, then 0 %                                                                          |
| Taxi         | 20 ₴ + 25 ₴ per km as the crow flies, and a tip of up to 40 % of that                                                                                                                     |
| Courier      | 15 ₴ + 15 ₴ per km, and a tip of up to 120 % of that                                                                                                                                      |
| Food         | `FOODS` in `economy.ts`; 8 slots in the bag (I)                                                                                                                                           |
| Garage       | 1 ₴ per hundredth of the suspension, 100 ₴ at most; money that runs out repairs a part                                                                                                    |

At the [Old Castle](castle-gate.md) in Kamianets-Podilskyi, admission costs 100 ₴ on foot or 200 ₴ with
a vehicle. The vehicle ticket includes walking. Upgrading on the same local day costs 100 ₴.
`src/game/castle-ticket.ts` sets the fares. The ticket is saved separately in `bell.castle-gate`.

## Vending machines

`src/drive/vending-spots.json` (377 machines, about one per 500 m of built-up land, one 44 m from the
start), written by `bun tools/vending/place.ts` from the built map. Run it again after a map rebuild.
They are drawn within 150 m as thin instances and are not solid.

Kamianets-Podilskyi has its own eight in `src/drive/vending-spots-kamianets.json`, chosen by hand.
`src/drive/machines.ts` gives the list of the town that is played; other towns have none yet.

## Work for hire

J in a car, or the 🚕 button, opens four orders and an [English-speaking tourist](tourist.md)
(`src/game/orders.ts`): somebody 120–900 m away who
goes 0.7–3 km, or food of the invented service «Гоп-Борщ» from a vending machine to a client. The client
gets in once the car stands within 16 m of the stop and pays at the end. An order brings 50–130 ₴ in 3–6
minutes, about 20 ₴ a minute: less than the first English test of a day, more than the small help. A
pothole takes up to 1 % of the tip, a crash up to 25 %; the fare stays. Food spills faster, 3 % and 50 %:
over 1.5 km without going round a single hole about 75 % of the tip is left at 25 km/h, 55 % at 40 km/h
and 25 % at 60 km/h. A jump over the map, another car or a driver who walks away ends the order without
pay. The stops (`src/drive/order-stops.ts`) follow from the streets and need nothing after a map rebuild.
Clients and money are the player's own: friends in a room do not see them.

## Suspension and garages

Every pothole takes `HARDEST_WEAR · blow²` of the suspension of the driven car (`src/drive/suspension.ts`;
the blow comes from `hole-ride.ts`), so speed costs more than distance: from new to nothing in about
25 km of streets at 40 km/h, 10 km at 60 km/h and 6 km at 90 km/h. Below 60 % the car starts to wander,
sway and knock; it never stops or slows down. Each car keeps its own health in `localStorage`,
`bell.suspension`, under the same key as its radio.

A car that stands in the yellow bay of a garage (`src/drive/garages.ts`) is repaired by 25 % a second
and pays as the bar fills; driving off ends the work. The compass shows the nearest garage once the wear
is felt. The bays lie on paved ground outside the carriageways: check them after a map rebuild.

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
