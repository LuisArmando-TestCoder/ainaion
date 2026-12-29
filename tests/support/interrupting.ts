import { JOINTS, type BodyPose, type Joint } from '../../src/engine/body/anatomy.ts';
import { add, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../../src/engine/math/vec3.ts';
import { createSimulation, type Simulation } from '../../src/engine/physics/simulation.ts';
import { PACES, type Ground, type WalkerIntent } from '../../src/engine/physics/walker.ts';
import { EAST, FLAT, ORIGIN } from './terrains.ts';

export const TICK = 1 / 60;

export const KEYS = {
  rest: { forward: 0, turn: 0 },
  walk: { forward: 1, turn: 0 },
  back: { forward: -1, turn: 0 },
  sprint: { forward: PACES.sprint, turn: 0 },
  left: { forward: PACES.jog, turn: 2.2 },
  right: { forward: PACES.jog, turn: -2.2 },
  about: { forward: 0, turn: 2.2 },
  slide: { forward: PACES.sprint, turn: 0, slide: true },
  jump: { forward: PACES.jog, turn: 0, jump: true },
  hop: { forward: 0, turn: 0, jump: true },
  bullet: { forward: PACES.sprint, turn: 0, slide: true, jump: true },
} as const satisfies Record<string, WalkerIntent>;

export type Key = keyof typeof KEYS;

const lifted = (pose: BodyPose, by: Vec3): BodyPose => Object.fromEntries(JOINTS.map((joint) => [joint, add(pose[joint], by)])) as BodyPose;

export function droppedFrom(metres: number, speed: number, ground: Ground = FLAT): Simulation {
  const simulation = createSimulation(ground, ORIGIN, EAST);
  const { walker, target, shown, ragdoll, ...rest } = simulation.self();
  const by = scale(normalize(walker.position), metres);
  simulation.embody({ ...rest, walker: { ...walker, position: add(walker.position, by), grounded: false, speed }, target: lifted(target, by), shown: lifted(shown, by), shownBefore: lifted(shown, by), ragdoll: { ...ragdoll, pose: lifted(ragdoll.pose, by) } });
  while (!simulation.walker().grounded) simulation.step({ forward: speed / PACES.sprint, turn: 0 }, TICK);
  return simulation;
}

export interface Seen {
  readonly jolt: number;
  readonly flicker: number;
  readonly joint: Joint;
}

export function flickerWatch(): (simulation: Simulation) => Seen {
  const seen: BodyPose[] = [];
  return (simulation) => {
    const at = simulation.walker().position;
    seen.push(lifted(simulation.body(), scale(at, -1)));
    const [before, last, now] = seen.slice(-3);
    if (!before || !last || !now) return { jolt: 0, flicker: 0, joint: 'pelvis' };
    const moves = JOINTS.map((joint): Seen => {
      const [there, back] = [sub(last[joint], before[joint]), sub(now[joint], last[joint])];
      return { joint, jolt: distanceBetween(there, back) / TICK, flicker: dot(there, back) < 0 ? Math.min(length(there), length(back)) : 0 };
    });
    return { ...moves.reduce((worst, move) => (move.flicker > worst.flicker ? move : worst)), jolt: Math.max(...moves.map(({ jolt }) => jolt)) };
  };
}
