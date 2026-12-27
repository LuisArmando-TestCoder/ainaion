/** @central The shoulder girdle. A real shoulder is not a fixed corner of the chest: the collarbone pivots at the breastbone and follows the upper arm by a share of its swing, the scapulohumeral rhythm. The skin was bound with the arms straight out to the sides, so without this the deltoid stays out at that height while the arm drops, and the arm reads as bending below the shoulder. It is applied where the skin is drawn, so the posed skeleton that physics and posture read keeps its fixed shoulders. */
import { add, cross, dot, length, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { sideSign, SIDES, type BodyPose, type Joint, type Side } from './anatomy.ts';
import { FIGURE_REST } from './figure-rig.ts';
import { frameOf, toLocal, toWorld, type Frame } from './frames.ts';

export const SHOULDER_GIRDLE = {
  follows: 0.28,
  mostRadians: 0.45,
} as const;

const ALIGNED = 1e-6;

const boundArm = (chest: Frame, side: Side, [x, y, z]: Vec3): Vec3 => toWorld(chest, [x * sideSign(side), y, z]);

export function collarboneTurn(boundArm: Vec3, arm: Vec3): { readonly axis: Vec3; readonly angle: number } {
  const hinge = cross(boundArm, arm);
  const sine = length(hinge);
  if (sine < ALIGNED) return { axis: boundArm, angle: 0 };
  return { axis: scale(hinge, 1 / sine), angle: Math.min(Math.atan2(sine, dot(boundArm, arm)) * SHOULDER_GIRDLE.follows, SHOULDER_GIRDLE.mostRadians) };
}

function carriedArm(pose: BodyPose, side: Side, bound: Vec3): readonly (readonly [Joint, Vec3])[] {
  const shoulder = pose[`shoulder${side}`];
  const turn = collarboneTurn(bound, normalize(sub(pose[`elbow${side}`], shoulder)));
  if (turn.angle === 0) return [];
  const moved = sub(add(pose.chest, rotateAround(sub(shoulder, pose.chest), turn.axis, turn.angle)), shoulder);
  return (['shoulder', 'elbow', 'wrist', 'hand'] as const).map((joint) => [`${joint}${side}`, add(pose[`${joint}${side}`], moved)] as const);
}

export function createShoulderGirdle(rest: BodyPose): (pose: BodyPose) => BodyPose {
  const bound = toLocal(frameOf(rest, 'chest'), normalize(sub(rest.elbowR, rest.shoulderR)));
  return (pose) => {
    const chest = frameOf(pose, 'chest');
    const moved = SIDES.flatMap((side) => carriedArm(pose, side, boundArm(chest, side, bound)));
    return moved.length === 0 ? pose : ({ ...pose, ...Object.fromEntries(moved) } as BodyPose);
  };
}

export const withShoulderGirdle = createShoulderGirdle(FIGURE_REST);
