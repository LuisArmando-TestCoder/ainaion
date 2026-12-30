/** @central A worn body with far fewer corners, for people so far away that a corner every few centimetres is all a picture can show. Corners of the full body that lie in the same small cube and hang on the same bone become one, which keeps the colour, the bones and the weights of the corner nearest to their middle. */
import { mappedPatiently, type Patient } from '../math/patience.ts';
import { distanceBetween, normalize, scale, add, type Vec3 } from '../math/vec3.ts';
import { FIGURE_VERTEX_BYTES, type FigureMesh, restNormals } from './figure-mesh.ts';
import type { Influence } from './skinning.ts';

export interface PlainCorner {
  readonly place: Vec3;
  readonly normal: Vec3;
  readonly colour: readonly number[];
  readonly influence: Influence;
}

export interface PlainFigure {
  readonly corners: readonly PlainCorner[];
  readonly triangles: readonly number[];
}

const INFLUENCES = 4;
const [JOINTS_AT, WEIGHTS_AT] = [4, 8];
const FULL_WEIGHT = 255;

const mean = (all: readonly Vec3[]): Vec3 => scale(all.reduce((sum, each) => add(sum, each), [0, 0, 0] as Vec3), 1 / all.length);

const PAUSES_EVERY = 1500;

export function* plainFigurePatiently(mesh: FigureMesh, metres: number): Patient<PlainFigure> {
  const normals = restNormals(mesh);
  yield;
  const at = (data: Float32Array, vertex: number): Vec3 => [data[vertex * 3]!, data[vertex * 3 + 1]!, data[vertex * 3 + 2]!];
  const bytes = (vertex: number, from: number): Uint8Array => mesh.attributes.subarray(vertex * FIGURE_VERTEX_BYTES + from, vertex * FIGURE_VERTEX_BYTES + from + INFLUENCES);
  const heaviest = (vertex: number): number => {
    const weights = bytes(vertex, WEIGHTS_AT);
    return bytes(vertex, JOINTS_AT)[weights.indexOf(Math.max(...weights))]!;
  };
  const clusters = new Map<string, number[]>();
  const clusterOf: string[] = [];
  for (let vertex = 0; vertex < mesh.vertexCount; vertex++) {
    const key = [...at(mesh.positions, vertex).map((value) => Math.floor(value / metres)), heaviest(vertex)].join();
    const members = clusters.get(key) ?? [];
    members.push(vertex);
    clusters.set(key, members);
    clusterOf.push(key);
    if (vertex % PAUSES_EVERY === 0) yield;
  }
  const numbers = new Map([...clusters.keys()].map((key, index) => [key, index]));
  const corners = yield* mappedPatiently([...clusters.values()], (members): PlainCorner => {
    const place = mean(members.map((vertex) => at(mesh.positions, vertex)));
    const [nearest] = members.toSorted((a, b) => distanceBetween(at(mesh.positions, a), place) - distanceBetween(at(mesh.positions, b), place)) as [number];
    const summed = mean(members.map((vertex) => at(normals, vertex)));
    return {
      place,
      normal: Math.hypot(...summed) > 1e-3 ? normalize(summed) : at(normals, nearest),
      colour: [...bytes(nearest, 0)],
      influence: { bones: [...bytes(nearest, JOINTS_AT)], weights: [...bytes(nearest, WEIGHTS_AT)].map((weight) => weight / FULL_WEIGHT) },
    };
  });
  const triangles = new Map<string, readonly number[]>();
  for (let t = 0; t < mesh.indexCount; t += 3) {
    const triangle = [...mesh.indices.subarray(t, t + 3)].map((vertex) => numbers.get(clusterOf[vertex]!)!);
    if (new Set(triangle).size === 3) triangles.set(triangle.toSorted((a, b) => a - b).join(), triangle);
    if (t % (PAUSES_EVERY * 3) === 0) yield;
  }
  return { corners, triangles: [...triangles.values()].flat() };
}
