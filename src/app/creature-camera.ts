/** @central Cameras that stand beside a creature or fly beside a space whale, for looking at one closely while testing. */
import { type Creature, type ShownShip, type Monster } from '../engine/life/index.ts';
import { add, cross, normalize, scale } from '../engine/math/index.ts';
import { type Whale, whaleAt } from '../engine/world/index.ts';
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

export type Standpoint = readonly [right: number, up: number, ahead: number];
export const BESIDE_WHALE: Standpoint = [0.95, -0.28, 0.35];

export function whaleView(whale: Whale, seconds: number, [aside, above, onward]: Standpoint, fieldOfView: number): CameraPose {
  const { at, heading } = whaleAt(whale, seconds);
  const up = normalize(at);
  const right = normalize(cross(heading, up));
  const offset = add(add(scale(right, aside), scale(up, above)), scale(heading, onward));
  return { eye: add(at, scale(offset, whale.lengthMetres)), target: at, up, fieldOfView };
}

const MONSTER_MIDDLE = 1.6;

export function monsterView({ at, heading }: Monster, [aside, above, onward]: Standpoint, fieldOfView: number): CameraPose {
  const up = normalize(at);
  const right = normalize(cross(heading, up));
  const offset = add(add(scale(right, aside), scale(up, above)), scale(heading, onward));
  return { eye: add(at, offset), target: add(at, scale(up, MONSTER_MIDDLE)), up, fieldOfView };
}

export function shipView({ at, velocity }: ShownShip, [aside, above, onward]: Standpoint, fieldOfView: number): CameraPose {
  const up = normalize(at);
  const nose = normalize(velocity);
  const offset = add(add(scale(normalize(cross(nose, up)), aside), scale(up, above)), scale(nose, onward));
  return { eye: add(at, offset), target: at, up, fieldOfView };
}
