/** @central How the being stands at rest: weight shifting from foot to foot, breath, a head that looks around in glances with pauses, arms that hang by gravity and swing late like pendulums, and a chain of carrying: a head turned past its easy range takes the chest with it, and the chest takes the hips a little. */
export interface IdleMotion {
  readonly sway: number;
  readonly roll: number;
  readonly breath: number;
  readonly headYaw: number;
  readonly headPitch: number;
  readonly chestYaw: number;
  readonly hipYaw: number;
  readonly armSwing: { readonly L: number; readonly R: number };
}

export const IDLE = {
  swayMetres: 0.028,
  swayPeriod: 7.3,
  rollRadians: 0.03,
  breathMetres: 0.007,
  breathPeriod: 4.2,
  glanceEvery: 3.7,
  glanceTakes: 1.1,
  glanceFarthest: 0.75,
  looksAheadShare: 0.35,
  headDriftRadians: 0.04,
  headPitchRadians: 0.035,
  glancePitchRadians: 0.12,
  neckTurnsEasilyTo: 0.38,
  chestCarriedShare: 0.5,
  hipsCarriedShare: 0.3,
  armLagSeconds: 0.45,
  armSwingPerTurn: 0.9,
  armDriftRadians: 0.018,
} as const;

export const STILL: IdleMotion = { sway: 0, roll: 0, breath: 0, headYaw: 0, headPitch: 0, chestYaw: 0, hipYaw: 0, armSwing: { L: 0, R: 0 } };

const TAU = 2 * Math.PI;

function drift(seconds: number, periods: readonly number[]): number {
  return periods.reduce((sum, period, index) => sum + Math.sin((TAU * seconds) / period + index * 1.7), 0) / periods.length;
}

function chance(index: number, salt: number): number {
  const mixed = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return mixed - Math.floor(mixed);
}

function eased(share: number): number {
  const t = Math.min(1, Math.max(0, share));
  return t * t * t * (t * (6 * t - 15) + 10);
}

function glanceTarget(glance: number, salt: number, farthest: number): number {
  return chance(glance, salt) < IDLE.looksAheadShare ? 0 : (chance(glance, salt + 1) * 2 - 1) * farthest;
}

function glanceAt(seconds: number, salt: number, farthest: number): number {
  const glance = Math.floor(seconds / IDLE.glanceEvery);
  const into = (seconds - glance * IDLE.glanceEvery) / IDLE.glanceTakes;
  const [from, to] = [glanceTarget(glance - 1, salt, farthest), glanceTarget(glance, salt, farthest)];
  return from + (to - from) * eased(into);
}

function carried(turn: number, easyTo: number, share: number): number {
  return Math.sign(turn) * Math.max(0, Math.abs(turn) - easyTo) * share;
}

interface Turns {
  readonly head: number;
  readonly chest: number;
  readonly hips: number;
}

function turnsAt(seconds: number): Turns {
  const gaze = glanceAt(seconds, 1, IDLE.glanceFarthest) + IDLE.headDriftRadians * drift(seconds, [9.1, 5.3, 13.7]);
  const chest = carried(gaze, IDLE.neckTurnsEasilyTo, IDLE.chestCarriedShare);
  return { head: gaze, chest, hips: chest * IDLE.hipsCarriedShare };
}

export function idleMotion(seconds: number): IdleMotion {
  const shift = Math.sin((TAU * seconds) / IDLE.swayPeriod) + 0.35 * Math.sin((TAU * seconds) / (IDLE.swayPeriod * 0.43) + 0.9);
  const breathing = 0.5 - 0.5 * Math.cos((TAU * seconds) / IDLE.breathPeriod);
  const turns = turnsAt(seconds);
  const late = turnsAt(seconds - IDLE.armLagSeconds);
  const leftBehind = (late.chest - turns.chest) * IDLE.armSwingPerTurn;
  return {
    sway: (IDLE.swayMetres * shift) / 1.35,
    roll: (IDLE.rollRadians * shift) / 1.35,
    breath: IDLE.breathMetres * breathing,
    headYaw: turns.head,
    headPitch: IDLE.headPitchRadians * drift(seconds + 3, [6.7, 11.3]) + glanceAt(seconds, 7, IDLE.glancePitchRadians),
    chestYaw: turns.chest,
    hipYaw: turns.hips,
    armSwing: { L: -leftBehind + IDLE.armDriftRadians * drift(seconds + 1, [5.9, 8.3]), R: leftBehind + IDLE.armDriftRadians * drift(seconds + 4, [7.1, 4.7]) },
  };
}
