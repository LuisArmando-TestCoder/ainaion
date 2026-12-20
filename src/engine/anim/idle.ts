export interface IdleMotion {
  readonly sway: number;
  readonly roll: number;
  readonly breath: number;
  readonly headYaw: number;
  readonly headPitch: number;
  readonly armSway: number;
}

export const IDLE = {
  swayMetres: 0.028,
  swayPeriod: 7.3,
  rollRadians: 0.03,
  breathMetres: 0.007,
  breathPeriod: 4.2,
  headYawRadians: 0.07,
  headPitchRadians: 0.035,
  armSwayRadians: 0.03,
} as const;

export const STILL: IdleMotion = { sway: 0, roll: 0, breath: 0, headYaw: 0, headPitch: 0, armSway: 0 };

const TAU = 2 * Math.PI;

function drift(seconds: number, periods: readonly number[]): number {
  return periods.reduce((sum, period, index) => sum + Math.sin((TAU * seconds) / period + index * 1.7), 0) / periods.length;
}

export function idleMotion(seconds: number): IdleMotion {
  const shift = Math.sin((TAU * seconds) / IDLE.swayPeriod) + 0.35 * Math.sin((TAU * seconds) / (IDLE.swayPeriod * 0.43) + 0.9);
  const breathing = 0.5 - 0.5 * Math.cos((TAU * seconds) / IDLE.breathPeriod);
  return {
    sway: (IDLE.swayMetres * shift) / 1.35,
    roll: (IDLE.rollRadians * shift) / 1.35,
    breath: IDLE.breathMetres * breathing,
    headYaw: IDLE.headYawRadians * drift(seconds, [9.1, 5.3, 13.7]),
    headPitch: IDLE.headPitchRadians * drift(seconds + 3, [6.7, 11.3]),
    armSway: IDLE.armSwayRadians * drift(seconds + 1, [5.9, 8.3]),
  };
}
