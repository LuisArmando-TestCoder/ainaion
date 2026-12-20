import type { Creature } from '../engine/life/creature.ts';
import { add, cross, normalize, scale } from '../engine/math/vec3.ts';
import type { CameraPose } from './follow-camera.ts';

const BESIDE = 1.5;
const ABOVE = 0.75;
const AHEAD = 0.7;
const MIDDLE = 3;

export function creatureView(creature: Creature, fieldOfView: number): CameraPose {
  const { spine, heading } = creature.body;
  const middle = spine[MIDDLE];
  const up = normalize(middle);
  const right = normalize(cross(heading, up));
  const eye = add(middle, add(add(scale(right, BESIDE), scale(up, ABOVE)), scale(heading, AHEAD)));
  return { eye, target: middle, up, fieldOfView };
}
