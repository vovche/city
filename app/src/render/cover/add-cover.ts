// Joins grass, herbs and bushes to the town once their pictures are there.
import { createMovers } from '../../app/cover-movers';
import type { PageCity } from '../../app/page-city';
import type { Session } from '../../app/session';
import type { WorldChunk } from '../world';
import { createBushLayer } from './bush-layer';
import { createGroundWindow } from './ground-window';
import { createHedgeLayer } from './hedge-layer';
import { loadHedges } from './load-hedges';
import { loadPlantPictures } from './plant-pictures';
import { createSurveyClient } from './survey-client';
import { createPressedGrass } from './pressed-grass';
import { createTuftLayer } from './tuft-layer';

/** Tiles nearer than this are surveyed: half of the ground window, m. */
const SURVEY_REACH_M = 140;
/** Side of a layer of the pictures. */
const PICTURE_PIXELS = { full: 512, lean: 256 };
const FOLLOW_MS = 400;

export async function addCover(
  s: Session,
  city: PageCity,
  tiles: readonly WorldChunk[],
  vegetation?: string,
): Promise<void> {
  const { renderer } = city;
  const { context } = renderer;
  const { gl, raw, lean } = context;
  const lost = s.graphicsLost.signal;
  if (lost.aborted) return;
  const closing = new AbortController();
  const { signal } = closing;
  const close = () => closing.abort();
  lost.addEventListener('abort', close, { once: true });
  s.onDispose(() => {
    lost.removeEventListener('abort', close);
    close();
  });
  const loaded = await Promise.all([
    loadPlantPictures(gl, lean ? PICTURE_PIXELS.lean : PICTURE_PIXELS.full, raw, signal),
    loadHedges(s.cityRoot, vegetation, signal),
  ]).catch(error => {
    if (signal.aborted) return null;
    close();
    throw error;
  });
  if (!loaded || signal.aborted) return;
  const [plants, hedges] = loaded;

  let shadowsDue = false;
  const surveys = createSurveyClient(tiles, SURVEY_REACH_M, bounds => {
    if (signal.aborted) return;
    window.refresh(bounds);
    shadowsDue = true;
  });
  const window = raw(() => createGroundWindow(gl, surveys.surveys));
  const pressed = raw(() => createPressedGrass(gl));
  const tufts = raw(() => createTuftLayer(context, window, plants, pressed));
  const bushes = raw(() => createBushLayer(context, window, plants, pressed));
  renderer.add(tufts);
  renderer.add(bushes);
  if (hedges.length) renderer.add(raw(() => createHedgeLayer(context, window, plants, hedges)));

  const movers = createMovers(s, pressed.press);
  const watching = s.scene.onBeforeRenderObservable.add(movers);

  const follow = (): void => {
    const eye = s.scene.activeCamera?.globalPosition;
    if (eye) surveys.follow(eye.x, eye.z);
    // New bushes came with a new tile: their shadows are missing in the sun map.
    if (shadowsDue && window.settled) {
      shadowsDue = false;
      renderer.refreshSun();
    }
  };
  follow();
  const timer = setInterval(follow, FOLLOW_MS);
  signal.addEventListener(
    'abort',
    () => {
      clearInterval(timer);
      s.scene.onBeforeRenderObservable.remove(watching);
      pressed.dispose();
      surveys.dispose();
      window.dispose();
    },
    { once: true },
  );
}
