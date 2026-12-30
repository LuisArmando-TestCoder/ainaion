/** @central Ground as a sheet of square cells, and the only question a walker asks of it: may one step from this cell to the one beside it? It knows no planet, no cave and no creature. `walkedToward` goes straight until a step is refused and says which, and never slips between two cells that touch only at a corner. */
export interface Cell {
  readonly i: number;
  readonly j: number;
}

export type Way = 0 | 1 | 2 | 3;

export interface Cells {
  readonly mayStep: (from: Cell, way: Way) => boolean;
}

export interface Walked {
  readonly at: Cell;
  readonly refused: Way | undefined;
}

const STEPS: readonly Cell[] = [{ i: 1, j: 0 }, { i: 0, j: 1 }, { i: -1, j: 0 }, { i: 0, j: -1 }];

export const turnedLeft = (way: Way): Way => ((way + 1) % 4) as Way;
export const turnedRight = (way: Way): Way => ((way + 3) % 4) as Way;
export const beside = ({ i, j }: Cell, way: Way): Cell => ({ i: i + STEPS[way]!.i, j: j + STEPS[way]!.j });
export const isSame = (one: Cell, other: Cell): boolean => one.i === other.i && one.j === other.j;
export const cellsApart = (one: Cell, other: Cell): number => Math.hypot(one.i - other.i, one.j - other.j);

export function* cellsBetween(from: Cell, to: Cell): Iterable<Cell> {
  const steps = Math.ceil(cellsApart(from, to));
  for (let step = 0; step <= steps; step++) {
    const share = steps === 0 ? 0 : step / steps;
    yield { i: Math.round(from.i + (to.i - from.i) * share), j: Math.round(from.j + (to.j - from.j) * share) };
  }
}

export function walkedToward(cells: Cells, from: Cell, to: Cell): Walked {
  const [across, along] = [Math.abs(to.i - from.i), Math.abs(to.j - from.j)];
  const [ahead, aside]: readonly [Way, Way] = [to.i > from.i ? 0 : 2, to.j > from.j ? 1 : 3];
  let at = from;
  for (let [crossed, climbed] = [0, 0]; crossed < across || climbed < along; ) {
    const lead = (1 + 2 * crossed) * along - (1 + 2 * climbed) * across;
    const isCorner = lead === 0;
    if (isCorner && cells.mayStep(at, aside) && !cells.mayStep(beside(at, aside), ahead)) return { at: beside(at, aside), refused: ahead };
    if (isCorner && !cells.mayStep(at, aside)) return { at, refused: aside };
    const way: Way = lead <= 0 ? ahead : aside;
    if (!cells.mayStep(at, way)) return { at, refused: way };
    at = beside(at, way);
    if (way === ahead) crossed += 1;
    else climbed += 1;
    if (!isCorner) continue;
    if (!cells.mayStep(at, aside)) return { at, refused: aside };
    at = beside(at, aside);
    climbed += 1;
  }
  return { at, refused: undefined };
}

export const isClear = (cells: Cells, from: Cell, to: Cell): boolean => walkedToward(cells, from, to).refused === undefined;
