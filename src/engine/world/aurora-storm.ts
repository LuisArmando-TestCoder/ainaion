/** @central The auroral substorm as a pure function of time. Electrons raining down the field lines set two things: how many arrive (flux, the brightness) and how hard they hit (energy, how deep they reach and so which gas glows). A storm runs quiet arc, onset, breakup, then a pulsating recovery. Each spectral line answers after its own radiative lifetime: nitrogen violet at once, oxygen green after 0.7 s, oxygen red after 110 s, so violet flickers, green is steady and red lags the storm as a slow glow. */
import { smoothstep } from './noise.ts';

export const AURORA_STORM = {
  cycleSeconds: 300,
  onsetAt: 0.4,
  breakupAt: 0.52,
  recoveryAt: 0.72,
  quietFlux: 0.3,
  quietEnergy: 0.15,
  flickerHertz: 3,
  pulseSeconds: 7,
  redSamples: 24,
  redMemoryLifetimes: 3,
} as const;

export const EMISSION_SECONDS = {
  violet: 0.001,
  green: 0.7,
  red: 110,
} as const;

export type EmissionLine = keyof typeof EMISSION_SECONDS;

export interface AuroraStorm {
  readonly flux: number;
  readonly energy: number;
  readonly pulsing: number;
  readonly red: number;
}

function phaseOf(seconds: number): number {
  const turns = seconds / AURORA_STORM.cycleSeconds;
  return turns - Math.floor(turns);
}

function surge(phase: number): number {
  const { onsetAt, breakupAt, recoveryAt } = AURORA_STORM;
  return smoothstep(onsetAt, breakupAt, phase) * (1 - smoothstep(recoveryAt, 1, phase));
}

export function stormFlux(seconds: number): number {
  return AURORA_STORM.quietFlux + (1 - AURORA_STORM.quietFlux) * surge(phaseOf(seconds));
}

export function stormEnergy(seconds: number): number {
  return AURORA_STORM.quietEnergy + (1 - AURORA_STORM.quietEnergy) * surge(phaseOf(seconds)) ** 2;
}

export function stormPulsing(seconds: number): number {
  const phase = phaseOf(seconds);
  return smoothstep(AURORA_STORM.recoveryAt, 1, phase) * (1 - smoothstep(0.92, 1, phase));
}

export function redGlow(seconds: number): number {
  const lifetime = EMISSION_SECONDS.red;
  const reach = lifetime * AURORA_STORM.redMemoryLifetimes;
  const step = reach / AURORA_STORM.redSamples;
  let glow = 0;
  let weights = 0;
  for (let sample = 0; sample < AURORA_STORM.redSamples; sample++) {
    const ago = (sample + 0.5) * step;
    const weight = Math.exp(-ago / lifetime);
    glow += stormFlux(seconds - ago) * weight;
    weights += weight;
  }
  return glow / weights;
}

export function flickerKept(line: EmissionLine): number {
  const lag = 2 * Math.PI * AURORA_STORM.flickerHertz * EMISSION_SECONDS[line];
  return 1 / Math.sqrt(1 + lag * lag);
}

export function auroraStorm(seconds: number): AuroraStorm {
  return { flux: stormFlux(seconds), energy: stormEnergy(seconds), pulsing: stormPulsing(seconds), red: redGlow(seconds) };
}
