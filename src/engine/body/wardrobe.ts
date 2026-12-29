/** @central Whoever has the shared skeleton can wear any of BODIES. This lays the skeleton, its hands and its breath onto a worn body and gives the bones to draw. While someone hangs or flies, the hands carry them and the feet are free, and `hangsNow` eases from one to the other. */
import type { BodyPose } from './anatomy.ts';
import { BODIES, type BodyName } from './bodies.ts';
import { createFitting, createHandsFitting, type Fitting, type HandsFitting } from './fitted-body.ts';
import type { HandsPose } from './hands.ts';
import { createSkinning, type Skinning } from './skinning.ts';

export const WARDROBE = { handsTakeOver: 14 } as const;

export interface Tailored {
  readonly fit: Fitting;
  readonly fitHands: HandsFitting;
  readonly skinning: Skinning;
}

const tailored = (name: BodyName): Tailored => ({ fit: createFitting(BODIES[name]), fitHands: createHandsFitting(BODIES[name]), skinning: createSkinning(BODIES[name]) });

export const createWardrobe = (): Readonly<Record<BodyName, Tailored>> => ({ female: tailored('female'), male: tailored('male') });

export const laidOn = ({ fit }: Tailored, pose: BodyPose, hands: HandsPose, hangs: number): BodyPose => fit(pose, { hands: { L: Math.max(hands.L.held, hangs), R: Math.max(hands.R.held, hangs) }, feet: 1 - hangs, pinching: hands });

export const hangsNow = (hangs: number, isHanging: boolean, seconds: number): number => hangs + (Number(isHanging) - hangs) * (1 - Math.exp(-WARDROBE.handsTakeOver * seconds));
