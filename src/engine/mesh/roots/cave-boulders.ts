/** @central The fallen rocks of the rift floor and the deep caves. Each is a round of triangles, squashed, swollen by noise and cut by a few planes as broken limestone is, sunk a little into the ground, in heaps and never on a trail. They join the skin of the roots, so they are drawn as finely, wear the same stone and moss, take the same shadows and are stood on like the ground they lie on. */
import { cross, dot, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { gradientNoise3 } from '../../world/noise.ts';
import type { Candidate, Placed } from '../../world/placement-rules.ts';
import type { RootPlan, Spot } from '../../world/roots/root-plan.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import { rockTriangles } from '../rock-mesh.ts';
import { caveSpots } from './cave-spots.ts';
import type { RootSolid } from './root-mesh.ts';

export const CAVE_BOULDERS = {
  strewn: { perSquare: 0.06, level: 0.7, seed: 1901 },
  heaps: { metres: 11, from: -0.05, to: 0.4, noise: 1907 },
  sizes: [0.2, 1.7],
  small: 5,
  squash: [[0.8, 1.25], [0.55, 0.85], [0.75, 1.1]],
  swells: { often: 1.4, by: 0.28 },
  cuts: { count: 5, at: [0.62, 0.86] },
  sunk: 0.3,
  finerFrom: 0.95,
  offTrail: 1.6,
  yields: 0.35,
} as const;

const B = CAVE_BOULDERS;
const between = ([low, high]: readonly [number, number], share: number): number => low + (high - low) * share;

interface Round {
  readonly corners: readonly Vec3[];
  readonly triangles: readonly number[];
}

function sharedRound(splits: number): Round {
  const flat = rockTriangles(splits);
  const known = new Map<string, number>();
  const corners: Vec3[] = [];
  const triangles = Array.from({ length: flat.length / 3 }, (_, index): number => {
    const corner: Vec3 = [flat[index * 3]!, flat[index * 3 + 1]!, flat[index * 3 + 2]!];
    const key = corner.map((metres) => Math.round(metres * 1e4)).join();
    const met = known.get(key);
    if (met !== undefined) return met;
    known.set(key, corners.length);
    return corners.push(corner) - 1;
  });
  return { corners, triangles };
}

const [PLAIN, FINER] = [sharedRound(1), sharedRound(2)];

function normalsOf(corners: readonly Vec3[], triangles: readonly number[]): readonly Vec3[] {
  const sums = corners.map((): [number, number, number] => [0, 0, 0]);
  for (let at = 0; at < triangles.length; at += 3) {
    const [a, b, c] = [triangles[at]!, triangles[at + 1]!, triangles[at + 2]!];
    const face = cross(sub(corners[b]!, corners[a]!), sub(corners[c]!, corners[a]!));
    for (const corner of [a, b, c]) for (let axis = 0; axis < 3; axis++) sums[corner]![axis]! += face[axis]!;
  }
  return sums.map(normalize);
}

export function boulderAt(at: Spot, size: number, dice: () => number): { readonly corners: readonly Vec3[]; readonly normals: readonly Vec3[]; readonly triangles: readonly number[] } {
  const { corners, triangles } = size > B.finerFrom ? FINER : PLAIN;
  const squash = B.squash.map((range) => between(range, dice()));
  const [turn, own] = [dice() * 2 * Math.PI, dice() * 97];
  const cuts = Array.from({ length: B.cuts.count }, () => ({ way: normalize([dice() - 0.5, dice() - 0.35, dice() - 0.5]), at: between(B.cuts.at, dice()) }));
  const shaped = corners.map((way): Vec3 => {
    const { often, by } = B.swells;
    const swollen = scale(way, 1 + by * gradientNoise3(way[0] * often + own, way[1] * often, way[2] * often, B.strewn.seed));
    const cut = cuts.reduce((spot, plane) => sub(spot, scale(plane.way, Math.max(0, dot(spot, plane.way) - plane.at))), swollen);
    const [x, y, z] = cut.map((share, axis) => share * squash[axis]! * size) as unknown as Vec3;
    return [at[0] + x * Math.cos(turn) - z * Math.sin(turn), at[1] + y + size * squash[1]! * (1 - 2 * B.sunk), at[2] + x * Math.sin(turn) + z * Math.cos(turn)];
  });
  return { corners: shaped, normals: normalsOf(shaped, triangles), triangles };
}

export function* boulderSpots(plan: RootPlan, ground: RootSolid): Generator<Candidate> {
  const dice = diceOf(B.strewn.seed, 7);
  const { metres, from, to, noise } = B.heaps;
  for (const { at, on, toTrail } of caveSpots(plan, ground, B.strewn)) {
    const heaped = (gradientNoise3(at[0] / metres, at[1] / metres, at[2] / metres, noise) - from) / (to - from);
    const size = between(B.sizes, dice() ** B.small);
    if (dice() <= heaped && toTrail >= size * B.offTrail + 1) yield { spot: at, ground: on, size };
  }
}

export function caveBoulders(placed: readonly Placed[]): RootSolid {
  const [corners, normals, triangles]: [number[], number[], number[]] = [[], [], []];
  placed.filter(({ kind }) => kind === 'fallen rock').forEach(({ spot, size }, index) => {
    const first = corners.length / 3;
    const boulder = boulderAt(spot, size, diceOf(B.strewn.seed, 11 + index));
    for (const corner of boulder.corners) corners.push(...corner);
    for (const normal of boulder.normals) normals.push(...normal);
    for (const corner of boulder.triangles) triangles.push(first + corner);
  });
  return { corners: Float32Array.from(corners), normals: Float32Array.from(normals), triangles: Uint32Array.from(triangles) };
}
