# Seasonal fair, Batiuka street

Українською: [fair.uk.md](fair.uk.md)

Stalls with vegetables, apples and honey stand at the corner of Batiuka street and Kharkivskyi lane
on fair days. At other times there is nothing there.

From the sources (decisions of the executive committee of Okhtyrka 199 of 14.11.2024 and 78 of
07.05.2025):

- the months: December to February, June to August;
- the days and hours: Wednesday, Friday, Saturday and Sunday, 7:00-20:00;
- the place: the pavement along Batiuka 36 up to the crossing with Kharkivskyi lane, and from
  Kharkivskyi 2 to Batiuka 36. The carriageway stays open;
- the goods: own farm produce; no meat, dairy or saplings.

Made up: what the tables and canopies look like, which goods lie where, the strip of paving they
stand on, the people, and that the fair comes back every year.

| What                                                      | Where                        |
| --------------------------------------------------------- | ---------------------------- |
| Months, days, hours, goods                                | `src/calendar/fair.ts`       |
| Coming and going out of sight, solids, sellers and buyers | `src/app/fair.ts`            |
| Where the stalls stand                                    | `tools/things/fair.ts`       |
| The models                                                | `tools/things/fair/build.ts` |

The stalls stand far enough from the road for the strollers to pass between them and a car parked at
the kerb (`PAVEMENT` in `src/app/fair.ts`). After a change of the map run
`bun tools/things/plan-street.ts`: it fails when a stall no longer fits.

The day of the game has three hours; the fair is closed at its night. To see it on any day, add
`?date=MM-DD` to the address, a fair day of the current year. A date falls on another weekday every
year, but any three days in a row include a fair day: try `?date=07-15`, and if there is no fair,
`07-16` or `07-17`. An automated browser gets no fair without `?date=`, so that screenshots do not
depend on the day they are taken.
