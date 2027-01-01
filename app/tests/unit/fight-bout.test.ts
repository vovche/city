import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createBout } from '../../src/fight/bout';
import { FIGHT_CLIPS, parseFightClips } from '../../src/fight/clips';
import type { FightEvent } from '../../src/fight/events';
import { FPS, FULL_HEALTH, NO_ORDERS, type Orders } from '../../src/fight/fighter';
import { createMind, random, TEMPERS, type Skill } from '../../src/fight/mind';
import { MOVES, moveFor, type MoveId } from '../../src/fight/moves';
import { HEROES, strippedForRing, temperOf } from '../../src/fight/roster';
import { CLOSEST_M, RING_HALF_M } from '../../src/fight/space';
import { DEFAULT_LOOK } from '../../src/render/avatars/player-look';
import { PLAYER_BODIES } from '../../src/render/avatars/player-wardrobe';

const clips = parseFightClips(
  new Uint8Array(readFileSync(new URL('../../public/people/fight.bin', import.meta.url))),
);
const order = (own: Partial<Orders>): Orders => ({ ...NO_ORDERS, ...own });

/** A bout after the greeting, the two `gap` metres apart. */
function begun(gap: number) {
  const bout = createBout(clips);
  while (bout.rounds.stage !== 'fight') bout.step([NO_ORDERS, NO_ORDERS]);
  bout.events.splice(0);
  bout.fighters[0].z = -gap / 2;
  bout.fighters[1].z = gap / 2;
  return bout;
}
type Bout = ReturnType<typeof begun>;
/** The first order is given once, the second is held. */
function exchange(bout: Bout, blow: Partial<Orders>, other: Partial<Orders> = {}): FightEvent[] {
  bout.step([order(blow), order(other)]);
  for (let i = 0; i < FPS; i++) bout.step([NO_ORDERS, order(other)]);
  return bout.events.splice(0);
}

test('every move has its clip, and a blow for every strike that was recorded in it', () => {
  expect(Object.keys(clips.clips).sort()).toEqual([...FIGHT_CLIPS].sort());
  for (const [id, move] of Object.entries(MOVES)) {
    const clip = clips.clips[move.clip];
    expect([id, move.blows.length]).toEqual([id, clip.strikes.length]);
    expect(move.fromS).toBeLessThan(clip.strikes[0]!.timeS);
    // A move may be rounded up to the frame after the last one.
    expect(move.toS).toBeLessThanOrEqual(clip.durationS + 1 / FPS);
    for (const next of Object.values(move.chain ?? {}))
      expect((next as MoveId) in MOVES).toBe(true);
  }
  for (const button of ['lp', 'rp', 'lk', 'rk'] as const)
    for (const forward of [-1, 0, 1])
      for (const low of [true, false])
        for (const dashing of [true, false])
          expect(moveFor(button, { forward, low, dashing }) in MOVES).toBe(true);
});

test('a blow in reach lands, one from afar does not', () => {
  const near = begun(0.95);
  const hit = exchange(near, { pressed: 'rp' }).find(e => e.type === 'hit');
  expect(hit).toMatchObject({ by: 0 });
  expect(near.fighters[1].health).toBeLessThan(FULL_HEALTH);
  const far = begun(2.6);
  expect(exchange(far, { pressed: 'rp' }).some(e => e.type === 'hit')).toBe(false);
  expect(far.fighters[1].health).toBe(FULL_HEALTH);
});

test('a guard takes the blow, a crouch lets a high one pass over', () => {
  const guarded = begun(0.95);
  const events = exchange(guarded, { pressed: 'rp' }, { guard: true });
  expect(events.some(e => e.type === 'guard')).toBe(true);
  expect(events.some(e => e.type === 'hit')).toBe(false);
  const ducked = begun(0.95);
  for (let i = 0; i < 20; i++) ducked.step([NO_ORDERS, order({ low: true })]);
  const over = exchange(ducked, { pressed: 'rp' }, { low: true });
  expect(over.some(e => e.type === 'hit' || e.type === 'guard')).toBe(false);
});

test('the same seeds give the same bout, and every bout ends with a winner of two rounds', () => {
  const play = (seed: number) => {
    const bout = createBout(clips);
    const minds = [
      createMind(0, TEMPERS.medium, seed),
      createMind(1, TEMPERS.hard, seed + 1),
    ] as const;
    const log: string[] = [];
    for (let f = 0; f < FPS * 400 && bout.rounds.stage !== 'over'; f++) {
      bout.step([minds[0](bout), minds[1](bout)]);
      for (const event of bout.events.splice(0)) log.push(JSON.stringify(event));
      const [a, b] = bout.fighters;
      for (const { x, z } of [a, b])
        expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(RING_HALF_M + 0.05);
      if (a.phase === 'ready' && b.phase === 'ready')
        expect(bout.distance()).toBeGreaterThan(CLOSEST_M - 0.1);
    }
    return { log, wins: bout.fighters.map(({ wins }) => wins), stage: bout.rounds.stage };
  };
  const first = play(5);
  expect(first).toEqual(play(5));
  expect(first.stage).toBe('over');
  expect(Math.max(...first.wins)).toBe(2);
  expect(first.log.at(-1)).toContain('bout-over');
});

test('only grown-ups step into the ring, each of them their own', () => {
  expect(new Set(HEROES.map(({ id }) => id)).size).toBe(HEROES.length);
  for (const hero of HEROES) {
    expect(PLAYER_BODIES[hero.look.body].adult).toBe(true);
    expect(hero.style.length).toBeLessThan(60);
    expect(temperOf(hero, 'easy')).not.toEqual(temperOf(hero, 'hard'));
  }
});

test('the player keeps their clothes but leaves the backpack in the corner', () => {
  const own = strippedForRing({ ...DEFAULT_LOOK, body: 'man', hat: 'cap' });
  expect([own.back, own.hat, own.gloves]).toEqual(['none', 'none', 'none']);
  expect([own.body, own.top]).toEqual(['man', DEFAULT_LOOK.top]);
});

test('each difficulty is harder than the one before for who just presses keys', () => {
  const wins = (skill: Skill): number => {
    let won = 0;
    HEROES.forEach((hero, i) => {
      for (let seed = 0; seed < 5; seed++) {
        const rand = random(1 + i * 31 + seed * 7);
        const mind = createMind(1, temperOf(hero, skill), 200 + i * 5 + seed);
        const bout = createBout(clips);
        let next = 0;
        for (let f = 0; f < FPS * 400 && bout.rounds.stage !== 'over'; f++) {
          const own = order({ forward: 1 });
          if (f >= next) {
            own.pressed = (['lp', 'rp', 'lk', 'rk'] as const)[Math.floor(rand() * 4)]!;
            next = f + 12 + Math.floor(rand() * 14);
          }
          bout.step([bout.rounds.stage === 'fight' ? own : NO_ORDERS, mind(bout)]);
          bout.events.length = 0;
        }
        if (bout.fighters[0].wins > bout.fighters[1].wins) won++;
      }
    });
    return won / (HEROES.length * 5);
  };
  const [easy, medium, hard] = [wins('easy'), wins('medium'), wins('hard')];
  expect(easy).toBeGreaterThan(0.75);
  expect(medium).toBeLessThan(easy);
  expect(hard).toBeLessThan(medium);
  expect(hard).toBeLessThan(0.5);
});
