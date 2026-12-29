import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { REST_POSE, SIDES, type BodyPose } from '../src/engine/body/anatomy.ts';
import { placedArm, withArm, type ArmTurns } from '../src/engine/body/arm-joints.ts';
import { BODIES, BODY_NAMES, type BodyName } from '../src/engine/body/bodies.ts';
import { FIGURE_VERTEX_BYTES, parseFigureMesh } from '../src/engine/body/figure-mesh.ts';
import { createFitting } from '../src/engine/body/fitted-body.ts';
import { frameOf } from '../src/engine/body/frames.ts';
import { createSkinning, skinVertex } from '../src/engine/body/skinning.ts';
import { distanceBetween, type Vec3 } from '../src/engine/math/vec3.ts';

const DEGREE = Math.PI / 180;
const AROUND_THE_SHOULDER = 0.13;
const SHORTEST_EDGE = 1e-3;
const MOST_STRETCHED = [[0.95, 1.7], [0.99, 2.6]] as const;
const MESHES: Readonly<Record<BodyName, string>> = { female: 'figure-female', male: 'figure' };
const HANGING: ArmTurns = { ahead: 0, out: 0, inward: 0, bend: 0.3, palmDown: 0, toPalm: 0, toThumb: 0 };

const armsAt = (turns: Partial<ArmTurns>): BodyPose =>
  SIDES.reduce<BodyPose>((pose, side) => withArm(pose, side, placedArm(frameOf(REST_POSE, 'chest'), REST_POSE[`shoulder${side}`], side, { ...HANGING, ...turns })), REST_POSE);

const ARMS: Readonly<Record<string, BodyPose>> = {
  'hang down': REST_POSE,
  'lie half way out': armsAt({ out: 45 * DEGREE }),
  'reach ahead': armsAt({ ahead: 90 * DEGREE }),
  'reach up': armsAt({ out: 150 * DEGREE }),
  'fold back against a wall': armsAt({ ahead: -40 * DEGREE, inward: -60 * DEGREE, bend: 115 * DEGREE }),
};

function shoulderOf(name: BodyName): (pose: BodyPose) => readonly number[] {
  const body = BODIES[name];
  const mesh = parseFigureMesh(readFileSync(new URL(`../assets/${MESHES[name]}.bin`, import.meta.url)));
  const [fit, skinning] = [createFitting(body), createSkinning(body)];
  const bound = (v: number): Vec3 => [mesh.positions[v * 3]!, mesh.positions[v * 3 + 1]!, mesh.positions[v * 3 + 2]!];
  const isNear = (v: number): boolean => SIDES.some((side) => distanceBetween(bound(v), body.rest[`shoulder${side}`]) < AROUND_THE_SHOULDER);
  const edges = Array.from({ length: mesh.indexCount }, (_, k) => [mesh.indices[k]!, mesh.indices[k % 3 === 2 ? k - 2 : k + 1]!] as const)
    .filter(([a, b]) => isNear(a) && distanceBetween(bound(a), bound(b)) > SHORTEST_EDGE);
  return (pose) => {
    const bones = skinning.boneDualQuaternions(fit(pose, { hands: { L: 0, R: 0 }, feet: 1 }));
    const drawn = (v: number): Vec3 => {
      const at = v * FIGURE_VERTEX_BYTES;
      return skinVertex(bones, { bones: mesh.attributes.subarray(at + 4, at + 8), weights: Array.from(mesh.attributes.subarray(at + 8, at + 12), (share) => share / 255) }, bound(v));
    };
    return edges.map(([a, b]) => distanceBetween(drawn(a), drawn(b)) / distanceBetween(bound(a), bound(b))).map((ratio) => Math.max(ratio, 1 / ratio)).sort((a, b) => a - b);
  };
}

for (const name of BODY_NAMES) {
  const stretchedBy = shoulderOf(name);
  for (const [does, pose] of Object.entries(ARMS)) {
    test(`the skin of the ${name} shoulders lies smooth when the arms ${does}`, () => {
      const stretches = stretchedBy(pose);
      for (const [share, most] of MOST_STRETCHED) {
        const stretch = stretches[Math.floor(stretches.length * share)]!;
        assert.ok(stretch < most, `${(share * 100).toFixed(0)}% of the edges stretch or shrink less than ${stretch.toFixed(2)} times`);
      }
    });
  }
}
