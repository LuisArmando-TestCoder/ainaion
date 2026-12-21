export interface Sidechain {
  readonly duck: number;
}

export const SIDECHAIN = {
  releaseSeconds: 0.14,
  deepestDuck: 0.85,
} as const;

export const OPEN: Sidechain = { duck: 0 };

export function stepSidechain(state: Sidechain, hits: readonly number[], seconds: number): Sidechain {
  const released = state.duck * Math.exp(-seconds / SIDECHAIN.releaseSeconds);
  const struck = Math.min(SIDECHAIN.deepestDuck, Math.max(0, ...hits));
  return { duck: Math.max(released, struck) };
}

export function gainUnder(state: Sidechain): number {
  return 1 - state.duck;
}
