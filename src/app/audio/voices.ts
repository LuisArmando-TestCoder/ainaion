/** @central What each noise in the world sounds like. A dry one is a burst of filtered noise with grains that fit the ground. Every step, whoever takes it and on whatever ground, is softened in one place, SOFT_STEP: it swells instead of snapping, and its highs are taken off, so it never rattles like a snare. Near the water the ground turns damp, and the dry step gives way to a wet one. Water insulates: once a foot is in it the ground is silent, and only the water speaks, through water-voice.ts. SHORE says where each begins. */
import { type Noise } from '../../engine/physics/index.ts';
import { type GroundKind } from '../../engine/world/index.ts';

export interface Grains {
  readonly count: number;
  readonly hertz: number;
  readonly spread: number;
  readonly seconds: number;
  readonly level: number;
}

export interface Softness {
  readonly hertz: number;
  readonly risesInSeconds: number;
}

export interface Burst {
  readonly filter: 'lowpass' | 'bandpass' | 'highpass';
  readonly hertz: number;
  readonly endHertz: number;
  readonly seconds: number;
  readonly level: number;
  readonly grains: Grains;
  readonly soft?: Softness;
}

export const SOFT_STEP: Softness = { hertz: 1150, risesInSeconds: 0.009 };

const NO_GRAINS: Grains = { count: 0, hertz: 1000, spread: 0, seconds: 0.01, level: 0 };

const SILENT: Burst = { filter: 'lowpass', hertz: 100, endHertz: 100, seconds: 0.01, level: 0, grains: NO_GRAINS };

const DRY: Readonly<Record<Noise['kind'], Burst>> = {
  stroke: SILENT,
  drip: { filter: 'bandpass', hertz: 2300, endHertz: 1500, seconds: 0.018, level: 0.1, grains: NO_GRAINS },
  footstep: { filter: 'lowpass', hertz: 520, endHertz: 260, seconds: 0.09, level: 0.5, grains: NO_GRAINS },
  knock: { filter: 'lowpass', hertz: 240, endHertz: 110, seconds: 0.24, level: 0.8, grains: NO_GRAINS },
  plank: { filter: 'bandpass', hertz: 620, endHertz: 290, seconds: 0.13, level: 0.75, grains: { count: 3, hertz: 1500, spread: 0.4, seconds: 0.02, level: 0.3 } },
  hull: { filter: 'lowpass', hertz: 310, endHertz: 74, seconds: 0.62, level: 1.35, grains: { count: 11, hertz: 760, spread: 0.6, seconds: 0.035, level: 0.3 } },
  oar: { filter: 'bandpass', hertz: 1080, endHertz: 560, seconds: 0.1, level: 0.6, grains: { count: 2, hertz: 2300, spread: 0.3, seconds: 0.016, level: 0.22 } },
  sip: { filter: 'bandpass', hertz: 1700, endHertz: 820, seconds: 0.22, level: 0.14, grains: { count: 16, hertz: 5600, spread: 0.45, seconds: 0.006, level: 0.09 } },
  thud: { filter: 'lowpass', hertz: 190, endHertz: 42, seconds: 0.7, level: 1.5, grains: { count: 9, hertz: 520, spread: 0.5, seconds: 0.03, level: 0.16 } },
  patter: { filter: 'bandpass', hertz: 1000, endHertz: 620, seconds: 0.05, level: 0.42, grains: NO_GRAINS },
};

const DAMP_STEP: Burst = { filter: 'bandpass', hertz: 1250, endHertz: 520, seconds: 0.3, level: 0.6, grains: NO_GRAINS };

export const SHORE = { dampFromHeight: 0.16, fullyDampHeight: 0.04, drownedDepth: 0.02 } as const;

export const FOOTSTEP_ON: Readonly<Record<GroundKind, Burst>> = {
  rock: { ...DRY.footstep, grains: { count: 1, hertz: 1300, spread: 0.1, seconds: 0.016, level: 0.2 } },
  gravel: { filter: 'bandpass', hertz: 820, endHertz: 460, seconds: 0.12, level: 0.5, grains: { count: 10, hertz: 1700, spread: 0.45, seconds: 0.02, level: 0.3 } },
  sand: { filter: 'bandpass', hertz: 620, endHertz: 300, seconds: 0.14, level: 0.5, grains: { count: 6, hertz: 1400, spread: 0.3, seconds: 0.02, level: 0.12 } },
  grass: { filter: 'bandpass', hertz: 1150, endHertz: 620, seconds: 0.16, level: 0.5, grains: { count: 4, hertz: 1900, spread: 0.35, seconds: 0.024, level: 0.14 } },
  snow: { filter: 'lowpass', hertz: 460, endHertz: 230, seconds: 0.18, level: 0.5, grains: { count: 14, hertz: 1450, spread: 0.4, seconds: 0.016, level: 0.26 } },
  wood: { filter: 'bandpass', hertz: 430, endHertz: 210, seconds: 0.12, level: 0.62, grains: { count: 2, hertz: 1300, spread: 0.3, seconds: 0.02, level: 0.14 } },
};

export interface Wind {
  readonly hertz: number;
  readonly sharpness: number;
  readonly level: number;
}

export const WIND_OVER: Readonly<Record<GroundKind, Wind>> = {
  sand: { hertz: 420, sharpness: 0.6, level: 0.05 },
  grass: { hertz: 2600, sharpness: 0.9, level: 0.035 },
  gravel: { hertz: 900, sharpness: 2.5, level: 0.04 },
  rock: { hertz: 650, sharpness: 3.5, level: 0.045 },
  snow: { hertz: 260, sharpness: 4.5, level: 0.06 },
  wood: { hertz: 520, sharpness: 3, level: 0.055 },
};

const SOFTEST = 0.35;

const ramp = (value: number, from: number, to: number): number => Math.max(0, Math.min(1, (value - from) / (to - from)));

export interface GroundHeard {
  readonly dry: number;
  readonly damp: number;
}

export function groundHeard(waterDepth: number): GroundHeard {
  const damp = ramp(waterDepth, -SHORE.dampFromHeight, -SHORE.fullyDampHeight);
  return { dry: 1 - damp, damp: damp * (1 - ramp(waterDepth, 0, SHORE.drownedDepth)) };
}

export const isStep = ({ kind }: Noise): boolean => kind === 'footstep' || kind === 'patter';

export function burstsFor(noise: Noise): readonly Burst[] {
  const heard = groundHeard(noise.waterDepth);
  const loudness = SOFTEST + (1 - SOFTEST) * noise.strength;
  const voices: readonly (readonly [Burst, number])[] = [
    [noise.kind === 'footstep' ? FOOTSTEP_ON[noise.ground] : DRY[noise.kind], heard.dry],
    [noise.kind === 'footstep' ? DAMP_STEP : SILENT, heard.damp],
  ];
  const soft = isStep(noise) ? { soft: SOFT_STEP } : {};
  return voices.map(([burst, share]) => ({ ...burst, ...soft, level: burst.level * share * loudness })).filter((burst) => burst.level > 0);
}

export function splashesAround(noise: Noise): boolean {
  return noise.wet && !noise.own;
}

export interface Grain {
  readonly delay: number;
  readonly hertz: number;
}

export function grainsOf(burst: Burst, random: () => number): Grain[] {
  return Array.from({ length: burst.grains.count }, () => ({
    delay: random() * burst.seconds,
    hertz: burst.grains.hertz * (1 + burst.grains.spread * (2 * random() - 1)),
  }));
}
