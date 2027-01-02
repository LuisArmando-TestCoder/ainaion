/** @central The rowboats and their oars as a picture between two steps shows them. Each step is noted together with the body, and both are mixed by the same share, so whoever sits in a boat never slides along its bench, on the water or aloft. Only a boat that is laid somewhere else is shown where it now is; whether it was laid or only flew fast is judged against the rider, who goes wherever their own boat goes. */
import { length, mix, sub, type Vec3 } from '../engine/math/index.ts';
import { type Boating, BOAT_ROW_FLOATS, LEFT_TO_ITSELF } from '../engine/physics/index.ts';
import { blendedRow } from './blended-row.ts';

const PLACE = { turn: 0, at: 4 } as const;

export interface BoatsNoted {
  readonly rider: Vec3;
  readonly rows: Float32Array;
}

export interface BoatsShown {
  readonly rows: Float32Array;
  readonly behind: (row: number) => Vec3;
}

const placeIn = (rows: Float32Array, row: number): Vec3 => [...rows.subarray(row * BOAT_ROW_FLOATS + PLACE.at, row * BOAT_ROW_FLOATS + PLACE.at + 3)] as unknown as Vec3;

export const notedBoats = (boating: Pick<Boating, 'pack'>, rows: number, elapsed: number, rider: Vec3): BoatsNoted => ({ rider, rows: boating.pack(elapsed, new Float32Array(rows * BOAT_ROW_FLOATS)) });

export function boatsBetween(before: BoatsNoted, after: BoatsNoted, blend: number): BoatsShown {
  const body = sub(after.rider, before.rider);
  const rows = Float32Array.from(after.rows);
  for (let row = 0; row < rows.length / BOAT_ROW_FLOATS; row++) {
    const [start, end] = [placeIn(before.rows, row), placeIn(after.rows, row)];
    const moved = sub(end, start);
    if (Math.min(length(moved), length(sub(moved, body))) > LEFT_TO_ITSELF.farthestMove) continue;
    const [from, to] = [row * BOAT_ROW_FLOATS, (row + 1) * BOAT_ROW_FLOATS];
    rows.set(blendedRow(before.rows.subarray(from, to), after.rows.subarray(from, to), PLACE.turn, blend), from);
    rows.set(mix(start, end, blend), from + PLACE.at);
  }
  return { rows, behind: (row) => sub(placeIn(rows, row), placeIn(after.rows, row)) };
}
