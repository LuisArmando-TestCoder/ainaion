import assert from 'node:assert/strict';
import { test } from 'node:test';
import { smoothstep } from '../src/engine/math/index.ts';
import { BOOK_CHAPTERS, type CaveCreature, LITTLE_ONES_ROOM, MEDUSA_SWIRL, MEDUSA_TOWER, medusasOf, planCave, shapeCave, SIGNS, type Spot, swirlOf, TOWER_PHRASES, WALL_MESSAGES, writeOnWalls } from '../src/engine/world/index.ts';

const shape = shapeCave(planCave());
const middle = shape.plan.places.at(-1)!.at;
const medusas = medusasOf(shape);
const phrases = TOWER_PHRASES.flat();
const signs = writeOnWalls(shape);
const written = phrases.map((message) => ({ message, own: signs.filter((sign) => sign.message === message) }));

function placeAt({ home, roams, pace, phase, swirls }: CaveCreature, seconds: number, sinceTaken: number): Spot {
  const turn = phase * 2 * Math.PI;
  const t = seconds * pace * 0.11 + turn * 3;
  const [x, z] = [home[0] - middle[0] + (Math.sin(t) + 0.35 * Math.sin(t * 2.7 + turn)) * roams * 0.7, home[2] - middle[2] + (Math.cos(t * 0.83 + turn) + 0.3 * Math.cos(t * 2.1)) * roams * 0.7];
  const { turned, share } = swirlOf(sinceTaken, home[1] - middle[1]);
  const angle = Math.atan2(z, x) + turned * swirls!.pace;
  const orbit = Math.hypot(x, z);
  return [middle[0] + Math.cos(angle) * orbit, home[1] + 0.55 * Math.sin(t * 1.3) + Math.sin(2 * angle) * MEDUSA_SWIRL.wave * share, middle[2] + Math.sin(angle) * orbit];
}

test('every phrase on the walls of the last cave stands word for word in the book', () => {
  const told = BOOK_CHAPTERS.flatMap(({ title, paragraphs }) => [title, ...paragraphs]).join('\n').toLowerCase();
  assert.ok(phrases.length >= 20 && new Set(phrases).size === phrases.length);
  for (const phrase of phrases) assert.ok(told.includes(phrase.toLowerCase()), `the book does not say "${phrase}"`);
  assert.ok(phrases.every((phrase) => !WALL_MESSAGES.includes(phrase)));
});

test('the phrases climb the whole wall, stand apart, and face whoever stands by the book', () => {
  const blocks = written.map(({ message, own }) => {
    assert.equal(own.length, message.replaceAll(' ', '').length, message);
    return { message, own, foot: Math.min(...own.map(({ at }) => at[1])) - middle[1] };
  });
  assert.ok(Math.min(...blocks.map(({ foot }) => foot)) < 3 && Math.max(...blocks.map(({ foot }) => foot)) > 28);
  assert.ok(new Set(blocks.map(({ foot }) => foot.toFixed(1))).size > 12, 'the phrases hang in rows');
  blocks.forEach((one, index) => blocks.slice(index + 1).forEach((other) => {
    const apart = Math.min(...one.own.flatMap((a) => other.own.map((b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]) - (SIGNS[a.sign]!.width * a.size + SIGNS[b.sign]!.width * b.size) / 2)));
    assert.ok(apart > 1, `"${one.message}" and "${other.message}" are only ${apart.toFixed(1)} m apart`);
  }));
  for (const { at, across, out, size, message } of written.flatMap(({ own }) => own)) {
    assert.ok((middle[0] - at[0]) * out[0] + (middle[2] - at[2]) * out[2] > 0 && across[0] * out[2] - across[2] * out[0] > 0, `"${message}" is mirrored`);
    const behind = shape.column(at[0] - out[0] * 1.2, at[2] - out[2] * 1.2);
    assert.ok(!behind || shape.rock(behind, at[1] + size / 2) > 0, `"${message}" hangs before a way`);
  }
});

test('medusas hang from above the head to the ceiling, and none comes into the clear space of the little giant', () => {
  const heights = medusas.map((medusa) => medusa.home[1] - middle[1]);
  assert.ok(medusas.length > 50 && Math.max(...heights) > 34);
  for (let up = 5; up < 34; up += 5) assert.ok(heights.some((height) => Math.abs(height - up) < 2.5), `no medusa near ${up} m`);
  for (const medusa of medusas) {
    for (let seconds = 0; seconds < 400; seconds += 5) {
      const [x, y, z] = placeAt(medusa, seconds, seconds);
      assert.ok(y - medusa.size * 1.25 > middle[1] + 0.2, 'a medusa sweeps the floor');
      assert.ok(Math.hypot(x - middle[0], z - middle[2]) > LITTLE_ONES_ROOM.clear || y - medusa.size * 1.25 > middle[1] + 2.8, 'a medusa hangs over the little giant');
    }
  }
});

test('no medusa ever swims into the rock or into another, at rest or turning', () => {
  for (const [from, sinceTaken] of [[0, false], [0, true], [1800, true]] as const) {
    for (let seconds = from; seconds < from + 240; seconds += 1.5) {
      const now = medusas.map((medusa) => ({ size: medusa.size, at: placeAt(medusa, seconds, sinceTaken ? seconds : 0) }));
      now.forEach(({ at, size }, index) => {
        assert.ok([0, 1, 2, 3, 4, 5].every((turn) => {
          const [x, z] = [at[0] + Math.cos(turn) * 0.45 * size, at[2] + Math.sin(turn) * 0.45 * size];
          const column = shape.column(x, z);
          return column && shape.rock(column, at[1]) < 0;
        }), `a medusa is in the rock after ${seconds} s`);
        for (const other of now.slice(index + 1)) {
          const [low, high] = [Math.max(at[1] - 0.6 * size, other.at[1] - 0.6 * other.size), Math.min(at[1] + 0.29 * size, other.at[1] + 0.29 * other.size)];
          assert.ok(low > high || Math.hypot(at[0] - other.at[0], at[2] - other.at[2]) > 0.4 * (size + other.size), `two medusas meet after ${seconds} s`);
        }
      });
    }
  }
});

test('taking the book sets the medusas going little by little, the lowest first, and they never jerk or turn back', () => {
  assert.deepEqual(swirlOf(0, 3), { turned: 0, share: 0 });
  const STEP = 1 / 60;
  const fastest = Math.max(...MEDUSA_TOWER.rings.map(({ orbit, pace }) => orbit * pace)) * MEDUSA_SWIRL.perSecond;
  assert.ok(fastest < 1, `${fastest.toFixed(2)} m/s is not calm`);
  for (const above of [3, 18, 36]) {
    let speed = 0;
    for (let seconds = 0; seconds < 60; seconds += STEP) {
      const next = (swirlOf(seconds + STEP, above).turned - swirlOf(seconds, above).turned) / STEP;
      assert.ok(next > speed - 1e-6 && next - speed < 0.0004, `a jerk ${seconds.toFixed(1)} s after`);
      speed = next;
    }
    assert.ok(Math.abs(speed - MEDUSA_SWIRL.perSecond) < 1e-6);
  }
  assert.ok(swirlOf(8, 3).turned > 0.05 && swirlOf(8, 36).turned === 0);
  assert.equal(swirlOf(MEDUSA_SWIRL.gathers / 2, 0).share, smoothstep(0, 1, 0.5));
});
