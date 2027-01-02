/** @central Where the hoverboard is when nobody stands on it: small on the belt at the left hip, nose up and its deck to the body, or whole in the left hand, hung from the hooked fingers by its edge with its deck along the palm. Code calls that hand 'R', because x runs to the being's left. */
import type { HandLie } from '../body/arm-joints.ts';
import type { BodyPose } from '../body/anatomy.ts';
import { BOOK_GRIPS, handSpace } from '../body/book-grip.ts';
import { frameOf } from '../body/frames.ts';
import { WRIST_AT_REST } from '../body/hands.ts';
import type { Pose } from '../math/pose.ts';
import { turnToBasis } from '../math/quaternion.ts';
import { add, cross, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { HOVERBOARD } from '../world/hoverboard.ts';
import { ACCEPTS } from './carrying.ts';

export const BOARD_CARRIED = { stowed: 0.5, hip: { at: [0.215, -0.07, 0], leans: (-14 * Math.PI) / 180 } } as const;

export function boardAtTheHip(body: BodyPose): Pose {
  const { right, up, forward } = frameOf(body, 'pelvis');
  const { at: [x, y, z], leans } = BOARD_CARRIED.hip;
  const nose = rotateAround(up, right, leans);
  const deck = scale(right, -1);
  return { at: add(body.pelvis, add(add(scale(right, x), scale(up, y)), scale(forward, z))), turn: turnToBasis(cross(deck, nose), deck, nose), size: BOARD_CARRIED.stowed };
}

export function boardInHand(hand: HandLie, size: number): Pose {
  const space = handSpace(hand, ACCEPTS.board.alone);
  const nose = space.turned([0, 0, 1]);
  const held: Vec3 = [BOOK_GRIPS.carries.spineAt - (HOVERBOARD.wide / 2) * size, BOOK_GRIPS.carries.palmAt, WRIST_AT_REST[2]];
  return { at: space.toWorld(sub(held, WRIST_AT_REST)), turn: turnToBasis(hand.fingers, cross(nose, hand.fingers), nose), size };
}
