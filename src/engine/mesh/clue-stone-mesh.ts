/** @central The body of a clue's stone: a rough upright slab with worn edges and a level face for the text. It stands in its own metres: x across, y up from the root, z out towards the reader. */
import { diceOf } from '../world/sanctuary-plan.ts';
import type { ClueName } from '../world/script/clue-messages.ts';
import type { WallSign } from '../world/cave/cave-writing.ts';
import { CLUE_STONE, stoneSize } from '../world/clues/clue-stones.ts';
import { writeFlat } from '../world/clues/flat-writing.ts';

export const STONE_MESH = { corners: 28, square: 0.32, chips: 0.05, worn: 0.07, proud: 0.006 } as const;
export const STONE_VERTEX_FLOATS = 6;

type Corner = readonly [x: number, y: number, z: number];

const rounded = (value: number): number => Math.sign(value) * Math.abs(value) ** STONE_MESH.square;

const normalOf = ([a, b, c]: readonly [Corner, Corner, Corner]): Corner => {
  const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]] as [number[], number[]];
  const normal = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
  const long = Math.hypot(...normal);
  return normal.map((value) => value / long) as unknown as Corner;
};

export function clueStoneMesh(clue: ClueName): Float32Array<ArrayBuffer> {
  const { corners, chips, worn } = STONE_MESH;
  const { half, tall } = stoneSize(clue);
  const { thick, sinks } = CLUE_STONE;
  const dice = diceOf(clue.length * 31 + clue.charCodeAt(0), 9);
  const high = (tall + sinks) / 2;
  const outline = Array.from({ length: corners }, (_, corner) => {
    const angle = (corner / corners) * 2 * Math.PI;
    const chipped = 1 + chips * dice();
    return [rounded(Math.cos(angle)) * half * chipped, high + rounded(Math.sin(angle)) * high * chipped] as const;
  });
  const ringAt = (z: number, inset: number): readonly Corner[] => outline.map(([x, y]) => [x * (1 - inset / half), high + (y - high) * (1 - inset / high), z]);
  const rings = [ringAt(-thick / 2, worn), ringAt(worn - thick / 2, 0), ringAt(thick / 2 - worn, 0), ringAt(thick / 2, worn)];
  const [back, front]: readonly [Corner, Corner] = [[0, high, -thick / 2], [0, high, thick / 2]];
  const faces = outline.flatMap((_, corner): readonly (readonly [Corner, Corner, Corner])[] => {
    const next = (corner + 1) % corners;
    const sides = rings.slice(1).flatMap((ring, index): readonly (readonly [Corner, Corner, Corner])[] => {
      const before = rings[index]!;
      return [[before[corner]!, before[next]!, ring[next]!], [before[corner]!, ring[next]!, ring[corner]!]];
    });
    return [...sides, [back, rings[0]![next]!, rings[0]![corner]!], [front, rings.at(-1)![corner]!, rings.at(-1)![next]!]];
  });
  return Float32Array.from(faces.flatMap((face) => face.flatMap((corner) => [...corner, ...normalOf(face)])));
}

export function writeOnStone(clue: ClueName): readonly WallSign[] {
  const { text, tall } = stoneSize(clue);
  const { thick, sinks, margin } = CLUE_STONE;
  return writeFlat(text, { at: [0, sinks + tall - margin - text.tall / 2, thick / 2 + STONE_MESH.proud], up: [0, 1, 0], out: [0, 0, 1] });
}
