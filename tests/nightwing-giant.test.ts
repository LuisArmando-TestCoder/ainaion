/** @central A flock whose own way crosses the real giant's walk. The boxes must hold the giant's own skin, moved by its own bones the way the picture moves it; no butterfly may come inside them; and the giant must change nothing else: until it is close enough to touch, the flock flies exactly as if there were no giant, and afterwards it flies on. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hostFactor } from '../scripts/host-speed.mjs';
import { createJourney, createNightwingFlock, GIANT, giantSpeed, NIGHTWING_JOURNEY, NIGHTWING_SIGHT, type NightwingAir, parseGiant } from '../src/engine/life/index.ts';
import { mirroredRoute } from '../src/engine/life/giant/route.ts';
import { createGiantPair } from '../src/engine/life/giant/pair.ts';
import { add, blocksOf, distanceBetween, rotateByQuaternion, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { giantRoute } from '../src/engine/physics/index.ts';
import { buildPlanet, hasDarkNights, nightwingGardens, nightwingStops, PLANET, surfaceRadius, TERRAIN, WORLD_SEED } from '../src/engine/world/index.ts';
import { nextCrossingOf, NIGHTWING_CROSSING } from '../src/app/nightwing-crossing.ts';
import { EMPTY_AIR, PERCHES, places, STEP } from './support/nightwing-air.ts';

const BUDGET = { passingMilliseconds: 1.6 } as const;
const VERTEX_BYTES = 24;
const EVERY_VERTEX = 23;
const SKIN_SLACK = 0.55;
const planet = buildPlanet(WORLD_SEED);
const asset = parseGiant(readFileSync('assets/giant.bin'));
const terrain = { under: (up: Vec3) => ({ radius: surfaceRadius(planet, up) }), waterRadius: PLANET.radius + TERRAIN.seaLevel };
const route = giantRoute(planet, [0, 1, 0]);
const pair = createGiantPair(asset, terrain, route);
const giant = pair.giants[0]!;
const BREEZE: Vec3 = [3, 0, 2];

function walk(seconds: number, watch: () => void = () => {}): void {
  for (let step = 0; step < Math.round(seconds / STEP); step++) {
    pair.step(STEP, () => BREEZE, [giant.middle()]);
    watch();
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

const gapsTo = (points: readonly Vec3[]): readonly number[] => {
  const body = blocksOf(giant.skinBlocks());
  const whole = body.each.map((_, block) => block);
  return points.map((at) => body.nearest(at, whole)!.gap);
};

const MEETS_AFTER = 13;
const RUN = 110;
const { up, right } = route.at(MEETS_AFTER * giantSpeed);
const side = (metres: number): Vec3 => add(scale(up, PLANET.radius), scale(right, metres));
const across = createJourney([side(-RUN), side(RUN)]);
const from = RUN - MEETS_AFTER * NIGHTWING_JOURNEY.pace;
const groundRadius = (at: Vec3): number => surfaceRadius(planet, at);
const newFlock = () => {
  const flock = createNightwingFlock(PERCHES, 7, across);
  flock.flyFrom(from, groundRadius);
  return flock;
};

test('the boxes hold the skin of the walking giant', () => {
  const outside = Array.from({ length: 10 }, () => {
    walk(2.5);
    return Math.max(...gapsTo(skinNow()));
  });
  assert.ok(Math.max(...outside) < SKIN_SLACK, `skin ${Math.max(...outside).toFixed(2)} m outside every box`);
  pair.skip(-giant.travelled());
});

test('a flock takes no notice of the giant until it is in the way, parts round its body and flies on', () => {
  const [flock, unhindered] = [newFlock(), newFlock()];
  const air: NightwingAir = { ...EMPTY_AIR, groundRadius };
  const touchedAt: number[] = [];
  let closest = Infinity;
  const spent: number[] = [];
  let seconds = 0;
  walk(MEETS_AFTER + 17, () => {
    seconds += STEP;
    const started = process.hrtime.bigint();
    flock.step({ ...air, solids: giant.skinBlocks() }, STEP);
    spent.push(Number(process.hrtime.bigint() - started) / 1e6);
    unhindered.step(air, STEP);
    if (Math.round(seconds / STEP) % 6 !== 0) return;
    const nearest = Math.min(...gapsTo(places(flock)));
    closest = Math.min(closest, nearest);
    if (nearest < NIGHTWING_SIGHT.looksAhead + NIGHTWING_SIGHT.elbowRoom + 1) touchedAt.push(seconds);
    if (touchedAt.length === 0) assert.deepEqual(flock.middle(), unhindered.middle(), 'it noticed the giant from afar');
  });
  assert.ok(touchedAt.length > 10, 'the ways never crossed');
  assert.ok(closest > SKIN_SLACK, `one came to ${closest.toFixed(2)} m from the giant`);
  const left = gapsTo(places(flock)).filter((gap) => gap < 12).length;
  assert.ok(left < flock.count * 0.02, `${left} stayed with the giant`);
  assert.ok(distanceBetween(flock.middle(), unhindered.middle()) < 25, 'the giant turned the flock from its way');
  const milliseconds = spent.sort((a, b) => a - b)[Math.floor(spent.length / 2)]!;
  assert.ok(milliseconds < BUDGET.passingMilliseconds * hostFactor(), `${milliseconds.toFixed(2)} ms a step`);
});

test('from anywhere on the giants\' walk there is a crossing ahead, on the dark side, that both reach by their own ways', () => {
  const gardens = nightwingGardens(WORLD_SEED);
  const journeys = gardens.map((garden) => createJourney(nightwingStops(garden, gardens)));
  const tracks = [route, mirroredRoute(route)];
  [0, 0.3, 0.8].forEach((share) => {
    const crossing = nextCrossingOf(journeys, tracks, share * route.metres, hasDarkNights)!;
    const metAt = journeys[crossing.journey]!.at(crossing.from + NIGHTWING_CROSSING.meetsAfter * NIGHTWING_JOURNEY.pace);
    const { up: giantAt } = tracks[crossing.track]!.at(crossing.at);
    assert.ok(distanceBetween(scale(metAt, PLANET.radius), scale(giantAt, PLANET.radius)) < NIGHTWING_CROSSING.touches * 1.1);
    assert.ok(hasDarkNights(metAt));
  });
});
