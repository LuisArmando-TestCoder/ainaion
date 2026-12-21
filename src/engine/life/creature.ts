import { createRng, type Rng } from '../rng/rng.ts';
import { distanceBetween, normalize, sub, type Vec3 } from '../math/vec3.ts';
import { createBody, stepBody, type CreatureBody, type Drive } from './creature-body.ts';
import type { Sound } from './hearing.ts';
import { calmMind, think, type Mind, type Stranger } from './mind.ts';
import { findPath, type Path, type Terrain } from './pathfinding.ts';
import { MIDNIGHT, shallowsNear, type Clock } from './routine.ts';
import type { Species } from './species.ts';

export interface Creature {
  readonly species: Species;
  readonly body: CreatureBody;
  readonly mind: Mind;
  readonly path: Path | null;
  readonly waypoint: number;
  readonly plannedAt: number;
  readonly rng: Rng;
}

export interface World {
  readonly seconds: number;
  readonly stranger: Stranger;
  readonly sounds: readonly Sound[];
  readonly clockAt?: (position: Vec3) => Clock;
}

export function createCreature(species: Species, at: Vec3, heading: Vec3, terrain: Terrain, seed: number): Creature {
  return { species, body: createBody(species, at, heading, terrain), mind: calmMind(0), path: null, waypoint: 0, plannedAt: -Infinity, rng: createRng(seed) };
}

export function headOf(creature: Creature): Vec3 {
  return creature.body.spine[0];
}

function arrivedAt(creature: Creature): boolean {
  const { path, waypoint, species } = creature;
  if (!path) return true;
  return waypoint >= path.waypoints.length - 1 && distanceBetween(headOf(creature), path.waypoints[path.waypoints.length - 1]) < species.arriveDistance;
}

function planned(creature: Creature, mind: Mind, seconds: number, terrain: Terrain): Pick<Creature, 'path' | 'waypoint' | 'plannedAt'> {
  if (!mind.goal) return { path: null, waypoint: 0, plannedAt: seconds };
  if (mind.goal === creature.mind.goal && creature.path) return creature;
  return { path: findPath(terrain, { from: headOf(creature), to: mind.goal, maxSlope: creature.species.maxSlope }), waypoint: 1, plannedAt: seconds };
}

function nextWaypoint(path: Path, start: number, head: Vec3, arriveDistance: number): number {
  let index = Math.min(start, path.waypoints.length - 1);
  while (index < path.waypoints.length - 1 && distanceBetween(head, path.waypoints[index]) < arriveDistance) index++;
  return index;
}

function driveFor(creature: Creature, waypoint: number): Drive {
  const { mind, path, species, body } = creature;
  const head = headOf(creature);
  const pace = mind.mood === 'chore' ? species.speeds.wander : mind.mood === 'wander' || mind.mood === 'investigate' || mind.mood === 'flee' ? species.speeds[mind.mood] : 0;
  if (pace > 0 && path && !arrivedAt(creature)) return { toward: sub(path.waypoints[waypoint], head), speed: pace };
  return { toward: mind.lookAt ? sub(mind.lookAt, head) : body.heading, speed: 0 };
}

export function stepCreature(creature: Creature, world: World, seconds: number, terrain: Terrain): Creature {
  const head = headOf(creature);
  const senses = {
    seconds: world.seconds,
    position: head,
    arrived: arrivedAt(creature),
    stranger: world.stranger,
    sounds: world.sounds,
    clock: world.clockAt?.(head) ?? MIDNIGHT,
    wet: terrain.under(normalize(head)).radius < terrain.waterRadius,
    findWater: () => shallowsNear(head, terrain),
  };
  const mind = think(creature.species, creature.mind, senses, creature.rng);
  const route = planned(creature, mind, world.seconds, terrain);
  const waypoint = route.path ? nextWaypoint(route.path, route.waypoint, headOf(creature), creature.species.arriveDistance) : 0;
  const steering = { ...creature, mind, ...route, waypoint };
  const body = stepBody(creature.species, creature.body, driveFor(steering, waypoint), seconds, terrain);
  return { ...steering, body };
}
