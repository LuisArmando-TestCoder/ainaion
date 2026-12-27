/** @central The light of the great hall takes on the colour of the medusas it passes: every medusa inside is told to the map of veils, none outside is, and the map of the shafts, which is redrawn only as the sun turns, never holds one, so no colour stays behind where a medusa was. */
import { firstPlan } from '../src/engine/world/planets/first-planet.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packVeils, throughJelly, veilsIn } from '../src/engine/gpu/hall-veils.ts';
import { sunShaftsWgsl } from '../src/engine/gpu/shaders/hall-shafts.wgsl.ts';
import { VEIL } from '../src/engine/gpu/shaders/hall-veils.wgsl.ts';
import { HALL_VEILS, TEMPLE_LIGHT_WGSL } from '../src/engine/gpu/shaders/temple-light.wgsl.ts';
import { buildPlanet, createMedusaVisit, DAY_SECONDS, fromShrine, localClock, MEDUSA_KINDS, type MedusaKindName, type MedusaPose, SHRINE, templeOn, templeVisitors } from '../src/engine/world/index.ts';

const { shrine } = templeOn(buildPlanet(7))!;
const HEAD = 4;
const KINDS = Object.keys(MEDUSA_KINDS) as MedusaKindName[];

function visitingAt(hour: number): ReturnType<typeof veilsIn> {
  const seconds = (((hour - localClock(shrine.up, 0).hour + 48) % 24) * DAY_SECONDS) / 24;
  const visit = createMedusaVisit(shrine, (life) => life, seconds);
  return veilsIn(shrine, visit.medusas, visit.poses(1));
}

function bodyOf(name: string): string {
  const [, after] = TEMPLE_LIGHT_WGSL.split(`fn ${name}(`);
  return after!.slice(0, after!.indexOf('\n}'));
}

test('every medusa that sits in the hall colours its light, and none does before they come or after they go', () => {
  assert.equal(visitingAt(16).length, templeVisitors.length);
  assert.equal(visitingAt(12).length, 0);
  assert.equal(visitingAt(20).length, 0);
  assert.ok(templeVisitors.length <= HALL_VEILS.most);
});

test('a medusa of the night, or one that is outside the walls, leaves the light alone', () => {
  const { medusa } = templeVisitors[0]!;
  const poseAt = (front: number, presence?: number): MedusaPose => ({ at: fromShrine(shrine, [front, 2, 0]), axis: shrine.up, side: shrine.side, bend: [0, 0, 0], beat: 0, ...(presence === undefined ? {} : { presence }) });
  const counted = (pose: MedusaPose): number => veilsIn(shrine, [medusa], [pose]).length;
  assert.deepEqual([poseAt(0, 1), poseAt(0), poseAt(0, 0), poseAt(SHRINE.hall.front + 1, 1)].map(counted), [1, 0, 0, 0]);
});

test('each packed veil keeps to its own place', () => {
  const veils = visitingAt(16);
  const packed = packVeils(veils);
  assert.equal(packed.length, HEAD + HALL_VEILS.most * VEIL.floats);
  assert.equal(packed[0], veils.length);
  veils.forEach(({ at, medusa }, index) => {
    const start = HEAD + index * VEIL.floats;
    assert.deepEqual([...packed.subarray(start, start + 4)], [...new Float32Array([...at, medusa.radius])]);
  });
  assert.ok(packed.subarray(HEAD + veils.length * VEIL.floats).every((value) => value === 0));
});

test('jelly takes light away and never adds any, and every kind has a colour of its own', () => {
  const colours = KINDS.map(throughJelly);
  colours.flat().forEach((share) => assert.ok(share > 0 && share <= 1));
  colours.forEach((colour) => assert.ok(Math.min(...colour) < 0.6, 'a jelly that lets all colours through tints nothing'));
  assert.equal(new Set(colours.map(String)).size, KINDS.length);
});

test('the haze and the sunlit surfaces look for a veil, and the slow map of the shafts never does', () => {
  assert.ok(bodyOf('hazeInHall').includes('veilAt('));
  assert.ok(bodyOf('sunInHall').includes('veilAt('));
  assert.ok(!bodyOf('windowBeyond').includes('veilAt('));
  const shafts = sunShaftsWgsl(firstPlan(7));
  assert.ok(!shafts.slice(shafts.indexOf('fn lightAlong(')).includes('veilAt('));
});
