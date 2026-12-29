import { type BodyPose, capsulesOf } from '../engine/body/index.ts';
import type { CastingBody } from '../engine/gpu/index.ts';

export const shadowCasters = (body: BodyPose): CastingBody => capsulesOf(body).map(({ from, to, radiusFrom, radiusTo }) => ({ from, to, fromRadius: radiusFrom, toRadius: radiusTo }));
