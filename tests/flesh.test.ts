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
const MOST_OVER = 0.02;
const SHOULDER = { from: 0.08, to: 0.15, deep: 0.03, low: 0.05, apart: 0.04, steep: 0.03 } as const;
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

interface Measured {
  readonly skin: readonly Vec3[];
  readonly rounds: ReturnType<typeof fleshOf>;
  readonly pose: BodyPose;
}

function measured(name: BodyName, posed: (rest: BodyPose) => BodyPose): Measured {
  const { positions, attributes, vertexCount } = skinned(name);
  const pose = posed(buildOf(BODIES[name].rest).rest);
  const bones = createSkinning(BODIES[name]).boneDualQuaternions(pose);
  const skin = Array.from({ length: vertexCount }, (_, vertex): readonly Vec3[] => {
    const at = vertex * FIGURE_VERTEX_BYTES;
    const weights = Array.from(attributes.subarray(at + 8, at + 12), (share) => share / 255);
    const bound = attributes.subarray(at + 4, at + 8);
    if (IS_FINGER.test(DRAWN_BONES[bound[weights.indexOf(Math.max(...weights))]!]!)) return [];
    return [skinVertex(bones, { bones: bound, weights } as unknown as Parameters<typeof skinVertex>[1], [positions[vertex * 3]!, positions[vertex * 3 + 1]!, positions[vertex * 3 + 2]!])];
  }).flat();
  return { skin, rounds: fleshOf(name, bones), pose };
}

const furthestOutside = ({ skin, rounds }: Measured): number => skin.reduce((furthest, at) => Math.max(furthest, Math.min(...rounds.map((round) => metresFrom(round, at)))), -Infinity);

const isOnShoulder = ([x, y, z]: Vec3, [nx, ny, nz]: Vec3): boolean => Math.abs(x - nx) > SHOULDER.from && Math.abs(x - nx) < SHOULDER.to && Math.abs(z - nz) < SHOULDER.deep && Math.abs(y - ny) < SHOULDER.low;

function mostOverShoulders({ skin, rounds, pose }: Measured): number {
  const top = skin.filter((at) => isOnShoulder(at, pose.neck)).filter((at, _, all) => !all.some((other) => Math.hypot(other[0] - at[0], other[2] - at[2]) < SHOULDER.apart && other[1] > at[1] + SHOULDER.steep));
  assert.ok(top.length > 5, 'the shoulders are found');
  return Math.max(...top.map((at) => {
    const risen = Array.from({ length: 80 }, (_, step) => step / 1000);
    return risen.find((metres) => rounds.every((round) => metresFrom(round, add(at, [0, metres, 0])) >= 0)) ?? Infinity;
  }));
}

for (const name of ['female', 'male'] as const) {
  test(`the whole skin of the ${name} body lies within its measured rounds, in a pose they were not fitted to as well`, () => {
    for (const posed of [AS_BUILT, UNSEEN]) assert.ok(furthestOutside(measured(name, posed)) < MOST_OUTSIDE, `skin stands out by ${(furthestOutside(measured(name, posed)) * 1000).toFixed(1)} mm`);
  });

  test(`the rounds lie close on the shoulders of the ${name} body, so that what is worn hangs from them as from the skin`, () => {
    const over = mostOverShoulders(measured(name, AS_BUILT));
    assert.ok(over < MOST_OVER, `the rounds stand ${(over * 1000).toFixed(0)} mm over the skin`);
  });
}
