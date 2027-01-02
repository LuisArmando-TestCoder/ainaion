/** @central Level 0: what hangs from a ceiling, as high as the room it comes into, and what lies on a floor. A lamp is as tall as its own body: the cord above it is in nobody's way. */
import { around } from '../../../burrow/index.ts';
import { carpetOf, chandelier, lantern, together } from '../../hotel-pieces.ts';
import { type HotelMapping, piece } from '../../level-piece.ts';

const LANTERN = { half: 0.13, middle: 0.17, tall: 0.5, power: 5 } as const;
const CROWN = { wide: 0.5, middle: 0.26, tall: 0.85, power: 11 } as const;
const RUG = { thick: 0.012 } as const;

const rugOf = (id: string, types: readonly string[], [long, wide]: readonly [number, number]): HotelMapping => piece({ id, types, kilograms: 9, out: [long / 2, wide / 2], tall: RUG.thick, draws: ({ place }) => together([{ blocks: [carpetOf(place, around(0, long), around(0, wide))] }]) });

export const OVERHEAD_AND_UNDERFOOT = [
  piece({ id: 'hanging lantern', types: ['hanging lamp'], kilograms: 3, out: [LANTERN.half, LANTERN.half], isRound: true, tall: LANTERN.tall, draws: ({ spot, tall }) => lantern(spot(0, LANTERN.middle, 0), tall - LANTERN.middle, LANTERN.power) }),
  piece({ id: 'crown of candles', types: ['chandelier'], kilograms: 20, out: [CROWN.wide + 0.08, CROWN.wide + 0.08], isRound: true, tall: CROWN.tall, draws: ({ spot, tall }) => chandelier(spot(0, CROWN.middle, 0), CROWN.wide, tall - CROWN.middle, CROWN.power) }),
  rugOf('supper rug', ['supper rug'], [2.3, 1.9]),
  rugOf('hearth rug', ['hearth rug'], [1.7, 1.1]),
  rugOf('corner rug', ['corner rug'], [1.5, 1.2]),
] as const satisfies readonly HotelMapping[];
