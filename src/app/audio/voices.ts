import type { Noise } from '../../engine/physics/noises.ts';

export interface Burst {
  readonly filter: 'lowpass' | 'bandpass' | 'highpass';
  readonly hertz: number;
  readonly endHertz: number;
  readonly seconds: number;
  readonly level: number;
}

const DRY: Readonly<Record<Noise['kind'], Burst>> = {
  footstep: { filter: 'lowpass', hertz: 520, endHertz: 260, seconds: 0.09, level: 0.5 },
  knock: { filter: 'lowpass', hertz: 240, endHertz: 110, seconds: 0.24, level: 0.8 },
  patter: { filter: 'highpass', hertz: 1400, endHertz: 1400, seconds: 0.035, level: 0.16 },
};

const WET: Readonly<Record<Noise['kind'], Burst>> = {
  footstep: { filter: 'bandpass', hertz: 2600, endHertz: 900, seconds: 0.3, level: 0.55 },
  knock: { filter: 'bandpass', hertz: 3200, endHertz: 600, seconds: 0.65, level: 0.9 },
  patter: { filter: 'bandpass', hertz: 3400, endHertz: 1500, seconds: 0.12, level: 0.2 },
};

const SOFTEST = 0.35;

export function burstFor(noise: Noise): Burst {
  const voice = (noise.wet ? WET : DRY)[noise.kind];
  return { ...voice, level: voice.level * (SOFTEST + (1 - SOFTEST) * noise.strength) };
}
