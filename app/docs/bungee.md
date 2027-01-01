# Bungee jump (Kamianets-Podilskyi)

A platform on the west side of the Strimka Lan bridge, 250 m from its northern end. The action key at
the steps starts it: the walk over the railing, a countdown (the key again = no jump), the jump, the
winch (asked for after 6 s, by itself after 24 s) and the walk back to where the player came from.

| File                       | What                                                                   |
| -------------------------- | ---------------------------------------------------------------------- |
| `src/drive/bungee.ts`      | the place, the cord, the swing, the pose; pure                         |
| `src/app/bungee-play.ts`   | phases, view, hints, sounds, the instructor; inert in every other town |
| `src/render/bungee-rig.ts` | the platform and the cord; the model of the bridge is not touched      |

- The cord is cut for the bridge: `cordFor` takes the height of the platform over the ground or the
  river at that place, so a changed relief needs no new numbers.
- Under the swing (16 m round 261.5, 1862.8) the map should have no trees.
- It is a thing of one place, like the castle gate, so it is not in the list of scenarios.
- `__bell.bungee.state()` tells the phase, the place of the ankles and the spare height of the last jump.
