/** @central The bones of the hands at rest, measured on the male mesh with the arms straight out and the palms down; female-rig.ts holds those of the female body, read from its model. Each finger is four points from the knuckle to the tip, given for the right hand; the left is its mirror. scripts/rig-hands.mjs binds the skin of each body to its own, and DRAWN_BONES is the order in which every drawn bone is packed: the ragdoll skeleton first, then for each hand the turning forearm and the fingers. */
import type { Vec3 } from '../math/vec3.ts';
import type { Side } from './anatomy.ts';
import { FIGURE_BONES } from './figure-rig.ts';

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;
export type Finger = (typeof FINGERS)[number];
export type FingerPoints = readonly [Vec3, Vec3, Vec3, Vec3];

export type HandRest = Readonly<Record<Finger, FingerPoints>>;

export const HAND_REST: HandRest = {
  thumb: [[0.668, 1.313, 0.017], [0.708, 1.301, 0.0365], [0.737, 1.283, 0.0485], [0.763, 1.2735, 0.0645]],
  index: [[0.738, 1.326, 0.0205], [0.79, 1.316, 0.0295], [0.819, 1.3085, 0.0344], [0.843, 1.3, 0.038]],
  middle: [[0.74, 1.328, -0.0085], [0.8, 1.3205, -0.0025], [0.832, 1.308, 0.0018], [0.8575, 1.3012, 0.0045]],
  ring: [[0.738, 1.326, -0.031], [0.789, 1.3168, -0.0324], [0.818, 1.303, -0.0315], [0.843, 1.2915, -0.0318]],
  pinky: [[0.732, 1.318, -0.0495], [0.771, 1.306, -0.0543], [0.792, 1.292, -0.0553], [0.811, 1.285, -0.0577]],
};

export type HandFlesh = Readonly<Record<Finger, readonly [number, number, number]>>;

export const FINGER_FLESH: HandFlesh = {
  thumb: [0.0165, 0.0135, 0.0115],
  index: [0.0155, 0.0122, 0.011],
  middle: [0.016, 0.0125, 0.011],
  ring: [0.016, 0.0123, 0.0115],
  pinky: [0.0155, 0.011, 0.009],
};

export const PHALANGES = [0, 1, 2] as const;
export const HAND_SIDES: readonly Side[] = ['L', 'R'];
export const turnBone = (side: Side): string => `turn${side}`;
export const fingerBone = (finger: Finger, phalanx: number, side: Side): string => `${finger}${phalanx}${side}`;

export const HAND_BONES: readonly string[] = HAND_SIDES.flatMap((side) => [turnBone(side), ...FINGERS.flatMap((finger) => PHALANGES.map((phalanx) => fingerBone(finger, phalanx, side)))]);
export const DRAWN_BONES: readonly string[] = [...FIGURE_BONES, ...HAND_BONES];
