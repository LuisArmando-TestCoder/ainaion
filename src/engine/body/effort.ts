export interface Demand {
  readonly source: string;
  readonly level: number;
}

export interface EffortState {
  readonly demand: number;
  readonly exertion: number;
}

export const EFFORT = {
  buildSeconds: 2.5,
  recoverSeconds: 7,
} as const;

export const RESTED: EffortState = { demand: 0, exertion: 0 };

const unit = (value: number): number => Math.max(0, Math.min(1, value));

export function combinedDemand(demands: readonly Demand[]): number {
  return 1 - demands.reduce((spare, demand) => spare * (1 - unit(demand.level)), 1);
}

export function stepEffort(state: EffortState, demands: readonly Demand[], seconds: number): EffortState {
  const demand = combinedDemand(demands);
  const settle = demand > state.exertion ? EFFORT.buildSeconds : EFFORT.recoverSeconds;
  const exertion = state.exertion + (demand - state.exertion) * (1 - Math.exp(-seconds / settle));
  return { demand, exertion };
}
