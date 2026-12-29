/** @central How the drawn bones of both arms turn from frame to frame. It reads what is drawn and not the angles of the joints, because the hinge angle of an arm that is turned far round changes its sign without anything moving. An arm trembles when it is turned back sharply twice within TREMBLE.within frames; once is the recoil of a blow. */
import { SIDES, type BodyPose, type Side } from '../../src/engine/body/anatomy.ts';
import { DRAWN_BONES } from '../../src/engine/body/hand-rig.ts';
import type { HandsPose } from '../../src/engine/body/hands.ts';
import { JOINT_FLICKER } from '../../src/engine/body/joint-speeds.ts';
import { boneTransforms } from '../../src/engine/body/skinning.ts';
import { dot, length, normalize, scale, type Vec3 } from '../../src/engine/math/vec3.ts';

const DEGREE = Math.PI / 180;
const TREMBLE = { within: 20 } as const;

export interface Shown {
  readonly body: BodyPose;
  readonly hands: HandsPose;
}

const turnBetween = (before: readonly number[], after: readonly number[], seconds: number): Vec3 => {
  const between = (row: number, column: number): number => [0, 1, 2].reduce((sum, axis) => sum + after[row * 3 + axis]! * before[column * 3 + axis]!, 0);
  const twice: Vec3 = [between(2, 1) - between(1, 2), between(0, 2) - between(2, 0), between(1, 0) - between(0, 1)];
  const angle = Math.atan2(length(twice), between(0, 0) + between(1, 1) + between(2, 2) - 1);
  return scale(normalize(twice), angle / DEGREE / seconds);
};

const ARM_BONES = SIDES.flatMap((side) => (['elbow', 'wrist', 'hand'] as const).map((bone) => `${bone}${side}` as const));
export type ArmBone = (typeof ARM_BONES)[number];
export type ArmBoneTurns = ReadonlyMap<ArmBone, Vec3>;

export interface ArmFrame {
  readonly turns: ArmBoneTurns;
  readonly isTouching: (side: Side) => boolean;
}

export function armTurnsBetween(before: Shown, after: Shown, seconds: number): ArmBoneTurns {
  const [from, to] = [before, after].map(({ body, hands }) => boneTransforms(body, 0, 0, hands));
  return new Map(ARM_BONES.map((bone) => {
    const index = DRAWN_BONES.indexOf(bone);
    return [bone, turnBetween(from![index]!.rotation, to![index]!.rotation, seconds)];
  }));
}

function isTurnedBack(before: Vec3, after: Vec3): boolean {
  const [was, is] = [length(before), length(after)];
  return Math.min(was, is) > JOINT_FLICKER.leastSpeed && dot(before, after) < -JOINT_FLICKER.reversal * was * is;
}

export function tremblingArms(frames: readonly ArmFrame[]): readonly string[] {
  return ARM_BONES.flatMap((bone) => {
    const turnedBack = frames.flatMap(({ turns, isTouching }, frame) => (frame > 0 && isTouching(bone.at(-1) as Side) && isTurnedBack(frames[frame - 1]!.turns.get(bone)!, turns.get(bone)!) ? [frame] : []));
    const again = turnedBack.find((frame, index) => index > 0 && frame - turnedBack[index - 1]! < TREMBLE.within);
    return again === undefined ? [] : [`${bone} in frame ${again}`];
  });
}
