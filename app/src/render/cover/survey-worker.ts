/// <reference lib="webworker" />
// Surveys the ground of one tile for the plants. It reads the tile file a second time, from the
// cache of the browser: only the few tiles around the player need it, and no tile waits for it.
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { resolveCachedBlob } from '../../app/world-cache';
import { readTile } from '../city/page-source';
import { decodeMeshoptGlb } from '../tile-decode';
import { repairTileBuffer } from '../tile-repair-buffer';
import { surveyGround, type GroundSurvey } from './ground-survey';

export interface SurveyRequest {
  id: string;
  url: string;
  bytes?: number | null | undefined;
  bounds: readonly [number, number, number, number];
}
export type SurveyReply = { id: string; survey: GroundSurvey } | { id: string; error: string };

self.onmessage = async ({ data }: MessageEvent<SurveyRequest>) => {
  const { id, url, bytes, bounds } = data;
  try {
    const found = (await resolveCachedBlob(url, undefined, bytes)) ?? (await fetch(url));
    if ('ok' in found && !found.ok) throw new Error(`${found.status} ${url}`);
    const file = await decodeMeshoptGlb(await found.arrayBuffer(), MeshoptDecoder);
    const survey = surveyGround(readTile(repairTileBuffer(file)).parts, bounds);
    postMessage({ id, survey } satisfies SurveyReply, [survey.data.buffer]);
  } catch (error) {
    postMessage({ id, error: String(error) } satisfies SurveyReply);
  }
};
