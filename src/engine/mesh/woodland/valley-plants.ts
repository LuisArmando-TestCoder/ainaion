/** @central The bodies of the valley's trees and shrubs, light enough to be drawn by the thousand: pines in whorls, autumn crowns that are either round or laid in flat tiers, and shrubs. Each body has a close and a far weight of leaves. */
import { add, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { grownFrom, limbLine, type RingedLine } from '../../mappings/geometry/index.ts';
import { roundedLine } from '../curve.ts';
import { gradientNoise3 } from '../../world/noise.ts';
import type { Dice } from '../../world/sanctuary-plan.ts';
import type { Paint, Parts } from './parts.ts';
import { PINE_REACH } from '../../world/woodland/index.ts';
import { growShrub } from './bushes.ts';
import { GROW } from './plants.ts';
import { BARK } from './trees.ts';

export const TINTS: Readonly<Record<'autumn' | 'conifer' | 'red' | 'green' | 'pink', readonly Paint[]>> = { autumn: [[0.3, 0.19, 0.035], [0.46, 0.21, 0.035], [0.48, 0.13, 0.025], [0.4, 0.075, 0.025], [0.34, 0.05, 0.018]], conifer: [[0.028, 0.06, 0.026], [0.042, 0.074, 0.026], [0.072, 0.094, 0.027]], red: [[0.52, 0.066, 0.02], [0.46, 0.1, 0.024]], green: [[0.11, 0.132, 0.025], [0.155, 0.153, 0.023]], pink: [[0.62, 0.16, 0.25], [0.55, 0.22, 0.24]] };

export const PINE_TWIGS = { each: 26, long: 0.44, wide: 0.17, tilts: 0.5 } as const;

export const picked = <T>(from: readonly T[], share: number): T => from[Math.max(0, Math.min(from.length - 1, Math.floor(share * from.length)))]!;
export const toned = ([r, g, b]: Paint, by: number): Paint => [r * by, g * by, b * by];

const BOUGH = { leaves: [0.45, 0.9], under: 0.72, sags: 0.1, girth: 0.55, tip: 0.012 } as const;

const stemThrough = (points: readonly Vec3[], girths: readonly number[], own: number): RingedLine => limbLine(roundedLine({ points, girths }, 4), own);

function boughTo(parts: Parts, trunk: RingedLine, heart: Vec3, own: number): void {
  const [low, high] = BOUGH.leaves;
  const foot = trunk.ringAt(0).at[1];
  const { at: from, girth } = trunk.ringAt(Math.min(high, Math.max(low, ((heart[1] - foot) * BOUGH.under) / trunk.metres)));
  const way = sub(heart, from);
  const middle = add(add(from, scale(way, 0.5)), [0, -BOUGH.sags * length(way), 0]);
  parts.limb(stemThrough([from, middle, heart], [girth * BOUGH.girth, girth * BOUGH.girth * 0.6, BOUGH.tip], own), 'bough', BARK, { closest: 6, isOnlyNear: true, grownFrom: grownFrom([{ line: trunk, form: parts.formOf('standing') }]) });
}

const lobesOf = (wide: number, tall: number): readonly Vec3[] => Array.from({ length: 6 }, (_, lobe): Vec3 => [Math.cos(lobe * 2.4) * wide * 0.52, (lobe / 5 - 0.35) * tall * 0.8, Math.sin(lobe * 2.4) * wide * 0.52]);

function roundCrown(parts: Parts, at: Vec3, wide: number, tall: number, count: number, long: number, paint: Paint, dice: Dice): readonly Vec3[] {
  const lobes = lobesOf(wide, tall);
  for (let index = 0; index < count; index++) {
    const lobe = lobes[index % lobes.length]!;
    const [turn, lift] = [dice() * 6.283, dice() * 1.8 - 0.8];
    const flat = Math.sqrt(Math.max(0, 1 - lift * lift));
    const out: Vec3 = [Math.cos(turn) * flat, lift, Math.sin(turn) * flat];
    const spot = add(at, add(lobe, [out[0] * wide * 0.5, out[1] * tall * 0.36, out[2] * wide * 0.5]));
    parts.leaf({ at: spot, along: normalize([out[0] + dice() - 0.5, dice() - 0.7, out[2] + dice() - 0.5]), normal: normalize([out[0] + dice() - 0.5, out[1] + 0.5, out[2] + dice() - 0.5]), long: long * (0.7 + 0.6 * dice()), wide: long * 0.62, paint: toned(paint, 0.7 + 0.6 * dice()), open: 0.35 + 0.6 * Math.max(0, 0.45 + 0.55 * lift) * (0.6 + 0.4 * dice()), sways: 0.5 });
  }
  return lobes.map((lobe) => add(at, lobe));
}

interface Shrub {
  readonly tint: 'red' | 'green' | 'pink';
  readonly heart: number;
  readonly wide: number;
  readonly tall: number;
  readonly leaves: number;
  readonly long: number;
}

const shrub = ({ tint, heart, wide, tall, leaves, long }: Shrub) => (parts: Parts, at: Vec3, size: number, isClose: boolean, dice: Dice): void => {
  const heartOf = add(at, [0, size * heart, 0]);
  const [broad, high] = [size * wide, size * tall];
  const paint = picked(TINTS[tint], dice());
  if (!isClose) {
    roundCrown(parts, heartOf, broad, high, leaves / 10, long * 3.45, paint, dice);
    return;
  }
  growShrub(parts, { foot: at, hearts: lobesOf(broad, high).map((lobe) => add(heartOf, lobe)), lobe: [broad * 0.5, high * 0.36, broad * 0.5], size, leaves, long, paint, bark: BARK }, dice);
};

function tieredCrown(parts: Parts, at: Vec3, wide: number, tall: number, count: number, long: number, paint: Paint, dice: Dice): readonly Vec3[] {
  const tiers = Array.from({ length: 9 }, (_, tier) => {
    const [share, turn] = [tier / 8, tier * 2.4 + dice()];
    const out = wide * 0.45 * (1 - share * 0.8);
    return { middle: add(at, [Math.cos(turn) * out, tall * (0.34 + 0.64 * share), Math.sin(turn) * out]), wide: wide * (0.62 - 0.36 * share) };
  });
  for (let index = 0; index < count; index++) {
    const { middle, wide: reach } = tiers[index % tiers.length]!;
    const [turn, far] = [dice() * 6.283, Math.sqrt(dice())];
    const spot = add(middle, [Math.cos(turn) * far * reach, reach * 0.3 * (1 - far * far) * dice() - 0.12 * reach * far, Math.sin(turn) * far * reach]);
    parts.leaf({ at: spot, along: normalize([Math.cos(turn), dice() * 0.5 - 0.5, Math.sin(turn)]), normal: normalize([dice() - 0.5, 1.2, dice() - 0.5]), long: long * (0.7 + 0.6 * dice()), wide: long * 0.62, paint: toned(paint, 0.7 + 0.6 * dice()), open: 0.45 + 0.5 * dice() * far, sways: 0.5 });
  }
  return tiers.map(({ middle }) => middle);
}

export function farPine(parts: Parts, at: Vec3, size: number, dice: Dice): void {
  const [tall, paint, tiers] = [size * 13, picked(TINTS.conifer, dice()), 14];
  for (let index = 0; index < tiers * 3; index++) {
    const share = 0.1 + 0.88 * (Math.floor(index / 3) / tiers);
    const [turn, reach] = [index * 2.399963, PINE_REACH * size * (1 - share) ** 0.9 * (0.8 + 0.3 * dice())];
    parts.leaf({ at: add(at, [0, share * tall, 0]), along: normalize([Math.cos(turn), -0.45, Math.sin(turn)]), normal: normalize([Math.cos(turn) * 0.4, 1, Math.sin(turn) * 0.4]), long: reach * 1.1, wide: reach * 0.95, paint: toned(paint, 0.7 + 0.5 * dice()), open: 0.6, shape: 'sprig', sways: 0.1 });
  }
}

export function farCrown(parts: Parts, at: Vec3, size: number, dice: Dice): void {
  const paint = picked(TINTS.autumn, dice());
  for (let index = 0; index < 34; index++) {
    const [turn, lift] = [index * 2.399963, 1 - (index / 34) * 1.7];
    const flat = Math.sqrt(1 - lift * lift);
    const out: Vec3 = [Math.cos(turn) * flat, lift, Math.sin(turn) * flat];
    parts.leaf({ at: add(at, [out[0] * size * 1.1, size * (5.8 + 2.6 * lift), out[2] * size * 1.1]), along: normalize([out[0], -0.4, out[2]]), normal: normalize(add(out, [0, 0.5, 0])), long: size * 1.9, wide: size * 1.5, paint: toned(paint, 0.65 + 0.6 * dice()), open: 0.5 + 0.4 * dice(), sways: 0.1 });
  }
}

export const GROWN: Readonly<Record<string, (parts: Parts, at: Vec3, size: number, isClose: boolean, dice: Dice) => void>> = {
  conifer: (parts, at, size, isClose, dice) => {
    const [tall, paint] = [size * 13, picked(TINTS.conifer, dice())];
    parts.limb(stemThrough([at, add(at, [0, tall * 0.5, 0]), add(at, [0, tall, 0])], [0.25, 0.13, 0.012].map((girth) => girth * size), dice()), 'standing', BARK, { closest: 4 });
    const whorls = isClose ? 17 : 14;
    for (let index = 0; index < whorls * 9; index++) {
      const share = 0.07 + 0.92 * ((Math.floor(index / 9) + 0.6 * dice()) / whorls);
      const turn = index * 2.399963;
      const reach = PINE_REACH * size * (1 - share) ** 0.9 * (0.72 + 0.28 * dice());
      const [out, side]: readonly [Vec3, Vec3] = [[Math.cos(turn), 0, Math.sin(turn)], [-Math.sin(turn), 0, Math.cos(turn)]];
      const from = add(at, [0, share * tall, 0]);
      const bough = (along: number): Vec3 => add(from, [out[0] * reach * along, reach * (0.14 * along - 0.55 * along * along), out[2] * reach * along]);
      const tone = 0.7 + 0.6 * dice();
      if (isClose) parts.limb(stemThrough([bough(0), bough(0.5), bough(0.96)], [0.034, 0.022, 0.006].map((girth) => girth * size * (1.15 - share)), 0), 'twig', BARK, { isOnlyNear: true });
      if (!isClose) [-1, 0, 1].forEach((hand) => {
        const from = Math.abs(hand) * 0.22;
        const lean = add(add(bough(from + 0.5), scale(bough(from), -1)), scale(side, hand * reach * 0.34));
        parts.leaf({ at: bough(from), along: normalize(lean), normal: normalize(add([0, 1, 0], scale(side, dice() - 0.5))), long: reach * (hand ? 0.62 : 0.95), wide: reach * 0.36, paint: toned(paint, tone * (0.8 + 0.4 * dice())), open: hand ? 0.75 : 0.5, shape: 'sprig', sways: 0.3 });
      });
      else for (let twig = 0; twig < PINE_TWIGS.each; twig++) {
        const along = 0.12 + 0.88 * (twig / PINE_TWIGS.each);
        const hand = twig % 2 ? 1 : -1;
        parts.leaf({ at: bough(along), along: normalize(add(scale(side, hand * 0.6), add(scale(out, 1.3), [0, -0.45 - 0.4 * along, 0]))), normal: normalize(add([0, 1, 0], scale(out, PINE_TWIGS.tilts * dice()))), long: reach * PINE_TWIGS.long * (1.15 - 0.75 * along), wide: PINE_TWIGS.wide, paint: toned(paint, tone * (0.85 + 0.3 * dice())), open: 0.25 + 0.7 * along * along, shape: 'sprig', sways: 0.3 });
      }
    }
  },
  autumn: (parts, at, size, isClose, dice) => {
    const tall = size * 8.5;
    const isTiered = dice() < 0.55;
    const trunk = stemThrough([at, add(at, [0.2, tall * 0.35, 0]), add(at, [0, tall * 0.75, 0.2])], [0.28, 0.17, 0.04].map((girth) => girth * size), dice());
    parts.limb(trunk, 'standing', BARK);
    const patch = 0.5 + 0.9 * gradientNoise3(at[0] / 26, 0.5, at[2] / 26, 44) + 0.35 * (dice() - 0.5);
    const paint = picked(TINTS.autumn, Math.max(0, Math.min(0.99, patch)));
    const hearts = isTiered ? tieredCrown(parts, at, size * 2.4, tall, isClose ? 1900 : 190, isClose ? 0.23 : 0.8, paint, dice) : roundCrown(parts, add(at, [0, tall * 0.66, 0]), size * 2.45, size * 5, isClose ? 1900 : 190, isClose ? 0.23 : 0.8, paint, dice);
    if (isClose) hearts.forEach((heart, index) => boughTo(parts, trunk, heart, index / hearts.length));
  },
  red: shrub({ tint: 'red', heart: 0.75, wide: 1.1, tall: 1.4, leaves: 900, long: 0.12 }),
  green: shrub({ tint: 'green', heart: 0.7, wide: 1.1, tall: 1.4, leaves: 900, long: 0.12 }),
  pink: shrub({ tint: 'pink', heart: 0.5, wide: 0.8, tall: 1, leaves: 600, long: 0.1 }),
  ivy: (parts, at, size, _, dice) => GROW.cover(parts, add(at, [0, 0.5 * size, 0]), 0.9, dice() * 6, dice),
};
