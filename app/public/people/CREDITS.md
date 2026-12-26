# People assets — sources and licenses

All people are fictional, generic and child-friendly; no real people, names or likenesses are involved.

## Humans — customisable, animated 3D people for Babylon.js

- <https://github.com/vovche/humans>, by the author of this game, who uses it here with all rights,
  commercial use included. Everybody else gets it under
  [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).
- Used for: bodies, faces, hair, clothes, hats, bags, glasses and all motions; `sit` is made for this game on the
  same skeleton. The files here are
  adapted: other builds and faces, far fewer triangles, colours and shading moved into the vertices, a
  23-bone skeleton, motions resampled for it. The two skeleton and muscle sets of the project
  (CC BY-SA 2.1 JP) and its adults-only items are not used.
- The base body and faces of Humans go back to MakeHuman (CC0 1.0); its motions to the CMU
  Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, created with funding from NSF EIA-0196217);
  the motion data itself may not be resold.

## Made for this game

Dogs, umbrellas, balloons, phones and other things to carry, the flat cap, the kerchief and the wreath are
modelled in code in `tools/people/crowd/`.

## Files

- `crowd/crowd.bin`, `crowd/crowd-near.bin` — passers-by: ten bodies in three levels of detail with their
  wardrobe, things to carry and dogs.
- `player/*.bin` — the four bodies of the player with everything the appearance editor offers.
- `clips.bin` — motions, shared by everybody.
- `moves.bin` — rarer moves: cartoon blows and falls, getting into cars, dances, swimming, falls after a car and the ways
  up (motion capture from the CMU database, as shipped by Humans). The blows and car scenes are
  played by grown bodies only.

Rebuild all of them with `HUMANS=<checkout of Humans> bun tools/people/crowd/bake.ts` (about two minutes; needs
the Python environment of Humans, no Blender).

- `rides/bicycle.glb`, `rides/scooter.glb` — the bicycle and the electric scooter of Humans, as they are.
