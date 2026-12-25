// The motion files as one set of clips for the whole page: everyday clips first, the rare moves once
// somebody is on the screen. No Babylon imports.
import { readPeopleFile } from './people-assets';
import { addMoves, parseClips, type PeopleClips } from './people-clips';

const parsed = new WeakMap<Uint8Array, PeopleClips>();
const complete = new WeakSet<PeopleClips>();

/** The same object for everybody who asks. */
export async function loadClips(): Promise<PeopleClips> {
  const file = await readPeopleFile('clips.bin');
  let clips = parsed.get(file);
  if (!clips) parsed.set(file, (clips = parseClips(file)));
  return clips;
}

/** Adds the moves to `clips`; without them people only walk, wave and dance as before. */
export async function loadMoves(clips: PeopleClips): Promise<void> {
  if (complete.has(clips)) return;
  complete.add(clips);
  try {
    addMoves(clips, parseClips(await readPeopleFile('moves.bin')));
  } catch (error) {
    complete.delete(clips);
    console.warn(`people moves: ${String(error)}`);
  }
}
