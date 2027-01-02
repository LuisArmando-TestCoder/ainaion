/** @central What fire is made of, as one list of layers, and how large each kind of fire is. A flame stands on a line, be it a log, a wick or an arm: it leaves the line, leans with the air that passes, tears into tongues and ends in sparks. Each layer says how large it is against the flame and under how many pixels it has faded, so a fire ends far off as one soft light of the same strength. FIRE_COLOURS is the one ladder of colours from the glowing core to the red tip. */
import type { Vec3 } from '../../math/vec3.ts';

export const FIRE_COLOURS = {
  core: [1, 0.72, 0.3],
  gold: [1, 0.5, 0.07],
  body: [1, 0.2, 0.02],
  tip: [0.75, 0.05, 0.015],
  rim: [0.32, 0.012, 0.006],
  root: [0.05, 0.16, 1],
} as const satisfies Readonly<Record<string, Vec3>>;

export const FIRE_STEPS = [
  { colour: 'tip', from: 0.03, over: 0.05, gain: 1.2 },
  { colour: 'body', from: 0.2, over: 0.09, gain: 1.7 },
  { colour: 'gold', from: 0.62, over: 0.16, gain: 2 },
  { colour: 'core', from: 0.82, over: 0.22, gain: 3.2 },
] as const;

export const FIRE_LAYERS = {
  swirl: { cells: 2.2, strength: 0.3, curls: 0.34, rises: 0.7, smooth: 2.6 },
  tongues: { cells: 5.5, strength: 0.85, rises: 1, smooth: 2.2 },
  licks: { cells: 12, strength: 0.16, rises: 1.3, smooth: 1.6, fadesUnder: 4 },
} as const;

export const FLAME = {
  stretched: 0.36,
  risesBy: 1.35,
  wildFrom: [0.08, 0.3],
  foot: 1,
  swells: 1.3,
  joins: 0.35,
  cusps: 2.2,
  gaps: 0.7,
  tearsFrom: 0.62,
  thins: 0.35,
  hugs: 0.3,
  cools: 0.35,
  stride: 0.4,
  steps: [8, 24],
  softCalm: 0.5,
  softWild: 0.07,
  halo: { falls: 2.2, gain: 0.3 },
  hides: [0.1, 0.94],
  strays: 0.6,
  straysAside: 0.4,
  joinsWithin: 0.45,
  looksCloser: 3,
  looksNear: 0.5,
  coldBelow: -1,
  coldest: -1.2,
  meets: { wide: 2.7, sways: 0.3, bends: 0.25 },
  haloOnBodies: 6,
  sameSurface: 0.05,
  veils: { within: 2.6, thins: 1.05 },
  wraps: { within: 3, thins: 0.12, from: [0, 0.5] },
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
  readonly curl: Vec3;
  readonly heat: number;
  readonly own: number;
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
  const { wide, tall, power } = FIRE_KINDS[kind];
  return { from, to, wide, tall: tall * share, power, lean: STILL, curl: STILL, heat: 1, own: ownOf(from), isWorn: false };
};

export const kindledAt = ({ burns, from, to, share }: Kindled, placeOf: (spot: Vec3) => Vec3): Flame => flameOn(burns, placeOf(from), placeOf(to), share);

export function packFlame({ from, to, wide, tall, lean, curl, heat, own }: Flame, out: Float32Array, row: number): void {
  out.set([...from, wide, ...to, tall, ...lean, heat, own, ...curl], row * FLAME_FLOATS);
}
