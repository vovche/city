# Покровський собор: the walkable interior

`src/site/cathedral/`. Everything is drawn in code (geometry, light baked per vertex, pictures on one
canvas): no asset files, nothing to publish. The interior chunk is fetched near the church and built at
the first entry; inside, the town is not drawn (`CityRenderer.setPaused`, a camera layer mask).

| File                                                       | What                                                                          |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `plan.ts`                                                  | dimensions, walls, furniture footprints, doors; pure, walked by the unit test |
| `walker.ts`, `view.ts`, `site.ts`                          | walking, what the cameras see, entering and leaving                           |
| `shell.ts`, `walls.ts`, `vaults.ts`, `dome.ts`, `floor.ts` | architecture                                                                  |
| `iconostasis.ts`, `furnishings.ts`                         | what stands in it                                                             |
| `paint-*.ts`, `pictures.ts`, `atlas.ts`                    | the pictures                                                                  |

In the game: walk into the west, north or south door. No running, jumping, fights or dances inside.

## Taken from sources

- Plan (measured drawing) and 1961 cross-section: tripartite church, octagon with four piers, narthex,
  square altar, doors west, north, south; drum with eight windows, cloister vault, lantern; about 39 m
  inside. [Ukraina Incognita](https://baroko.ukrainaincognita.com/objects/pokrovskyj-sobor-v-ohtyrczi/),
  [ВУЕ](https://vue.gov.ua/Покровського_собору_комплекс_в_Охтирці).
- Ionic pilasters, whitewash, Rococo stucco, the archangel relief over the central arch, oil paintings
  in the pendentives, iron ties: the same two pages and
  [Wikipedia](<https://uk.wikipedia.org/wiki/Покровський_собор_(Охтирка)>).
- Colours and furnishings: photographs in
  [Commons, Interior of Intercession Cathedral](https://commons.wikimedia.org/wiki/Category:Interior_of_Intercession_Cathedral,_Okhtyrka)
  (CC BY / BY-SA; looked at only, not packed): gilded ivory iconostasis in five tiers, yellow octagon
  with medallions, pale blue dome with yellow ribs, brass chandeliers, blue shrine, large veil icon,
  narthex with a painted sky and two angels, stone floor with a patterned aisle.

## Assumed or simplified

- Sizes are scaled from the drawings, not measured; the two sources' drawings are fitted to the OSM
  footprint.
- Icons, stucco and paintings are stylised originals; their subjects and order only follow the general
  arrangement in the photographs. No monograms or portraits of real people.
- Where furniture stands, and the north and south passages' open doors.
- The altar and the choir gallery over the narthex are closed.
- The outside model of the cathedral is unchanged apart from the three doors.
