import { SIDES, type BodyPose, type Side } from '../body/anatomy.ts';
import { add, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { groundUnder, type Planet } from '../world/planet.ts';
import { sunDirection } from '../world/sky.ts';
import { PLANET, TERRAIN } from '../world/terrain-params.ts';
import type { Creature } from '../life/creature.ts';
import type { Sound } from '../life/hearing.ts';
import { createPopulation } from '../life/population.ts';
import { DUNE_SKINK } from '../life/species.ts';
import { createFootprintField, plantOf, type FootprintField } from './footprints.ts';
import { createLeanFilter, desiredLean } from './body-lean.ts';
import { worldTarget } from './posture.ts';
import { createRagdoll, stepRagdoll, type Impact } from './ragdoll.ts';
import { createTurnState, steered, stepTurning } from './turning.ts';
import { createWalker, stepWalker, WALK_SPEED, type Ground, type WalkerIntent, type WalkerState } from './walker.ts';

export interface Simulation {
  readonly ground: Ground;
  readonly footprints: FootprintField;
  readonly step: (intent: WalkerIntent, seconds: number) => void;
  readonly walker: () => WalkerState;
  readonly body: () => BodyPose;
  readonly headTurn: () => number;
  readonly plantedFeet: () => readonly Side[];
  readonly impacts: () => readonly Impact[];
  readonly seconds: () => number;
  readonly sun: () => Vec3;
  readonly creatures: () => readonly Creature[];
}

const QUIETEST_STEP = 0.4;
const HERD_SEED = 1;

function footstepSound(position: Vec3, speed: number): Sound {
  return { position, loudness: QUIETEST_STEP + (1 - QUIETEST_STEP) * Math.min(1, Math.abs(speed) / WALK_SPEED) };
}

const START_SUN_ANGLE = 1.25;

export function startDirection(sun: Vec3): Vec3 {
  const side = normalize([sun[2], 0, -sun[0]]);
  return normalize(add(scale(sun, Math.cos(START_SUN_ANGLE)), scale(side, Math.sin(START_SUN_ANGLE))));
}

export function planetGround(planet: Planet): Ground {
  return { under: (direction) => groundUnder(planet, direction) };
}

export function createSimulation(ground: Ground, start: Vec3 = startDirection(sunDirection(0)), heading: Vec3 = sunDirection(0)): Simulation {
  const footprints = createFootprintField();
  let walker = createWalker(start, heading, ground);
  let target = worldTarget(walker, ground);
  let turning = createTurnState(target, walker, ground);
  let headTurn = 0;
  let ragdoll = createRagdoll(target);
  let impacts: readonly Impact[] = [];
  const lean = createLeanFilter();
  const terrain = { under: ground.under, waterRadius: PLANET.radius + TERRAIN.seaLevel };
  const herd = createPopulation(DUNE_SKINK, HERD_SEED, walker.position, terrain);
  let elapsed = 0;
  return {
    ground,
    footprints,
    step: (intent, seconds) => {
      const result = stepWalker(walker, steered(intent, turning, walker), seconds, ground);
      const leaning = lean.step(desiredLean(walker, result.state, seconds), seconds);
      walker = result.state;
      const turned = stepTurning(turning, worldTarget(walker, ground, leaning, elapsed + seconds), walker, seconds, ground);
      const nextTarget = turned.pose;
      turning = turned.state;
      headTurn = turned.headTurn;
      const body = stepRagdoll(ragdoll, target, nextTarget, seconds, ground);
      target = nextTarget;
      ragdoll = body.state;
      impacts = body.impacts;
      elapsed += seconds;
      const plants = turned.landed.map((side) => plantOf(ragdoll.pose, side, ground));
      plants.forEach((plant) => footprints.add(plant, elapsed));
      herd.step({ seconds: elapsed, stranger: walker, sounds: plants.map((plant) => footstepSound(plant.position, walker.speed)) }, seconds, terrain);
    },
    walker: () => walker,
    body: () => ragdoll.pose,
    headTurn: () => headTurn,
    plantedFeet: () => SIDES.filter((side) => turning.feet[side].mode === 'held'),
    impacts: () => impacts,
    seconds: () => elapsed,
    sun: () => sunDirection(elapsed),
    creatures: herd.creatures,
  };
}
