/** @central How cut stones are bonded in a wall or a pavement, for whoever paints them and for whoever lays them, so the joint that is seen is the joint that is felt. A bond repeats every `BOND_TILE` metres with so many `rows` and `columns`, whose lines stray by the shares `uneven`, and every other row is set off by half a stone. `bondedStones` lists the stones that touch a field as plain rectangles, each with chances of its own; `bondedPieceWgsl` writes the call that finds the same stone for a picture (`pieceAt` in baked-faces.wgsl.ts). Any change to the formulas belongs in both. */
import { f } from '../../math/wgsl-values.ts';

export const BOND_TILE = 4;

export interface Bond {
  readonly rows: number;
  readonly columns: number;
  readonly uneven: { readonly rows: number; readonly columns: number };
  readonly corner: number;
  readonly salt: number;
}

export const STONE_BONDS = {
  ashlar: { rows: 8, columns: 5, uneven: { rows: 0.42, columns: 0.72 }, corner: 0.012, salt: 101 },
  bossed: { rows: 5, columns: 3, uneven: { rows: 0.16, columns: 0.36 }, corner: 0.014, salt: 201 },
  paving: { rows: 6, columns: 5, uneven: { rows: 0.5, columns: 0.8 }, corner: 0.032, salt: 401 },
} as const satisfies Readonly<Record<string, Bond>>;

export const BOND_SLIDES = { everyOther: 0.5, byChance: 0.22, salt: 41 } as const;

export type Span = readonly [low: number, high: number];

export interface BondedStone {
  readonly along: Span;
  readonly up: Span;
  readonly own: readonly [number, number, number, number];
}

const MIXES = { x: 1597334677, y: 3812015801, salt: 2798796415, more: 977, turns: [1, 2654435769, 3266489917, 668265263], stirs: [2246822519, 3266489917] } as const;
const SHARES = 2 ** 24;
const ROW_SALT = 77;
const OWN_SALT = 7;

const within = (index: number, count: number): number => ((index % count) + count) % count;

function chances(x: number, y: number, salt: number): BondedStone['own'] {
  const seed = (Math.imul(x, MIXES.x) + Math.imul(y, MIXES.y) + Math.imul(salt, MIXES.salt) + MIXES.more) >>> 0;
  return MIXES.turns.map((turn) => {
    let mixed = Math.imul(seed, turn) >>> 0;
    mixed = Math.imul(mixed ^ (mixed >>> 15), MIXES.stirs[0]) >>> 0;
    mixed = Math.imul(mixed ^ (mixed >>> 13), MIXES.stirs[1]) >>> 0;
    return (mixed >>> 8) / SHARES;
  }) as unknown as BondedStone['own'];
}

const rowLine = (row: number, { rows, uneven, salt }: Bond): number => {
  const own = within(row, rows);
  return ((row + (own === 0 ? 0 : uneven.rows * (chances(own, ROW_SALT, salt)[0] - 0.5))) * BOND_TILE) / rows;
};

const columnLine = (column: number, bed: number, { columns, uneven, salt }: Bond): number =>
  ((column + uneven.columns * (chances(within(column, columns), bed, salt)[1] - 0.5)) * BOND_TILE) / columns;

const counted = ([low, high]: Span, size: number): readonly number[] => {
  const from = Math.floor(low / size) - 1;
  return Array.from({ length: Math.ceil(high / size) + 1 - from }, (_, nth) => from + nth);
};

const touches = ([low, high]: Span, [from, to]: Span): boolean => low < to && high > from;

export function bondedStones(bond: Bond, field: { readonly along: Span; readonly up: Span }): readonly BondedStone[] {
  const { rows, columns, salt } = bond;
  return counted(field.up, BOND_TILE / rows).flatMap((row) => {
    const up: Span = [rowLine(row, bond), rowLine(row + 1, bond)];
    if (!touches(up, field.up)) return [];
    const bed = within(row, rows);
    const slides = (((bed % 2) * BOND_SLIDES.everyOther + BOND_SLIDES.byChance * chances(bed, BOND_SLIDES.salt, salt)[0]) * BOND_TILE) / columns;
    return counted([field.along[0] + slides, field.along[1] + slides], BOND_TILE / columns).flatMap((column): readonly BondedStone[] => {
      const along: Span = [columnLine(column, bed, bond) - slides, columnLine(column + 1, bed, bond) - slides];
      return touches(along, field.along) ? [{ along, up, own: chances(within(column, columns), bed, salt + OWN_SALT) }] : [];
    });
  });
}

export const bondedPieceWgsl = ({ rows, columns, uneven, corner, salt }: Bond, at = 'p'): string => `pieceAt(${at}, ${rows}, ${columns}, ${f(uneven.rows)}, ${f(uneven.columns)}, ${f(corner)}, ${salt}u)`;
