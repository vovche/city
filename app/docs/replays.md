# Replays

The game records the player's state, not video, keeps a clip around each epic moment in this browser and
plays it back in the live town with its own cameras. Nothing leaves the device.

## Parts

| File                                  | What                                                |
| ------------------------------------- | --------------------------------------------------- |
| `src/replay/types.ts`                 | clip, track, stored metadata, `FORMAT`, `SAMPLE_HZ` |
| `src/replay/detect.ts`                | which moments count                                 |
| `src/replay/timeline.ts`              | rolling buffer, cutting a clip                      |
| `src/replay/codec.ts`                 | bytes and gzip                                      |
| `src/replay/kinds.ts`, `kind-*`       | what is recorded and its stand-ins                  |
| `src/replay/compat.ts`                | clips against a new release or map                  |
| `src/replay/retention.ts`, `store.ts` | budget, eviction, IndexedDB and the fallback        |
| `src/app/replay*.ts`                  | recorder, library, player, wiring into the game     |
| `src/ui/replay-*.ts`                  | panel «Реплеї», controls, the offer                 |

## Recording and moments

15 samples a second of the player and everything within 60 m (24 people at most). Nothing is recorded in
menus, indoors, in the editor or with the free camera. A clip is 10 s before the event and 4 s after;
events close together share one clip of up to 25 s. Events: arrest, WASTED, helicopter crash, car crash
(speed lost at once), knocked by a car, fall of 4 m, jump (arcade stunts only), police chase (2 stars for
8 s), drift (1.5 s). The same kind is not saved again for 20 s. «Зберегти останні 15 с» saves by hand.

## Playback

The live game stands still and its moving things are hidden; stand-ins act the clip out. Cameras take
turns every 3.5 s (`C` picks one), time slows near the event, `Space` pauses, `Esc` returns to the game
exactly where it was. Not available during a scene, a knockout or indoors.

The town itself is today's town: broken furniture stays as it is now, and parked rows stay where the
game has them. Trains are plain boxes; the stretcher of the ambulance and the dogs' exact gait are not
recorded.

## Retention

- At most 30 clips and 20 MB (20 % of the site's quota if that is less). Typically a clip is 2–8 KB.
- A new clip evicts the oldest ones without a star. Starred clips are never removed by the game; at most
  20 can be starred, so there is always room for new ones by count.
- Storage refused (some private windows): clips live in memory until the page closes; the panel says so.
- Storage full: older clips without a star go first; if it still refuses, memory takes over.
- The browser may clear a site's storage itself (Safari after about a week without visits). A star does
  not protect against that.

## Updates

Every clip stores the format version and the map it was recorded on (the hash of `world.json`).

| What changed                                                             | Clips                                                       |
| ------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Code only (same map)                                                     | all stay playable                                           |
| Map rebuilt, the way still on the ground and clear of buildings (±1.5 m) | playable, marked «місто відтоді трохи змінилося»            |
| Map rebuilt, the way no longer fits                                      | without a star: deleted; starred: listed, cannot be watched |
| Format older than `OLDEST_FORMAT`                                        | without a star: deleted; starred: listed, cannot be watched |
| Format newer than the build (after a rollback)                           | kept and marked, never deleted by the check                 |
| Damaged data                                                             | removed when somebody tries to watch it                     |

The check runs when the list is opened and the town is there; its result is stored with the clip.

Rules for changes:

- A new channel or a new actor kind needs no version change: clips name their channels and steps, a
  reader takes absent channels as unset and skips kinds it does not know.
- A car model that was removed is replaced by the game's own car.
- Raise `FORMAT` when the bytes can no longer be read by the new decoder; raise `OLDEST_FORMAT` only when
  support for old clips is really dropped. Changing the meaning of an existing channel needs a new name.

## Recording a new thing (boat, bicycle, hang glider)

Write one `ActorKind` (`src/replay/kinds.ts`) and register it in `builtin-kinds.ts` or from your own
module with `registerActorKind`:

- `channels`: name and resolution of every number; angles are marked.
- `capture`: call `add(key, info, values)` for each one nearby. The key of the one the player rides
  starts with `me/` — the cameras follow it. `info` says how to build it and must not change.
- `hideLive`: take the live objects out of the picture and return how to put them back.
- `createStage`: build stand-ins; `apply` gets the channels by name.

The bicycle and the scooter are `kind-ride.ts`, the ladder climb is the `climb` channel of `kind-hero.ts`.

If the player's ride is new, add it to `signalsOf` (`src/app/replay-recorder.ts`) too, or nothing is
recorded while riding it.
