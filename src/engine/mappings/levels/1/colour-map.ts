/** @central Level 1: what stands together in one place, told by two small pictures seen from above. In `what` each colour says what goes there, in `holds` each colour says how it is held: white is free and fills itself by dice, and four colours lock a thing there, each looking another way. Every field of one colour becomes an `Accepting`, the same as a table or a chair gives, so a room, a market or a field of crops is filled by the same rule as a table top. A colour that is a little off, as paint programs leave it, snaps to the nearest one in the key. `slotsOf` makes the fields the patches of a mapping, whose middle lies `ahead` of the first row: a locked thing stands exactly in the middle of its field and is another one than in the next field of its colour. */
import type { Accepting, Spot, TypeId } from '../accepting.ts';
import type { Slot } from '../mapping.ts';

export interface Picture {
  readonly colours: readonly string[];
  readonly rows: readonly string[];
}

export interface ColourMap {
  readonly metres: number;
  readonly what: Picture;
  readonly holds: Picture;
}

export interface Meaning {
  readonly takes: TypeId;
  readonly only?: string;
  readonly most?: number;
  readonly apart?: number;
}

export type ColourKey = Readonly<Record<string, Meaning | null>>;

export interface Field {
  readonly isLocked: boolean;
  readonly accepting: Accepting;
}

export const COLOUR_MAP = { within: 40, tall: 3, most: 12, apart: 0.05 } as const;
export const FREE = '#ffffff';
export const LOCKS: Readonly<Record<string, number>> = { '#ff0000': Math.PI, '#00ff00': 0, '#0000ff': -Math.PI / 2, '#ffff00': Math.PI / 2 };

const channelsOf = (colour: string): readonly number[] => [1, 3, 5].map((from) => Number.parseInt(colour.slice(from, from + 2), 16));

function nearestIn(key: readonly string[], colour: string): string {
  const own = channelsOf(colour);
  const offBy = (other: string): number => Math.hypot(...channelsOf(other).map((value, nth) => value - own[nth]!));
  const best = key.reduce((nearest, other) => (offBy(other) < offBy(nearest) ? other : nearest));
  if (offBy(best) > COLOUR_MAP.within) throw new Error(`No colour of the key is near ${colour}`);
  return best;
}

interface Square {
  readonly what: string;
  readonly hold: string;
}

const squaresOf = ({ what, holds }: ColourMap, key: ColourKey): readonly (readonly Square[])[] => {
  const read = ({ colours, rows }: Picture, known: readonly string[]): readonly (readonly string[])[] => {
    const meant = colours.map((colour) => nearestIn(known, colour));
    return rows.map((row) => Array.from(row, (letter) => meant[letter.charCodeAt(0) - 97]!));
  };
  const [things, held] = [read(what, Object.keys(key)), read(holds, [FREE, ...Object.keys(LOCKS)])];
  if (things.length !== held.length || things.some((row, nth) => row.length !== held[nth]!.length)) throw new Error('Both pictures of a colour map are one size');
  return things.map((row, down) => row.map((thing, across) => ({ what: thing, hold: held[down]![across]! })));
};

export function fieldsOf(map: ColourMap, key: ColourKey): readonly Field[] {
  const squares = squaresOf(map, key);
  const seen = new Set<Square>();
  const isSame = (one: Square, other: Square | undefined): boolean => other !== undefined && !seen.has(other) && one.what === other.what && one.hold === other.hold;
  const wide = squares[0]!.length;
  return squares.flatMap((row, down) => row.flatMap((square, across): readonly Field[] => {
    const meaning = key[square.what];
    if (!meaning || seen.has(square)) return [];
    let [right, low] = [across, down];
    while (isSame(square, row[right + 1])) right++;
    while (squares[low + 1]?.slice(across, right + 1).every((other) => isSame(square, other))) low++;
    squares.slice(down, low + 1).forEach((each) => each.slice(across, right + 1).forEach((other) => seen.add(other)));
    const { takes, only, most = COLOUR_MAP.most, apart = COLOUR_MAP.apart } = meaning;
    const turn = LOCKS[square.hold];
    const [deep, half] = [((low - down + 1) * map.metres) / 2, ((right - across + 1) * map.metres) / 2];
    const at: Spot = [(down * map.metres) + deep, 0, (across - wide / 2) * map.metres + half];
    const isAcross = turn !== undefined && Math.abs(Math.sin(turn)) > 0.5;
    const where = { at, tall: 0, turn: turn ?? 0, deep: isAcross ? half : deep, half: isAcross ? deep : half };
    return [{ isLocked: turn !== undefined, accepting: { takes, ...(only !== undefined && { only }), how: { does: 'stands' }, where, limits: { most: turn === undefined ? most : 1, tall: COLOUR_MAP.tall, kilograms: Infinity, apart } } }];
  }));
}

export const slotsOf = (fields: readonly Field[], ahead: number): readonly Slot[] => fields.map(({ isLocked, accepting }) => {
  const { at: [x, y, z] } = accepting.where;
  return { ...accepting, where: { ...accepting.where, at: [x - ahead, y, z] }, fills: isLocked ? { kinds: 'each another', strays: 0 } : { kinds: 'alike' } };
});
