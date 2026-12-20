export interface Shake {
  readonly kick: (amplitude: number) => void;
  readonly update: (seconds: number) => readonly [number, number];
  readonly amplitude: () => number;
}

const DECAY = 9;
const MAX_AMPLITUDE = 0.25;
const FREQUENCIES = [23.0, 31.0] as const;
const PHASES = [0.3, 1.7] as const;

export function createShake(): Shake {
  let amplitude = 0;
  let time = 0;
  return {
    kick: (value) => {
      amplitude = Math.min(MAX_AMPLITUDE, amplitude + Math.max(value, 0));
    },
    update: (seconds) => {
      time += seconds;
      amplitude *= Math.exp(-DECAY * seconds);
      return [amplitude * Math.sin(time * FREQUENCIES[0] + PHASES[0]), amplitude * Math.sin(time * FREQUENCIES[1] + PHASES[1])];
    },
    amplitude: () => amplitude,
  };
}
