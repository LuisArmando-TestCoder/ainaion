/** @central How the layers of one cloth stay apart where it lies on itself. Every point keeps a ball of room round it, wide enough that no point of another layer finds a way between four neighbours, so a layer cannot slip through and no side has to be remembered. Once a step the pairs are found that could meet before the next one; in the small steps within only those are asked. Points near one another along the cloth itself are never asked. Two layers that meet are stopped at once but part slowly, so nothing springs open. */
import { CLOTH_NET, type ClothNet } from './net.ts';

export const LAYERS_APART = { ball: 0.78, looks: 0.9, parts: 0.0008 } as const;

export interface LayersApart {
  readonly find: (at: Float64Array) => void;
  readonly keep: (at: Float64Array, before: Float64Array, light: Float64Array, friction: number) => void;
}

interface NearAlong {
  readonly has: (one: number, other: number) => boolean;
}

function nearAlong(points: number, triangles: Uint32Array): NearAlong {
  const beside = Array.from({ length: points }, () => new Set<number>());
  for (let t = 0; t < triangles.length; t += 3) for (let one = 0; one < 3; one++) for (let other = 0; other < 3; other++) beside[triangles[t + one]!]!.add(triangles[t + other]!);
  const bits = new Uint8Array(Math.ceil((points * points) / 8));
  const mark = (bit: number): void => void (bits[bit >> 3]! |= 1 << (bit & 7));
  for (let point = 0; point < points; point++) {
    let ring = new Set([point]);
    for (let step = 0; step < CLOTH_NET.apart; step++) ring = new Set([...ring].flatMap((each) => [...beside[each]!]));
    for (const each of ring) mark(point * points + each);
  }
  return { has: (one, other) => (bits[(one * points + other) >> 3]! & (1 << ((one * points + other) & 7))) !== 0 };
}

export function createLayersApart({ points, pointOf, triangles, cell }: Pick<ClothNet, 'points' | 'pointOf' | 'triangles' | 'cell'>, thick: number): LayersApart {
  const along = nearAlong(points, triangles.map((corner) => pointOf[corner]!));
  const gap = Math.max(thick, cell * LAYERS_APART.ball);
  const room = gap + cell * LAYERS_APART.looks;
  const buckets = 2 ** Math.ceil(Math.log2(points * 2));
  const counts = new Int32Array(buckets + 1);
  const sorted = new Int32Array(points);
  const keys = new Int32Array(points);
  const cells = new Int32Array(points * 3);
  let pairs: number[] = [];

  const bucketOf = (x: number, y: number, z: number): number => (Math.imul(x, 92837111) ^ Math.imul(y, 689287499) ^ Math.imul(z, 283923481)) & (buckets - 1);

  const sort = (at: Float64Array): void => {
    counts.fill(0);
    for (let point = 0; point < points; point++) {
      for (let axis = 0; axis < 3; axis++) cells[point * 3 + axis] = Math.floor((at[point * 3 + axis]! - at[axis]!) / room);
      keys[point] = bucketOf(cells[point * 3]!, cells[point * 3 + 1]!, cells[point * 3 + 2]!);
      counts[keys[point]!]! += 1;
    }
    for (let bucket = 1; bucket <= buckets; bucket++) counts[bucket]! += counts[bucket - 1]!;
    for (let point = 0; point < points; point++) sorted[--counts[keys[point]!]!] = point;
  };

  return {
    find: (at) => {
      pairs = [];
      sort(at);
      for (let point = 0; point < points; point++) {
        const k = point * 3;
        for (let i = cells[k]! - 1; i <= cells[k]! + 1; i++) for (let j = cells[k + 1]! - 1; j <= cells[k + 1]! + 1; j++) for (let l = cells[k + 2]! - 1; l <= cells[k + 2]! + 1; l++) {
          const bucket = bucketOf(i, j, l);
          for (let index = counts[bucket]!; index < counts[bucket + 1]!; index++) {
            const other = sorted[index]!;
            if (other <= point || cells[other * 3] !== i || cells[other * 3 + 1] !== j || cells[other * 3 + 2] !== l) continue;
            const square = (at[other * 3]! - at[k]!) ** 2 + (at[other * 3 + 1]! - at[k + 1]!) ** 2 + (at[other * 3 + 2]! - at[k + 2]!) ** 2;
            if (square < room * room && !along.has(point, other)) pairs.push(k, other * 3);
          }
        }
      }
    },
    keep: (at, before, light, friction) => {
      for (let index = 0; index < pairs.length; index += 2) {
        const p = pairs[index]!;
        const q = pairs[index + 1]!;
        const x = at[p]! - at[q]!;
        const y = at[p + 1]! - at[q + 1]!;
        const z = at[p + 2]! - at[q + 2]!;
        const square = x * x + y * y + z * z;
        if (square >= gap * gap || square === 0) continue;
        const [wp, wq] = [light[p / 3]!, light[q / 3]!];
        if (wp + wq === 0) continue;
        const far = Math.sqrt(square);
        const [nx, ny, nz] = [x / far, y / far, z / far];
        const [dx, dy, dz] = [x - before[p]! + before[q]!, y - before[p + 1]! + before[q + 1]!, z - before[p + 2]! + before[q + 2]!];
        const through = dx * nx + dy * ny + dz * nz;
        const short = Math.min(gap - far, Math.max(0, -through) + LAYERS_APART.parts);
        const [tx, ty, tz] = [dx - nx * through, dy - ny * through, dz - nz * through];
        const slid = Math.sqrt(tx * tx + ty * ty + tz * tz);
        const held = slid === 0 ? 0 : Math.min(1, (friction * short) / slid);
        const [mx, my, mz] = [(nx * short - tx * held) / (wp + wq), (ny * short - ty * held) / (wp + wq), (nz * short - tz * held) / (wp + wq)];
        at[p]! += mx * wp;
        at[p + 1]! += my * wp;
        at[p + 2]! += mz * wp;
        at[q]! -= mx * wq;
        at[q + 1]! -= my * wq;
        at[q + 2]! -= mz * wq;
      }
    },
  };
}
