import { add, normalize, rotateAround, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import { WADE_DEPTH, type Terrain } from './pathfinding.ts';

export type Chore = 'bask' | 'bathe' | 'forage';

export interface Clock {
  readonly hour: number;
  readonly day: number;
}

export interface Task {
  readonly chore: Chore;
  readonly from: number;
  readonly to: number;
  readonly seconds: number;
}

export interface Routine {
  readonly day: number;
  readonly done: readonly Chore[];
}

export const DAILY: readonly Task[] = [
  { chore: 'bask', from: 6, to: 11, seconds: 14 },
  { chore: 'bathe', from: 10, to: 17, seconds: 18 },
  { chore: 'forage', from: 15, to: 20, seconds: 10 },
];

export const MIDNIGHT: Clock = { hour: 0, day: 0 };
export const NOTHING_PLANNED: Routine = { day: -1, done: [] };
export const WADE = { shallowest: 0.02, deepest: WADE_DEPTH * 0.8, rings: [3, 6, 10, 16, 24, 34], spokes: 12 } as const;

export function today(routine: Routine, day: number): Routine {
  return routine.day === day ? routine : { day, done: [] };
}

export function ticked(routine: Routine, chore: Chore): Routine {
  return routine.done.includes(chore) ? routine : { ...routine, done: [...routine.done, chore] };
}

export function dueTask(routine: Routine, hour: number): Task | null {
  return DAILY.find((task) => hour >= task.from && hour < task.to && !routine.done.includes(task.chore)) ?? null;
}

export function shallowsNear(position: Vec3, terrain: Terrain): Vec3 | null {
  const up = normalize(position);
  const east = normalize(tangentPart([up[1], up[2], up[0]], up));
  for (const ring of WADE.rings) {
    for (let spoke = 0; spoke < WADE.spokes; spoke++) {
      const toward = rotateAround(east, up, (2 * Math.PI * spoke) / WADE.spokes);
      const ground = terrain.under(normalize(add(position, scale(toward, ring))));
      const depth = terrain.waterRadius - ground.radius;
      if (depth >= WADE.shallowest && depth <= WADE.deepest) return scale(normalize(add(position, scale(toward, ring))), ground.radius);
    }
  }
  return null;
}
