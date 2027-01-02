/** @central What fire is made of, as one list of layers, and how large each kind of fire is. A flame stands on a line, be it a log, a wick or an arm: it leaves the line, leans with the air that passes, tears into tongues and ends in sparks. Each layer says how large it is against the flame and under how many pixels it has faded, so a fire ends far off as one soft light of the same strength. FIRE_COLOURS is the one ladder of colours from the glowing core to the red tip. */
import type { Vec3 } from '../../math/vec3.ts';

export const FIRE_COLOURS = {
  core: [1, 0.62, 0.17],
  body: [1, 0.3, 0.05],
  tip: [0.75, 0.07, 0.02],
  root: [0.05, 0.16, 1],
} as const satisfies Readonly<Record<string, Vec3>>;

export const FIRE_LAYERS = {
  tongues: { cells: 0.95, strength: 0.95, rises: 1, fadesUnder: 2.5 },
  licks: { cells: 2.3, strength: 0.45, rises: 1.35, fadesUnder: 3 },
  threads: { cells: 5.5, strength: 0.24, rises: 1.7, fadesUnder: 3.5 },
} as const;

export const FLAME = {
  stretched: 0.42,
  risesBy: 1.55,
  calmUnder: 0.05,
  tornFrom: 0.3,
  swells: 1.9,
  shrinksTo: 0.45,
  gain: 2.1,
  hides: 0.8,
  whitens: [0.55, 1.05],
  steps: [6, 18],
  leansMost: 1.7,
} as const;

export const SPARKS = { each: 7, seconds: 1.5, climbs: 2.6, strays: 0.5, wide: 0.0035, gain: 30, fromTall: 0.28 } as const;

export const FIRE_KINDS = {
  candle: { wide: 0.0085, tall: 0.05, power: 0.02 },
  lamp: { wide: 0.014, tall: 0.07, power: 0.05 },
  hearth: { wide: 0.085, tall: 0.5, power: 1 },
  campFire: { wide: 0.12, tall: 0.8, power: 1.2 },
  wreck: { wide: 0.5, tall: 3.4, power: 3 },
} as const satisfies Readonly<Record<string, FireKind>>;

export interface FireKind {
  readonly wide: number;
  readonly tall: number;
  readonly power: number;
}

export type FireKindName = keyof typeof FIRE_KINDS;

export interface Flame {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly wide: number;
  readonly tall: number;
  readonly power: number;
  readonly lean: Vec3;
  readonly heat: number;
  readonly own: number;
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
  const { wide, tall, power } = FIRE_KINDS[kind];
  return { from, to, wide, tall: tall * share, power, lean: STILL, heat: 1, own: ownOf(from) };
};

export const kindledAt = ({ burns, from, to, share }: Kindled, placeOf: (spot: Vec3) => Vec3): Flame => flameOn(burns, placeOf(from), placeOf(to), share);

export function packFlame({ from, to, wide, tall, lean, heat, own }: Flame, out: Float32Array, row: number): void {
  out.set([...from, wide, ...to, tall, ...lean, heat, own, 0, 0, 0], row * FLAME_FLOATS);
}
