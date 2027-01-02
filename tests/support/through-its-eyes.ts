/** @central A being seen through its own eyes, for tests: `look` once after every step fails as soon as anything solid is cut open by the picture, and `seen` says how far the eye leapt and how often it would have stood in stone without the room it is given. */
import assert from 'node:assert/strict';
import { createOwnEyes } from '../../src/app/own-eyes.ts';
import { NEAR } from '../../src/app/portal-views.ts';
import { towardTheBeingsEyes } from '../../src/app/point-of-view.ts';
import { FULL_SPEED } from '../../src/engine/camera/index.ts';
import { add, distanceBetween, normalize, scale, sub, type Vec3 } from '../../src/engine/math/index.ts';
import { type Simulation, solidIn } from '../../src/engine/physics/index.ts';

export const STEP = 1 / 60;
const WIDEST_PICTURE = 2.2;
const LENS = NEAR * Math.hypot(1, Math.tan(FULL_SPEED.profile.fieldOfView / 2) * Math.hypot(1, WIDEST_PICTURE));
const LOOKS: readonly Vec3[] = Array.from({ length: 60 }, (_, index) => {
  const height = 1 - (2 * index + 1) / 60;
  const turn = index * 2.399963;
  return [Math.cos(turn) * Math.sqrt(1 - height * height), height, Math.sin(turn) * Math.sqrt(1 - height * height)];
});

export const standingPose = ({ position, forward }: { readonly position: Vec3; readonly forward: Vec3 }) => towardTheBeingsEyes({ eye: position, target: position, up: normalize(position), fieldOfView: 1 }, position, forward, forward, 1);

export function throughItsEyes(simulation: Simulation) {
  const isSolid = solidIn(simulation.ground);
  const eyes = createOwnEyes();
  let apart: Vec3 | undefined;
  const seen = { wouldHaveBeenInside: 0, leapt: 0, farthest: 0 };
  const look = (): void => {
    const walker = simulation.walker();
    const pose = standingPose(walker);
    const { eye } = eyes.view(pose, { share: 1, feet: walker.position, body: simulation.body(), clings: simulation.climbing.isClimbing(), ground: simulation.ground }, STEP);
    if (isSolid(pose.eye)) seen.wouldHaveBeenInside += 1;
    const cut = [[0, 0, 0] as Vec3, ...LOOKS].filter((way) => isSolid(add(eye, scale(way, LENS))));
    assert.equal(cut.length, 0, `the picture is cut open at ${eye.map((metres) => metres.toFixed(2)).join(', ')}`);
    const now = sub(eye, walker.position);
    seen.leapt = Math.max(seen.leapt, apart ? distanceBetween(now, apart) : 0);
    seen.farthest = Math.max(seen.farthest, distanceBetween(eye, simulation.body().head));
    apart = now;
  };
  return { look, seen };
}
