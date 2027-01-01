// Two girls under the windows of the shop «Калина» in Pavla Skoropadskoho Street of Kamianets: they stand on
// the pavement and wave to whoever comes by.
import { placeBody } from '../camera/player-knockdown';
import type { ClipName } from '../render/avatars/people-clips';
import { createPlayerFigure, type PlayerFigure } from '../render/avatars/player-figure';
import { normalizeLook, type PlayerLook } from '../render/avatars/player-look';
import { PLAYER_BODIES } from '../render/avatars/player-wardrobe';
import type { Session } from './session';
import { TOWN } from './town';

export interface StreetGirl {
  /** From the soles to the top of the head, m. */
  heightM: number;
  x: number;
  z: number;
  /** When she starts to wave, s: the two do not move as one. */
  lateS: number;
  look: PlayerLook;
}

const winter = (look: Partial<PlayerLook>): PlayerLook =>
  normalizeLook({ back: 'none', shoes: 'boots', hat: 'beanie', neck: 'scarf', ...look });

export const STREET_GIRLS: readonly StreetGirl[] = [
  {
    heightM: 1.49,
    x: -442.7,
    z: -504.6,
    lateS: 0,
    look: winter({
      body: 'girl13', top: 'hoodie', outer: 'jacket', bottom: 'leggings', gloves: 'gloves', hair: 'pigtails', hairTone: 2, skin: 0,
      dyes: { top: '#e8d9c0', outer: '#c2526b', bottom: '#3a3446', gloves: '#efe3c4', hat: '#efe3c4', neck: '#efe3c4', shoes: '#5a4030' },
    }),
  },
  {
    heightM: 1.65,
    x: -443.2,
    z: -503.4,
    lateS: 0.7,
    look: winter({
      body: 'girl13', top: 'hoodie', outer: 'jacket', bottom: 'leggings', gloves: 'gloves', bag: 'crossbody', hair: 'long', hairTone: 3, skin: 0,
      dyes: { top: '#4a4557', outer: '#7a5a94', bottom: '#2b2d38', gloves: '#e9dfe6', hat: '#e9dfe6', neck: '#e9dfe6', shoes: '#2b2d33' },
    }),
  },
]; // prettier-ignore

/** Where they look while nobody is near: over the road. */
const ROAD = { x: -452, z: -505.5 };
const DRAW_M = 130;
const HIDE_M = 150;
/** They turn to a player this near, m. */
const GREET_M = 28;
const TURN_PER_S = 2.2;
const WAVE_S = 6;
const REST_S = 2;
/** One hand, then both. */
const WAVES: readonly ClipName[] = ['wave', 'wave', 'wave_both'];

const TALLEST_M = Math.max(...Object.values(PLAYER_BODIES).map(body => body.heightM));

/** What a figure must be told so that this body stands `heightM` tall: it is sized by the tallest one. */
export const figureHeight = ({ heightM, look }: Pick<StreetGirl, 'heightM' | 'look'>): number =>
  (heightM / PLAYER_BODIES[look.body].heightM) * TALLEST_M;

/** The wave that shows at a time, or null for a pause between two of them. */
export function waveAt(timeS: number): ClipName | null {
  if (timeS < 0) return null;
  const turn = Math.floor(timeS / (WAVE_S + REST_S));
  return timeS - turn * (WAVE_S + REST_S) < WAVE_S ? WAVES[turn % WAVES.length]! : null;
}

/** Yaw of a body that looks from one place to another; forward is -z. */
export const yawTo = (from: { x: number; z: number }, to: { x: number; z: number }): number =>
  Math.atan2(from.x - to.x, from.z - to.z);

export function createStreetGirls(s: Session): { frame(dt: number): void } {
  if (TOWN.id !== 'kamianets' || s.params.mode === 'build') return { frame() {} };
  const [first] = STREET_GIRLS;
  let figures: PlayerFigure[] = [];
  const yaws = STREET_GIRLS.map(girl => yawTo(girl, ROAD));
  let timeS = 0;
  const hide = (): void => {
    for (const figure of figures) figure.dispose();
    figures = [];
  };
  s.onDispose(hide);
  return {
    frame(dt) {
      const at = s.driveActive ? s.drive?.pose() : s.walker?.get();
      const away = at ? Math.hypot(at.x - first!.x, at.z - first!.z) : Infinity;
      if (away > HIDE_M || s.site) return hide();
      if (!figures.length) {
        if (away > DRAW_M) return;
        timeS = 0;
        figures = STREET_GIRLS.map((girl, k) => {
          const figure = createPlayerFigure(s.scene, `street-girl-${k}`, figureHeight(girl));
          figure.setLook(girl.look);
          return figure;
        });
      }
      timeS += dt;
      STREET_GIRLS.forEach((girl, k) => {
        const figure = figures[k]!;
        const goal = yawTo(girl, at && away < GREET_M && away > 1 ? at : ROAD);
        const turn = Math.atan2(Math.sin(goal - yaws[k]!), Math.cos(goal - yaws[k]!));
        yaws[k]! += Math.max(-TURN_PER_S * dt, Math.min(TURN_PER_S * dt, turn));
        const clip = waveAt(timeS - girl.lateS);
        if (clip !== figure.acting()) {
          if (clip) figure.act(clip, { hold: true });
          else figure.stopAct();
        }
        const y =
          s.surfaceIndex.heightAt(girl.x, girl.z) ?? s.collision?.heightAt(girl.x, girl.z) ?? 0;
        placeBody(figure.root, { x: girl.x, y, z: girl.z }, figureHeight(girl), yaws[k]!, 0);
        figure.step({ dt, metres: 0, airborne: false }, y);
      });
    },
  };
}
