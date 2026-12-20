import { height } from './noise.ts';
import type { Vec3 } from './sky.ts';
import { SUNLIGHT } from './terrain-params.ts';

export function sunVisibility(x: number, y: number, z: number, sun: Vec3, seed: number): number {
  let visibility = 1;
  let distance = SUNLIGHT.firstStep;
  let step = SUNLIGHT.firstStep;
  for (let i = 0; i < SUNLIGHT.marchSteps; i++) {
    const clearance = y + sun[1] * distance - height(x + sun[0] * distance, z + sun[2] * distance, seed);
    visibility = Math.min(visibility, (SUNLIGHT.penumbra * clearance) / distance);
    step *= SUNLIGHT.stepGrowth;
    distance += step;
  }
  return Math.min(Math.max(visibility, 0), 1);
}
