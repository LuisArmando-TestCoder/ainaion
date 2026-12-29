/** @central One crystal and how several share a root. A cluster is what is looked for in the picture and drawn as one, so it holds the crystals that stand close together. `standsClear` says whether a crystal keeps out of the upright bodies near it, foot, tip and all between. `clusterFrom` grows one on any ground, wall or roof: a tallest crystal along the way the ground faces, and lesser ones that lean out round it. */
import { add, anyPerpendicular, cross, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import type { CrystalSort } from './crystal-matter.ts';

export interface Crystal {
  readonly foot: Vec3;
  readonly toward: Vec3;
  readonly tall: number;
  readonly girth: number;
}

export interface CrystalCluster {
  readonly crystals: readonly Crystal[];
  readonly sort: CrystalSort;
  readonly room: number;
  readonly light: Vec3;
}

export interface ClusterPlan {
  readonly lesser: number;
  readonly aside: number;
  readonly leans: readonly [number, number];
  readonly tall: readonly [number, number];
  readonly girth: readonly [number, number];
}

export interface UprightBody {
  readonly x: number;
  readonly z: number;
  readonly girth: number;
}

export function standsClear({ foot, toward, tall, girth }: Crystal, bodies: readonly UprightBody[]): boolean {
  const [x, , z] = normalize(toward);
  return bodies.every((body) => {
    const [awayX, awayZ] = [body.x - foot[0], body.z - foot[2]];
    const level = x * x + z * z;
    const along = level < 1e-9 ? 0 : Math.min(Math.max((awayX * x + awayZ * z) / level, 0), tall);
    return Math.hypot(awayX - x * along, awayZ - z * along) >= body.girth + girth;
  });
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

export function clusterFrom({ lesser, aside, leans, tall, girth }: ClusterPlan, { foot, along, size }: { readonly foot: Vec3; readonly along: Vec3; readonly size: number }, dice: () => number): readonly Crystal[] {
  const within = ([from, to]: readonly [number, number]): number => from + (to - from) * dice();
  const [right, over] = [normalize(anyPerpendicular(along)), normalize(cross(along, anyPerpendicular(along)))];
  const greatest: Crystal = { foot, toward: along, tall: size, girth: size * girth[1] };
  return [greatest, ...Array.from({ length: lesser }, (_, index): Crystal => {
    const turn = index * GOLDEN + dice();
    const out = add(scale(right, Math.cos(turn)), scale(over, Math.sin(turn)));
    return { foot: add(foot, scale(out, aside * size)), toward: normalize(add(along, scale(out, within(leans)))), tall: size * within(tall), girth: size * within(girth) };
  })];
}
