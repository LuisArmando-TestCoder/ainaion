import { add, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { groundUnder, type Planet } from '../world/planet.ts';
import { sunDirection } from '../world/sky.ts';
import { createFootprintField, type FootprintField } from './footprints.ts';
import { createWalker, stepWalker, type Ground, type WalkerIntent, type WalkerState } from './walker.ts';

export interface Simulation {
  readonly planet: Planet;
  readonly ground: Ground;
  readonly footprints: FootprintField;
  readonly step: (intent: WalkerIntent, seconds: number) => void;
  readonly walker: () => WalkerState;
  readonly seconds: () => number;
  readonly sun: () => Vec3;
}

const START_SUN_ANGLE = 1.25;

export function startDirection(sun: Vec3): Vec3 {
  const side = normalize([sun[2], 0, -sun[0]]);
  return normalize(add(scale(sun, Math.cos(START_SUN_ANGLE)), scale(side, Math.sin(START_SUN_ANGLE))));
}

export function createSimulation(planet: Planet): Simulation {
  const ground: Ground = { under: (direction, radius, stepUp, hint) => groundUnder(planet, direction, radius, stepUp, hint) };
  const footprints = createFootprintField();
  const sun0 = sunDirection(0);
  let walker = createWalker(startDirection(sun0), sun0, ground);
  let elapsed = 0;
  return {
    planet,
    ground,
    footprints,
    step: (intent, seconds) => {
      const result = stepWalker(walker, intent, seconds, ground);
      walker = result.state;
      elapsed += seconds;
      result.plants.forEach((plant) => footprints.add(plant, elapsed));
    },
    walker: () => walker,
    seconds: () => elapsed,
    sun: () => sunDirection(elapsed),
  };
}
