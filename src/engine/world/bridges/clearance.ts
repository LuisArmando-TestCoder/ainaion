/** @central How far one may go from a spot without meeting anything built, so that a long look leaps over empty air instead of feeling its way through it. The answer is never too great and may be too small: 0 says only "go carefully here". Parts are sorted into squares of several sizes, each together with its neighbours, and for each square the heights that hold something are kept, so an empty hall is crossed in a few leaps and the space between two chairs in small ones. */
import { type Part, reachOf, type Span } from './bridge-parts.ts';

export const CLEARANCE = { cells: [32, 10, 3], joins: 1 } as const;

export type Clearance = (x: number, y: number, z: number) => number;
type Box = readonly [least: readonly [number, number, number], most: readonly [number, number, number]];

export function metresToBox([least, most]: Box, x: number, y: number, z: number): number {
  return Math.hypot(Math.max(least[0] - x, 0, x - most[0]), Math.max(least[1] - y, 0, y - most[1]), Math.max(least[2] - z, 0, z - most[2]));
}

function heightsOf(part: Part, from: number, to: number): Span {
  if (part.shape === 'arch') return { low: part.at[1], top: Math.max(part.topAt(-part.wide), part.topAt(0), part.topAt(part.wide)) };
  if (part.shape === 'prism') {
    const [x0, x1] = reachOf(part);
    const rises = [from, to].map((x) => part.slope * (Math.min(x1, Math.max(x0, x)) - part.at[0]));
    return { low: part.at[1] + Math.min(...rises), top: part.at[1] + Math.max(...rises) + part.tall };
  }
  if (part.shape === 'floor') return { low: part.top - part.thick, top: part.top };
  return { low: part.low, top: part.shape === 'tube' ? part.low + part.tall : part.low + (part.steps + 1) * part.rise };
}

const keyOf = (column: number, row: number): number => (column + 4096) * 8192 + row + 4096;

function merged(spans: readonly Span[]): readonly Span[] {
  const bands: { low: number; top: number }[] = [];
  for (const { low, top } of spans.toSorted((one, other) => one.low - other.low)) {
    const last = bands.at(-1);
    if (last && low < last.top + CLEARANCE.joins) last.top = Math.max(last.top, top);
    else bands.push({ low, top });
  }
  return bands;
}

function clearIn(parts: readonly Part[], cell: number): Clearance {
  const held = new Map<number, Span[]>();
  for (const part of parts) {
    const [x0, x1, z0, z1] = reachOf(part).map((metres, side) => Math.floor(metres / cell) + (side % 2 === 0 ? -1 : 1)) as unknown as readonly [number, number, number, number];
    for (let column = x0; column <= x1; column++) {
      const heights = heightsOf(part, (column - 1) * cell, (column + 2) * cell);
      for (let row = z0; row <= z1; row++) {
        const key = keyOf(column, row);
        const spans = held.get(key);
        if (spans) spans.push(heights);
        else held.set(key, [heights]);
      }
    }
  }
  const bands = new Map([...held].map(([key, spans]) => [key, merged(spans)] as const));
  return (x, y, z) => (bands.get(keyOf(Math.floor(x / cell), Math.floor(z / cell))) ?? []).reduce((clear, { low, top }) => Math.min(clear, Math.max(low - y, y - top, 0)), cell);
}

export function clearanceOf(parts: readonly Part[]): Clearance {
  const solid = parts.filter(({ isSoft }) => !isSoft);
  const sizes = CLEARANCE.cells.map((cell) => clearIn(solid, cell));
  return (x, y, z) => sizes.reduce((most, clear) => Math.max(most, clear(x, y, z)), 0);
}

