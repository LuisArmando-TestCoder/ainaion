/** @central A body that hangs from the holds it has. Its weight goes beneath the middle of whatever still holds, `weightAside`, and the rest of the body comes after it one part behind the other, `trailed`. A limb that holds nothing is a pendulum: `hungLimb` lets it swing below its joint along the pull it feels, as slowly as its length asks for, and it comes to rest by itself. */
import { add, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Springiness, type Sprung, sprungTo, sprungToward } from './springs.ts';

export interface Grasp {
  readonly aside: number;
  readonly bears: number;
}

export interface Pendulum {
  readonly metres: number;
  readonly damping: number;
}

export type Trail = readonly Sprung<number>[];

const LEAST_BORNE = 1e-3;
const asideOf = (grasps: readonly Grasp[], bearing: (grasp: Grasp) => number): number => grasps.reduce((sum, grasp) => sum + grasp.aside * bearing(grasp), 0) / Math.max(LEAST_BORNE, grasps.reduce((sum, grasp) => sum + bearing(grasp), 0));

export const weightAside = (grasps: readonly Grasp[]): number => asideOf(grasps, ({ bears }) => bears) - asideOf(grasps, () => 1);

export const restingTrail = (links: readonly Springiness[]): Trail => links.map(() => ({ value: 0, speed: 0 }));

export const trailed = (before: Trail, goal: number, links: readonly Springiness[], seconds: number): Trail =>
  links.reduce<Trail>((trail, link, index) => [...trail, sprungTo(before[index]!, trail.at(-1)?.value ?? goal, link, seconds)], []);

export function hungLimb(before: Sprung<Vec3>, pull: Vec3, { metres, damping }: Pendulum, seconds: number): Sprung<Vec3> {
  const swung = sprungToward(before, normalize(pull), { rate: Math.sqrt(length(pull) / metres), damping }, seconds);
  const value = normalize(swung.value);
  return { value, speed: sub(swung.speed, scale(value, dot(swung.speed, value))) };
}

export function clearOf(limb: Vec3, normal: Vec3, least: number): Vec3 {
  return normalize(add(limb, scale(normal, Math.max(0, least - dot(limb, normal)))));
}
