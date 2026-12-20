import type { BodyPose } from '../body/anatomy.ts';
import { add, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { groundUnder, type Planet } from '../world/planet.ts';
import { sunDirection } from '../world/sky.ts';
import { createFootprintField, createTouchdownDetector, plantOf, type FootprintField } from './footprints.ts';
import { createLeanFilter, desiredLean } from './body-lean.ts';
import { worldTarget } from './posture.ts';
import { createRagdoll, stepRagdoll, type Impact } from './ragdoll.ts';
import { createWalker, stepWalker, type Ground, type WalkerIntent, type WalkerState } from './walker.ts';

export interface Simulation {
  readonly ground: Ground;
  readonly footprints: FootprintField;
  readonly step: (intent: WalkerIntent, seconds: number) => void;
  readonly walker: () => WalkerState;
  readonly body: () => BodyPose;
  readonly impacts: () => readonly Impact[];
  readonly seconds: () => number;
  readonly sun: () => Vec3;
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
  let ragdoll = createRagdoll(target);
  const touchdowns = createTouchdownDetector(target, ground);
  let impacts: readonly Impact[] = [];
  const lean = createLeanFilter();
  let elapsed = 0;
  return {
    ground,
    footprints,
    step: (intent, seconds) => {
      const result = stepWalker(walker, intent, seconds, ground);
      const leaning = lean.step(desiredLean(walker, result.state, seconds), seconds);
      walker = result.state;
      const nextTarget = worldTarget(walker, ground, leaning, elapsed + seconds);
      const body = stepRagdoll(ragdoll, target, nextTarget, seconds, ground);
      const landed = touchdowns.step(body.state.pose);
      target = nextTarget;
      ragdoll = body.state;
      impacts = body.impacts;
      elapsed += seconds;
      landed.forEach((side) => footprints.add(plantOf(ragdoll.pose, side, ground), elapsed));
    },
    walker: () => walker,
    body: () => ragdoll.pose,
    impacts: () => impacts,
    seconds: () => elapsed,
    sun: () => sunDirection(elapsed),
  };
}
