/** @central A portal must not change what stands around it. The being goes through before the camera does, so whatever ruin stood behind him has to stay in the picture, and the one beyond has to be there already. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSanctuaries, SANCTUARY_PLAY, type Watcher } from '../src/app/sanctuaries.ts';
import { dot, normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { gardenDoors } from '../src/engine/world/garden-portals.ts';
import { footOf, type PortalPair } from '../src/engine/world/portal.ts';
import { SEA_RADIUS } from '../src/engine/world/sanctuary-site.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import type { Sight } from '../src/engine/world/voxel-sight.ts';

const blind = { viewProjection: new Float32Array(16), eye: [0, 0, 0], sight: { clear: () => false, clearShare: () => 0 } as unknown as Sight, isCaughtUp: true } as Watcher;
const doors = gardenDoors(WORLD_SEED);

const isBeside = (ruin: Vec3, at: Vec3): boolean => Math.acos(Math.min(1, dot(normalize(ruin), normalize(at)))) * SEA_RADIUS < SANCTUARY_PLAY.buildsWithin;

function ruinsShown(being: Vec3, pair: PortalPair | null): readonly Vec3[] {
  const sanctuaries = createSanctuaries(WORLD_SEED);
  sanctuaries.step(being, blind, 1 / 60);
  return sanctuaries.shown(pair).map(({ sanctuary }) => sanctuary.up);
}

test('stepping through any garden portal, no ruin beside it vanishes and none beyond it only appears then', () => {
  let ruinsBeside = 0;
  for (const door of doors) {
    const pair = { near: door.portal, far: doors[door.leadsTo]!.portal };
    const [before, after] = [footOf(pair.near), footOf(pair.far)].map((being) => ruinsShown(being, pair)) as [readonly Vec3[], readonly Vec3[]];
    const has = (ruins: readonly Vec3[], wanted: Vec3): boolean => ruins.some((ruin) => ruin.join() === wanted.join());
    for (const ruin of before.filter((each) => isBeside(each, pair.near.origin))) assert.ok(has(after, ruin), 'a ruin beside the portal vanishes');
    for (const ruin of after.filter((each) => isBeside(each, pair.far.origin))) assert.ok(has(before, ruin), 'a ruin beyond the portal only appears after the step');
    assert.ok(before.length <= 2 && after.length <= 2);
    ruinsBeside += before.filter((each) => isBeside(each, pair.near.origin)).length;
  }
  assert.ok(ruinsBeside > 0, 'no portal stands near a ruin');
});
