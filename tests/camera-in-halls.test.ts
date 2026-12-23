/** @central The camera inside a sanctuary: whoever walks its halls, however the camera is turned, tilted or zoomed, the eye stays in open air. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFollowCamera } from '../src/app/follow-camera.ts';
import { cross, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import type { WalkerState } from '../src/engine/physics/index.ts';
import { diceOf, isOpenFloor, levelAt, type SanctuaryPlan, stoneFills } from '../src/engine/world/sanctuary-plan.ts';
import { fromSanctuary, type Sanctuary, sanctuariesOf, sightAmong, toSanctuary } from '../src/engine/world/sanctuary-site.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { FULL_TURN } from '../src/engine/world/turns.ts';

const STEP = 1 / 60;
const WALK = { runs: 12, frames: 240, metresPerSecond: 2, clearOfWalls: 0.35 } as const;
const ZOOMS = [0.5, 1, 1.6] as const;
const openAir = { clear: () => true, clearShare: () => 1 };

const polar = (x: number, z: number): readonly [number, number] => [Math.sqrt(x * x + z * z), Math.atan2(z, x)];
const isFree = (plan: SanctuaryPlan, x: number, z: number): boolean => polar(x, z)[0] < plan.floorRadius - 2 && isOpenFloor(plan, ...polar(x, z), WALK.clearOfWalls);

function strollThrough(ruin: Sanctuary, run: number, watch: (eye: Vec3) => void): void {
  const { plan } = ruin;
  const dice = diceOf(run, 400);
  const camera = createFollowCamera(sightAmong(openAir, () => [{ sanctuary: ruin, lift: 0, trunk: 1 }]), ZOOMS[run % ZOOMS.length]!);
  let [x, z] = [0, 0];
  while (!isFree(plan, x, z)) [x, z] = [(dice() * 2 - 1) * plan.floorRadius, (dice() * 2 - 1) * plan.floorRadius];
  let heading = dice() * FULL_TURN;
  const [pitch, spin] = [dice() - 0.5, 3 * dice() - 1.5];
  for (let frame = 0; frame < WALK.frames; frame++) {
    const ahead = [x + Math.cos(heading) * WALK.metresPerSecond * STEP, z + Math.sin(heading) * WALK.metresPerSecond * STEP] as const;
    if (isFree(plan, ...ahead)) [x, z] = ahead;
    else heading += 0.6;
    const position = fromSanctuary(ruin, [x, levelAt(plan, ...polar(x, z)), z]);
    const up = normalize(position);
    const toward = sub(fromSanctuary(ruin, [x + Math.cos(heading), 0, z + Math.sin(heading)]), position);
    const forward = normalize(cross(up, cross(toward, up)));
    camera.update({ position, forward, speed: WALK.metresPerSecond, grounded: true, fallSpeed: 0, phase: 0 } as unknown as WalkerState, { heading: forward, yaw: frame * STEP * spin, pitch, zoom: ZOOMS[run % ZOOMS.length]!, resting: false }, STEP);
    watch(toSanctuary(ruin, camera.pose().eye));
  }
}

test('the camera never stands in the stone of a sanctuary', () => {
  for (const ruin of sanctuariesOf(WORLD_SEED)) {
    for (let run = 0; run < WALK.runs; run++) {
      strollThrough(ruin, run, (eye) => {
        assert.ok(!stoneFills(ruin.plan, ...polar(eye[0], eye[2]), eye[1]), `run ${run} in the ${ruin.plan.family}: the eye is in the stone at ${eye.map((value) => value.toFixed(2))}`);
      });
    }
  }
});
