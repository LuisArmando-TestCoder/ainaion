/** @central Rocks that broke off and fell. Each is a round of triangles, squashed, swollen by noise and cut by a few planes as broken stone is, then laid with the layers of its `form` (mappings/geometry), as many of them as its triangles can carry, and sunk a little into the ground and lying in heaps. The `BrokenRockLook` says how large, how squashed and how cut they are. It knows no place: it takes the spots it is offered and gives back meshes. */
import { courseAt, keptByCourses, type Relief, type StoneForm, stoneRelief } from '../../mappings/geometry/index.ts';
import { cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Dice, diceOf } from '../../world/dice.ts';
import { gradientNoise3 } from '../../world/noise.ts';
import type { Candidate, Placed } from '../../world/placement-rules.ts';
import { rockTriangles } from '../rock-mesh.ts';
import type { MeshSpot, Strewn } from './mesh-spots.ts';

type Range = readonly [least: number, most: number];

export interface BrokenRockLook {
  readonly strewn: Strewn;
  readonly heaps: { readonly metres: number; readonly from: number; readonly to: number; readonly noise: number };
  readonly sizes: Range;
  readonly small: number;
  readonly squash: readonly [Range, Range, Range];
  readonly swells: { readonly often: number; readonly by: number };
  readonly cuts: { readonly count: number; readonly at: Range };
  readonly sunk: number;
  readonly finerFrom: readonly [finer: number, finest: number];
  readonly form: StoneForm;
  readonly offPath: number;
}

export interface RockShape {
  readonly corners: readonly Vec3[];
  readonly normals: readonly Vec3[];
  readonly triangles: readonly number[];
}

export interface RockMesh {
  readonly corners: Float32Array<ArrayBuffer>;
  readonly normals: Float32Array<ArrayBuffer>;
  readonly triangles: Uint32Array<ArrayBuffer>;
}

const between = ([low, high]: Range, share: number): number => low + (high - low) * share;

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

const ROUNDS = [1, 2, 3].map(sharedRound);
const ALWAYS = { first: 0, last: 0 } as const;

const apartOn = ({ corners, triangles }: Round): number => distanceBetween(corners[triangles[0]!]!, corners[triangles[1]!]!);

const layersOn = (form: StoneForm, own: number, round: Round): ((spot: Vec3) => number) => {
  const relief = stoneRelief(keptByCourses(form, apartOn(round)), ALWAYS);
  const felt: Relief = { whole: 0, lasting: 0 };
  return (at) => relief({ at, course: courseAt(form.courses, at, own), own }, felt).whole - form.sunk;
};

function normalsOf(corners: readonly Vec3[], triangles: readonly number[]): readonly Vec3[] {
  const sums = corners.map((): [number, number, number] => [0, 0, 0]);
  for (let at = 0; at < triangles.length; at += 3) {
    const [a, b, c] = [triangles[at]!, triangles[at + 1]!, triangles[at + 2]!];
    const face = cross(sub(corners[b]!, corners[a]!), sub(corners[c]!, corners[a]!));
    for (const corner of [a, b, c]) for (let axis = 0; axis < 3; axis++) sums[corner]![axis]! += face[axis]!;
  }
  return sums.map(normalize);
}

export function brokenRock(look: BrokenRockLook, at: Vec3, size: number, dice: Dice): RockShape {
  const round = ROUNDS[look.finerFrom.filter((from) => size > from).length]!;
  const { corners, triangles } = round;
  const squash = look.squash.map((range) => between(range, dice()));
  const [turn, own] = [dice() * 2 * Math.PI, dice() * 97];
  const cuts = Array.from({ length: look.cuts.count }, () => ({ way: normalize([dice() - 0.5, dice() - 0.35, dice() - 0.5]), at: between(look.cuts.at, dice()) }));
  const layersAt = layersOn(look.form, own / 97, round);
  const shaped = corners.map((way): Vec3 => {
    const { often, by } = look.swells;
    const swollen = scale(way, 1 + by * gradientNoise3(way[0] * often + own, way[1] * often, way[2] * often, look.strewn.seed));
    const cut = cuts.reduce((spot, plane) => sub(spot, scale(plane.way, Math.max(0, dot(spot, plane.way) - plane.at))), swollen);
    const layered = scale(cut, 1 + layersAt(cut));
    const [x, y, z] = layered.map((share, axis) => share * squash[axis]! * size) as unknown as Vec3;
    return [at[0] + x * Math.cos(turn) - z * Math.sin(turn), at[1] + y + size * squash[1]! * (1 - 2 * look.sunk), at[2] + x * Math.sin(turn) + z * Math.cos(turn)];
  });
  return { corners: shaped, normals: normalsOf(shaped, triangles), triangles };
}

export function* brokenRockSpots({ strewn, heaps, sizes, small, offPath }: BrokenRockLook, spots: Iterable<MeshSpot>): Generator<Candidate> {
  const dice = diceOf(strewn.seed, 7);
  const { metres, from, to, noise } = heaps;
  for (const { at, on, toPath } of spots) {
    const heaped = (gradientNoise3(at[0] / metres, at[1] / metres, at[2] / metres, noise) - from) / (to - from);
    const size = between(sizes, dice() ** small);
    if (dice() <= heaped && toPath >= size * offPath + 1) yield { spot: at, ground: on, size };
  }
}

export function brokenRocks(look: BrokenRockLook, placed: readonly Placed[]): RockMesh {
  const [corners, normals, triangles]: [number[], number[], number[]] = [[], [], []];
  placed.forEach(({ spot, size }, index) => {
    const first = corners.length / 3;
    const rock = brokenRock(look, spot, size, diceOf(look.strewn.seed, 11 + index));
    for (const corner of rock.corners) corners.push(...corner);
    for (const normal of rock.normals) normals.push(...normal);
    for (const corner of rock.triangles) triangles.push(first + corner);
  });
  return { corners: Float32Array.from(corners), normals: Float32Array.from(normals), triangles: Uint32Array.from(triangles) };
}
