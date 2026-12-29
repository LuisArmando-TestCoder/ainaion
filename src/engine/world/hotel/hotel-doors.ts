/** @central The doors of the hotel. A door knows nothing but how near somebody is: it swings open for whoever comes close and falls shut behind them, the same way for the same place, so nobody has to remember it. A shut door hides all that lies behind it. */
import { smoothstep } from '../../math/smoothstep.ts';
import type { Doorway } from '../burrow/index.ts';
import type { HotelSpot } from './hotel-measures.ts';

export const HOTEL_DOORS = { opens: { gate: [4.2, 6.5], room: [1.5, 2.6] }, turns: 1.62, thick: 0.05, inset: 0.06 } as const;

const GATE_WIDE = 1.5;
const between = (low: number, high: number): number => (low + high) / 2;

export function openness({ low, high, closes }: Doorway, visitors: readonly HotelSpot[]): number {
  if (closes !== 'door') return 1;
  const wide = Math.max(high[0] - low[0], high[2] - low[2]);
  const [near, far] = wide > GATE_WIDE ? HOTEL_DOORS.opens.gate : HOTEL_DOORS.opens.room;
  const nearest = Math.min(...visitors.map(([ahead, up, aside]) => (up > low[1] - 1 && up < high[1] + 0.5 ? Math.hypot(ahead - between(low[0], high[0]), aside - between(low[2], high[2])) : Infinity)));
  return 1 - smoothstep(near, far, Math.min(nearest, far));
}
