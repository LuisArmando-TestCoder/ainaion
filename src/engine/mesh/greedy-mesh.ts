/** @central The binary greedy mesher: voxels become the fewest rectangles that cover their visible faces. Each column of cells is one integer, so hidden faces are culled with a shift and rectangles grow by comparing whole rows of bits at once. */
export const GREEDY = { chunk: 30 } as const;

export type Occupied = (x: number, y: number, z: number) => boolean;

export interface Quad {
  readonly axis: 0 | 1 | 2;
  readonly facing: 1 | -1;
  readonly corners: readonly [Corner, Corner, Corner, Corner];
}

type Corner = readonly [number, number, number];
type Triple = readonly [number, number, number];

const AXES = [0, 1, 2] as const;
const FACINGS = [-1, 1] as const;
const trailingZeros = (bits: number): number => 31 - Math.clz32(bits & -bits);
const run = (length: number): number => (length >= 32 ? 0xffffffff : (1 << length) - 1) >>> 0;

function onesFrom(bits: number, start: number): number {
  const gaps = ~(bits >>> start) >>> 0;
  return gaps === 0 ? 32 - start : trailingZeros(gaps);
}

function placed(axis: number, along: number, across: number, up: number): Corner {
  const point = [0, 0, 0];
  point[axis] = along;
  point[(axis + 1) % 3] = across;
  point[(axis + 2) % 3] = up;
  return [point[0]!, point[1]!, point[2]!];
}

function columnsAlong(occupied: Occupied, axis: number, min: Triple, size: Triple): Uint32Array[] {
  const [deep, wide, tall] = [size[axis]!, size[(axis + 1) % 3]!, size[(axis + 2) % 3]!];
  return Array.from({ length: wide }, (_, across) =>
    Uint32Array.from({ length: tall }, (_, up) => {
      let bits = 0;
      for (let along = -1; along <= deep; along++) {
        const cell = placed(axis, along, across, up);
        if (occupied(min[0] + cell[0], min[1] + cell[1], min[2] + cell[2])) bits |= 1 << (along + 1);
      }
      return bits >>> 0;
    }),
  );
}

function facePlanes(columns: readonly Uint32Array[], facing: 1 | -1, deep: number): Uint32Array[] {
  const planes = Array.from({ length: deep }, () => new Uint32Array(columns.length));
  columns.forEach((column, across) => {
    column.forEach((bits, up) => {
      let faces = ((facing > 0 ? bits & ~(bits >>> 1) : bits & ~(bits << 1)) >>> 1) & run(deep);
      while (faces !== 0) {
        const along = trailingZeros(faces);
        planes[along]![across]! |= 1 << up;
        faces &= faces - 1;
      }
    });
  });
  return planes;
}

function rectangles(plane: Uint32Array, emit: (across: number, up: number, wide: number, tall: number) => void): void {
  for (let across = 0; across < plane.length; across++) {
    while (plane[across] !== 0) {
      const row = plane[across]!;
      const up = trailingZeros(row);
      const tall = onesFrom(row, up);
      const mask = (run(tall) << up) >>> 0;
      let wide = 1;
      while (across + wide < plane.length && (plane[across + wide]! & mask) >>> 0 === mask) {
        plane[across + wide]! &= ~mask;
        wide++;
      }
      plane[across]! &= ~mask;
      emit(across, up, wide, tall);
    }
  }
}

function chunkQuads(occupied: Occupied, min: Triple, size: Triple): Quad[] {
  const quads: Quad[] = [];
  AXES.forEach((axis) => {
    const columns = columnsAlong(occupied, axis, min, size);
    FACINGS.forEach((facing) => {
      facePlanes(columns, facing, size[axis]!).forEach((plane, layer) => {
        const along = layer + (facing > 0 ? 1 : 0);
        rectangles(plane, (across, up, wide, tall) => {
          const corner = (a: number, b: number): Corner => {
            const local = placed(axis, along, a, b);
            return [min[0] + local[0], min[1] + local[1], min[2] + local[2]];
          };
          quads.push({ axis, facing, corners: [corner(across, up), corner(across + wide, up), corner(across + wide, up + tall), corner(across, up + tall)] });
        });
      });
    });
  });
  return quads;
}

export function greedyQuads(occupied: Occupied, min: Triple, size: Triple): Quad[] {
  const starts = (axis: number): number[] => Array.from({ length: Math.ceil(size[axis]! / GREEDY.chunk) }, (_, index) => index * GREEDY.chunk);
  return starts(0).flatMap((x) =>
    starts(1).flatMap((y) =>
      starts(2).flatMap((z) => chunkQuads(occupied, [min[0] + x, min[1] + y, min[2] + z], [Math.min(GREEDY.chunk, size[0] - x), Math.min(GREEDY.chunk, size[1] - y), Math.min(GREEDY.chunk, size[2] - z)])),
    ),
  );
}
