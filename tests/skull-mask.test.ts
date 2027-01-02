/** @central The skull mask sits where it should: its sockets lie before the eyes of every body, it goes with the bone of the head, each level is lighter than the one before it, and what touches it meets it where it is worn. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { BODIES, BODY_NAMES, type BodyName, createWardrobe } from '../src/engine/body/index.ts';
import { parseFigureMesh } from '../src/engine/body/figure-mesh.ts';
import { add, distanceBetween, rotateByQuaternion, scale, type Vec3 } from '../src/engine/math/index.ts';
import { maskBodyOn, maskFit, maskOnHead, underMask } from '../src/engine/mesh/skull-mask-fit.ts';
import { maskLevelAt, skullMaskMesh } from '../src/engine/mesh/skull-mask-mesh.ts';
import { SKULL_MASK_CARVING } from '../src/engine/mesh/skull-mask.ts';

const ASIDE = 0.033;
const MESHES = { female: 'assets/figure-female.bin', male: 'assets/figure.bin' } as const satisfies Record<BodyName, string>;
const STILL = [0, 0, 0, 1] as const;

test('every body looks out through the sockets', () => {
  for (const body of BODY_NAMES) for (const side of [-1, 1]) {
    const { at, size } = maskFit(body);
    const eye = add(BODIES[body].face.eyes, [side * ASIDE, 0, 0]);
    const spot = scale([eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]], 10 / size);
    for (let out = 0; out < 0.8; out += 0.02) {
      const { bone, teeth } = SKULL_MASK_CARVING.partsAt(add(spot, [0, 0, out]));
      assert.ok(Math.min(bone, teeth) > 0, `${body} has bone before an eye`);
    }
  }
});

test('the mask goes with the head', () => {
  for (const body of BODY_NAMES) {
    const { skinning } = createWardrobe()[body];
    const bones = skinning.boneDualQuaternions(BODIES[body].rest, 0, 0);
    const rests = maskOnHead(body, bones);
    const turned = maskOnHead(body, skinning.boneDualQuaternions(BODIES[body].rest, 0.6, 0));
    assert.ok(distanceBetween(rests.at, maskFit(body).at) < 1e-3);
    const ahead = ({ turn }: typeof rests): Vec3 => rotateByQuaternion(turn, [0, 0, 1]);
    assert.ok(distanceBetween(ahead(rests), ahead(turned)) > 0.2);
  }
});

test('hair goes in behind the mask and the rest of the body stays', () => {
  for (const body of BODY_NAMES) {
    const { positions } = parseFigureMesh(readFileSync(MESHES[body]));
    const pressed = underMask(body, positions);
    const moved = Array.from({ length: positions.length / 3 }, (_, nth) => nth).filter((nth) => [0, 1, 2].some((axis) => positions[nth * 3 + axis] !== pressed[nth * 3 + axis]));
    assert.ok(moved.length > 0 && moved.length < positions.length / 6);
  }
});

test('a mask costs less the farther it is', () => {
  const [near, far] = [skullMaskMesh(maskLevelAt(5)), skullMaskMesh(maskLevelAt(40))];
  assert.ok(far.indices.length * 3 < near.indices.length);
  assert.ok(far.indices.length > 0);
});

test('what touches the mask meets it where it is worn', () => {
  const { at, size } = maskFit('male');
  const flesh = maskBodyOn({ turn: STILL, at: add(at, [3, 0, 0]), size });
  const tooth: Vec3 = [3 + at[0] + 0.0049 * size, at[1] - 0.075 * size, 0];
  const metres = Array.from({ length: 80 }, (_, step) => flesh.outside([tooth[0], tooth[1], at[2] + 0.08 + step * 0.001], 0.1));
  assert.ok(Math.min(...metres) < 0 && metres.at(-1)! > 0.005);
});
