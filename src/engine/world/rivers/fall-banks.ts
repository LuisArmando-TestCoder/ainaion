/** @central What stands beside the water. Along a quiet river reeds gather in drifts at the very edge, and stones lie where the current left them. The spray of a fall feeds more: rocks tumbled around its pool and ferns between them. Places are thrown around the foot of the fall and only those on its banks are kept, so the bed stays open for the water whatever way the river takes. A higher fall wets more ground and has moved larger rocks. */
import { add, anyPerpendicular, cross, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { hurried, mappedPatiently, type Patient } from '../../math/patience.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3 } from '../noise.ts';
import { diceOf } from '../sanctuary-plan.ts';
import { directionIn } from './country.ts';
import { alongAt, RIVERS } from './river-net.ts';
import type { RiverFalling } from './falling.ts';
import type { RiverLand } from './river-land.ts';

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

export const RIVER_BANKS = {
  salt: 660,
  drifts: { points: 9, from: -0.12, full: 0.22 },
  quiet: { white: 0.25, carved: 0.7 },
  along: {
    reed: { perPoint: 7, toBank: [-0.55, 0.45], sizes: [0.8, 1.7], drifting: true },
    wetStone: { perPoint: 0.8, toBank: [-0.7, 1.6], sizes: [0.16, 0.5], drifting: false },
  },
} as const;

export type BankKind = keyof typeof FALL_BANKS.dressed | keyof typeof RIVER_BANKS.along;

export interface OnBank {
  readonly kind: BankKind;
  readonly up: Vec3;
  readonly size: number;
  readonly own: number;
}

const B = FALL_BANKS;
const KINDS = Object.keys(B.dressed) as readonly (keyof typeof B.dressed)[];
const R = RIVER_BANKS;
const ALONG = Object.keys(R.along) as readonly (keyof typeof R.along)[];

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

type FallingRivers = Pick<RiverLand, 'fallsOf' | 'riverAt' | 'netOf' | 'country'>;

function* alongRiver({ country, netOf, riverAt }: FallingRivers, river: number, seed: number): Patient<readonly OnBank[]> {
  const line = netOf(seed).lines[river]!;
  const dice = diceOf(seed + R.salt, river);
  const beside = yield* mappedPatiently(line, ({ at: [x, z], half, white, carved, leaves }, index): readonly OnBank[] => {
    if (white > R.quiet.white || carved > R.quiet.carved || leaves > 0) return [];
    const [ax, az] = alongAt(line.slice(Math.max(0, index - 1), index + 2).map(({ at }) => at), 1);
    return ALONG.flatMap((kind, turn) => {
      const { perPoint, toBank: [least, most], sizes: [small, large], drifting } = R.along[kind];
      const drift = drifting ? smoothstep(R.drifts.from, R.drifts.full, gradientNoise3(index / R.drifts.points, river + 0.5, turn + 0.5, seed + R.salt)) : 1;
      return Array.from({ length: Math.floor(perPoint * drift + dice()) }).flatMap((): readonly OnBank[] => {
        const [side, out, runs, grows, own] = [dice() < 0.5 ? -1 : 1, dice(), dice() - 0.5, dice(), dice()] as const;
        const aside = side * (half + least + (most - least) * out);
        const up = directionIn(country, [x - az * aside + ax * runs * RIVERS.pointMetres, z + ax * aside + az * runs * RIVERS.pointMetres]);
        const metres = riverAt(up, seed)?.toBank;
        return metres === undefined || metres < least || metres > most ? [] : [{ kind, up, own, size: small + (large - small) * grows }];
      });
    });
  }, B.stride);
  return beside.flat();
}

export function* banksPatiently(rivers: FallingRivers, seed: number): Patient<readonly OnBank[]> {
  const banks: (readonly OnBank[])[] = [];
  for (const [index, fall] of rivers.fallsOf(seed).entries()) banks.push(yield* besideFall(fall, index, (up) => rivers.riverAt(up, seed)?.toBank, seed));
  for (const river of rivers.netOf(seed).lines.keys()) banks.push(yield* alongRiver(rivers, river, seed));
  return banks.flat();
}

export const banksOf = (rivers: FallingRivers, seed: number): readonly OnBank[] => hurried(banksPatiently(rivers, seed));
