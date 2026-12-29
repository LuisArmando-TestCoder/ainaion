/** @central Decides where every piece of a page goes when the page may not scroll. A piece with a `least` height, such as a gallery that scrolls inside itself, stays where that much is free and takes what room there is. Pieces are poured in order into the free boxes of the first slide, and whatever does not fit goes on to as many further slides as it needs. Pure sums: leaves.ts measures the pieces and puts them in place. */
export interface Piece {
  readonly tall: number;
  readonly least?: number | undefined;
  readonly lane?: string | undefined;
}

export interface Box {
  readonly column: number;
  readonly top: number;
  readonly tall: number;
  readonly lanes?: readonly string[];
}

export interface Room {
  readonly columns: number;
  readonly tall: number;
  readonly gap: number;
  readonly first: readonly Box[];
}

export interface Spot {
  readonly slide: number;
  readonly column: number;
  readonly top: number;
  readonly tall: number;
}

export interface Poured {
  readonly spots: readonly Spot[];
  readonly slides: number;
}

export function pour(pieces: readonly Piece[], { columns, tall, gap, first }: Room): Poured {
  const firstFurther = first.length ? 1 : 0;
  const filled: number[] = [];
  const reached = new Map<string | undefined, number>();
  let furthest = first.length;
  const boxAt = (index: number): Box => first[index] ?? { column: (index - first.length) % columns, top: 0, tall };
  const slideOf = (index: number): number => (index < first.length ? 0 : firstFurther + Math.floor((index - first.length) / columns));
  const takes = (index: number, piece: Piece): boolean => {
    const box = boxAt(index);
    if (box.lanes && piece.lane && !box.lanes.includes(piece.lane)) return false;
    const used = filled[index];
    if (used === undefined && index >= first.length) return true;
    return (used === undefined ? 0 : used + gap) + Math.min(piece.tall, piece.least ?? piece.tall) <= box.tall;
  };
  const spots = pieces.map((piece): Spot => {
    let index = reached.get(piece.lane) ?? 0;
    while (!takes(index, piece)) index = index + 1 < first.length ? index + 1 : Math.max(index + 1, furthest);
    if (index >= first.length) furthest = index;
    reached.set(piece.lane, index);
    const start = filled[index] === undefined ? 0 : filled[index] + gap;
    const box = boxAt(index);
    const shownTall = Math.min(piece.tall, box.tall - start);
    filled[index] = start + shownTall;
    return { slide: slideOf(index), column: box.column, top: box.top + start, tall: shownTall };
  });
  return { spots, slides: 1 + spots.reduce((most, { slide }) => Math.max(most, slide), 0) };
}

export interface Sized {
  readonly units: number;
}

export function rowsOf<Tile extends Sized>(tiles: readonly Tile[], unitsPerRow: number): readonly (readonly Tile[])[] {
  const rows: Tile[][] = [];
  let left = 0;
  for (const tile of tiles) {
    if (tile.units > left || !rows.length) {
      rows.push([]);
      left = unitsPerRow;
    }
    rows[rows.length - 1]!.push(tile);
    left -= tile.units;
  }
  return rows;
}
