/** @central How water carries a rigid body. A few points of the body feel it, each on its own: a point under the surface is lifted, the more the deeper it is, and dragged along with the water. So whatever floats lies level by itself, rights itself and goes with a current. BUOYANCY says how deep a point must be to be lifted in full, how many times its weight that is, and how quickly water slows it. */
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { add, cross, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { FloatWorld } from './floating.ts';
import type { BodyId } from './rigid/index.ts';
import type { RigidBodies } from './rigid-bodies.ts';

export const BUOYANCY = { over: 0.5, sinksTo: 0.12, lifts: 2.6, drags: 4 } as const;

export interface Floats {
  readonly kilograms: number;
  readonly feels: readonly Vec3[];
  readonly lifts?: number;
}

const STANDING: Vec3 = [0, 0, 0];

export function floatOn(rigid: RigidBodies, id: BodyId, { kilograms, feels, lifts = BUOYANCY.lifts }: Floats, { groundAt, waterAt }: FloatWorld, gravity: number): number {
  const { at, turn, velocity, spin } = rigid.motion(id);
  const water = waterAt(at);
  const level = Math.max(groundAt(at).sea ?? -Infinity, water?.radius ?? -Infinity);
  const runs = water?.runs ?? STANDING;
  const share = kilograms / feels.length;
  const { over, sinksTo, drags } = BUOYANCY;
  const wet = feels.map((feel) => {
    const arm = rotateByQuaternion(turn, feel);
    const point = add(at, arm);
    const sunk = Math.max(0, Math.min(1, (level + sinksTo - length(point)) / over));
    if (sunk === 0) return 0;
    const lift = scale(normalize(point), lifts * gravity * sunk);
    const drag = scale(sub(runs, add(velocity, cross(spin, arm))), drags * sunk);
    rigid.push(id, scale(add(lift, drag), share), point);
    return sunk;
  });
  return wet.reduce((sum, sunk) => sum + sunk, 0) / feels.length;
}
