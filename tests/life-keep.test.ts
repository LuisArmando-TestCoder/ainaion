/** @central What is kept between visits comes back exactly, and nothing found in the browser's store, however old or damaged, can do more than begin a part of the world afresh. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLifeWriter, LIFE_KEEP, openLifeKeep } from '../src/app/life-keep/life-keep.ts';
import { type Life, lifeFrom } from '../src/app/life-keep/life.ts';
import { type Vec3 } from '../src/engine/math/index.ts';
import { createAwakenings } from '../src/engine/physics/index.ts';
import { createDugVolume, DIG, farthestRuins, packedCells, PLANET, sanctuariesOf, unpackedCells, WORLD_SEED } from '../src/engine/world/index.ts';

const HOME: Vec3 = [0, PLANET.radius, 0];
const being: Life['being'] = { at: HOME, forward: [1, 0, 0], heading: [1, 0, 0], orbit: 0.2, pitch: 0.1, zoom: 1, seconds: 30, sunSeconds: 90 };
const whole: Life = {
  being,
  belongings: { hasGlider: true, bookSheet: 4 },
  pages: ['d', 'u'],
  giants: { travelled: 120, little: 'friend', parent: null },
  boats: { moved: [{ index: 2, up: [0, 1, 0], bow: [1, 0, 0] }], aboard: 2 },
  switches: { sprint: false, wind: true, rays: true, eyes: true, sound: false, speed: false },
  visits: [{ way: 'sand', from: HOME }],
};

function storeOf(entries = new Map<string, string>()): { readonly entries: Map<string, string>; readonly open: () => Storage } {
  const store = { getItem: (name: string) => entries.get(name) ?? null, setItem: (name: string, value: string) => void entries.set(name, value), removeItem: (name: string) => void entries.delete(name) };
  return { entries, open: () => store as unknown as Storage };
}

test('a life comes back as it was written, and is gone once forgotten', () => {
  const keep = openLifeKeep(1, storeOf().open);
  assert.equal(keep.read(), undefined);
  keep.write(whole);
  assert.deepEqual(keep.read(), whole);
  keep.forget();
  assert.equal(keep.read(), undefined);
});

test('a browser that refuses to keep anything stops nothing', () => {
  const keep = openLifeKeep(1, () => {
    throw new Error('refused');
  });
  keep.write(whole);
  keep.forget();
  assert.equal(keep.read(), undefined);
});

test('a record that cannot be read, or has no being, is no life at all', () => {
  const { entries, open } = storeOf();
  for (const text of ['{"being":', 'null', '7', '[]', '{}', JSON.stringify({ ...whole, being: { ...being, at: [0, 0, 0] } }), JSON.stringify({ ...whole, being: { ...being, seconds: null } })]) {
    entries.set('ainaion-life-1', text);
    assert.equal(openLifeKeep(1, open).read(), undefined, text);
  }
});

test('a damaged or unknown part is left out and every other part stays', () => {
  const others = Object.fromEntries(Object.entries(whole).filter(([name]) => name !== 'boats'));
  assert.deepEqual(lifeFrom({ ...whole, boats: { moved: [{ index: -1 }], aboard: 'yes' } }), others);
  assert.deepEqual(lifeFrom({ ...whole, future: { is: 'unknown' } }), whole);
  for (const name of Object.keys(others).filter((each) => each !== 'being')) assert.equal(name in lifeFrom({ ...whole, [name]: [null] })!, false, name);
});

test('the life is written every few seconds and on leaving, but never while it is unsettled or after a restart', () => {
  const page = new EventTarget() as unknown as Window;
  const playing = new AbortController();
  let [written, isSettled] = [0, true];
  const writer = createLifeWriter({ read: () => undefined, write: () => void (written += 1), forget: () => undefined }, () => (isSettled ? whole : undefined), page, playing.signal);
  writer.step(LIFE_KEEP.everySeconds / 2);
  assert.equal(written, 0);
  writer.step(LIFE_KEEP.everySeconds / 2);
  assert.equal(written, 1);
  page.dispatchEvent(new Event('pagehide'));
  assert.equal(written, 2);
  isSettled = false;
  page.dispatchEvent(new Event('pagehide'));
  isSettled = true;
  playing.abort();
  page.dispatchEvent(new Event('pagehide'));
  assert.equal(written, 2);
});

test('a pit is as deep after coming back', () => {
  const dug = createDugVolume();
  dug.follow(HOME);
  dug.dig([0, PLANET.radius - DIG.scoopBelowFeet, 0], DIG.scoop);
  const again = createDugVolume();
  again.resume(JSON.parse(JSON.stringify(dug.record())), HOME);
  assert.ok(dug.floorUnder([0, 1, 0], PLANET.radius) < PLANET.radius);
  assert.equal(again.floorUnder([0, 1, 0], PLANET.radius), dug.floorUnder([0, 1, 0], PLANET.radius));
  assert.deepEqual(again.bytes(), dug.bytes());
  assert.deepEqual(again.record(), dug.record());
});

test('packed cells unpack to the same cells, and a torn brick is refused', () => {
  const cells = Uint8Array.from({ length: DIG.brick ** 3 }, (_, cell) => (cell % 7 === 0 ? 255 : 0));
  const packed = packedCells(cells);
  assert.deepEqual(unpackedCells(packed), cells);
  assert.equal(unpackedCells(packed.slice(1)), undefined);
  assert.equal(unpackedCells(`z${packed.slice(1)}`), undefined);
});

test('sanctuaries stand as they stood, and a record of another number of them is refused', () => {
  const all = sanctuariesOf(WORLD_SEED);
  const farthest = farthestRuins(all);
  const awakenings = createAwakenings(all, farthest);
  for (let step = 0; step < 600; step++) awakenings.step(all[0]!.up, () => false, true, 1 / 30);
  const again = createAwakenings(all, farthest);
  const asleep = again.standing();
  again.resume([]);
  assert.equal(again.standing(), asleep);
  again.resume(JSON.parse(JSON.stringify(awakenings.record())));
  assert.equal(again.of(0).risen, 1);
  assert.deepEqual(again.standing().map(({ lift }) => lift), awakenings.standing().map(({ lift }) => lift));
});
