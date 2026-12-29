import { massPulling, weightAt } from '../src/engine/gravity/index.ts';
import { add, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createSimulation, type FallAsk, type FallReading, type Ground, NO_FALL_ASK, type Simulation } from '../src/engine/physics/index.ts';
import { airDensityAt } from '../src/engine/world/index.ts';

export const STEP = 1 / 60;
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
