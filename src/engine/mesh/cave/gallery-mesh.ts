/** @central The white rooms as exact flat faces: floor, ceiling, thin walls and the frames that hold the works, kept apart by the cell they are seen from, so only the cells in sight are drawn. The walls near the opening run on into the cave, where the rock swallows them bit by bit, so no door and no edge shows where one becomes the other. */
import type { Spot } from '../../world/cave/cave-plan.ts';
import { FAR_HALL, GALLERY, GALLERY_HALL, GALLERY_LEFT, GALLERY_ROWS, type GalleryPlan, isFarHall, isGalleryCell } from '../../world/cave/gallery-plan.ts';

export const GALLERY_VERTEX_BYTES = 28;
export const GALLERY_MATTERS = ['wall', 'floor', 'ceiling', 'work', 'frame'] as const;
export type GalleryMatter = (typeof GALLERY_MATTERS)[number];

export const WORK_FRAME = { deep: 0.045, edge: 0.03, shadowGap: 0.012 } as const;

export interface WorkSize {
  readonly width: number;
  readonly height: number;
}

export interface CellRun {
  readonly column: number;
  readonly row: number;
  readonly first: number;
  readonly count: number;
}

export interface GalleryMesh {
  readonly vertices: ArrayBuffer;
  readonly count: number;
  readonly cells: readonly CellRun[];
}

type Corners = readonly [Spot, Spot, Spot, Spot];
type Cell = readonly [column: number, row: number];
type Row = { readonly at: Spot; readonly normal: Spot; readonly matter: number; readonly uv: readonly [number, number]; readonly piece: number };

const WAY_IN: Cell = [-1, -1];

export function galleryMesh(plan: GalleryPlan, origin: Spot, sizes: readonly WorkSize[]): GalleryMesh {
  const byCell = new Map<string, { readonly cell: Cell; readonly rows: Row[] }>();
  const rowsIn = (cell: Cell): Row[] => {
    const key = cell.join();
    const known = byCell.get(key) ?? { cell, rows: [] };
    byCell.set(key, known);
    return known.rows;
  };
  const face = (cell: Cell, [a, b, c, d]: Corners, normal: Spot, matter: GalleryMatter, piece = 0): void => {
    const uv = [[0, 1], [1, 1], [1, 0], [0, 0]] as const;
    const at = [a, b, c, d];
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const [x, y, z] = at[index]!;
      rowsIn(cell).push({ at: [origin[0] + x, origin[1] + y, origin[2] + z], normal, matter: GALLERY_MATTERS.indexOf(matter), uv: uv[index]!, piece });
    }
  };
  const { cell: metres, side, hallReaches, wall } = GALLERY;
  const half = wall / 2;
  const cellAt = (x: number, z: number): Cell => [Math.floor((x - GALLERY_LEFT) / metres), Math.floor(z / metres)];
  const highOf = ([, row]: Cell): number => (isFarHall(row) ? FAR_HALL.height : GALLERY.height);
  const level = (cell: Cell, x0: number, z0: number, x1: number, z1: number): void => {
    const height = highOf(cell);
    face(cell, [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], [0, 1, 0], 'floor');
    face(cell, [[x0, height, z0], [x1, height, z0], [x1, height, z1], [x0, height, z1]], [0, -1, 0], 'ceiling');
  };
  const upright = (cell: Cell, x0: number, z0: number, x1: number, z1: number, normal: Spot, from = 0): void => {
    const height = highOf(cell);
    face(cell, [[x0, from, z0], [x1, from, z1], [x1, height, z1], [x0, height, z0]], normal, 'wall');
  };
  for (let row = 0; row < GALLERY_ROWS; row++) {
    for (let column = 0; column < side; column++) if (isGalleryCell(column, row)) level([column, row], GALLERY_LEFT + column * metres, row * metres, GALLERY_LEFT + (column + 1) * metres, (row + 1) * metres);
  }
  for (let step = 0; step < 3; step++) {
    const [far, near] = [-(step * hallReaches) / 3, -((step + 1) * hallReaches) / 3];
    level(WAY_IN, -GALLERY_HALL.width, near, GALLERY_HALL.width, far);
    upright(WAY_IN, -GALLERY_HALL.width, near, -GALLERY_HALL.width, far, [1, 0, 0]);
    upright(WAY_IN, GALLERY_HALL.width, near, GALLERY_HALL.width, far, [-1, 0, 0]);
  }
  const doorway = cellAt(0, FAR_HALL.from + half);
  face(doorway, [[-metres / 2, GALLERY.height, FAR_HALL.from], [metres / 2, GALLERY.height, FAR_HALL.from], [metres / 2, GALLERY.height, FAR_HALL.from + half], [-metres / 2, GALLERY.height, FAR_HALL.from + half]], [0, -1, 0], 'wall');
  upright(doorway, -metres / 2, FAR_HALL.from + half, metres / 2, FAR_HALL.from + half, [0, 0, 1], GALLERY.height);
  const around = (x: number, z: number): readonly Cell[] => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dz]) => cellAt(x + dx! * half * 2, z + dz! * half * 2)).filter(([column, row]) => isGalleryCell(column, row) || row < 0).map((cell) => (cell[1] < 0 ? WAY_IN : cell));
  for (const { fromX, fromZ, toX, toZ } of plan.walls) {
    const isAcross = fromZ === toZ;
    const pieces = Math.round((isAcross ? toX - fromX : toZ - fromZ) / metres);
    for (let piece = 0; piece < pieces; piece++) {
      const from = piece * metres - (piece === 0 ? half : 0);
      const to = (piece + 1) * metres + (piece === pieces - 1 ? half : 0);
      const middle = (piece + 0.5) * metres;
      for (const out of [-1, 1]) {
        const cell = isAcross ? cellAt(fromX + middle, fromZ + out) : cellAt(fromX + out, fromZ + middle);
        if (!isGalleryCell(...cell)) continue;
        if (isAcross) upright(cell, fromX + from, fromZ + out * half, fromX + to, fromZ + out * half, [0, 0, out]);
        else upright(cell, fromX + out * half, fromZ + from, fromX + out * half, fromZ + to, [out, 0, 0]);
      }
    }
    for (const cell of around(fromX, fromZ)) {
      if (isAcross) upright(cell, fromX - half, fromZ - half, fromX - half, fromZ + half, [-1, 0, 0]);
      else upright(cell, fromX - half, fromZ - half, fromX + half, fromZ - half, [0, 0, -1]);
    }
    for (const cell of around(toX, toZ)) {
      if (isAcross) upright(cell, toX + half, toZ - half, toX + half, toZ + half, [1, 0, 0]);
      else upright(cell, toX - half, toZ + half, toX + half, toZ + half, [0, 0, 1]);
    }
  }
  for (const { at, facing, piece, scale } of plan.slots) {
    const size = { width: sizes[piece]!.width * scale, height: sizes[piece]!.height * scale };
    const cell = cellAt(at[0] + facing[0] * 0.5, at[2] + facing[1] * 0.5);
    const [nx, nz] = facing;
    const [rx, rz] = [nz, -nx];
    const spot = (across: number, up: number, out: number): Spot => [at[0] + rx * across + nx * out, at[1] + up, at[2] + rz * across + nz * out];
    const board = (wide: number, tall: number, back: number, front: number, matter: GalleryMatter): void => {
      const [w, t] = [wide / 2, tall / 2];
      face(cell, [spot(-w, -t, front), spot(w, -t, front), spot(w, t, front), spot(-w, t, front)], [nx, 0, nz], matter, piece);
      face(cell, [spot(-w, -t, back), spot(-w, -t, front), spot(-w, t, front), spot(-w, t, back)], [-rx, 0, -rz], 'frame', piece);
      face(cell, [spot(w, -t, back), spot(w, -t, front), spot(w, t, front), spot(w, t, back)], [rx, 0, rz], 'frame', piece);
      face(cell, [spot(-w, t, back), spot(w, t, back), spot(w, t, front), spot(-w, t, front)], [0, 1, 0], 'frame', piece);
      face(cell, [spot(-w, -t, back), spot(w, -t, back), spot(w, -t, front), spot(-w, -t, front)], [0, -1, 0], 'frame', piece);
    };
    const { edge, deep, shadowGap } = WORK_FRAME;
    board(size.width + edge * 2, size.height + edge * 2, shadowGap, deep, 'frame');
    board(size.width, size.height, deep, deep + 0.004, 'work');
  }
  const rows = [...byCell.values()].flatMap((each) => each.rows);
  const vertices = new ArrayBuffer(rows.length * GALLERY_VERTEX_BYTES);
  const [floats, bytes, whole] = [new Float32Array(vertices), new Int8Array(vertices), new Uint32Array(vertices)];
  rows.forEach(({ at, normal, matter, uv, piece }, index) => {
    const word = (index * GALLERY_VERTEX_BYTES) / 4;
    floats.set(at, word);
    bytes.set(normal.map((part) => part * 127), word * 4 + 12);
    floats.set(uv, word + 4);
    whole[word + 6] = matter | (piece << 8);
  });
  let first = 0;
  const cells = [...byCell.values()].map(({ cell: [column, row], rows: { length: count } }): CellRun => {
    const run = { column, row, first, count };
    first += count;
    return run;
  });
  return { vertices, count: rows.length, cells };
}
