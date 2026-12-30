/** @central The being as a solid thing while it has its own will: a trunk and two legs as rods, led along with whatever pose it is in, on foot, in the air or on a wall. What is loose and heavy strikes them and bounces off instead of passing through. What a blow does to the being itself is told by heavy-things.ts, and once it goes limp its bones are bodies of their own and these are gone. STANDING_BODY says how thick and how long the rods are. */
import type { BodyPose } from '../body/anatomy.ts';
import { mix } from '../math/vec3.ts';
import type { LedThing } from './led-bodies.ts';
import { rodAlong } from './led-bodies.ts';
import { MATTERS } from './rigid-bodies.ts';

export const STANDING_BODY = { trunk: { metres: 0.55, radius: 0.15 }, leg: { metres: 0.78, radius: 0.08 } } as const;

export function standingBody(pose: BodyPose): readonly LedThing[] {
  const { trunk, leg } = STANDING_BODY;
  const flesh = { layer: 'being', matter: MATTERS.flesh } as const;
  const rods = [
    { key: 'trunk', from: pose.pelvis, toward: pose.head, ...trunk },
    { key: 'legL', from: pose.hipL, toward: mix(pose.kneeL, pose.ankleL, 0.6), ...leg },
    { key: 'legR', from: pose.hipR, toward: mix(pose.kneeR, pose.ankleR, 0.6), ...leg },
  ];
  return rods.map(({ key, ...rod }) => ({ key, ...flesh, ...rodAlong(rod) }));
}
