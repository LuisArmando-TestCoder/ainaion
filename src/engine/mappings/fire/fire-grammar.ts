/** @central What fire is made of, as one list of layers, and how large each kind of fire is. A flame stands on a line, be it a log, a wick or an arm: it leaves the line, leans with the air that passes, tears into tongues and ends in sparks. Each layer says how large it is against the flame and under how many pixels it has faded, so a fire ends far off as one soft light of the same strength. FIRE_COLOURS is the one ladder of colours from the glowing core to the red tip. */
import type { Vec3 } from '../../math/vec3.ts';
import { type Burner, FIRE_LAWS, flameHeight, glowOf, heatForHeight } from './fire-laws.ts';

export const FIRE_COLOURS = {
  core: glowOf(FIRE_LAWS.glows.crease),
  body: glowOf(FIRE_LAWS.glows.tongue),
  tip: glowOf(FIRE_LAWS.glows.tip),
  root: [0.05, 0.14, 1],
  edge: [0.13, 0.07, 0.8],
  pale: [0.45, 0.62, 1],
} as const satisfies Readonly<Record<string, Vec3>>;

export const FIRE_LAYERS = {
  swirl: { cells: 1.9, strength: 0.34, curls: 0.4, smooth: 2.8 },
  folds: { cells: 3.4, smooth: 2.6, follows: 0.5 },
} as const;

export const FLAME = {
  cellsInPuff: 1.7,
  footBelow: 0.02,
  wildFrom: [0.08, 0.3],
  foot: 1,
  swells: 1,
  joins: 0.35,
  climbs: 2.2,
  thins: 0.25,
  ends: { by: 1.8, over: [0.68, 1] },
  stride: 0.35,
  steps: [8, 24],
  stepsInTank: 1.6,
  trusts: 0.45,
  strays: 0.6,
  straysAside: 0.4,
  joinsWithin: 0.45,
  coldBelow: -0.6,
  meets: { wide: 2.7, sways: 0.3, bends: 0.25 },
  sameSurface: 0.05,
  veils: { within: 3.2, thins: 1.3 },
  wraps: { within: 3, thins: 0.12, from: [0, 0.5] },
  leansMost: 1.7,
} as const;

export const VEIL_LIGHT = {
  inside: [-0.1, 0.35],
  fold: 0.07,
  skinAt: 0.08,
  skin: 0.1,
  foot: [0.01, 0.16],
  warmFrom: [0, 0.1],
  warmInside: [0.02, 0.4],
  fades: [0.6, 1],
  reddens: [0.35, 0.95],
  warmHidesBlue: 0.94,
  crease: { foot: 0.35, warm: 0.5 },
  gains: { fold: 0.5, skin: 0.1, tongue: 0.3, warmFold: 1.3 },
  calm: 5,
  wild: 2,
  hides: 0.6,
} as const;

export const SPARKS = { each: 7, seconds: 3, climbs: 2.6, strays: 0.5, wide: 0.0035, gain: 30, fromTall: 0.28 } as const;

export interface FireKind extends Burner {
  readonly wide: number;
  readonly tall: number;
  readonly power: number;
}

const kindOf = (burner: Omit<FireKind, 'tall'>): FireKind => ({ ...burner, tall: flameHeight(burner) });

export const FIRE_KINDS = {
  candle: kindOf({ wide: 0.0085, across: 0.02, kilowatts: 0.055, power: 0.02 }),
  lamp: kindOf({ wide: 0.014, across: 0.03, kilowatts: 0.12, power: 0.05 }),
  hearth: kindOf({ wide: 0.085, across: 0.55, kilowatts: 60, power: 1 }),
  campFire: kindOf({ wide: 0.12, across: 0.7, kilowatts: 165, power: 1.2 }),
  wreck: kindOf({ wide: 0.5, across: 2.5, kilowatts: 3200, power: 3 }),
} as const satisfies Readonly<Record<string, FireKind>>;

export type FireKindName = keyof typeof FIRE_KINDS;

export interface Flame extends Burner {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly wide: number;
  readonly tall: number;
  readonly power: number;
  readonly lean: Vec3;
  readonly curl: Vec3;
  readonly heat: number;
  readonly own: number;
  readonly stands: Vec3;
  readonly grown: number;
  readonly isWorn: boolean;
}

export interface Kindled {
  readonly burns: FireKindName;
  readonly from: Vec3;
  readonly to: Vec3;
  readonly share: number;
}

export const FLAME_FLOATS = 16;

const ownOf = ([x, y, z]: Vec3): number => {
  const mixed = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return mixed - Math.floor(mixed);
};

export const STILL: Vec3 = [0, 0, 0];

const heatOfShare = ({ tall, across, kilowatts }: FireKind, share: number): number => (share === 1 ? kilowatts : heatForHeight(tall * share, across));

export const flameOn = (kind: FireKindName, from: Vec3, to: Vec3 = from, share = 1): Flame => {
  const { wide, tall, across, power } = FIRE_KINDS[kind];
  return { from, to, wide, tall: tall * share, across, kilowatts: heatOfShare(FIRE_KINDS[kind], share), power, lean: STILL, curl: STILL, heat: 1, own: ownOf(from), stands: from, grown: tall, isWorn: false };
};

export const kindledAt = ({ burns, from, to, share }: Kindled, placeOf: (spot: Vec3) => Vec3): Flame => flameOn(burns, placeOf(from), placeOf(to), share);

export function packFlame({ from, to, wide, tall, lean, curl, heat, own }: Flame, out: Float32Array, row: number): void {
  out.set([...from, wide, ...to, tall, ...lean, heat, own, ...curl], row * FLAME_FLOATS);
}
