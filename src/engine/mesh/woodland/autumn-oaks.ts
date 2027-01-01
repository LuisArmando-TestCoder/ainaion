/** @central The bodies of the autumn crown, in colours measured from two pictures of a great oak: broad oaks whose crowns burn from a deep heart to a lit rim, a second tint running through each in patches as leaves turn one bough at a time, moss and ivy on their leaning trunks, and the leaves that already lie beneath them. */
import { add, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { gradientNoise3 } from '../../world/noise.ts';
import type { Dice } from '../../world/sanctuary-plan.ts';
import { BROAD_OAK } from '../../world/woodland/index.ts';
import type { Paint, Parts } from './parts.ts';
import { PAINTS } from './plants.ts';
import { fungiUp, growCrown, livedThrough, mossUp, raiseTrunk } from './trees.ts';

type Blaze = readonly [mostly: Paint, turning: Paint];

export const BLAZES = {
  crimson: [[[0.25, 0.02, 0.012], [0.13, 0.009, 0.01]], [[0.33, 0.034, 0.014], [0.18, 0.013, 0.011]], [[0.36, 0.058, 0.016], [0.25, 0.022, 0.012]], [[0.2, 0.015, 0.012], [0.33, 0.045, 0.015]]],
  amber: [[[0.37, 0.115, 0.018], [0.31, 0.055, 0.014]], [[0.36, 0.16, 0.024], [0.37, 0.1, 0.018]], [[0.36, 0.08, 0.016], [0.36, 0.15, 0.022]], [[0.31, 0.17, 0.028], [0.36, 0.11, 0.018]]],
} as const satisfies Readonly<Record<string, readonly Blaze[]>>;

export const OAK_CROWN = { leaves: 7000, patches: 0.62, turns: [-0.04, 0.16], moss: 2400, mossTo: 4.2, ivy: 900, ivyTo: 3, ivyLeaf: 1.7, heart: 0.34, leans: 0.1, bends: 1.1 } as const;

export const LITTER = { leaves: 13, reach: 0.52, long: [0.09, 0.09], caughtUpTo: 0.09 } as const;

const GROUND: Vec3 = [0, 0, 0];
const mixed = (one: Paint, other: Paint, share: number): Paint => [0, 1, 2].map((channel) => one[channel]! + (other[channel]! - one[channel]!) * share) as unknown as Paint;
const turnedAt = ([x, y, z]: Vec3, own: number): number => {
  const { patches, turns: [from, to] } = OAK_CROWN;
  return Math.min(1, Math.max(0, (gradientNoise3(x * patches, y * patches, z * patches, 80 + Math.floor(own * 900)) - from) / (to - from)));
};

const turning = (parts: Parts, [mostly, other]: Blaze, own: number): Parts => ({
  ...parts,
  leaf: (leaf) => {
    const lit = OAK_CROWN.heart + (1 - OAK_CROWN.heart) * (leaf.open ?? 1);
    const [r, g, b] = scale(mixed(mostly, other, turnedAt(leaf.at, own)), lit);
    parts.leaf({ ...leaf, paint: [leaf.paint[0] * r, leaf.paint[1] * g, leaf.paint[2] * b] });
  },
});

const ivied = (parts: Parts): Parts => ({
  ...parts,
  leaf: (leaf) => parts.leaf({ ...leaf, long: leaf.long * OAK_CROWN.ivyLeaf, wide: leaf.wide * OAK_CROWN.ivyLeaf, paint: scale(PAINTS.ivy, leaf.paint[0] / PAINTS.moss[0]), sways: 0.2 }),
});

export const growBroadOak = (blazes: readonly Blaze[]) => (parts: Parts, dice: Dice, variant: number): void => {
  const { tall, crown, girth } = BROAD_OAK;
  const trunk = livedThrough({ foot: GROUND, tall, girth, lean: OAK_CROWN.leans, leanWay: dice() * 6, bends: OAK_CROWN.bends * (dice() - 0.5), own: dice() }, parts.place);
  raiseTrunk(parts, trunk);
  mossUp(parts, trunk, OAK_CROWN.moss, OAK_CROWN.mossTo, -0.6, dice);
  mossUp(ivied(parts), trunk, OAK_CROWN.ivy, OAK_CROWN.ivyTo, 2.2, dice);
  fungiUp(parts, trunk, dice);
  growCrown(turning(parts, blazes[variant]!, trunk.own), trunk, { at: [0, 0], reachTo: () => crown, holds: (x, z) => Math.hypot(x, z) < crown }, OAK_CROWN.leaves, [1, 1, 1], dice);
};

export const strewLitter = (parts: Parts, dice: Dice, variant: number): void => {
  const fallen = [...BLAZES.crimson, ...BLAZES.amber].flat();
  Array.from({ length: LITTER.leaves }).forEach(() => {
    const [turn, far, facing] = [dice() * 2 * Math.PI, LITTER.reach * Math.sqrt(dice()), dice() * 2 * Math.PI];
    const at: Vec3 = [Math.cos(turn) * far, 0.015 + LITTER.caughtUpTo * dice() ** 2, Math.sin(turn) * far];
    const paint = scale(fallen[Math.floor(dice() ** (0.6 + 0.5 * variant) * fallen.length)]!, 0.6 + 0.6 * dice());
    parts.leaf({ at, along: [Math.cos(facing), 0, Math.sin(facing)], normal: normalize(add([0, 1, 0], [0.7 * (dice() - 0.5), 0, 0.7 * (dice() - 0.5)])), long: LITTER.long[0] + LITTER.long[1] * dice(), wide: 0.075, paint, open: 0.75, sways: 0.12 });
  });
};
