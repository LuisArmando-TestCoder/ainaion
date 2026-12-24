/** @central Solid things as boxes that may lie at any angle and have rounded edges: how far a point is from them and which way leads out. A rod is a box with no width and a round edge. Many of them are kept as bare numbers, because a flock asks thousands of times a second. */
import { anyPerpendicular, cross, length, mix, normalize, scale, sub, type Vec3 } from './vec3.ts';

export interface Block {
  readonly centre: Vec3;
  readonly axes: readonly [Vec3, Vec3, Vec3];
  readonly half: Vec3;
  readonly round: number;
}

export interface Rod {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly fromRadius: number;
  readonly toRadius: number;
}

export interface Nearest {
  readonly block: number;
  readonly gap: number;
}

export interface Blocks {
  readonly each: readonly Block[];
  readonly gap: (block: number, x: number, y: number, z: number) => number;
  readonly within: (at: Vec3, metres: number) => readonly number[];
  readonly closest: (at: Vec3, metres: number, slack: number) => readonly number[];
  readonly nearest: (at: Vec3, among: readonly number[]) => Nearest | undefined;
  readonly wayOut: (at: Vec3, block: number) => Vec3;
}

const FLOATS = 17;
const REACH = 16;

export function blockOfRod({ from, to, fromRadius, toRadius }: Rod): Block {
  const line = sub(to, from);
  const size = length(line);
  const along = size > 0 ? scale(line, 1 / size) : normalize(from);
  const aside = anyPerpendicular(along);
  return { centre: mix(from, to, 0.5), axes: [along, aside, cross(along, aside)], half: [size / 2, 0, 0], round: Math.max(fromRadius, toRadius) };
}

export function blocksOf(each: readonly Block[]): Blocks {
  const data = new Float64Array(each.length * FLOATS);
  each.forEach(({ centre, axes, half, round }, index) => data.set([...centre, ...axes[0], ...axes[1], ...axes[2], ...half, round, length(half) + round], index * FLOATS));

  const beyondFace = (at: number, axis: number, dx: number, dy: number, dz: number): number => {
    const row = at + 3 + axis * 3;
    return Math.abs(dx * data[row]! + dy * data[row + 1]! + dz * data[row + 2]!) - data[at + 12 + axis]!;
  };
  const gap = (block: number, x: number, y: number, z: number): number => {
    const at = block * FLOATS;
    const [dx, dy, dz] = [x - data[at]!, y - data[at + 1]!, z - data[at + 2]!];
    const a = beyondFace(at, 0, dx, dy, dz);
    const b = beyondFace(at, 1, dx, dy, dz);
    const c = beyondFace(at, 2, dx, dy, dz);
    const outside = Math.sqrt(Math.max(a, 0) ** 2 + Math.max(b, 0) ** 2 + Math.max(c, 0) ** 2);
    return outside + Math.min(Math.max(a, b, c), 0) - data[at + 15]!;
  };
  const isAround = (block: number, x: number, y: number, z: number, metres: number): boolean => {
    const at = block * FLOATS;
    const far = data[at + REACH]! + metres;
    return (x - data[at]!) ** 2 + (y - data[at + 1]!) ** 2 + (z - data[at + 2]!) ** 2 < far * far;
  };

  return {
    each,
    gap,
    within: ([x, y, z], metres) => {
      const near: number[] = [];
      for (let block = 0; block < each.length; block++) if (isAround(block, x, y, z, metres) && gap(block, x, y, z) < metres) near.push(block);
      return near;
    },
    closest: ([x, y, z], metres, slack) => {
      const near: number[] = [];
      const gaps: number[] = [];
      let least = metres;
      for (let block = 0; block < each.length; block++) {
        if (!isAround(block, x, y, z, Math.min(metres, least + slack))) continue;
        const here = gap(block, x, y, z);
        near.push(block);
        gaps.push(here);
        least = Math.min(least, here);
      }
      return near.filter((_, index) => gaps[index]! < Math.min(metres, least + slack));
    },
    nearest: ([x, y, z], among) => {
      let best = -1;
      let least = Infinity;
      for (const block of among) {
        if (block >= each.length) continue;
        const here = gap(block, x, y, z);
        if (here < least) [best, least] = [block, here];
      }
      return best < 0 ? undefined : { block: best, gap: least };
    },
    wayOut: ([x, y, z], block) => {
      const at = block * FLOATS;
      const [dx, dy, dz] = [x - data[at]!, y - data[at + 1]!, z - data[at + 2]!];
      const a = beyondFace(at, 0, dx, dy, dz);
      const b = beyondFace(at, 1, dx, dy, dz);
      const c = beyondFace(at, 2, dx, dy, dz);
      const farthest = Math.max(a, b, c);
      const push = (metres: number): number => (farthest > 0 ? Math.max(metres, 0) : metres === farthest ? 1 : 0);
      const signed = (axis: number, metres: number): number => {
        const row = at + 3 + axis * 3;
        return dx * data[row]! + dy * data[row + 1]! + dz * data[row + 2]! < 0 ? -metres : metres;
      };
      const [alongA, alongB, alongC] = [signed(0, push(a)), signed(1, push(b)), signed(2, push(c))];
      const part = (axis: number): number => alongA * data[at + 3 + axis]! + alongB * data[at + 6 + axis]! + alongC * data[at + 9 + axis]!;
      return normalize([part(0), part(1), part(2)]);
    },
  };
}
