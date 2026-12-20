import { height } from '../world/noise.ts';
import { sunDirection, type Vec3 } from '../world/sky.ts';
import { sunVisibility } from '../world/sunlight.ts';
import { createFootprintField, type FootprintField } from './footprints.ts';
import { createWalker, stepWalker, type Ground, type WalkerIntent, type WalkerState } from './walker.ts';

export interface Simulation {
  readonly seed: number;
  readonly ground: Ground;
  readonly footprints: FootprintField;
  readonly step: (intent: WalkerIntent, seconds: number) => void;
  readonly walker: () => WalkerState;
  readonly seconds: () => number;
  readonly sun: () => Vec3;
  readonly walkerLight: () => number;
}

export function createSimulation(seed: number): Simulation {
  const ground: Ground = (x, z) => height(x, z, seed);
  const footprints = createFootprintField();
  let walker = createWalker(0, 0, 0.35, ground);
  let elapsed = 0;
  return {
    seed,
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
    walkerLight: () => sunVisibility(walker.x, walker.y + 1.2, walker.z, sunDirection(elapsed), seed),
  };
}
