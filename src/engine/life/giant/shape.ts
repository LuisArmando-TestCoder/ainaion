/** @central A giant as a handful of capsules, for its shadow on the land. Radii are shares of its height. */
import type { Vec3 } from '../../math/vec3.ts';
import type { PlacedGiant } from './body.ts';
import { GIANT } from './plan.ts';
import { type GiantAsset, type GiantLimb, giantBone } from './rig.ts';

export interface GiantCapsule {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly fromRadius: number;
  readonly toRadius: number;
}

export const GIANT_GIRTH = {
  hips: 0.05, loin: 0.045, back: 0.05, chest: 0.055, 'neck low': 0.035, 'neck middle': 0.025, 'neck high': 0.022, head: 0.022, beak: 0.008,
  upper: 0.032, middle: 0.022, lower: 0.014, foot: 0.014, toe: 0.012,
  arm: 0.03, hand: 0.04, tip: 0.035, feather: 0.012, tail: 0.02, end: 0.004,
} as const;

const SOLID: readonly GiantLimb[] = ['body', 'leg', 'wing', 'tail'];

function girthOf(name: string, limb: GiantLimb): number {
  const own = limb === 'body' ? name : limb === 'leg' || limb === 'wing' ? name.split(' ').at(-1)! : limb;
  return own in GIANT_GIRTH ? GIANT_GIRTH[own as keyof typeof GIANT_GIRTH] : GIANT_GIRTH.end;
}

export function createGiantShape(asset: GiantAsset, height: number = GIANT.height, isFeathered = true): (placed: PlacedGiant) => readonly GiantCapsule[] {
  const { bones } = asset;
  const girths = bones.map(({ name, limb }) => girthOf(name, limb) * height);
  const root = giantBone(asset, 'hips');
  const rods = bones.flatMap(({ parent, limb, name }, bone) => (bone !== root && SOLID.includes(limb) && !(limb === 'body' && bones[parent]!.limb !== 'body') && name !== 'beak' ? [[parent, bone] as const] : []));
  const lastOf = new Map<number, number>();
  bones.forEach(({ limb, parent }, bone) => {
    if (limb !== 'end' || bones[parent]!.limb !== 'feather') return;
    let first = parent;
    while (bones[bones[first]!.parent]!.limb === 'feather') first = bones[first]!.parent;
    lastOf.set(first, bone);
  });
  const all = isFeathered ? [...rods, ...lastOf.entries()] : rods;
  return ({ places }) => all.map(([from, to]) => ({ from: places[from]!, to: places[to]!, fromRadius: girths[from]!, toRadius: girths[to]! }));
}
