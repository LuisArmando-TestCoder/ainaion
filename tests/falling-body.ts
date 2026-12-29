import { massPulling, weightAt } from '../src/engine/gravity/index.ts';
import { add, distanceBetween, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createSimulation, type FallAsk, type FallReading, type Ground, NO_FALL_ASK, type Simulation, type WalkerState } from '../src/engine/physics/index.ts';
import { airDensityAt } from '../src/engine/world/index.ts';

export const STEP = 1 / 60;
type Moving = Pick<WalkerState, 'position' | 'speed' | 'fallSpeed'>;

export function snapBetween(before: Moving, after: Moving, seconds = STEP): number {
  const swiftest = (key: 'speed' | 'fallSpeed'): number => Math.max(Math.abs(before[key]), Math.abs(after[key]));
  return distanceBetween(before.position, after.position) - Math.hypot(swiftest('speed'), swiftest('fallSpeed')) * seconds;
}

const RADIUS = 4600;
export const BARE_WORLD = massPulling([0, 0, 0], RADIUS, 9.8);
export const BARE_LAND: Ground = {
  under: () => ({ radius: RADIUS }),
  radius: RADIUS,
  pullAt: (at) => weightAt(BARE_WORLD, length(at)),
  airAt: (at) => airDensityAt(BARE_WORLD, RADIUS, length(at)),
};

export function droppedFrom(metres: number, land: Ground = BARE_LAND): Simulation {
  const simulation = createSimulation(land, [0, 1, 0], [0, 0, 1]);
  simulation.step({ forward: 0, turn: 0 }, STEP);
  const rise = scale(normalize(simulation.walker().position), metres);
  simulation.carry({ point: (at) => add(at, rise), direction: (way: Vec3) => way });
  return simulation;
}

export type Asking = (seconds: number, now: FallReading | null) => Partial<FallAsk>;

export function fallsFor(simulation: Simulation, seconds: number, asks: Asking = () => ({}), seen: (now: FallReading | null, at: number) => void = () => undefined): void {
  for (let at = 0; at < seconds; at += STEP) {
    simulation.step({ forward: 0, turn: 0, faller: { ...NO_FALL_ASK, ...asks(at, simulation.falling.now()) } }, STEP);
    seen(simulation.falling.now(), at);
  }
}
