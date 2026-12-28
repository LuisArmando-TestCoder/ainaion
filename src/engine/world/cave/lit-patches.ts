/** @central Which patches of glowing moss light the air around the eye: the nearest ones, as many as the shader asks for, so the light in the air never costs more in a cave that is full of moss. A place that no patch fills stays dark. */
import type { Spot } from './cave-plan.ts';

export function nearestPatches(rows: Float32Array, floats: number, eye: Spot, most: number): Float32Array<ArrayBuffer> {
  const metres = (row: number): number => Math.hypot(rows[row * floats]! - eye[0], rows[row * floats + 1]! - eye[1], rows[row * floats + 2]! - eye[2]);
  const chosen = new Float32Array(most * floats);
  Array.from({ length: rows.length / floats }, (_, row) => ({ row, away: metres(row) }))
    .sort((one, other) => one.away - other.away)
    .slice(0, most)
    .forEach(({ row }, place) => chosen.set(rows.subarray(row * floats, (row + 1) * floats), place * floats));
  return chosen;
}
