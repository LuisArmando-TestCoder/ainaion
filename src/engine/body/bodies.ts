/** @central The bodies the being can wear. Everything it does is worked out once, on the skeleton of figure-rig.ts, and fitted-body.ts lays that movement onto whichever body is worn, so a body is only its measures: the rest pose of its mesh, the bones and the flesh of its hands, how tall it stands and its face: the place midway between its eyes, on their skin, and how large its head is beside the male one, which is what a mask is fitted by. To add one, import it with scripts/import-figure.mjs and list it here. */
import { STATURE, type BodyPose } from './anatomy.ts';
import { FEMALE_FLESH, FEMALE_HANDS, FEMALE_REST } from './female-rig.ts';
import { FIGURE_REST } from './figure-rig.ts';
import type { Vec3 } from '../math/vec3.ts';
import { FINGER_FLESH, HAND_REST, type HandFlesh, type HandRest } from './hand-rig.ts';

export interface Physique {
  readonly rest: BodyPose;
  readonly hands: HandRest;
  readonly flesh: HandFlesh;
  readonly stature: number;
  readonly face: { readonly eyes: Vec3; readonly size: number };
}

export const BODY_NAMES = ['female', 'male'] as const;
export type BodyName = (typeof BODY_NAMES)[number];
export const FIRST_BODY: BodyName = 'female';
const OTHER_BODY = { female: 'male', male: 'female' } as const satisfies Record<BodyName, BodyName>;
export const otherBody = (body: BodyName): BodyName => OTHER_BODY[body];

export const BODIES: Readonly<Record<BodyName, Physique>> = {
  female: { rest: FEMALE_REST, hands: FEMALE_HANDS, flesh: FEMALE_FLESH, stature: 1.62, face: { eyes: [-0.001, 1.488, 0.096], size: 0.98 } },
  male: { rest: FIGURE_REST, hands: HAND_REST, flesh: FINGER_FLESH, stature: STATURE, face: { eyes: [-0.0075, 1.574, 0.077], size: 1 } },
};

export const isBodyName = (name: unknown): name is BodyName => BODY_NAMES.some((each) => each === name);
