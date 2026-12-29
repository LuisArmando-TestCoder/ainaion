/** @central How a body goes on from one pose into another that is itself on the move, by inertia. `difference` notes once, when the new pose takes over, how far each bone still points away from it. `carriedOver` lays that same difference over the new pose and lets it fade, so the body starts exactly where it was, follows the new pose from the first moment and never has to choose anew which way round a limb goes. Blending toward a pose that moves has to choose again on every frame, and where a limb points the opposite way it snaps from one way round to the other. */
import { JOINTS, PARENT, type BodyPose, type Joint } from '../body/anatomy.ts';
import { frameOf, toLocal } from '../body/frames.ts';
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { blendedTurn, joined, NO_TURN, turnBetween, turnToBasis, undone } from '../math/quaternion.ts';
import { add, scale, sub, type Vec3 } from '../math/vec3.ts';

export interface Difference {
  readonly pelvis: Vec3;
  readonly body: Quaternion;
  readonly bones: Readonly<Record<Joint, Quaternion>>;
}

const boneTo = (pose: BodyPose, joint: Joint): Vec3 => sub(pose[joint], pose[PARENT[joint] ?? joint]);
const shareOf = (turn: Quaternion, share: number): Quaternion => blendedTurn([NO_TURN, turn], [1 - share, share]);

function turnOf(pose: BodyPose): Quaternion {
  const { right, up, forward } = frameOf(pose, 'pelvis');
  return turnToBasis(right, up, forward);
}

export function difference(from: BodyPose, to: BodyPose): Difference {
  const [before, after] = [frameOf(from, 'pelvis'), frameOf(to, 'pelvis')];
  const boneTurn = (joint: Joint): Quaternion => (PARENT[joint] === null ? NO_TURN : turnBetween(toLocal(after, boneTo(to, joint)), toLocal(before, boneTo(from, joint))));
  return {
    pelvis: sub(from.pelvis, to.pelvis),
    body: joined(undone(turnOf(to)), turnOf(from)),
    bones: Object.fromEntries(JOINTS.map((joint) => [joint, boneTurn(joint)])) as Record<Joint, Quaternion>,
  };
}

export function carriedOver(to: BodyPose, { pelvis, body, bones }: Difference, share: number): BodyPose {
  if (share <= 0) return to;
  const frame = frameOf(to, 'pelvis');
  const turned = joined(turnOf(to), shareOf(body, share));
  const pose = {} as Record<Joint, Vec3>;
  JOINTS.forEach((joint) => {
    const parent = PARENT[joint];
    const bone = rotateByQuaternion(turned, rotateByQuaternion(shareOf(bones[joint], share), toLocal(frame, boneTo(to, joint))));
    pose[joint] = parent === null ? add(to[joint], scale(pelvis, share)) : add(pose[parent], bone);
  });
  return pose;
}
