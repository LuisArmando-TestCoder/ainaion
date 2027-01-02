import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { add, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { sphereTouches } from '../src/engine/math/frustum.ts';
import { sidesSeen, type ViewingLens } from '../src/engine/world/in-view.ts';
import { STEADY_LOOK, steadyLook, stillHolds } from '../src/engine/world/steady-look.ts';

const UP: Vec3 = [0, 1, 0];
const lensAt = (camera: Vec3, toward: Vec3): ViewingLens => ({ camera, viewProjection: multiply(perspectiveReversedInfinite(1.1, 1.6, 0.1), lookAt(camera, add(camera, toward), UP)) });
const ahead: Vec3 = [0, 0, 1];
const spread = (index: number, by: number): number => ((index * by) % 1) * 2 - 1;

test('nothing comes into view that a steady look does not hold, for as long as it holds', () => {
  for (const slack of Object.values(STEADY_LOOK)) {
    const look = steadyLook(lensAt([0, 2, 0], ahead), slack);
    let [held, seen] = [0, 0];
    for (let move = 0; move < 60; move++) {
      const camera: Vec3 = [spread(move, 0.37) * slack.metres, 2 + spread(move, 0.61) * slack.metres, spread(move, 0.83) * slack.metres];
      const lens = lensAt(camera, normalize([spread(move, 0.29) * slack.turns, spread(move, 0.71) * slack.turns, 1]));
      if (!stillHolds(look, lens)) continue;
      held += 1;
      for (let spot = 0; spot < 400; spot++) {
        const at = scale([spread(spot, 0.7548), spread(spot, 0.5698), (spot * 0.4302) % 1], 1 + (spot % 20) * 12);
        if (!sphereTouches(sidesSeen(lens), at, 0.2)) continue;
        seen += 1;
        assert.ok(sphereTouches(look.planes, at, 0.2), `${at} seen from ${camera}`);
      }
    }
    assert.ok(held > 15 && seen > 1000, `${held} lenses, ${seen} spots`);
  }
});

test('a lens that went farther or turned farther is looked through anew', () => {
  const slack = STEADY_LOOK.ownEye;
  const look = steadyLook(lensAt([0, 2, 0], ahead), slack);
  assert.ok(stillHolds(look, lensAt([0, 2, 0], ahead)));
  assert.equal(stillHolds(look, lensAt([slack.metres * 1.1, 2, 0], ahead)), false);
  assert.equal(stillHolds(look, lensAt([0, 2, 0], [Math.tan(slack.turns * 1.5), 0, 1])), false);
});
