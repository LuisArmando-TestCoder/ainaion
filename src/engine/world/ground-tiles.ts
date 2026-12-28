/** @central The ground of a planet too large to keep whole. It is cut into square tiles of one number of quads, and a tile near the eyes is split into four again and again, so quads are fine underfoot and broad at the horizon. Every tile takes its points from one and the same finest grid, on which the being also walks, so two tiles agree on every point they share. `tilesAround` chooses the tiles, and `createTileBook` gives each a place on the graphics card, says which are new, and writes the tree through which a shader finds the tile under any direction. Planets with up to `GROUND_TILES.wholeUpTo` chunks along a face are kept whole and need none of this. */
import { dot, length, scale, sub, type Vec3 } from '../math/vec3.ts';
import { cubeSphereOf, faceDirection, FACES } from './cube-sphere.ts';
import type { PlanetShape } from './terrain-params.ts';

export const GROUND_TILES = { wholeUpTo: 32, slots: 640, splitsWithin: 1.6, widestSplit: 0.2, coarserBy: 0.85 } as const;

export const TILE_FLOATS = 4;
const TREE_NODES = FACES.length + Math.ceil((GROUND_TILES.slots * 4) / 3);
export const TILE_HEADER = { treeFrom: GROUND_TILES.slots * TILE_FLOATS, floats: GROUND_TILES.slots * TILE_FLOATS + TREE_NODES } as const;

type Cut = Pick<PlanetShape, 'radius' | 'chunksPerFace' | 'chunkQuads'>;

export interface Tile {
  readonly face: number;
  readonly column: number;
  readonly row: number;
  readonly span: number;
}

export interface TileBook {
  readonly attend: (eye: Vec3) => { readonly changed: boolean; readonly fresh: readonly number[] };
  readonly shown: () => ReadonlyMap<number, Tile>;
  readonly header: () => Float32Array<ArrayBuffer>;
}

export const isTiled = ({ chunksPerFace }: Pick<PlanetShape, 'chunksPerFace'>): boolean => chunksPerFace > GROUND_TILES.wholeUpTo;

export const mostSplits = ({ chunksPerFace }: Pick<PlanetShape, 'chunksPerFace'>): number => Math.log2(chunksPerFace);

export const keyOf = ({ face, column, row, span }: Tile): string => `${face},${column},${row},${span}`;

const quartersOf = ({ face, column, row, span }: Tile): readonly Tile[] => [0, 1, 2, 3].map((quarter) => ({ face, column: column * 2 + (quarter % 2), row: row * 2 + (quarter >> 1), span: span / 2 }));

export function tileBounds(shape: Cut, { face, column, row, span }: Tile): { readonly center: Vec3; readonly angularRadius: number } {
  const across = shape.chunksPerFace / span;
  const at = (i: number, j: number): Vec3 => faceDirection(face, ((column + i) / across) * 2 - 1, ((row + j) / across) * 2 - 1);
  const center = at(0.5, 0.5);
  return { center, angularRadius: Math.max(...[at(0, 0), at(1, 0), at(0, 1), at(1, 1)].map((corner) => Math.acos(Math.min(1, dot(center, corner))))) };
}

function tilesWithin(shape: Cut, eye: Vec3, splitsWithin: number): readonly Tile[] {
  const width = cubeSphereOf(shape).meanQuadWidth() * shape.chunkQuads;
  const cut = (tile: Tile): readonly Tile[] => {
    if (tile.span === 1) return [tile];
    const { center, angularRadius } = tileBounds(shape, tile);
    const gap = Math.max(0, length(sub(eye, scale(center, shape.radius))) - angularRadius * shape.radius);
    return gap < splitsWithin * width * tile.span || angularRadius > GROUND_TILES.widestSplit * Math.PI ? quartersOf(tile).flatMap(cut) : [tile];
  };
  return FACES.flatMap((_, face) => cut({ face, column: 0, row: 0, span: shape.chunksPerFace }));
}

export function tilesAround(shape: Cut, eye: Vec3): readonly Tile[] {
  let splitsWithin: number = GROUND_TILES.splitsWithin;
  let tiles = tilesWithin(shape, eye, splitsWithin);
  while (tiles.length > GROUND_TILES.slots) {
    splitsWithin *= GROUND_TILES.coarserBy;
    tiles = tilesWithin(shape, eye, splitsWithin);
  }
  return tiles;
}

export function createTileBook(shape: Cut): TileBook {
  if (!Number.isInteger(mostSplits(shape))) throw new Error(`A planet cut into tiles needs a power of two chunks along a face, not ${shape.chunksPerFace}.`);
  const step = cubeSphereOf(shape).meanQuadWidth() * shape.chunkQuads * 0.25;
  const header = new Float32Array(TILE_HEADER.floats);
  let slots = new Map<string, number>();
  let shown: ReadonlyMap<number, Tile> = new Map();
  let attended: Vec3 | undefined;

  const written = (tiles: readonly Tile[]): void => {
    const leaves = new Set(tiles.map(keyOf));
    let free: number = FACES.length;
    const plant = (tile: Tile, node: number): void => {
      const key = keyOf(tile);
      if (leaves.has(key)) {
        header[TILE_HEADER.treeFrom + node] = -1 - slots.get(key)!;
        return;
      }
      const first = free;
      free += 4;
      header[TILE_HEADER.treeFrom + node] = first;
      quartersOf(tile).forEach((quarter, which) => plant(quarter, first + which));
    };
    FACES.forEach((_, face) => plant({ face, column: 0, row: 0, span: shape.chunksPerFace }, face));
    for (const [slot, { face, column, row, span }] of shown) header.set([face, column, row, span], slot * TILE_FLOATS);
  };

  return {
    attend: (eye) => {
      if (attended && length(sub(eye, attended)) < step) return { changed: false, fresh: [] };
      attended = eye;
      const tiles = tilesAround(shape, eye);
      const wanted = new Set(tiles.map(keyOf));
      const kept = new Map([...slots].filter(([key]) => wanted.has(key)));
      const taken = new Set(kept.values());
      const empty = Array.from({ length: GROUND_TILES.slots }, (_, slot) => slot).filter((slot) => !taken.has(slot));
      const fresh = tiles.filter((tile) => !kept.has(keyOf(tile))).map((tile) => {
        const slot = empty.pop()!;
        kept.set(keyOf(tile), slot);
        return slot;
      });
      slots = kept;
      shown = new Map(tiles.map((tile) => [slots.get(keyOf(tile))!, tile]));
      written(tiles);
      return { changed: true, fresh };
    },
    shown: () => shown,
    header: () => header,
  };
}

export function tileUnder(header: ArrayLike<number>, spot: { readonly face: number; readonly across: number; readonly along: number }): number {
  let [node, u, v] = [spot.face, spot.across, spot.along];
  for (;;) {
    const value = header[TILE_HEADER.treeFrom + node]!;
    if (value < 0) return -1 - value;
    const [right, below] = [Number(u >= 0.5), Number(v >= 0.5)];
    [node, u, v] = [value + right + 2 * below, u * 2 - right, v * 2 - below];
  }
}
