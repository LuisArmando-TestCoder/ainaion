/** @central A trunk that has weight, carried by legs that are springs. Nobody draws it leaning: when the feet speed up, stop or are shoved aside, the trunk keeps the speed it had and the legs pull it back over themselves; when the ground drops or rises it falls after it and is caught. `leans` is how far off its feet a standing body balances, as when the neck reaches out to one side, and the trunk moves the other way until it is over them again; a body on its way says null and is simply pulled back. Everything is measured in the body's own frame, ahead, up and right, so a body that runs through a curve is not thrown by its own turning. `shift` is how far the trunk has moved, and `tips` how far it pitches and rolls with that. */
import { length, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { sprungTo, sprungToward, type Springiness, type Sprung } from './springs.ts';

export interface CarriageBuild {
  readonly across: Springiness;
  readonly upward: Springiness;
  readonly keepsSpeed: number;
  readonly hardest: number;
  readonly farthest: number;
  readonly holds: number;
  readonly tipsPerMetre: number;
}

export interface Carriage {
  readonly across: Sprung<Vec3>;
  readonly upward: Sprung<number>;
  readonly speed: Vec3 | null;
}

export interface Carried {
  readonly speed: Vec3;
  readonly ground: number;
  readonly leans: Vec3 | null;
}

const NOWHERE: Vec3 = [0, 0, 0];

export const restingCarriage = (ground: number): Carriage => ({ across: { value: NOWHERE, speed: NOWHERE }, upward: { value: ground, speed: 0 }, speed: null });

export const carriedElsewhere = (carriage: Carriage, rises: number): Carriage => ({ ...carriage, upward: { ...carriage.upward, value: carriage.upward.value + rises }, speed: null });

const atMost = (vector: Vec3, most: number): Vec3 => scale(vector, Math.min(1, most / Math.max(1e-9, length(vector))));

export function shoved(carriage: Carriage, by: Vec3): Carriage {
  const { across, upward } = carriage;
  return { ...carriage, across: { ...across, speed: [across.speed[0] + by[0], 0, across.speed[2] + by[2]] }, upward: { ...upward, speed: upward.speed + by[1] } };
}

export function steppedCarriage(carriage: Carriage, { speed, ground, leans }: Carried, build: CarriageBuild, seconds: number): Carriage {
  const { keepsSpeed, hardest, farthest, holds } = build;
  const flat: Vec3 = [speed[0], 0, speed[2]];
  const lost = carriage.speed ? atMost(sub(carriage.speed, flat), hardest) : NOWHERE;
  const { across } = shoved(carriage, scale(lost, keepsSpeed));
  const goal = leans ? atMost(sub(across.value, scale([leans[0], 0, leans[2]], holds)), farthest) : NOWHERE;
  return { across: sprungToward(across, goal, build.across, seconds), upward: sprungTo(carriage.upward, ground, build.upward, seconds), speed: flat };
}

export function shiftOf({ across: { value } }: Carriage, { farthest }: CarriageBuild): Vec3 {
  const size = length(value);
  return size === 0 ? NOWHERE : scale(value, (farthest * Math.tanh(size / farthest)) / size);
}

export function tipsOf(carriage: Carriage, build: CarriageBuild): { readonly pitch: number; readonly roll: number } {
  const [ahead, , right] = shiftOf(carriage, build);
  return { pitch: -ahead * build.tipsPerMetre, roll: right * build.tipsPerMetre };
}
