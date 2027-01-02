/** @central Level 0: the tables, and what each of them lays on its own top. What can be taken up lies near an edge that stays open: the long sides of a supper table belong to its chairs, so its small things lie toward its ends. */
import { type Accepting, SMALL_THING, type Slot } from '../../../../mappings/levels/index.ts';
import { around } from '../../../burrow/index.ts';
import { HOTEL_PIECES, table } from '../../hotel-pieces.ts';
import { taking, thing } from '../../hotel-theme.ts';
import { laysOn } from '../../hotel-uses.ts';
import { lowTable, TEA_TABLE } from '../../hotel-wonders.ts';
import { type HotelMapping, piece } from '../../level-piece.ts';

const SUPPER = { long: 1.9, wide: 0.95, places: 2, plate: 0.3, middle: 0.3, end: 0.6 } as const;
const TEA = { most: 5, pot: 0.34 } as const;
const SIDE = { wide: 0.5 } as const;
const BOARD = { deep: 0.46, long: 1.7, lip: 0.02, tall: 0.95, top: 1 } as const;

const strip = (top: Accepting, { takes, at, half, most, apart = 0.05, turn = 0 }: { readonly takes: string; readonly at: number; readonly half: number; readonly most: number; readonly apart?: number; readonly turn?: number }): Slot => ({
  ...top,
  takes,
  where: { ...top.where, at: [top.where.at[0], 0, at], half, turn: top.where.turn + turn },
  limits: { ...top.limits, most, apart },
  fills: { kinds: takes === SMALL_THING ? 'each another' : 'alike' },
});

const endOf = (top: Accepting, side: 1 | -1): Accepting => ({ ...top, where: { ...top.where, at: [side * (top.where.deep - SUPPER.end / 2), 0, 0], deep: SUPPER.end / 2 } });

const laidForSupper = (top: Accepting): readonly Slot[] => [
  ...[-1, 1].map((side) => strip(top, { takes: 'plate', at: side * (SUPPER.wide / 2 - SUPPER.plate / 2 - 0.02), half: SUPPER.plate / 2, most: SUPPER.places })),
  ...([-1, 1] as const).map((side) => strip(endOf(top, side), { takes: SMALL_THING, at: 0, half: SUPPER.middle / 2, most: 1 })),
];

const laidForTea = (top: Accepting): readonly Slot[] => [
  strip(top, { takes: 'teapot', at: 0, half: TEA.pot / 2, most: 1 }),
  strip(top, { takes: 'cup', at: 0.28, half: 0.12, most: 2, apart: 0.2 }),
  strip(top, { takes: 'cup', at: -0.28, half: 0.12, most: 2, apart: 0.2 }),
];

const strewn = (most: number) => (top: Accepting): readonly Slot[] => [{ ...top, limits: { ...top.limits, most, apart: 0.12 }, fills: { kinds: 'each another' } }];

export const TABLES = [
  piece({ id: 'supper table', types: ['table'], kilograms: 60, draws: ({ place }) => table(place, 0, 0, SUPPER.long, SUPPER.wide), holds: laidForSupper }),
  piece({ id: 'tea table', types: ['low table'], kilograms: 20, out: [TEA_TABLE.long / 2, TEA_TABLE.wide / 2], draws: ({ place }) => lowTable(place, 0, 0), holds: laidForTea }),
  piece({ id: 'side table', types: ['side table'], kilograms: 12, draws: ({ place }) => table(place, 0, 0, SIDE.wide, SIDE.wide), holds: strewn(2) }),
  piece({
    id: 'sideboard',
    types: ['sideboard'],
    kilograms: 80,
    draws: ({ place }) => {
      const { deep, long, lip, tall, top } = BOARD;
      return taking(
        thing('sideboard', place(around(0, deep), [0, tall], around(0, long), 'wood', 'shades'), place(around(0, deep + 2 * lip), [tall, top], around(0, long + 2 * lip), 'marble', 'soft')),
        laysOn(place, { ahead: around(0, deep), aside: around(0, long), tall: top }),
      );
    },
    holds: strewn(4),
  }),
] as const satisfies readonly HotelMapping[];

export const SUPPER_TABLE = { ...SUPPER, tall: HOTEL_PIECES.table.top } as const;
