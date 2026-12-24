/** @central A flock round the real giant as it walks. The boxes must hold the giant's own skin, moved by its own bones the way the picture moves it, and no butterfly may come inside them, so no butterfly can pass through a wing, a leg or a ribbon. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hostFactor } from '../scripts/host-speed.mjs';
import { createNightwingFlock, GIANT, type Host, NIGHTWING_ORBIT, NIGHTWING_SKIN, type NightwingFlock, parseGiant } from '../src/engine/life/index.ts';
import { createGiantPair, type Giant } from '../src/engine/life/giant/pair.ts';
import { add, blocksOf, distanceBetween, rotateByQuaternion, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { giantRoute } from '../src/engine/physics/index.ts';
import { buildPlanet, PLANET, surfaceRadius, TERRAIN, WORLD_SEED } from '../src/engine/world/index.ts';
import { EMPTY_AIR, PERCHES, places, STEP } from './support/nightwing-air.ts';

const BUDGET = { circlingMilliseconds: 1.2 } as const;
const VERTEX_BYTES = 24;
const EVERY_VERTEX = 23;
const planet = buildPlanet(WORLD_SEED);
const asset = parseGiant(readFileSync('assets/giant.bin'));
const terrain = { under: (up: Vec3) => ({ radius: surfaceRadius(planet, up) }), waterRadius: PLANET.radius + TERRAIN.seaLevel };
const pair = createGiantPair(asset, terrain, giantRoute(planet, [0, 1, 0]));
const giant = pair.giants[0]!;
const BREEZE: Vec3 = [3, 0, 2];

function walk(seconds: number, watch: (now: Giant, drift: Vec3) => void = () => {}): void {
  for (let step = 0; step < Math.round(seconds / STEP); step++) {
    const before = giant.middle();
    pair.step(STEP, () => BREEZE, [giant.middle()]);
    watch(giant, scale(sub(giant.middle(), before), 1 / STEP));
  }
}

function skinNow(): readonly Vec3[] {
  const { places: bones, turns } = giant.placed()!;
  const view = new DataView(asset.vertices.buffer, asset.vertices.byteOffset);
  return Array.from({ length: Math.floor(asset.vertices.length / VERTEX_BYTES / EVERY_VERTEX) }, (_, index) => {
    const at = index * VERTEX_BYTES * EVERY_VERTEX;
    const rest = [0, 2, 4].map((axis) => view.getInt16(at + axis, true) / 32767) as unknown as Vec3;
    return [0, 1, 2, 3].reduce<Vec3>((sum, slot) => {
      const bone = asset.vertices[at + 16 + slot]!;
      const moved = add(bones[bone]!, rotateByQuaternion(turns[bone]!, scale(sub(rest, asset.bones[bone]!.at), GIANT.height)));
      return add(sum, scale(moved, asset.vertices[at + 20 + slot]! / 255));
    }, [0, 0, 0]);
  });
}

const hostOf = (drift: Vec3): Host => ({ middle: giant.middle(), reach: GIANT.height / 2, drift, draws: 170, startles: 45, blocks: giant.skinBlocks });
const gapsTo = (points: readonly Vec3[]): readonly number[] => {
  const body = blocksOf(giant.skinBlocks());
  const whole = body.each.map((_, block) => block);
  return points.map((at) => body.nearest(at, whole)!.gap);
};

walk(6);
const flock: NightwingFlock = createNightwingFlock(PERCHES, 7);
flock.surround(hostOf([0, 0, 0]));

test('the boxes hold the skin of the walking giant', () => {
  const outside = gapsTo(skinNow()).filter((gap) => gap > 0).sort((a, b) => b - a);
  assert.ok(outside[0]! < NIGHTWING_SKIN.room, `skin ${outside[0]!.toFixed(2)} m outside every box`);
});

test('a flock put round the giant starts outside its body', () => {
  assert.ok(Math.min(...gapsTo(places(flock))) > 0, `the deepest starts at ${Math.min(...gapsTo(places(flock))).toFixed(2)} m`);
});

test('no butterfly ever passes through the walking giant, and the flock keeps to its whole body', () => {
  let closest = Infinity;
  let spent = 0n;
  let steps = 0;
  const seconds = 14;
  walk(seconds, (_, drift) => {
    const air = { ...EMPTY_AIR, groundRadius: (up: Vec3) => surfaceRadius(planet, up), hosts: [hostOf(drift)] };
    const started = process.hrtime.bigint();
    flock.step(air, STEP);
    spent += process.hrtime.bigint() - started;
    steps += 1;
    if (steps % 7 === 0) closest = Math.min(closest, ...gapsTo(places(flock)));
  });
  assert.ok(closest > 0.3, `one came to ${closest.toFixed(2)} m from the boxes`);
  const farthest = [...gapsTo(places(flock))].sort((a, b) => a - b)[Math.floor(flock.count * 0.95)]!;
  assert.ok(farthest < NIGHTWING_ORBIT.clearance[1] + 3, `a twentieth of the flock is ${farthest.toFixed(1)} m away`);
  const { places: bones } = giant.placed()!;
  const near = (limb: string): number => places(flock).filter((at) => asset.bones.some(({ name }, bone) => name.startsWith(limb) && distanceBetween(bones[bone]!, at) < 9)).length;
  ['wing left', 'wing right', 'fore left', 'fore right', 'hind left', 'hind right', 'neck', 'tail'].forEach((limb) => assert.ok(near(limb) > flock.count * 0.02, `only ${near(limb)} near ${limb}`));
  const milliseconds = Number(spent) / 1e6 / steps;
  assert.ok(milliseconds < BUDGET.circlingMilliseconds * hostFactor(), `${milliseconds.toFixed(2)} ms a step`);
});
