/** @central The ground every newt of the caves lives on: a small square around its home, read from the very triangles that are drawn, so a foot rests on the rock one sees. Where no rock lies underfoot the height of the nearest rock goes on, and open says where a newt may tread: on rock that is not steep, away from walls, stones and seats. */
import { caveFloorAt, type CaveFloor } from '../../world/cave/cave-floor.ts';
import type { CaveCreature } from '../../world/cave/cave-life.ts';
import type { RockSkin } from './cave-load.ts';
import { CAVE_VERTEX_BYTES } from './cave-mesh.ts';

export const CAVE_DENS = { side: 47, cell: 0.15, steepest: 0.7, keepsOff: 0.3, above: 0.7, below: 1, strays: 0.35 } as const;

export interface CaveDens {
  readonly side: number;
  readonly cell: number;
  readonly homes: Float32Array<ArrayBuffer>;
  readonly heights: Float32Array<ArrayBuffer>;
  readonly open: Uint8Array<ArrayBuffer>;
}

const { side, cell } = CAVE_DENS;
const HALF = ((side - 1) / 2) * cell;
const NOTHING = -Infinity;

function drawnUnder(rock: RockSkin, [x, y, z]: CaveCreature['home']): Float32Array<ArrayBuffer> {
  const heights = new Float32Array(side * side).fill(NOTHING);
  const places = new Float32Array(rock.vertices);
  const signed = new Int8Array(rock.vertices);
  const stride = CAVE_VERTEX_BYTES / 4;
  const [left, near] = [x - HALF, z - HALF];
  for (const { centre, radius, first, count, baseVertex } of rock.tiles) {
    if (Math.abs(centre[0] - x) > radius + HALF || Math.abs(centre[2] - z) > radius + HALF) continue;
    for (let corner = first; corner < first + count; corner += 3) {
      const [a, b, c] = [0, 1, 2].map((next) => (rock.triangles[corner + next]! + baseVertex) * stride) as [number, number, number];
      if (signed[a * 4 + 13]! + signed[b * 4 + 13]! + signed[c * 4 + 13]! <= 0) continue;
      const [ax, az, bx, bz, cx, cz] = [places[a]! - left, places[a + 2]! - near, places[b]! - left, places[b + 2]! - near, places[c]! - left, places[c + 2]! - near];
      const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(area) < 1e-9) continue;
      const [low, high] = [Math.max(0, Math.ceil(Math.min(ax, bx, cx) / cell)), Math.min(side - 1, Math.floor(Math.max(ax, bx, cx) / cell))];
      const [back, front] = [Math.max(0, Math.ceil(Math.min(az, bz, cz) / cell)), Math.min(side - 1, Math.floor(Math.max(az, bz, cz) / cell))];
      for (let row = back; row <= front; row++) {
        for (let column = low; column <= high; column++) {
          const [px, pz] = [column * cell, row * cell];
          const second = ((px - ax) * (cz - az) - (cx - ax) * (pz - az)) / area;
          const third = ((bx - ax) * (pz - az) - (px - ax) * (bz - az)) / area;
          if (second < -1e-6 || third < -1e-6 || second + third > 1 + 1e-6) continue;
          const height = places[a + 1]! + (places[b + 1]! - places[a + 1]!) * second + (places[c + 1]! - places[a + 1]!) * third;
          const slot = row * side + column;
          if (height > y - CAVE_DENS.below && height < y + CAVE_DENS.above) heights[slot] = Math.max(heights[slot]!, height);
        }
      }
    }
  }
  return heights;
}

const besides = (slot: number): number[] => {
  const [column, row] = [slot % side, Math.floor(slot / side)];
  return [column > 0 ? slot - 1 : -1, column < side - 1 ? slot + 1 : -1, row > 0 ? slot - side : -1, row < side - 1 ? slot + side : -1].filter((next) => next >= 0);
};

function goOn(heights: Float32Array, otherwise: number): void {
  const reached = Array.from(heights.keys()).filter((slot) => heights[slot] !== NOTHING);
  if (reached.length === 0) heights.fill(otherwise);
  for (let next = 0; next < reached.length; next++) {
    for (const beside of besides(reached[next]!)) {
      if (heights[beside] !== NOTHING) continue;
      heights[beside] = heights[reached[next]!]!;
      reached.push(beside);
    }
  }
}

export function layDens(creatures: readonly CaveCreature[], rock: RockSkin, floor: CaveFloor): CaveDens {
  const newts = creatures.filter(({ kind }) => kind === 'newt');
  const cells = side * side;
  const heights = new Float32Array(newts.length * cells);
  const open = new Uint8Array(newts.length * cells);
  const around = Math.ceil(CAVE_DENS.keepsOff / cell);
  newts.forEach(({ home }, index) => {
    const own = drawnUnder(rock, home);
    const isEven = Array.from(own, (height, slot) => {
      if (height === NOTHING) return false;
      const trodden = caveFloorAt(floor, home[0] - HALF + (slot % side) * cell, home[2] - HALF + Math.floor(slot / side) * cell);
      return trodden !== undefined && Math.abs(trodden - height) < CAVE_DENS.strays && besides(slot).every((next) => Math.abs(own[next]! - height) < CAVE_DENS.steepest * cell);
    });
    for (let row = around; row < side - around; row++) {
      for (let column = around; column < side - around; column++) {
        let isClear = true;
        for (let down = -around; down <= around; down++) for (let across = -around; across <= around; across++) isClear &&= isEven[(row + down) * side + column + across]!;
        open[index * cells + row * side + column] = isClear ? 1 : 0;
      }
    }
    goOn(own, home[1]);
    heights.set(own, index * cells);
  });
  return { side, cell, homes: new Float32Array(newts.flatMap(({ home, size, roams, pace }) => [...home, size, roams, pace])), heights, open };
}
