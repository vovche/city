# The English-speaking passenger

Українською: [tourist.uk.md](tourist.uk.md)

The board of orders (J in a car, or the 🚕 button) has one more ride: 🧳 a tourist, going to «???». Once
in the car the tourist says an idiom and then, in English, where to go: a clue that also names a wrong
place. At the end comes the price: 47 and not 14 or 74. The car stands all that time; nothing is asked
on the move.

| File                      | Holds                                                               |
| ------------------------- | ------------------------------------------------------------------- |
| `src/game/riddles.ts`     | the texts: idioms, clues to the places, replies to a wrong answer   |
| `src/game/tourist.ts`     | the tourists, their stops, the choice of a riddle, the price, bonus |
| `src/app/orders.ts`       | the ride itself, the same as a taxi                                 |
| `src/ui/tourist-panel.ts` | the window of a riddle                                              |

An answer right at once brings 20 ₴, at the second try 10 ₴, after that nothing; a hint costs half. A
closed window or «Покажи відповідь» earns nothing, and the ride goes on with its usual fare and tip.
Holes and crashes do not melt the bonus.

## Adding a place

Add it to `SIGHTS`: `kind` or `name` as in the places of `world.json`, the reply `no` and the clues.
`decoy` is the place the words seem to name. A place farther than 130 m from a stop is not offered. Say
nothing about a real place that the map does not show, and check that no other place fits the clue.
