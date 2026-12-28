import { expect, test } from 'bun:test';
import { createCityMapUi, type CityMapUi } from '../../src/ui/city-map';

type Pick = number | 'travel';

function mapCanvas(run: (canvas: EventTarget, picks: Pick[], map: CityMapUi) => void) {
  const element = () =>
    Object.assign(new EventTarget(), {
      dataset: {},
      style: {},
      classList: { toggle() {} },
      getContext: () => null,
      getBoundingClientRect: () => ({ left: 0, top: 0 }),
      setAttribute() {},
      append() {},
      prepend() {},
      replaceChildren() {},
      remove() {},
    });
  const canvas = element();
  const fake = {
    document: {
      body: element(),
      createElement: (tag: string) => (tag === 'canvas' ? canvas : element()),
      createElementNS: element,
    },
    requestAnimationFrame() {},
    Image: EventTarget,
    createImageBitmap: undefined,
  };
  const globals = globalThis as Record<string, unknown>;
  const saved = new Map(Object.keys(fake).map(key => [key, globals[key]]));
  Object.assign(globals, fake);
  let map: CityMapUi | undefined;
  try {
    const picks: Pick[] = [];
    map = createCityMapUi({
      places: [],
      getPose: () => null,
      snapPoint(x) {
        picks.push(x);
        return null;
      },
      onTeleport: () => picks.push('travel'),
    });
    map.open();
    run(canvas, picks, map);
  } finally {
    map?.dispose();
    for (const [key, value] of saved)
      if (value === undefined) delete globals[key];
      else globals[key] = value;
  }
}

function send(canvas: EventTarget, type: string, id: number, x = 320) {
  canvas.dispatchEvent(
    Object.assign(new Event(type), {
      pointerId: id,
      pointerType: id === 0 ? 'mouse' : 'touch',
      isPrimary: id === 1,
      button: 0,
      clientX: x,
      clientY: 240,
    }),
  );
}

test.each([1, 2])('two fingers leave no pin when pointer %i lifts first', first => {
  mapCanvas((canvas, picks) => {
    send(canvas, 'pointerdown', 1);
    send(canvas, 'pointerdown', 2, 400);
    send(canvas, 'pointerup', first, first === 1 ? 320 : 400);
    send(canvas, 'pointerup', 3 - first);
    send(canvas, 'dblclick', 1);
    expect(picks).toEqual([]);
    send(canvas, 'pointerdown', 1);
    send(canvas, 'pointerup', 1);
    expect(picks).toHaveLength(1);
  });
});

test.each(['pointercancel', 'lostpointercapture', 'pointerleave', 'close'])(
  '%s cancels a held finger without selecting or travelling',
  end => {
    mapCanvas((canvas, picks, map) => {
      send(canvas, 'pointerdown', 1);
      if (end === 'close') {
        map.close();
        map.open();
      } else send(canvas, end, 1);
      send(canvas, 'pointerup', 1);
      send(canvas, 'dblclick', 1);
      expect(picks).toEqual([]);
      send(canvas, 'pointerdown', 1);
      send(canvas, 'pointerup', 1);
      expect(picks).toHaveLength(1);
    });
  },
);

test('a release away from the contact point is a drag even without a pointermove', () => {
  mapCanvas((canvas, picks) => {
    send(canvas, 'pointerdown', 1);
    send(canvas, 'pointerup', 1, 420);
    send(canvas, 'dblclick', 1, 420);
    expect(picks).toEqual([]);
  });
});

test('only the first finger pans, even if the second finger moves or cancels', () => {
  mapCanvas((canvas, picks) => {
    send(canvas, 'pointerdown', 1);
    send(canvas, 'pointerup', 1);
    send(canvas, 'pointerdown', 1);
    send(canvas, 'pointerdown', 2, 400);
    send(canvas, 'pointermove', 2, 100);
    send(canvas, 'pointercancel', 2);
    send(canvas, 'pointermove', 1, 350);
    send(canvas, 'pointerup', 1, 350);
    send(canvas, 'pointerdown', 1);
    send(canvas, 'pointerup', 1);
    expect(picks).toHaveLength(2);
    expect(picks[1]).toBeLessThan(picks[0] as number);
  });
});

test('a mouse can still double-click to travel after a drag back to its origin', () => {
  mapCanvas((canvas, picks) => {
    send(canvas, 'pointerdown', 0);
    send(canvas, 'pointermove', 0, 340);
    send(canvas, 'pointermove', 0);
    send(canvas, 'pointerup', 0);
    expect(picks).toEqual([]);
    for (let i = 0; i < 2; i++) {
      send(canvas, 'pointerdown', 0);
      send(canvas, 'pointerup', 0);
      send(canvas, 'lostpointercapture', 0);
    }
    send(canvas, 'dblclick', 0);
    expect(picks.at(-1)).toBe('travel');
  });
});
