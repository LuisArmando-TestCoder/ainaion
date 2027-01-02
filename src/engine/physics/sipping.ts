/** @central One sip, told by how far it has gone from 0 to 1: the vessel is raised from where it is carried to the lips, tips more the nearer it comes, and sinks back level. It knows no glass and no body. The vessel says where its brim is (`Drink` in mappings/levels), the body where its lips are, and `brimAtLips` joins the two. On the way the arm goes by its joints, from how it carries to how it drinks, since a hand led along a straight line would fold the elbow further than it can. SIPPING holds the times as shares of a sip, how far it tips and where the lips lie from the middle of the head. */
import { type BodyPose } from '../body/anatomy.ts';
import { frameOf } from '../body/frames.ts';
import type { Drink } from '../mappings/levels/index.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';

const DEGREE = Math.PI / 180;

export const SIPPING = {
  seconds: 4.6,
  raises: [0, 0.4],
  sinks: [0.62, 1],
  swallows: 0.5,
  tilt: 0.5,
  easy: { ahead: 60 * DEGREE, out: 45 * DEGREE, inward: 20 * DEGREE, bend: 120 * DEGREE, palmDown: -30 * DEGREE, toPalm: 0, toThumb: 0 },
  lips: { ahead: 0.105, below: 0.055 },
} as const;

export interface Sip {
  readonly raised: number;
  readonly tilt: number;
}

export const NO_SIP: Sip = { raised: 0, tilt: 0 };

export function sipAt(share: number): Sip {
  const { raises, sinks, tilt } = SIPPING;
  const raised = smoothstep(...raises, share) * (1 - smoothstep(...sinks, share));
  return { raised, tilt: tilt * raised ** 2 };
}

export function lipsOf(pose: BodyPose): Vec3 {
  const crown = normalize(sub(pose.head, pose.neck));
  const ahead = normalize(cross(frameOf(pose, 'chest').right, crown));
  return add(pose.head, add(scale(ahead, SIPPING.lips.ahead), scale(crown, -SIPPING.lips.below)));
}

export interface Lifted {
  readonly foot: Vec3;
  readonly axis: Vec3;
}

export function brimAtLips(lips: Vec3, { brim, out }: Drink, { up, toward }: { readonly up: Vec3; readonly toward: Vec3 }, tilt: number): Lifted {
  const axis = add(scale(up, Math.cos(tilt)), scale(toward, Math.sin(tilt)));
  const nearSide = add(scale(toward, Math.cos(tilt)), scale(up, -Math.sin(tilt)));
  return { axis, foot: sub(lips, add(scale(axis, brim), scale(nearSide, out))) };
}
