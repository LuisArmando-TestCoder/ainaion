/** @central How far a finished mesh really reaches, read from its own corners. What is drawn is judged by these balls and never by a number somebody typed, so a mesh that grows can never vanish while part of it still shows. What turns about its own foot, as plants do, is measured by an upright ball, whose middle stands over that foot. A long mesh is sliced along its way, so only the slices in view are drawn. */
import { add, cross, normalize, scale, type Vec3 } from '../math/vec3.ts';

export interface MeshBall {
  readonly middle: Vec3;
  readonly reach: number;
}

const CORNERS = 3;

export function farthestFrom(middle: Vec3, corners: ArrayLike<number>, floats: number): number {
  let most = 0;
  for (let at = 0; at < corners.length; at += floats) most = Math.max(most, Math.hypot(corners[at]! - middle[0], corners[at + 1]! - middle[1], corners[at + 2]! - middle[2]));
  return most;
}

export function ballOf(corners: ArrayLike<number>, floats: number): MeshBall {
  if (corners.length === 0) return { middle: [0, 0, 0], reach: 0 };
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let at = 0; at < corners.length; at += floats) for (let axis = 0; axis < 3; axis++) {
    low[axis] = Math.min(low[axis]!, corners[at + axis]!);
    high[axis] = Math.max(high[axis]!, corners[at + axis]!);
  }
  const middle = low.map((value, axis) => (value + high[axis]!) / 2) as unknown as Vec3;
  return { middle, reach: farthestFrom(middle, corners, floats) };
}

export interface Standing {
  readonly foot: Vec3;
  readonly ahead: Vec3;
}

export function standingBall(corners: ArrayLike<number>, floats: number, { foot, ahead }: Standing): MeshBall {
  const { middle: [x, y, z], reach } = ballOf(corners, floats);
  const up = normalize(foot);
  return { middle: add(foot, add(scale(ahead, x), add(scale(up, y), scale(cross(ahead, up), z)))), reach };
}

export interface GrownPoints {
  readonly data: ArrayLike<number>;
  readonly floats: number;
  readonly longAt?: number;
}

export interface UprightBall {
  readonly height: number;
  readonly reach: number;
}

export function uprightBall(grown: readonly GrownPoints[]): UprightBall {
  let [low, high, reach] = [Infinity, -Infinity, 0];
  const each = (visit: (x: number, y: number, z: number, long: number) => void): void => grown.forEach(({ data, floats, longAt }) => {
    for (let at = 0; at < data.length; at += floats) visit(data[at]!, data[at + 1]!, data[at + 2]!, longAt === undefined ? 0 : data[at + longAt]!);
  });
  each((_, y) => {
    low = Math.min(low, y);
    high = Math.max(high, y);
  });
  const height = low > high ? 0 : (low + high) / 2;
  each((x, y, z, long) => {
    reach = Math.max(reach, Math.hypot(x, y - height, z) + long);
  });
  return { height, reach };
}

export function joined(pieces: readonly Float32Array<ArrayBuffer>[]): Float32Array<ArrayBuffer> {
  const whole = new Float32Array(pieces.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  pieces.forEach((piece) => {
    whole.set(piece, at);
    at += piece.length;
  });
  return whole;
}

export function slicedBy(mesh: Float32Array<ArrayBuffer>, floats: number, sliceOf: (triangleAt: number) => number): readonly Float32Array<ArrayBuffer>[] {
  const triangle = floats * CORNERS;
  const slices = new Map<number, [from: number, to: number][]>();
  for (let at = 0; at < mesh.length; at += triangle) {
    const slice = sliceOf(at);
    const runs = slices.get(slice) ?? [];
    const last = runs.at(-1);
    if (last?.[1] === at) last[1] += triangle;
    else runs.push([at, at + triangle]);
    slices.set(slice, runs);
  }
  return [...slices.values()].map((runs) => joined(runs.map(([from, to]) => mesh.subarray(from, to))));
}

export const slicedAlong = (mesh: Float32Array<ArrayBuffer>, floats: number, metres: number): readonly Float32Array<ArrayBuffer>[] => slicedBy(mesh, floats, (at) => Math.floor((mesh[at]! + mesh[at + floats]!) / 2 / metres));
