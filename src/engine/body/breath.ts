export interface BreathState {
  readonly phase: number;
  readonly breathsPerMinute: number;
  readonly depth: number;
  readonly inhaleShare: number;
  readonly pauseShare: number;
  readonly held: number;
}

export const BREATH = {
  restingRate: 14,
  hardestRate: 47,
  rateCurve: 1.5,
  restingDepth: 0.22,
  depthCurve: 0.6,
  restingInhaleShare: 0.44,
  hardestInhaleShare: 0.49,
  restingPauseShare: 0.14,
  rateEaseSeconds: 1.2,
  longestHold: 0.35,
  holdPerJolt: 0.35,
} as const;

export const CALM: BreathState = { phase: 0, breathsPerMinute: BREATH.restingRate, depth: BREATH.restingDepth, inhaleShare: BREATH.restingInhaleShare, pauseShare: BREATH.restingPauseShare, held: 0 };

const unit = (value: number): number => Math.max(0, Math.min(1, value));
const between = (from: number, to: number, t: number): number => from + (to - from) * t;

export function rateFor(exertion: number): number {
  return between(BREATH.restingRate, BREATH.hardestRate, unit(exertion) ** BREATH.rateCurve);
}

export function depthFor(exertion: number): number {
  return between(BREATH.restingDepth, 1, unit(exertion) ** BREATH.depthCurve);
}

export function stepBreath(state: BreathState, exertion: number, jolt: number, seconds: number): BreathState {
  const ease = 1 - Math.exp(-seconds / BREATH.rateEaseSeconds);
  const breathsPerMinute = between(state.breathsPerMinute, rateFor(exertion), ease);
  const held = Math.min(BREATH.longestHold, Math.max(0, state.held - seconds) + BREATH.holdPerJolt * unit(jolt));
  const advancing = held > 0 ? 0 : (breathsPerMinute / 60) * seconds;
  const phase = state.phase + advancing;
  return {
    phase: phase - Math.floor(phase),
    breathsPerMinute,
    depth: between(state.depth, depthFor(exertion), ease),
    inhaleShare: between(state.inhaleShare, between(BREATH.restingInhaleShare, BREATH.hardestInhaleShare, unit(exertion)), ease),
    pauseShare: between(state.pauseShare, BREATH.restingPauseShare * (1 - unit(exertion)), ease),
    held,
  };
}

export function inhaling(state: BreathState): boolean {
  return state.phase < state.inhaleShare;
}

function exhaleProgress(state: BreathState): number {
  const exhaleShare = 1 - state.inhaleShare - state.pauseShare;
  return Math.min(1, (state.phase - state.inhaleShare) / exhaleShare);
}

export function lungFill(state: BreathState): number {
  if (inhaling(state)) return 0.5 - 0.5 * Math.cos((Math.PI * state.phase) / state.inhaleShare);
  return 0.5 + 0.5 * Math.cos(Math.PI * exhaleProgress(state));
}

export function airflow(state: BreathState): number {
  if (state.held > 0) return 0;
  if (inhaling(state)) return Math.sin((Math.PI * state.phase) / state.inhaleShare);
  const exhaleShare = 1 - state.inhaleShare - state.pauseShare;
  return -Math.sin(Math.PI * exhaleProgress(state)) * (state.inhaleShare / exhaleShare);
}
