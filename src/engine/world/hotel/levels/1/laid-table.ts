/** @central Level 1: a table with everybody's chair drawn up to it, a rug below and candles above. */
import { LEVEL_0, type Slot } from '../../../../mappings/levels/index.ts';
import { HOTEL_PIECES } from '../../hotel-pieces.ts';
import { type HotelMapping, put } from '../../level-piece.ts';
import { SUPPER_TABLE } from '../0/tables.ts';

const CHAIR = { deep: (HOTEL_PIECES.chair.seat[0] + 0.02 + LEVEL_0.sits.stepsIn) / 2, room: 0.005 } as const;
const LAID = { long: 2.4, rug: [1.16, 0.96], crown: { up: 1.95, half: 0.65, tall: 0.95 } } as const;
const beside = SUPPER_TABLE.wide / 2 + CHAIR.deep + CHAIR.room;

const chairsOn = (side: 1 | -1): Slot => put({ takes: 'chair', at: [0, side * beside], deep: CHAIR.deep + CHAIR.room, half: SUPPER_TABLE.long / 2, turn: (-side * Math.PI) / 2, tall: 1.2, most: SUPPER_TABLE.places, apart: 0.2 });

export const LAID_TABLES = [
  {
    id: 'laid supper table',
    types: ['laid table'],
    footing: { out: [LAID.long / 2, beside + CHAIR.deep + CHAIR.room] },
    tall: LAID.crown.up + LAID.crown.tall,
    kilograms: 300,
    accepts: [
      put({ takes: 'table', only: 'supper table', at: [0, 0], deep: SUPPER_TABLE.long / 2, half: SUPPER_TABLE.wide / 2, tall: 1.6 }),
      chairsOn(1),
      chairsOn(-1),
      put({ takes: 'supper rug', at: [0, 0], deep: LAID.rug[0], half: LAID.rug[1], tall: 0.02 }),
      put({ takes: 'chandelier', at: [0, 0], deep: LAID.crown.half, half: LAID.crown.half, up: LAID.crown.up, tall: LAID.crown.tall }),
    ],
  },
] as const satisfies readonly HotelMapping[];
