/** @central The pit's vertex bytes: a smooth sheet laid on the dug floor. The dug volume is sampled on a fine grid around the pits, and every grid square near dug ground, or near a place where the terrain shader opens the surface, becomes two triangles. Each vertex is a world position, a world normal and what the earth is made of there: how much of it is snow and how far it lies below the old surface. */
import { ballOf, type MeshBall } from './measured.ts';
import { cross, normalize, sub, type Vec3 } from '../math/vec3.ts';
import { DIG, type CellBox, type DugVolume } from '../world/dug-volume.ts';

export const PIT_VERTEX_FLOATS = 9;
export const PIT_SHEET = {
  spacing: 0.25,
  skirt: 3,
  underTheTerrain: 0.01,
  dugAtLeast: 0.001,
  levelEvery: 8,
} as const;

const AXES = [0, 1, 2] as const;
const SQUARE: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
const CORNERS: readonly Vec3[] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
const NO_PIT: PitMesh = { vertices: new Float32Array(0), vertexCount: 0, ball: { middle: [0, 0, 0], reach: 0 } };

export interface PitMesh {
  readonly vertices: Float32Array;
  readonly vertexCount: number;
  readonly ball: MeshBall;
}

export interface Earth {
  readonly surfaceRadius: (direction: Vec3) => number;
  readonly snowAt: (direction: Vec3) => number;
}

interface Sheet {
  readonly across: number;
  readonly along: number;
  readonly directionAt: (column: number, row: number) => Vec3;
}

interface Laid {
  readonly world: Vec3;
  readonly depth: number;
  readonly snow: number;
  readonly open: boolean;
}

function sheetOver(box: CellBox): Sheet {
  const centre = AXES.map((axis) => (box.min[axis] + box.size[axis] / 2) * DIG.cell);
  const facing = AXES.reduce<number>((best, axis) => (Math.abs(centre[axis]!) > Math.abs(centre[best]!) ? axis : best), 0);
  const [first, second] = AXES.filter((axis) => axis !== facing) as [number, number];
  const level = Math.round(centre[facing]! / PIT_SHEET.levelEvery) * PIT_SHEET.levelEvery;
  const corners = CORNERS.map((corner) => AXES.map((axis) => (box.min[axis] + corner[axis]! * box.size[axis]) * DIG.cell));
  const onSheet = (axis: number): number[] => corners.map((corner) => (corner[axis]! * level) / corner[facing]! / PIT_SHEET.spacing);
  const lowest = (axis: number): number => Math.floor(Math.min(...onSheet(axis))) - PIT_SHEET.skirt;
  const highest = (axis: number): number => Math.ceil(Math.max(...onSheet(axis))) + PIT_SHEET.skirt;
  return {
    across: highest(first) - lowest(first) + 1,
    along: highest(second) - lowest(second) + 1,
    directionAt: (column, row) => {
      const point = [0, 0, 0];
      point[facing] = level;
      point[first] = (lowest(first) + column) * PIT_SHEET.spacing;
      point[second] = (lowest(second) + row) * PIT_SHEET.spacing;
      return normalize([point[0]!, point[1]!, point[2]!]);
    },
  };
}

export function pitMesh(dug: DugVolume, earth: Earth): PitMesh {
  const box = dug.extent();
  if (!box) return NO_PIT;
  const sheet = sheetOver(box);
  const laid: Laid[] = [];
  for (let row = 0; row < sheet.along; row++) {
    for (let column = 0; column < sheet.across; column++) {
      const direction = sheet.directionAt(column, row);
      const surface = earth.surfaceRadius(direction);
      const floor = dug.floorUnder(direction, surface) - PIT_SHEET.underTheTerrain;
      const depth = surface - floor - PIT_SHEET.underTheTerrain;
      const open = depth > PIT_SHEET.dugAtLeast || dug.dugAt([direction[0] * surface, direction[1] * surface, direction[2] * surface]);
      laid.push({ world: [direction[0] * floor, direction[1] * floor, direction[2] * floor], depth, snow: earth.snowAt(direction), open });
    }
  }
  const at = (column: number, row: number): Laid => laid[Math.min(sheet.across - 1, Math.max(0, column)) + Math.min(sheet.along - 1, Math.max(0, row)) * sheet.across]!;
  const outward = (normal: Vec3, world: Vec3): Vec3 => (normal[0] * world[0] + normal[1] * world[1] + normal[2] * world[2] < 0 ? [-normal[0], -normal[1], -normal[2]] : normal);
  const normalAt = (column: number, row: number): Vec3 => outward(normalize(cross(sub(at(column + 1, row).world, at(column - 1, row).world), sub(at(column, row + 1).world, at(column, row - 1).world))), at(column, row).world);
  const touchesAPit = (column: number, row: number): boolean => {
    for (let aside = -1; aside <= 2; aside++) for (let ahead = -1; ahead <= 2; ahead++) if (at(column + aside, row + ahead).open) return true;
    return false;
  };
  const floats: number[] = [];
  for (let row = 0; row < sheet.along - 1; row++) {
    for (let column = 0; column < sheet.across - 1; column++) {
      if (!touchesAPit(column, row)) continue;
      for (const [aside, ahead] of SQUARE) {
        const corner = at(column + aside, row + ahead);
        floats.push(...corner.world, ...normalAt(column + aside, row + ahead), corner.snow, corner.depth, 0);
      }
    }
  }
  return { vertices: new Float32Array(floats), vertexCount: floats.length / PIT_VERTEX_FLOATS, ball: ballOf(floats, PIT_VERTEX_FLOATS) };
}
