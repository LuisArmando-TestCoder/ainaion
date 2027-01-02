/** @central The body as limbs that fire can climb: feet, shins, thighs, trunk, arms, hands and head, each joined to its neighbours. Every body made of these joints burns by the same list. */
import type { Limb } from '../mappings/fire/index.ts';
import type { BodyPose, Joint } from './anatomy.ts';

interface BodyLimb {
  readonly name: string;
  readonly from: Joint;
  readonly to: Joint;
  readonly wide: number;
  readonly joins: readonly string[];
}

const SIDED = ['L', 'R'] as const;

export const BURNING_LIMBS: readonly BodyLimb[] = [
  { name: 'trunk', from: 'pelvis', to: 'chest', wide: 0.14, joins: ['thighL', 'thighR', 'upperArmL', 'upperArmR', 'head'] },
  { name: 'head', from: 'neck', to: 'head', wide: 0.1, joins: ['trunk'] },
  ...SIDED.flatMap((side): readonly BodyLimb[] => [
    { name: `foot${side}`, from: `ankle${side}`, to: `toe${side}`, wide: 0.055, joins: [`shin${side}`] },
    { name: `shin${side}`, from: `knee${side}`, to: `ankle${side}`, wide: 0.065, joins: [`foot${side}`, `thigh${side}`] },
    { name: `thigh${side}`, from: `hip${side}`, to: `knee${side}`, wide: 0.085, joins: [`shin${side}`, 'trunk'] },
    { name: `upperArm${side}`, from: `shoulder${side}`, to: `elbow${side}`, wide: 0.06, joins: ['trunk', `forearm${side}`] },
    { name: `forearm${side}`, from: `elbow${side}`, to: `wrist${side}`, wide: 0.05, joins: [`upperArm${side}`, `hand${side}`] },
    { name: `hand${side}`, from: `wrist${side}`, to: `hand${side}`, wide: 0.042, joins: [`forearm${side}`] },
  ]),
];

const joinsOf = BURNING_LIMBS.map(({ joins }) => joins.map((name) => BURNING_LIMBS.findIndex((limb) => limb.name === name)));

export const burningLimbsOf = (pose: BodyPose): readonly Limb[] => BURNING_LIMBS.map(({ from, to, wide }, nth) => ({ from: pose[from], to: pose[to], wide, joins: joinsOf[nth]! }));
