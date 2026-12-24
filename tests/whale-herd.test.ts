/** @central The chasing whales: wherever someone stands, one is before the sun at their dawn and one at their dusk. They are only ever steered: always at their own pace, never tighter than their body turns, never jumping, whatever the watcher does, and the path a minute ahead can be trusted while the watcher stands still. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { add, cross, distanceBetween, dot, normalize, rotateAround, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { buildPlanet, surfaceRadius } from '../src/engine/world/planet.ts';
import { DAY_SECONDS } from '../src/engine/world/sky.ts';
import { ringPace, type Whale, whaleAt } from '../src/engine/world/space-whale.ts';
import { beforeSun } from '../src/engine/world/sun-rays.ts';
import { roomOf } from '../src/engine/world/whale-room.ts';
import { HALF_EIGHT, horizonOver, lengthBefore, phaseBefore, sunMeeting, type Twilight, WHALE_CHASE } from '../src/engine/world/whale-chase.ts';
import { parseWhale } from '../src/engine/world/whale-rig.ts';
import { packPushers, PUSHER_FLOATS } from '../src/engine/world/whale-swim.ts';
import { createWhaleHerd, WHALE_HERD, type WhaleHerd } from '../src/engine/world/whale-herd.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const planet = buildPlanet(WORLD_SEED);
const horizon = horizonOver(planet);
const CHASERS: readonly (readonly [number, Twilight])[] = [[0, 'dawn'], [2, 'dusk']];
const GOLDEN_TURN = 2.39996;
const WATCHED_EVERY = 4;
const standAt = (up: Vec3): Vec3 => scale(up, surfaceRadius(planet, up) + 2);
const PLACES = Array.from({ length: 12 }, (_, index): Vec3 => {
  const height = 0.8 - (1.45 * index) / 11;
  const ring = Math.sqrt(1 - height * height);
  return [ring * Math.cos(index * GOLDEN_TURN), height, ring * Math.sin(index * GOLDEN_TURN)];
});
const watchUntil = (herd: WhaleHerd, eye: Vec3, from: number, until: number): void => {
  for (let seconds = from; seconds < until; seconds += WATCHED_EVERY) herd.step(eye, seconds);
};

test('wherever someone stands, a whale crosses the sun at every dawn and another at every dusk', () => {
  for (const up of PLACES) {
    const eye = standAt(up);
    for (const [index, twilight] of CHASERS) {
      const herd = createWhaleHerd(planet, eye, 0);
      let seconds = 0;
      for (let turn = 0; turn < 2; turn++) {
        const meeting = sunMeeting(eye, twilight, seconds + DAY_SECONDS / 3, horizon);
        watchUntil(herd, eye, seconds, meeting.seconds);
        const whale = herd.whales[index]!;
        const covers = beforeSun(whaleAt(whale, meeting.seconds), whale.lengthMetres, meeting.sun, eye);
        assert.ok(covers > 0.9, `${twilight} ${turn} seen from ${up.map((axis) => axis.toFixed(2)).join(', ')} covers ${covers.toFixed(2)}`);
        seconds = meeting.seconds + WHALE_CHASE.staysSeconds;
      }
    }
  }
});

const strolling = (seconds: number): Vec3 => rotateAround(PLACES[4]!, normalize(cross(PLACES[4]!, [0, 1, 0])), (seconds * 5) / 422);
const leaping = (seconds: number): Vec3 => PLACES[Math.floor(seconds / 300) % PLACES.length]!;

for (const [name, wander] of [['runs without a rest', strolling], ['keeps leaping through portals', leaping]] as const) {
  test(`while the watcher ${name}, the whales keep their own pace, turn no tighter than their body and never jump`, () => {
    const herd = createWhaleHerd(planet, standAt(wander(0)), 0);
    const last: Vec3[] = [];
    for (let seconds = 0; seconds < DAY_SECONDS; seconds += 0.5) {
      herd.step(standAt(wander(seconds)), seconds);
      for (const [index] of CHASERS) {
        const whale = herd.whales[index]!;
        const { at, back } = whaleAt(whale, seconds);
        const ahead = whale.swims!(seconds + 1);
        const [pace, tightest] = [ringPace(whale), whale.lengthMetres * WHALE_CHASE.tightestLengths];
        const metres = last[index] ? distanceBetween(at, last[index]) * 2 : pace;
        assert.ok(Math.abs(metres - pace) < 0.15, `${metres.toFixed(2)} m/s at ${seconds} s`);
        const bend = distanceBetween(add(ahead, whale.swims!(seconds - 1)), scale(at, 2));
        assert.ok(bend < (pace * pace) / tightest * 1.1 + 0.05, `turns within ${((pace * pace) / bend).toFixed(0)} m at ${seconds} s`);
        assert.ok(dot(back, normalize(at)) > 0.8);
        last[index] = at;
      }
    }
  });
}

test('living whales never meet', () => {
  const herd = createWhaleHerd(planet, standAt(PLACES[2]!), 0);
  for (let seconds = 0; seconds < DAY_SECONDS * 2; seconds += 2) {
    herd.step(standAt(PLACES[seconds < DAY_SECONDS ? 2 : 7]!), seconds);
    const places = herd.whales.map((whale) => whaleAt(whale, seconds).at);
    herd.whales.forEach((whale, index) => herd.whales.slice(index + 1).forEach((other, after) => {
      const apart = distanceBetween(places[index]!, places[index + 1 + after]!);
      assert.ok(apart > (whale.lengthMetres + other.lengthMetres) * 0.24, `${apart.toFixed(0)} m apart at ${seconds} s`);
    }));
  }
});

test('while the watcher stands still, the path a minute ahead is the path that is swum', () => {
  const eye = standAt(PLACES[5]!);
  const herd = createWhaleHerd(planet, eye, 0);
  const told: { readonly whale: Whale; readonly at: number; readonly place: Vec3 }[] = [];
  for (let seconds = 0; seconds < 400; seconds += 1) {
    herd.step(eye, seconds);
    if (seconds % 40 === 0) for (const [index] of CHASERS) told.push({ whale: herd.whales[index]!, at: seconds + 60, place: whaleAt(herd.whales[index]!, seconds + 60).at });
    told.filter(({ at }) => at === seconds).forEach(({ whale, at, place }) => {
      const off = distanceBetween(whaleAt(whale, at).at, place);
      assert.ok(off < roomOf(whale) / 20, `${off.toFixed(1)} m off`);
    });
  }
});

test('the length along the eight and the phase are each other the other way round, before and after the crossing', () => {
  for (let phase = -9; phase < 9; phase += 0.37) assert.ok(Math.abs(phaseBefore(lengthBefore(phase)) - phase) < 1e-6);
  assert.ok(Math.abs(lengthBefore(Math.PI) - HALF_EIGHT) < 1e-9 && lengthBefore(0) === 0);
  assert.ok(WHALE_HERD.plannedSeconds > 60);
});

test('when the clock leaps before the herd is laid anew, every whale still swims at its own pace and stirs its gas', () => {
  const { bones } = parseWhale(readFileSync(new URL('../assets/whale.bin', import.meta.url)));
  const herd = createWhaleHerd(planet, standAt(PLACES[3]!), 0);
  const pushing = new Float32Array(bones.length * PUSHER_FLOATS);
  for (const leap of [-DAY_SECONDS, -60, -31, 41, 42, 71, 72, 73, 90, 360, DAY_SECONDS - 1]) {
    herd.whales.forEach((whale, index) => {
      const metres = distanceBetween(whale.swims?.(leap + 1) ?? whaleAt(whale, leap + 1).at, whaleAt(whale, leap).at);
      assert.ok(metres > 1, `whale ${index} swims ${metres.toFixed(2)} m in a second after a leap of ${leap} s`);
      packPushers(whale, bones, leap, pushing);
      assert.ok(pushing.every(Number.isFinite), `whale ${index} pushes its gas by no number after a leap of ${leap} s`);
    });
  }
});
