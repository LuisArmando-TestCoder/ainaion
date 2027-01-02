/** @central What fire is made of, as one list of layers, and how large each kind of fire is. A flame stands on a line, be it a log, a wick or an arm: it leaves the line, leans with the air that passes, tears into tongues and ends in sparks. Each layer says how large it is against the flame and under how many pixels it has faded, so a fire ends far off as one soft light of the same strength. FIRE_COLOURS is the one ladder of colours from the glowing core to the red tip. */
import type { Vec3 } from '../../math/vec3.ts';

export const FIRE_COLOURS = {
  core: [1, 0.55, 0.2],
  body: [1, 0.14, 0.01],
  tip: [0.8, 0.06, 0.015],
  root: [0.05, 0.14, 1],
  edge: [0.13, 0.07, 0.8],
  pale: [0.45, 0.62, 1],
} as const satisfies Readonly<Record<string, Vec3>>;

export const FIRE_LAYERS = {
  swirl: { cells: 1.9, strength: 0.34, curls: 0.4, rises: 0.7, smooth: 2.8 },
  folds: { cells: 3.4, rises: 1, smooth: 2.6, follows: 0.5 },
} as const;

export const FLAME = {
  stretched: 0.3,
  wildFrom: [0.08, 0.3],
  foot: 1,
  swells: 1,
  joins: 0.35,
  climbs: 2.2,
  thins: 0.25,
  ends: { by: 1.8, over: [0.68, 1] },
  stride: 0.35,
  steps: [8, 24],
  strays: 0.6,
  straysAside: 0.4,
  joinsWithin: 0.45,
  coldBelow: -0.6,
  meets: { wide: 2.7, sways: 0.3, bends: 0.25 },
  sameSurface: 0.05,
  veils: { within: 2.6, thins: 0.75 },
  wraps: { within: 3, thins: 0.12, from: [0, 0.5] },
  leansMost: 1.7,
} as const;

export const VEIL_LIGHT = {
  inside: [-0.1, 0.35],
  fold: 0.07,
  skinAt: 0.08,
  skin: 0.1,
  foot: [0.05, 0.4],
  warmFrom: [0.06, 0.3],
  warmInside: [0.02, 0.4],
  fades: [0.6, 1],
  reddens: [0.35, 0.95],
  warmHidesBlue: 0.94,
  crease: { foot: 0.6, warm: 0.3 },
  gains: { fold: 0.5, skin: 0.13, tongue: 0.42, warmFold: 1.15 },
  calm: 5,
  wild: 2,
  hides: 0.6,
} as const;

export const SPARKS = { each: 7, seconds: 3, climbs: 2.6, strays: 0.5, wide: 0.0035, gain: 30, fromTall: 0.28 } as const;

export const FIRE_KINDS = {
  candle: { wide: 0.0085, tall: 0.05, across: 0.02, power: 0.02 },
  lamp: { wide: 0.014, tall: 0.07, across: 0.03, power: 0.05 },
  hearth: { wide: 0.085, tall: 0.64, across: 0.55, power: 1 },
  campFire: { wide: 0.12, tall: 1.1, across: 0.7, power: 1.2 },
  wreck: { wide: 0.5, tall: 3.4, across: 2.5, power: 3 },
} as const satisfies Readonly<Record<string, FireKind>>;

export interface FireKind {
  readonly wide: number;
  readonly tall: number;
  readonly across: number;
  readonly power: number;
}

export type FireKindName = keyof typeof FIRE_KINDS;

export interface Flame {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly wide: number;
  readonly tall: number;
  readonly across: number;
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

export const flameOn = (kind: FireKindName, from: Vec3, to: Vec3 = from, share = 1): Flame => {
  const { wide, tall, across, power } = FIRE_KINDS[kind];
  return { from, to, wide, tall: tall * share, across, power, lean: STILL, curl: STILL, heat: 1, own: ownOf(from), stands: from, grown: tall, isWorn: false };
};

export const kindledAt = ({ burns, from, to, share }: Kindled, placeOf: (spot: Vec3) => Vec3): Flame => flameOn(burns, placeOf(from), placeOf(to), share);

export function packFlame({ from, to, wide, tall, lean, curl, heat, own }: Flame, out: Float32Array, row: number): void {
  out.set([...from, wide, ...to, tall, ...lean, heat, own, ...curl], row * FLAME_FLOATS);
}
