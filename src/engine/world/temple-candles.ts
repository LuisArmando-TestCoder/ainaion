/** @central The candles on the altar of the great temple: where each stands and how tall it still is, told once for the shape that is built and for the flame that burns on it. Everything follows from the altar of SHRINE. */
import { type Flame, kindledAt } from '../mappings/fire/index.ts';
import { SHRINE } from './shrine.ts';
import { type Temple, templePlace } from './temple.ts';

const { altar } = SHRINE;

export const TEMPLE_CANDLES = { sides: [-2.4, -1.9, -1.4, 1.4, 1.9, 2.4], inset: 0.18, stick: 0.2, wick: 0.012, least: 0.24, varies: 0.1, share: 1.7 } as const;

export interface TempleCandle {
  readonly front: number;
  readonly side: number;
  readonly tall: number;
}

const C = TEMPLE_CANDLES;

export const templeCandles: readonly TempleCandle[] = C.sides.map((side) => ({ front: altar.front + altar.deep - C.inset, side, tall: C.least + C.varies * Math.abs(Math.sin(side * 7)) }));

export const templeFires = (temple: Temple): readonly Flame[] => templeCandles.map(({ front, side, tall }) => {
  const foot = altar.tall + C.stick + tall + C.wick;
  return kindledAt({ burns: 'candle', from: [front, foot, side], to: [front, foot + 0.008, side], share: C.share }, (spot) => templePlace(temple, spot));
});
