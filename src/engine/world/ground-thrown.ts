/** @central What each ground gives up when something blows, strikes or pushes at it. One line for every name in world/grounds.ts, so a new ground does not compile until it has answered; water answers in its own home and has no line here. A line holds only what the matter is: how large its `pieces` and its `grains` are in metres, what a cubic metre `weighs` in kilograms, how firmly it `holds` together when dry, how much damp turns its grains to clods (`clumps`), how much of it is fine enough to hang in the air (`dusty`), how much lies `loose` on top, what it `sheds`, and how much of its cover is living `sward`, which a thrust tears off as blades instead of soil. How far, how high and how long it flies is nowhere written down: `yieldOf` bends the line by the place, and physics/thrown.ts works out the flight from size and weight. `MATTER_TINTS` says whose colour it has. */
import type { Place } from '../mappings/places/index.ts';
import { mix, scale, type Vec3 } from '../math/vec3.ts';
import { groundColour, powdered } from './ground-colours.ts';
import type { GroundKind } from './ground-kind.ts';
import type { GroundName } from './grounds.ts';
import type { Paint } from './meadow-paint.ts';
import { WILD_TURF } from './wild-turf.ts';

export type Shed = 'blade' | 'leaf' | 'petal';

export interface Thrown {
  readonly of: GroundKind | 'salt';
  readonly pieces: readonly [least: number, most: number];
  readonly grains: number;
  readonly weighs: number;
  readonly holds: number;
  readonly clumps: number;
  readonly dusty: number;
  readonly loose: number;
  readonly sheds: readonly Shed[];
  readonly sward: number;
  readonly blades?: keyof typeof WILD_TURF;
}

const EARTH = { of: 'grass', pieces: [0.008, 0.035], grains: 0.0012, weighs: 1500, holds: 0.3, clumps: 0.9, dusty: 0.55, loose: 0.6, sheds: [], sward: 0 } as const satisfies Thrown;
const SAND = { of: 'sand', pieces: [0.003, 0.008], grains: 0.0004, weighs: 2000, holds: 0, clumps: 0.8, dusty: 0.5, loose: 1, sheds: [], sward: 0 } as const satisfies Thrown;
const SNOW = { of: 'snow', pieces: [0.008, 0.03], grains: 0.0009, weighs: 220, holds: 0.05, clumps: 0.7, dusty: 0.9, loose: 1, sheds: [], sward: 0 } as const satisfies Thrown;
const ROCK = { of: 'rock', pieces: [0.004, 0.014], grains: 0.0008, weighs: 2600, holds: 0.85, clumps: 0.3, dusty: 0.3, loose: 0.14, sheds: [], sward: 0 } as const satisfies Thrown;

export const GROUND_THROWN = {
  grass: { ...EARTH, holds: 0.6, dusty: 0.2, loose: 0.3, sheds: ['blade', 'blade', 'petal', 'leaf'], sward: 1 },
  sand: SAND,
  rock: ROCK,
  gravel: { ...ROCK, of: 'gravel', pieces: [0.01, 0.045], grains: 0.003, holds: 0.05, dusty: 0.15, loose: 0.9 },
  snow: SNOW,
  wood: { of: 'wood', pieces: [0.003, 0.009], grains: 0.001, weighs: 500, holds: 0.9, clumps: 0.2, dusty: 0.25, loose: 0.1, sheds: ['leaf'], sward: 0 },
  'grass on sand': { ...SAND, holds: 0.3, dusty: 0.35, loose: 0.6, sheds: ['blade', 'blade'], sward: 0.8, blades: 'sand' },
  'grass on snow': { ...SNOW, holds: 0.2, loose: 0.8, sheds: ['blade'], sward: 0.8, blades: 'snow' },
  'grass on rock': { ...EARTH, pieces: [0.005, 0.016], holds: 0.55, loose: 0.3, sheds: ['blade', 'blade'], sward: 0.8, blades: 'rock' },
  'earth, path': { ...EARTH, holds: 0.45, dusty: 0.8, loose: 0.5 },
  'earth, turf': { ...EARTH, holds: 0.6, dusty: 0.2, loose: 0.3, sheds: ['blade'], sward: 0.7 },
  'earth, bed': { ...EARTH, holds: 0.05, loose: 1, sheds: ['petal', 'leaf'] },
  'earth, torn': { ...EARTH, holds: 0.1, loose: 1 },
  'earth, dug': { ...EARTH, holds: 0.15, loose: 0.9 },
  'salt crust': { of: 'salt', pieces: [0.004, 0.015], grains: 0.0005, weighs: 1300, holds: 0.55, clumps: 0.9, dusty: 0.8, loose: 0.4, sheds: [], sward: 0 },
  cliff: { ...ROCK, loose: 0.1 },
  'striped range': { ...ROCK, holds: 0.6, dusty: 0.6, loose: 0.3 },
  'cave floor': { ...EARTH, pieces: [0.005, 0.02], holds: 0.4, dusty: 0.3, loose: 0.45 },
  'sod on stone': { ...EARTH, pieces: [0.004, 0.012], holds: 0.65, dusty: 0.1, loose: 0.2, sheds: ['blade'], sward: 0.6 },
} as const satisfies Readonly<Record<GroundName, Thrown>>;

export const PLACE_BENDS = { soaks: 0.75, freezes: 0.5, wears: 0.25, sheds: 0.5, darkens: 0.65, clods: 1.2, feeds: 0.2 } as const;

export const MATTER_TINTS = {
  salt: [0.85, 0.86, 0.87],
  blade: { dark: [0.14, 0.2, 0.045], light: [0.34, 0.35, 0.09] },
  leaf: { dark: [0.3, 0.16, 0.05], light: [0.55, 0.36, 0.1] },
  petal: { dark: [0.8, 0.5, 0.62], light: [0.95, 0.9, 0.82] },
  powders: { pieces: 0.1, grains: 0.75, dust: 1 },
} as const;

export interface Yield {
  readonly holds: number;
  readonly pieces: number;
  readonly clods: number;
  readonly grains: number;
  readonly dust: number;
  readonly sheds: number;
  readonly dry: number;
  readonly dark: number;
}

const within = (value: number): number => Math.min(1, Math.max(0, value));

export function yieldOf({ holds, clumps, dusty, loose, sheds }: Thrown, { damp, cold, aged, rich }: Place): Yield {
  const wet = within(damp);
  const parched = within(-damp);
  const soaked = wet * clumps;
  const frozen = within(cold) * wet;
  const bound = within(holds + PLACE_BENDS.soaks * (1 - holds) * soaked * 0.5 + PLACE_BENDS.freezes * frozen - PLACE_BENDS.wears * within(aged) * holds);
  return {
    holds: bound,
    pieces: within(loose * (0.35 + soaked + 0.5 * holds)),
    clods: 1 + PLACE_BENDS.clods * soaked,
    grains: within(loose * (1 - PLACE_BENDS.soaks * soaked)),
    dust: within(dusty * loose * (1 + 0.5 * parched) * (1 - soaked) * (1 - frozen)),
    sheds: sheds.length === 0 ? 0 : within(PLACE_BENDS.sheds * (1 + PLACE_BENDS.feeds * rich)),
    dry: 1 - soaked,
    dark: 1 - PLACE_BENDS.darkens * soaked,
  };
}

export function matterColour(of: Thrown['of'], earth: Paint | undefined, powders: number): Vec3 {
  const own = of === 'salt' ? MATTER_TINTS.salt : groundColour(of, earth);
  return mix(own, powdered(own), powders);
}

export function shedColour(shed: Shed, blades: Thrown['blades'], share: number): Vec3 {
  if (shed === 'blade' && blades) return mix(WILD_TURF[blades].shade, WILD_TURF[blades].sunny, share);
  return mix(MATTER_TINTS[shed].dark, MATTER_TINTS[shed].light, share);
}

export const darkened = (colour: Vec3, dark: number): Vec3 => scale(colour, dark);
