/** @central A part of a bridge leaves the picture only when none of it can be seen, whichever eye looks and however far its middle lies out of the view. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BRIDGES_SEEN, stoneWorksPatiently } from '../src/engine/gpu/bridge-works.ts';
import { shownIn } from '../src/engine/gpu/mountain-works-pass.ts';
import { add, hurried, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { isMasonry, masonryPlan } from '../src/engine/world/bridges/index.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { assertShortSteps } from './support/short-steps.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const great = VOLUNA_OF_THE_WORLD.trails!.bridgesOf(WORLD_SEED).filter(isMasonry).at(-1)!;
const works = hurried(stoneWorksPatiently(great, 1, 0));
const { foot, ahead, up, aside } = great;
const spot = (x: number, y: number, z: number): Vec3 => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));

test('from the stair, the road and the rift, no slice of the bridge vanishes while a corner of it is in view', () => {
  const eyes = [spot(0, 15, 14.2), spot(-179, 12, 11.5), spot(-60, 6, 1), spot(-30, -40, 90), spot(-215, 5, 4)];
  const turns = Array.from({ length: 16 }, (_, index) => (index / 16) * 2 * Math.PI);
  const lost: string[] = [];
  eyes.forEach((camera, eye) => turns.forEach((turn) => [-0.6, 0, 0.7].forEach((rise) => {
    const toward = normalize(add(add(scale(ahead, Math.cos(turn)), scale(aside, Math.sin(turn))), scale(up, rise)));
    const viewProjection = multiply(perspectiveReversedInfinite(1.05, 16 / 9, 0.05), lookAt(camera, add(camera, toward), normalize(camera)));
    const isShown = shownIn({ viewProjection, camera });
    works.forEach((work, which) => {
      if (isShown(work)) return;
      for (let at = 0; at < work.mesh.length; at += WORK_VERTEX_FLOATS * 11) {
        const [x, y, z] = spot(work.mesh[at]!, work.mesh[at + 1]!, work.mesh[at + 2]!);
        const [a, b, , w] = [0, 1, 2, 3].map((row) => viewProjection[row]! * x + viewProjection[row + 4]! * y + viewProjection[row + 8]! * z + viewProjection[row + 12]!) as [number, number, number, number];
        const isInView = w > 0 && Math.abs(a) < w && Math.abs(b) < w && Math.hypot(x - camera[0], y - camera[1], z - camera[2]) < work.within;
        if (isInView) {
          lost.push(`slice ${which} from eye ${eye} turned ${turn.toFixed(1)}`);
          break;
        }
      }
    });
  })));
  assert.deepEqual(lost, []);
});

test('the inside of a tower is drawn only by an eye close to it', () => {
  const inside = works.filter(({ within }) => within === BRIDGES_SEEN.inside);
  assert.equal(inside.length, masonryPlan(great).wards.length);
  const isShown = shownIn({ viewProjection: multiply(perspectiveReversedInfinite(1.05, 16 / 9, 0.05), lookAt(spot(-150, 6, 0), spot(0, 20, 0), up)), camera: spot(-150, 6, 0) });
  assert.ok(works.filter(isShown).length > 5 && !inside.some((work) => isShown(work) && Math.hypot(...work.middle.map((at, axis) => at - spot(-150, 6, 0)[axis]!)) > 100));
});

test('the great bridge is built in steps so short that no picture waits for one', () => assertShortSteps('the great bridge', () => stoneWorksPatiently(great, 1, 0), 900));
