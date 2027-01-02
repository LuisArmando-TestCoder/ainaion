/** @central The measured body: the rounds that cloth, books and ground may not enter must hold the whole drawn skin of both bodies, also in a pose they were not fitted to. Fingers are left to the hands, which have joints of their own. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BODIES, type BodyName, type BodyPose, buildOf, createSkinning, DRAWN_BONES, FIGURE_VERTEX_BYTES, type FigureMesh, fleshOf, metresFrom, parseFigureMesh, skinVertex } from '../src/engine/body/index.ts';
import { rotateByQuaternion, turnAbout, type Vec3 } from '../src/engine/math/index.ts';
import { add, sub } from '../src/engine/math/vec3.ts';

const SKINS: Record<BodyName, string> = { female: 'figure-female', male: 'figure' };
const IS_FINGER = /\d/;
const MOST_OUTSIDE = 0.006;
const LIMB = { shoulder: ['elbow', 'wrist', 'hand'], hip: ['knee', 'ankle', 'toe'] } as const;

const skinned = (name: BodyName): FigureMesh => parseFigureMesh(new Uint8Array(readFileSync(`assets/${SKINS[name]}.bin`)));

function swung(pose: BodyPose, root: keyof typeof LIMB, side: 'L' | 'R', axis: Vec3, angle: number): BodyPose {
  const turn = turnAbout(axis, angle);
  const heart = pose[`${root}${side}`];
  const moved = LIMB[root].map((joint) => [`${joint}${side}`, add(heart, rotateByQuaternion(turn, sub(pose[`${joint}${side}` as keyof BodyPose], heart)))] as const);
  return { ...pose, ...Object.fromEntries(moved) };
}

const AS_BUILT = (rest: BodyPose): BodyPose => rest;
const UNSEEN = (rest: BodyPose): BodyPose => swung(swung(swung(rest, 'shoulder', 'L', [0, 0, 1], 1.1), 'shoulder', 'R', [1, 0, 0], -1), 'hip', 'R', [1, 0, 0], -1);

function furthestOutside(name: BodyName, posed: (rest: BodyPose) => BodyPose): number {
  const { positions, attributes, vertexCount } = skinned(name);
  const bones = createSkinning(BODIES[name]).boneDualQuaternions(posed(buildOf(BODIES[name].rest).rest));
  const rounds = fleshOf(name, bones);
  let furthest = -Infinity;
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const at = vertex * FIGURE_VERTEX_BYTES;
    const weights = Array.from(attributes.subarray(at + 8, at + 12), (share) => share / 255);
    const bound = attributes.subarray(at + 4, at + 8);
    if (IS_FINGER.test(DRAWN_BONES[bound[weights.indexOf(Math.max(...weights))]!]!)) continue;
    const skin = skinVertex(bones, { bones: bound, weights } as unknown as Parameters<typeof skinVertex>[1], [positions[vertex * 3]!, positions[vertex * 3 + 1]!, positions[vertex * 3 + 2]!]);
    furthest = Math.max(furthest, Math.min(...rounds.map((round) => metresFrom(round, skin))));
  }
  return furthest;
}

for (const name of ['female', 'male'] as const) {
  test(`the whole skin of the ${name} body lies within its measured rounds, in a pose they were not fitted to as well`, () => {
    for (const posed of [AS_BUILT, UNSEEN]) assert.ok(furthestOutside(name, posed) < MOST_OUTSIDE, `skin stands out by ${(furthestOutside(name, posed) * 1000).toFixed(1)} mm`);
  });
}
