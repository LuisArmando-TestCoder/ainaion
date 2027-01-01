/** @central The white flowers that shine in the dark and lead on, tuft by tuft, from the mouth of the rift to its places: down the great way into the great cave, up to the rim, and off to the door of every hotel, where they stand closest together. A trail is a thread of the plan and how far apart its tufts are, so whatever has a way to it can have a trail. The tufts stand along both sides, and where neither side has room, in the middle. Every flower stands on the stone as it really lies, among the grass; each has a soft light round its head, and over each tuft hangs one more, which is what is seen from afar. */
import { apart, type Spot, type Thread } from '../nets/thread.ts';
import { diceOf } from '../sanctuary-plan.ts';
import type { Wildflower } from '../wildflowers.ts';
import { SPARK_KINDS } from './far-sparks.ts';
import { edgesOf, footOn, type Stone, type WayLamp } from './lit-ways.ts';
import type { RootPlan } from './root-plan.ts';

export const LIGHT_FLOWER: Wildflower = { name: 'way lily', form: 'open', leaf: 'strap', texture: 'silken', petals: 6, layers: 2, long: 0.08, wide: 0.046, widestAt: 0.6, cup: 0.55, heartShare: 0.2, stem: [0.46, 0.66], petal: '#dfeaff', tip: '#ffffff', heart: '#fff2c8' };

export const LIGHT_FLOWERS = {
  every: { path: 2.4, way: 5 },
  rows: [{ beside: 0.5, apart: 1.8 }, { beside: 0, apart: 8 }],
  tuft: { flowers: [4, 7], wide: 0.65 },
  colour: [0.72, 0.88, 1],
  halo: { wide: 0.42, gain: 0.2 },
  afar: { up: 1, size: 0.19, from: [22, 60] },
  rooted: 0.1,
  byDay: 0.4,
  glow: 0.8,
  seen: { bloom: 12, simple: 44 },
  seed: 6101,
} as const;

export interface LightFlower {
  readonly at: Spot;
  readonly seed: number;
}

export interface LightTuft {
  readonly at: Spot;
  readonly flowers: readonly LightFlower[];
}

const F = LIGHT_FLOWERS;

const trailsOf = ({ way, descent, climb, toHotels }: RootPlan): readonly (readonly [Thread, number])[] => [
  ...toHotels.map((path) => [path, F.every.path] as const),
  ...[way, descent, climb].map((great) => [great, F.every.way] as const),
];

const isRooted = (stone: Stone, [x, y, z]: Spot): boolean => stone(x, y - F.rooted, z) > 0 && stone(x, y + F.rooted, z) < 0;

function flowersRound([x, y, z]: Spot, stone: Stone, dice: () => number): readonly LightFlower[] {
  const [fewest, most] = F.tuft.flowers;
  return Array.from({ length: fewest + Math.floor(dice() * (most + 1 - fewest)) }, () => {
    const [turn, out] = [dice() * 2 * Math.PI, Math.sqrt(dice()) * F.tuft.wide];
    return { seed: Math.floor(dice() * 2 ** 32), at: footOn(stone, [x + Math.cos(turn) * out, y, z + Math.sin(turn) * out]) };
  }).flatMap(({ at, seed }) => (at && isRooted(stone, at) ? [{ at, seed }] : []));
}

export function lightTufts(plan: RootPlan, stone: Stone): readonly LightTuft[] {
  const dice = diceOf(F.seed, 1);
  const trails = trailsOf(plan);
  const plantedOn = (stood: readonly Spot[], { beside, apart: least }: (typeof F.rows)[number]): readonly Spot[] =>
    trails
      .flatMap(([thread, every]) => edgesOf(thread, { every, starts: every, beside }))
      .map((edge) => footOn(stone, edge))
      .filter((foot) => foot !== undefined)
      .reduce((all, foot) => (all.some((other) => apart(other, foot) < least) ? all : [...all, foot]), stood);
  return F.rows
    .reduce(plantedOn, [])
    .map((at) => ({ at, flowers: flowersRound(at, stone, dice) }))
    .filter(({ flowers }) => flowers.length > 0);
}

export const lightsOver = (tufts: readonly LightTuft[]): readonly WayLamp[] => tufts.map(({ at: [x, y, z] }) => ({ at: [x, y + F.afar.up, z], halo: F.afar.size, kind: SPARK_KINDS.bloom }));
