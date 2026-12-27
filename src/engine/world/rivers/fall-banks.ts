/** @central What the spray of a fall lets grow beside it: rocks tumbled around its pool and ferns between them. Places are thrown around the foot of the fall and only those on its banks are kept, so the bed stays open for the water whatever way the river takes. A higher fall wets more ground and has moved larger rocks. */
import { add, anyPerpendicular, cross, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { hurried, mappedPatiently, type Patient } from '../../math/patience.ts';
import { diceOf } from '../sanctuary-plan.ts';
import type { RiverFalling, RiverLand } from './river-land.ts';

export const FALL_BANKS = {
  salt: 640,
  stride: 12,
  reach: { from: 5, perDrop: 0.45 },
  upstream: 0.35,
  dressed: {
    wetStone: { tries: 260, toBank: [-0.5, 2.6], sizes: [0.35, 1.05], perDrop: 0.035 },
    fern: { tries: 420, toBank: [0.7, 6], sizes: [0.7, 1.35], perDrop: 0.01 },
  },
} as const;

export type BankKind = keyof typeof FALL_BANKS.dressed;

export interface OnBank {
  readonly kind: BankKind;
  readonly up: Vec3;
  readonly size: number;
  readonly own: number;
}

const B = FALL_BANKS;
const KINDS = Object.keys(B.dressed) as readonly BankKind[];

const wetReach = ({ drop }: RiverFalling): number => B.reach.from + B.reach.perDrop * drop;

function* besideFall(fall: RiverFalling, index: number, toBank: (up: Vec3) => number | undefined, seed: number): Patient<readonly OnBank[]> {
  const reach = wetReach(fall);
  const beside: (readonly OnBank[])[] = [];
  for (const [turn, kind] of KINDS.entries()) {
    const { tries, toBank: [least, most], sizes: [small, large], perDrop } = B.dressed[kind];
    const dice = diceOf(seed + B.salt + turn, index);
    const thrown = yield* mappedPatiently(Array.from({ length: tries }), (): readonly OnBank[] => {
      const [angle, far, grows, own] = [dice() * 2 * Math.PI, Math.sqrt(dice()), dice(), dice()] as const;
      const east = anyPerpendicular(normalize(fall.foot));
      const way = add(scale(east, Math.cos(angle)), scale(cross(normalize(fall.foot), east), Math.sin(angle)));
      const up = normalize(add(fall.foot, scale(way, far * reach)));
      const metres = toBank(up);
      if (metres === undefined || metres < least || metres > most) return [];
      return [{ kind, up, own, size: (small + (large - small) * grows * grows) * (1 + perDrop * fall.drop) * (1 - 0.35 * far) }];
    }, B.stride);
    beside.push(thrown.flat());
  }
  return beside.flat();
}

type FallingRivers = Pick<RiverLand, 'fallsOf' | 'riverAt'>;

export function* banksPatiently({ fallsOf, riverAt }: FallingRivers, seed: number): Patient<readonly OnBank[]> {
  const banks: (readonly OnBank[])[] = [];
  for (const [index, fall] of fallsOf(seed).entries()) banks.push(yield* besideFall(fall, index, (up) => riverAt(up, seed)?.toBank, seed));
  return banks.flat();
}

export const banksOf = (rivers: FallingRivers, seed: number): readonly OnBank[] => hurried(banksPatiently(rivers, seed));
