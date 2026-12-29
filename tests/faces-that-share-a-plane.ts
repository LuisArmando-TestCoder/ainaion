/** @central Finds faces that lie in one another. Two faces in one plane that look the same way and cover the same spot flicker, because the depth of neither wins; two that look at each other are buried between their pieces and are left alone. Triangles are gathered by the plane they lie in, then by the square of that plane they touch, and only those in one square are compared, so a whole palace is searched in a moment. What is told is where, how much, and which two things. */
import { cross, dot, length, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';

export const FACES = { least: 0.05, apart: 0.004, turns: 0.002, square: 4, skips: 0.08 } as const;

export interface Face {
  readonly corners: readonly [Vec3, Vec3, Vec3];
  readonly outward: Vec3;
  readonly look: string;
}

export interface SharedPlane {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly looks: readonly [string, string];
  readonly area: number;
}

type Flat = readonly [number, number];
interface Laid {
  readonly face: Face;
  readonly flat: readonly Flat[];
  readonly normal: Vec3;
  readonly off: number;
}

const areaOf = (points: readonly Flat[]): number => points.reduce((sum, [x, y], index) => {
  const [nextX, nextY] = points[(index + 1) % points.length]!;
  return sum + (x * nextY - nextX * y) / 2;
}, 0);

function clipped(subject: readonly Flat[], by: readonly Flat[]): readonly Flat[] {
  const turn = Math.sign(areaOf(by));
  return by.reduce<readonly Flat[]>((left, [ax, ay], index) => {
    const [bx, by_] = by[(index + 1) % by.length]!;
    const side = ([x, y]: Flat): number => turn * ((bx - ax) * (y - ay) - (by_ - ay) * (x - ax));
    return left.flatMap((point, at): readonly Flat[] => {
      const next = left[(at + 1) % left.length]!;
      const [here, there] = [side(point), side(next)];
      const met: Flat = [point[0] + ((next[0] - point[0]) * here) / (here - there), point[1] + ((next[1] - point[1]) * here) / (here - there)];
      return [...(here >= 0 ? [point] : []), ...(here * there < 0 ? [met] : [])];
    });
  }, subject);
}

function laid(face: Face): Laid | undefined {
  const [a, b, c] = face.corners;
  const across = cross(sub(b, a), sub(c, a));
  if (length(across) / 2 < FACES.least) return undefined;
  const plain = scale(across, 1 / length(across));
  const axis = [0, 1, 2].reduce((most, each) => (Math.abs(plain[each]!) > Math.abs(plain[most]!) + 1e-6 ? each : most), 0);
  const normal = plain[axis]! < 0 ? scale(plain, -1) : plain;
  const flat = face.corners.map((corner): Flat => [corner[(axis + 1) % 3]!, corner[(axis + 2) % 3]!]);
  return { face, flat, normal, off: dot(normal, a) };
}

export function sharedPlanes(faces: readonly Face[]): readonly SharedPlane[] {
  const squares = new Map<string, Laid[]>();
  const found: SharedPlane[] = [];
  for (const each of faces) {
    const one = laid(each);
    if (!one) continue;
    const met = new Set<Laid>();
    const [columns, rows] = [0, 1].map((pick) => one.flat.map((point) => Math.floor(point[pick]! / FACES.square))) as [number[], number[]];
    const way = one.normal.map((part) => Math.round(part / 0.05)).join();
    for (let column = Math.min(...columns); column <= Math.max(...columns); column++) for (let row = Math.min(...rows); row <= Math.max(...rows); row++) {
      for (const layer of [Math.floor(one.off / 0.1), Math.floor(one.off / 0.1) + 1]) {
        const key = `${way}|${layer}|${column}|${row}`;
        const held = squares.get(key);
        if (held) {
          held.forEach((other) => met.add(other));
          held.push(one);
        } else squares.set(key, [one]);
      }
    }
    for (const other of met) {
      if (other.face.look === one.face.look || dot(other.face.outward, one.face.outward) < 0 || Math.abs(other.off - one.off) > FACES.apart || dot(other.normal, one.normal) < 1 - FACES.turns ** 2) continue;
      const common = clipped(one.flat, other.flat);
      const area = common.length > 2 ? Math.abs(areaOf(common)) : 0;
      if (area < FACES.skips) continue;
      const middle = one.face.corners;
      found.push({ at: scale([0, 1, 2].map((pick) => middle.reduce((sum, corner) => sum + corner[pick]!, 0)) as unknown as Vec3, 1 / 3), normal: one.normal, looks: [other.face.look, one.face.look], area });
    }
  }
  return found;
}
