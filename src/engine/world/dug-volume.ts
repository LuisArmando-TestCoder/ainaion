/** @central Dug ground as a volume: cells of DIG.cell metres that have been scooped out of sand or snow, with the sides slumping to the angle of repose so a pit is a bowl that can be walked out of, kept in bricks inside a window that follows the being. The walkable ground (the dug depth blurred over neighbouring columns, so it is a smooth floor), the line of sight, the 3D texture the terrain shader reads and the pit mesh are all conversions of these bricks. Cells left behind the window are forgotten, as if the wind had filled them in. */
import { add, anyPerpendicular, cross, normalize, scale, type Vec3 } from '../math/vec3.ts';

export const DIG = {
  cell: 0.25,
  brick: 16,
  windowBricks: 8,
  bricksBehind: 4,
  scoop: 0.6,
  scoopBelowFeet: 0.1,
  deepest: 2.5,
  sandyFrom: 0.15,
  scoopsPerSecond: 5,
  reposeRise: 0.75,
  scoopFloor: 0.25,
} as const;

export const DUG_WINDOW_CELLS = DIG.brick * DIG.windowBricks;

export type CellOrigin = readonly [x: number, y: number, z: number];

export interface CellBox {
  readonly min: CellOrigin;
  readonly size: CellOrigin;
}

export interface DugBrick {
  readonly at: CellOrigin;
  readonly cells: string;
}

export interface DugVolume {
  readonly dig: (centre: Vec3, radius: number) => number;
  readonly dugCell: (x: number, y: number, z: number) => boolean;
  readonly dugAt: (point: Vec3) => boolean;
  readonly floorUnder: (direction: Vec3, groundRadius: number) => number;
  readonly follow: (walker: Vec3) => void;
  readonly window: () => CellOrigin;
  readonly revision: () => number;
  readonly extent: () => CellBox | null;
  readonly bytes: () => Uint8Array;
  readonly record: () => readonly DugBrick[];
  readonly resume: (dug: readonly DugBrick[], walker: Vec3) => void;
}

const BRICK_CELLS = DIG.brick ** 3;
const KEY_SPAN = 4096;
const DUG = 255;
const AXES = [0, 1, 2] as const;
const SLUMP_HEIGHT = DIG.deepest + 2 * DIG.scoop;
const COLUMN_STEP = DIG.cell / 2;
const SPREAD_WEIGHTS = [1, 4, 6, 4, 1] as const;
const SPREAD_TOTAL = 16 * 16;
const FLOOR_SPREAD = SPREAD_WEIGHTS.flatMap((acrossWeight, column) => SPREAD_WEIGHTS.map((alongWeight, row) => ({ aside: (column - 2) / 2, ahead: (row - 2) / 2, weight: (acrossWeight * alongWeight) / SPREAD_TOTAL })));

const cellsOf = (brick: CellOrigin, within: number): CellOrigin => [brick[0] * DIG.brick + within, brick[1] * DIG.brick + within, brick[2] * DIG.brick + within];

function grownAround(box: CellBox | null, cell: CellOrigin): CellBox {
  if (!box) return { min: cell, size: [1, 1, 1] };
  const low = AXES.map((axis) => Math.min(box.min[axis], cell[axis]));
  const high = AXES.map((axis) => Math.max(box.min[axis] + box.size[axis], cell[axis] + 1));
  return { min: [low[0]!, low[1]!, low[2]!], size: [high[0]! - low[0]!, high[1]! - low[1]!, high[2]! - low[2]!] };
}

function looseAround(away: number, above: number, radius: number): boolean {
  const aboveTheBottom = above + radius;
  const aside = Math.sqrt(Math.max(0, away * away - above * above));
  return aboveTheBottom >= 0 && aboveTheBottom <= SLUMP_HEIGHT && aside <= DIG.scoopFloor + aboveTheBottom / DIG.reposeRise;
}

const cellAt = (metres: number): number => Math.floor(metres / DIG.cell);
const brickOf = (cell: number): number => Math.floor(cell / DIG.brick);
const inBrick = (cell: number): number => cell - brickOf(cell) * DIG.brick;
const keyOf = (bx: number, by: number, bz: number): number => bx + KEY_SPAN + (by + KEY_SPAN) * 2 * KEY_SPAN + (bz + KEY_SPAN) * 4 * KEY_SPAN * KEY_SPAN;
const slotOf = (x: number, y: number, z: number): number => inBrick(x) + inBrick(y) * DIG.brick + inBrick(z) * DIG.brick * DIG.brick;

const HEX_CELLS = 4;
const HEX_DIGITS = BRICK_CELLS / HEX_CELLS;

export function packedCells(cells: Uint8Array): string {
  return Array.from({ length: HEX_DIGITS }, (_, digit) => {
    let bits = 0;
    for (let cell = 0; cell < HEX_CELLS; cell++) if (cells[digit * HEX_CELLS + cell] === DUG) bits |= 1 << cell;
    return bits.toString(16);
  }).join('');
}

export function unpackedCells(packed: string): Uint8Array | undefined {
  if (packed.length !== HEX_DIGITS || !/^[0-9a-f]*$/.test(packed)) return undefined;
  return Uint8Array.from({ length: BRICK_CELLS }, (_, cell) => (parseInt(packed[Math.floor(cell / HEX_CELLS)]!, 16) & (1 << (cell % HEX_CELLS)) ? DUG : 0));
}

export function windowAround(walker: Vec3): CellOrigin {
  const first = (metres: number): number => (brickOf(cellAt(metres)) - DIG.bricksBehind) * DIG.brick;
  return [first(walker[0]), first(walker[1]), first(walker[2])];
}

export function createDugVolume(): DugVolume {
  const bricks = new Map<number, { readonly at: CellOrigin; readonly cells: Uint8Array }>();
  let window: CellOrigin = [0, 0, 0];
  let revision = 0;
  let extent: CellBox | null = null;
  let recorded: { readonly revision: number; readonly dug: readonly DugBrick[] } = { revision, dug: [] };

  const dugCell = (x: number, y: number, z: number): boolean => bricks.get(keyOf(brickOf(x), brickOf(y), brickOf(z)))?.cells[slotOf(x, y, z)] === DUG;
  const inWindow = (cell: CellOrigin): boolean => AXES.every((axis) => cell[axis] >= window[axis] && cell[axis] < window[axis] + DUG_WINDOW_CELLS);
  const brickFor = (x: number, y: number, z: number): Uint8Array => {
    const at: CellOrigin = [brickOf(x), brickOf(y), brickOf(z)];
    const key = keyOf(...at);
    const kept = bricks.get(key) ?? { at, cells: new Uint8Array(BRICK_CELLS) };
    bricks.set(key, kept);
    return kept.cells;
  };
  const depthDown = (direction: Vec3, groundRadius: number): number => {
    let radius = groundRadius - COLUMN_STEP / 2;
    while (groundRadius - radius < SLUMP_HEIGHT && dugCell(cellAt(direction[0] * radius), cellAt(direction[1] * radius), cellAt(direction[2] * radius))) radius -= COLUMN_STEP;
    return Math.max(0, groundRadius - radius - COLUMN_STEP / 2);
  };
  const scooped = (x: number, y: number, z: number): number => {
    if (!inWindow([x, y, z]) || dugCell(x, y, z)) return 0;
    brickFor(x, y, z)[slotOf(x, y, z)] = DUG;
    extent = grownAround(extent, [x, y, z]);
    return 1;
  };

  const measure = (): void => {
    extent = [...bricks.values()].reduce<CellBox | null>((box, brick) => grownAround(grownAround(box, cellsOf(brick.at, 0)), cellsOf(brick.at, DIG.brick - 1)), null);
  };

  return {
    record: () => {
      if (recorded.revision !== revision) recorded = { revision, dug: [...bricks.values()].map(({ at, cells }) => ({ at, cells: packedCells(cells) })) };
      return recorded.dug;
    },
    resume: (dug, walker) => {
      window = windowAround(walker);
      bricks.clear();
      dug.forEach(({ at, cells: packed }) => {
        const cells = unpackedCells(packed);
        if (cells && inWindow(cellsOf(at, 0))) bricks.set(keyOf(...at), { at, cells });
      });
      measure();
      revision++;
    },
    dig: (centre, radius) => {
      let fresh = 0;
      const reach = DIG.scoopFloor + SLUMP_HEIGHT / DIG.reposeRise;
      const size = Math.hypot(...centre);
      for (let x = cellAt(centre[0] - reach); x <= cellAt(centre[0] + reach); x++) {
        for (let y = cellAt(centre[1] - reach); y <= cellAt(centre[1] + reach); y++) {
          for (let z = cellAt(centre[2] - reach); z <= cellAt(centre[2] + reach); z++) {
            const from: Vec3 = [(x + 0.5) * DIG.cell - centre[0], (y + 0.5) * DIG.cell - centre[1], (z + 0.5) * DIG.cell - centre[2]];
            const above = (from[0] * centre[0] + from[1] * centre[1] + from[2] * centre[2]) / size;
            if (looseAround(Math.hypot(...from), above, radius)) fresh += scooped(x, y, z);
          }
        }
      }
      if (fresh > 0) revision++;
      return fresh;
    },
    dugCell,
    dugAt: (point) => dugCell(cellAt(point[0]), cellAt(point[1]), cellAt(point[2])),
    floorUnder: (direction, groundRadius) => {
      if (bricks.size === 0) return groundRadius;
      const east = normalize(anyPerpendicular(direction));
      const north = cross(direction, east);
      const columnAt = (aside: number, ahead: number): Vec3 => normalize(add(direction, add(scale(east, (aside * DIG.cell) / groundRadius), scale(north, (ahead * DIG.cell) / groundRadius))));
      return groundRadius - FLOOR_SPREAD.reduce((sum, { aside, ahead, weight }) => sum + weight * depthDown(columnAt(aside, ahead), groundRadius), 0);
    },
    follow: (walker) => {
      const next = windowAround(walker);
      if (AXES.every((axis) => next[axis] === window[axis])) return;
      window = next;
      const before = bricks.size;
      bricks.forEach((brick, key) => {
        if (!inWindow([brick.at[0] * DIG.brick, brick.at[1] * DIG.brick, brick.at[2] * DIG.brick])) bricks.delete(key);
      });
      if (before === 0) return;
      revision++;
      measure();
    },
    window: () => window,
    revision: () => revision,
    extent: () => extent,
    bytes: () => {
      const packed = new Uint8Array(DUG_WINDOW_CELLS ** 3);
      bricks.forEach((brick) => {
        const from = AXES.map((axis) => brick.at[axis] * DIG.brick - window[axis]);
        for (let z = 0; z < DIG.brick; z++) {
          for (let y = 0; y < DIG.brick; y++) {
            const row = brick.cells.subarray((y + z * DIG.brick) * DIG.brick, (y + z * DIG.brick + 1) * DIG.brick);
            packed.set(row, from[0]! + (from[1]! + y) * DUG_WINDOW_CELLS + (from[2]! + z) * DUG_WINDOW_CELLS * DUG_WINDOW_CELLS);
          }
        }
      });
      return packed;
    },
  };
}
