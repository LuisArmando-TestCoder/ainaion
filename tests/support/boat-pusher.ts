/** @central Somebody who walks after a boat and keeps pushing it, for tests that need a boat set adrift: they stand at arm's length from its hull, on the side they push from, wherever it has gone to. */
import { add, normalize, scale, tangentPart, type Vec3 } from '../../src/engine/math/vec3.ts';
import type { Boating } from '../../src/engine/physics/boating.ts';
import { overHull } from '../../src/engine/physics/rowboat.ts';

const PUSHER = { stands: 0.5, from: 4, looks: 0.02, speed: 1.2 } as const;

export function pushOn(boating: Boating, index: number, way: Vec3): void {
  const boat = boating.boats()[index]!;
  const level = normalize(tangentPart(way, boat.up));
  const spotAt = (metres: number): Vec3 => scale(normalize(add(scale(boat.up, boat.radius), scale(level, -metres))), boat.radius);
  let metres = PUSHER.from;
  while (overHull(boat, spotAt(metres)).beside > PUSHER.stands) metres -= PUSHER.looks;
  boating.nudge({ position: spotAt(metres), forward: level, speed: PUSHER.speed });
}
