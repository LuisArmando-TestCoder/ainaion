/** @central Lays the signs of the pink caves on the rock. Each message is one run to draw. Every sign cuts its own frame out of the very triangles that are drawn beneath it, so the paint follows each bulge of the wall and costs only the wall it covers. */
import type { Spot } from '../../world/cave/cave-plan.ts';
import type { WallSign } from '../../world/cave/cave-writing.ts';
import { signFrame, signPlace } from '../script/sign-atlas.ts';
import type { RockSkin } from './cave-load.ts';
import { CAVE_VERTEX_BYTES } from './cave-mesh.ts';

export const WRITING_VERTEX_FLOATS = 6;
export const WRITING_MESH = { deep: 1.5, facing: 0.15, proud: 0.012, longestEdge: 1.6 } as const;

export interface WritingRun {
  readonly centre: Spot;
  readonly radius: number;
  readonly first: number;
  readonly count: number;
}

export interface WritingMesh {
  readonly vertices: Float32Array<ArrayBuffer>;
  readonly runs: readonly WritingRun[];
}

type Corner = readonly [across: number, up: number, out: number];

const dot = (a: Spot, b: Spot): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function keptWithin(corners: readonly Corner[], axis: 0 | 1, limit: number, way: 1 | -1): readonly Corner[] {
  const inside = (corner: Corner): number => (limit - corner[axis]) * way;
  return corners.flatMap((corner, index): readonly Corner[] => {
    const next = corners[(index + 1) % corners.length]!;
    const [here, there] = [inside(corner), inside(next)];
    const own = here >= 0 ? [corner] : [];
    if (here >= 0 === there >= 0) return own;
    const share = here / (here - there);
    return [...own, [0, 1, 2].map((each) => corner[each]! + (next[each]! - corner[each]!) * share) as unknown as Corner];
  });
}

interface RockFrame {
  readonly at: Spot;
  readonly across: Spot;
  readonly up: Spot;
  readonly out: Spot;
  readonly half: number;
  readonly bottom: number;
  readonly top: number;
}

type Dressed = (share: number, down: number) => readonly [u: number, v: number, phase: number];

function cutFromRock({ at, across, up, out, half, bottom, top }: RockFrame, rock: RockSkin, dressed: Dressed): number[] {
  const places = new Float32Array(rock.vertices);
  const stride = CAVE_VERTEX_BYTES / 4;
  const reach = Math.hypot(half, Math.max(top, -bottom), WRITING_MESH.deep);
  const cornerOf = (vertex: number): Corner => {
    const from: Spot = [places[vertex * stride]! - at[0], places[vertex * stride + 1]! - at[1], places[vertex * stride + 2]! - at[2]];
    return [dot(from, across), dot(from, up), dot(from, out)];
  };
  const farthest = (reach + WRITING_MESH.longestEdge) ** 2;
  const isFar = (vertex: number): boolean => (places[vertex * stride]! - at[0]) ** 2 + (places[vertex * stride + 1]! - at[1]) ** 2 + (places[vertex * stride + 2]! - at[2]) ** 2 > farthest;
  const laid: number[] = [];
  for (const tile of rock.tiles) {
    if (Math.hypot(tile.centre[0] - at[0], tile.centre[1] - at[1], tile.centre[2] - at[2]) > tile.radius + reach) continue;
    for (let index = tile.first; index < tile.first + tile.count; index += 3) {
      if (isFar(rock.triangles[index]! + tile.baseVertex)) continue;
      const corners = [0, 1, 2].map((next) => cornerOf(rock.triangles[index + next]! + tile.baseVertex)) as [Corner, Corner, Corner];
      if (corners.every(([x]) => x < -half) || corners.every(([x]) => x > half) || corners.every(([, y]) => y < bottom) || corners.every(([, y]) => y > top) || corners.every(([, , z]) => Math.abs(z) > WRITING_MESH.deep)) continue;
      const [a, b, c] = corners;
      const [u, v] = [b.map((value, axis) => value - a[axis]!), c.map((value, axis) => value - a[axis]!)] as [number[], number[]];
      const normal = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
      const long = Math.hypot(...normal);
      if (long < 1e-9 || Math.abs(normal[2]!) / long < WRITING_MESH.facing) continue;
      const side = Math.sign(normal[2]!) * (WRITING_MESH.proud / long);
      const patch = keptWithin(keptWithin(keptWithin(keptWithin(corners, 0, half, 1), 0, -half, -1), 1, top, 1), 1, bottom, -1);
      const vertexOf = (corner: Corner): readonly number[] => {
        const [x, y, z] = corner.map((value, axis) => value + normal[axis]! * side) as unknown as Corner;
        const placed = [0, 1, 2].map((axis) => at[axis]! + across[axis]! * x + up[axis]! * y + out[axis]! * z);
        return [...placed, ...dressed((corner[0] + half) / (2 * half), (top - corner[1]) / (top - bottom))];
      };
      for (let fan = 2; fan < patch.length; fan++) laid.push(...vertexOf(patch[0]!), ...vertexOf(patch[fan - 1]!), ...vertexOf(patch[fan]!));
    }
  }
  return laid;
}

function signOnRock({ sign, at, across, up, out, size, phase }: WallSign, rock: RockSkin): number[] {
  const { left, right, top, bottom } = signPlace(sign);
  const own = signFrame(sign);
  const frame: RockFrame = { at, across, up, out, half: (own.wide / 2) * size, bottom: own.bottom * size, top: own.top * size };
  return cutFromRock(frame, rock, (share, down) => [left + (right - left) * share, top + (bottom - top) * down, phase]);
}

export function shadowOnFlat([x, y, z]: Spot, reach: number): Float32Array<ArrayBuffer> {
  const corners = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const;
  return Float32Array.from(corners.flatMap(([share, down]) => [x + (2 * share - 1) * reach, y + WRITING_MESH.proud, z + (2 * down - 1) * reach, share, down, 0]));
}

export function layWriting(signs: readonly WallSign[], rock: RockSkin): WritingMesh {
  const texts = [...new Set(signs.map(({ message }) => message))].map((message) => signs.filter((sign) => sign.message === message));
  const laid = texts.map((text) => text.flatMap((sign) => signOnRock(sign, rock)));
  let first = 0;
  const runs = laid.map((own): WritingRun => {
    const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (let vertex = 0; vertex < own.length; vertex += WRITING_VERTEX_FLOATS) {
      for (const axis of [0, 1, 2]) {
        low[axis] = Math.min(low[axis]!, own[vertex + axis]!);
        high[axis] = Math.max(high[axis]!, own[vertex + axis]!);
      }
    }
    const centre = low.map((value, axis) => (value + high[axis]!) / 2) as unknown as Spot;
    const run = { centre, radius: Math.hypot(...low.map((value, axis) => high[axis]! - value)) / 2, first, count: own.length / WRITING_VERTEX_FLOATS };
    first += run.count;
    return run;
  });
  return { vertices: new Float32Array(laid.flat()), runs };
}
