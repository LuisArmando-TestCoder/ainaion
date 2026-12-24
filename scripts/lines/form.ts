/** @central What the menu's line pictures are assembled from: corners that may move through a round of frames, the faces between them, and the lines worth drawing. A mesh becomes a form by welding its corners; a drawn line is a form without faces. */
import { cross, dot, length, normalize, sub, type Vec3 } from '../../src/engine/math/vec3.ts';
import { edgesOf, type Face, type Form, type Line } from '../../src/app/pictures/line-form.ts';

export { type Face, type Form, type Line };
export const FRAMES = 12;
export const round = <T>(at: (share: number, index: number) => T, count: number = FRAMES): readonly T[] => Array.from({ length: count }, (_, index) => at(index / count, index));
export const listed = <T>(count: number, at: (share: number, index: number) => T): readonly T[] => Array.from({ length: count }, (_, index) => at(count > 1 ? index / (count - 1) : 0, index));

export function welded(points: readonly Vec3[], indices: ArrayLike<number>, grain = 1e-4): Form & { readonly first: readonly number[] } {
  const seen = new Map<string, number>();
  const first: number[] = [];
  const spot = points.map((point, index) => {
    const key = point.map((value) => Math.round(value / grain)).join();
    const known = seen.get(key);
    if (known !== undefined) return known;
    seen.set(key, first.length);
    return first.push(index) - 1;
  });
  const faces: Face[] = [];
  for (let at = 0; at < indices.length; at += 3) {
    const face: Face = [spot[indices[at]!]!, spot[indices[at + 1]!]!, spot[indices[at + 2]!]!];
    if (new Set(face).size === 3) faces.push(face);
  }
  return { frames: [first.map((index) => points[index]!)], faces, lines: [], first };
}

export const strided = (values: ArrayLike<number>, stride: number): readonly Vec3[] => Array.from({ length: values.length / stride }, (_, row): Vec3 => [values[row * stride]!, values[row * stride + 1]!, values[row * stride + 2]!]);

export function faceNormal(points: readonly Vec3[], [a, b, c]: Face): Vec3 {
  return cross(sub(points[b]!, points[a]!), sub(points[c]!, points[a]!));
}

export function outward(form: Form): Form {
  const parent = form.frames[0]!.map((_, index) => index);
  const rootOf = (index: number): number => {
    let at = index;
    while (parent[at] !== at) at = parent[at] = parent[parent[at]!]!;
    return at;
  };
  for (const [a, b, c] of form.faces) [b, c].forEach((other) => (parent[rootOf(other)] = rootOf(a)));
  const volume = new Map<number, number>();
  const points = form.frames[0]!;
  for (const face of form.faces) {
    const [a, b, c] = face.map((corner) => points[corner]!) as [Vec3, Vec3, Vec3];
    const root = rootOf(face[0]);
    const from = points[root]!;
    volume.set(root, (volume.get(root) ?? 0) + dot(sub(a, from), cross(sub(b, from), sub(c, from))));
  }
  return { ...form, faces: form.faces.map((face) => (volume.get(rootOf(face[0]))! < 0 ? [face[0], face[2], face[1]] : face)) };
}

export function withCreases(form: Form, degrees = 0): Form {
  const points = form.frames[0]!;
  const units = form.faces.map((face) => normalize(faceNormal(points, face)));
  const flat = Math.cos((degrees * Math.PI) / 180);
  const kept = [...edgesOf(form.faces).values()].filter(({ sides }) => sides.length !== 2 || degrees === 0 || dot(units[sides[0]!]!, units[sides[1]!]!) < flat);
  return { ...form, lines: [...form.lines, ...kept.map(({ line }) => line)] };
}

export function joined(...forms: readonly Form[]): Form {
  const count = Math.max(...forms.map(({ frames }) => frames.length));
  let first = 0;
  const shifted = forms.map((form) => {
    const by = first;
    first += form.frames[0]!.length;
    return { faces: form.faces.map(([a, b, c]): Face => [a + by, b + by, c + by]), lines: form.lines.map(([a, b]): Line => [a + by, b + by]) };
  });
  return {
    frames: Array.from({ length: count }, (_, frame) => forms.flatMap(({ frames }) => frames[Math.floor((frame * frames.length) / count)]!)),
    faces: shifted.flatMap(({ faces }) => faces),
    lines: shifted.flatMap(({ lines }) => lines),
  };
}

export type Move = (point: Vec3) => Vec3;

export const moved = (form: Form, move: Move): Form => ({ ...form, frames: form.frames.map((points) => points.map(move)) });

export function moving(form: Form, move: (share: number) => Move, count = FRAMES): Form {
  return { ...form, frames: round((share, frame) => form.frames[Math.floor((frame * form.frames.length) / count)]!.map(move(share)), count) };
}

export interface Placing {
  readonly at?: Vec3;
  readonly size?: number;
  readonly turn?: number;
  readonly pitch?: number;
  readonly roll?: number;
}

export function placing({ at = [0, 0, 0], size = 1, turn = 0, pitch = 0, roll = 0 }: Placing): Move {
  const [ct, st, cp, sp, cr, sr] = [Math.cos(turn), Math.sin(turn), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  return ([x, y, z]) => {
    const [rx, ry] = [x * cr - y * sr, x * sr + y * cr];
    const [py, pz] = [ry * cp - z * sp, ry * sp + z * cp];
    return [at[0] + size * (rx * ct + pz * st), at[1] + size * py, at[2] + size * (pz * ct - rx * st)];
  };
}

export const placed = (form: Form, spot: Placing): Form => moved(form, placing(spot));

export function bounds(form: Form): { readonly low: Vec3; readonly high: Vec3; readonly middle: Vec3 } {
  const [low, high]: [number[], number[]] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (const points of form.frames) for (const point of points) point.forEach((value, axis) => ((low[axis] = Math.min(low[axis]!, value)), (high[axis] = Math.max(high[axis]!, value))));
  return { low: low as unknown as Vec3, high: high as unknown as Vec3, middle: low.map((value, axis) => (value + high[axis]!) / 2) as unknown as Vec3 };
}

export function standing(form: Form, tall = 1): Form {
  const { low, high, middle } = bounds(form);
  const size = tall / (high[1] - low[1]);
  return moved(form, ([x, y, z]) => [(x - middle[0]) * size, (y - low[1]) * size, (z - middle[2]) * size]);
}

export function centred(form: Form, wide = 2): Form {
  const { low, high, middle } = bounds(form);
  const size = wide / Math.max(...high.map((value, axis) => value - low[axis]!));
  return moved(form, (point) => point.map((value, axis) => (value - middle[axis]!) * size) as unknown as Vec3);
}

export function strand(points: readonly Vec3[], isClosed = false): Form {
  const lines = points.slice(1).map((_, index): Line => [index, index + 1]);
  return { frames: [points], faces: [], lines: isClosed ? [...lines, [points.length - 1, 0]] : lines };
}

export const strandMoving = (at: (share: number) => readonly Vec3[], isClosed = false): Form => ({ ...strand(at(0), isClosed), frames: round(at) });

export const longest = (points: readonly Vec3[]): number => Math.max(...points.map(length));
