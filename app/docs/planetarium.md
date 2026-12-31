# Planetarium

The town's model (`world/map/assets/town/planetarium`) is walkable: the double door left of the
sign, a corridor behind the windows, and a round hall under the dome. Code: `src/site/planetarium/`.

What is known: the school planetarium opened in 1977 in a building made for it, with a dome of half
a ball; it works again, with reclining seats and a picture projected on the whole dome
([city council, August 2025](https://okhtyrkamr.gov.ua/%D0%BD%D0%BE%D0%B2%D0%B8%D0%BD%D0%B0-%D0%B7-%D0%BE%D0%B1%D0%BB%D0%B0%D1%81%D1%82%D1%96-%D1%84%D0%B0%D0%BD%D1%82%D0%B0%D1%81%D1%82%D0%B8%D0%BA%D0%B8-%D0%B2-%D0%BE%D1%85%D1%82%D0%B8%D1%80%D1%86%D1%96/)).
No photo of the inside was found: the corridor, the number and rings of the seats, colours, wall
charts, the projector, the steps at the door and the show are invented.

## The show

`G` sits into the seat within reach; the lights go down and the dome shows the sky of the game's
night: 22:00 of today, of `?date=` or of the chosen season (`src/sky/sky-time.ts`), with the stars
and the Moon of the town's own sky shader. Directions are true from the middle of the dome.

The player looks for one figure after another with the light pointer in the middle of the view: the
Plough, from Merak and Dubhe the Pole Star, Cassiopeia, then up to four that stand higher than 12°
that evening (`figures.ts`). The pointer resting on a figure draws it; `G` («Далі» on phones) shows
it, then goes on. A step gets up.

The code is downloaded within 60 m, the interior is built at the first entry and dropped beyond
350 m. While the player is inside, the town is not drawn.
