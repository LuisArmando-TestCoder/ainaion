/** @central The oaks that have fallen: how long and thick one is, how it lies on the ground, and how high it is under anyone's feet. A fallen oak is a straight log with a middle and a way it points; physics/fallen-oaks.ts makes it a rigid body while the being is near, and every picture and every footstep reads the same `Lying`. */
import { add, cross, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';

export const FALLEN_OAK = { half: 3.5, girth: 0.42, tapers: 0.3, clears: 0.1, stem: 3.6, perSquare: 0.0045, caught: 0.4, sees: 6 } as const;

export interface Lying {
  readonly middle: Vec3;
  readonly along: Vec3;
  readonly half: number;
  readonly girth: number;
}

export interface NearestOnLog {
  readonly at: Vec3;
  readonly share: number;
  readonly aside: number;
}

export const logOf = (size: number): Pick<Lying, 'half' | 'girth'> => ({ half: FALLEN_OAK.half * size, girth: FALLEN_OAK.girth * size * (1 - FALLEN_OAK.tapers / 2) });

export const endsOf = ({ middle, along, half }: Lying): readonly [Vec3, Vec3] => [sub(middle, scale(along, half)), add(middle, scale(along, half))];

export function lyingBetween(from: Vec3, to: Vec3, girth: number): Lying {
  const way = sub(to, from);
  return { middle: scale(add(from, to), 0.5), along: normalize(way), half: Math.hypot(...way) / 2, girth };
}

export function laidDown(foot: Vec3, heading: Vec3, size: number, caught: number, groundAt: (up: Vec3) => number): Lying {
  const { half, girth } = logOf(size);
  const flat = normalize(tangentPart(heading, normalize(foot)));
  const [from, to] = [-half, half].map((aside) => {
    const up = normalize(add(foot, scale(flat, aside)));
    return scale(up, groundAt(up) + girth + (aside > 0 ? caught : 0));
  }) as [Vec3, Vec3];
  return { ...lyingBetween(from, to, girth), half };
}

export function nearestOnLog({ middle, along, half }: Lying, point: Vec3): NearestOnLog {
  const up = normalize(point);
  const [flat, away] = [tangentPart(along, up), tangentPart(sub(point, middle), up)];
  const share = Math.max(-half, Math.min(half, dot(away, flat) / Math.max(dot(flat, flat), 1e-6)));
  const at = add(middle, scale(along, share));
  return { at, share, aside: Math.hypot(...tangentPart(sub(point, at), up)) };
}

export function logTopAt(log: Lying, up: Vec3): number {
  const { at, aside } = nearestOnLog(log, scale(normalize(up), Math.hypot(...log.middle)));
  return aside < log.girth ? Math.hypot(...at) + Math.sqrt(log.girth ** 2 - aside ** 2) : Number.NEGATIVE_INFINITY;
}

export const sideOf = ({ along }: Lying, up: Vec3): Vec3 => normalize(cross(up, along));
