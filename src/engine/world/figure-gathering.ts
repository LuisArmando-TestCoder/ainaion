/** @central How the being comes together out of a swarm of motes: every mote flies in to its own spot on the body, feet first, and the whole body closes behind them. Times are seconds since the first mote appeared. */
export const FIGURE_GATHERING = {
  flight: 1.15,
  climbs: 0.75,
  scatter: 0.4,
  swarmMetres: 3.2,
  swirlRadians: 3.4,
  moteMetres: 0.011,
  closesFrom: 1.1,
  closesWithin: 1.2,
  tall: 1.85,
} as const;

export const GATHERED_AFTER = FIGURE_GATHERING.closesFrom + FIGURE_GATHERING.closesWithin;
export const DARKENS_WITHIN = 1.15;

export function arrivesAt(share: number, own: number): number {
  return FIGURE_GATHERING.climbs * share + FIGURE_GATHERING.scatter * own + FIGURE_GATHERING.flight;
}

export function darkFrontAt(secondsOpening: number): number {
  return (FIGURE_GATHERING.tall + 0.2) * Math.max(0, secondsOpening / DARKENS_WITHIN) - 0.1;
}
