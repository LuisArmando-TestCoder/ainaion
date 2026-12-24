/** @central The painted cloths and the tubular chimes that hang in the temple, as numbers. A cloth goes from a rod under the ceiling in a slack arch to a rod on the wall, and falls down the wall between two windows, so it never stands before the glass. HANGINGS holds its sizes and the cuts, CLOTHS where each piece hangs, CHIMES where the chimes hang. How a cut falls is worked out once by physics/cloth-drape.ts while the world is built, and packed here as whole numbers. */
import type { Vec3 } from '../math/vec3.ts';
import { fromShrine, SHRINE, type Shrine } from './shrine.ts';

export const HANGINGS = {
  wide: 1.12,
  gathered: 0.86,
  pleats: 3,
  pleatDeep: 0.05,
  across: 14,
  spacing: 0.13,
  tail: 2.2,
  fringe: 0.16,
  offWall: 0.3,
  start: 5.25,
  high: 9.1,
  wallHigh: 8.86,
  rod: 0.035,
  slack: 1.075,
  unit: 1 / 2048,
  lowest: 7.4,
} as const;

export interface Cut {
  readonly reach: number;
  readonly drop: number;
  readonly own: number;
}

const { hall } = SHRINE;
const sideways = { reach: hall.side - HANGINGS.offWall - HANGINGS.start, drop: HANGINGS.high - HANGINGS.wallHigh };
const forward = { reach: hall.front - HANGINGS.offWall - HANGINGS.start, drop: HANGINGS.high - HANGINGS.wallHigh };
export const cuts: readonly Cut[] = [{ ...sideways, own: 1 }, { ...sideways, own: 2 }, { ...forward, own: 3 }, { ...forward, own: 4 }];

export interface HungCloth {
  readonly cut: number;
  readonly axis: 'front' | 'side';
  readonly sign: number;
  readonly along: number;
  readonly weave: number;
}

export const CLOTHS: readonly HungCloth[] = [
  ...[1, -1].flatMap((sign) => [-5.55, -1.85, 1.85, 5.55].map((along, index) => ({ cut: index % 2, axis: 'side' as const, sign, along, weave: (index + (sign > 0 ? 0 : 2)) % 4 }))),
  ...[-6.7, -2.5, 2.5, 6.7].map((along, index) => ({ cut: 2 + (index % 2), axis: 'front' as const, sign: 1, along, weave: (index + 1) % 4 })),
  ...[-7.5, 7.5].map((along, index) => ({ cut: 2 + index, axis: 'front' as const, sign: -1, along, weave: index * 2 })),
];

export const hungAt = ({ axis, sign, along }: HungCloth, [out, height, across]: Vec3): Vec3 => {
  const reach = sign * (HANGINGS.start + out);
  return axis === 'front' ? [reach, HANGINGS.high + height, along + across] : [along + across, HANGINGS.high + height, reach];
};

export interface Drape {
  readonly rows: number;
  readonly points: Float32Array<ArrayBuffer>;
}

export function packDrapes(drapes: readonly Drape[]): Uint8Array<ArrayBuffer> {
  const whole = drapes.flatMap(({ rows, points }) => [rows, ...Array.from(points, (metres) => Math.round(metres / HANGINGS.unit))]);
  return new Uint8Array(Int16Array.from(whole).buffer);
}

export function unpackDrapes(bytes: Uint8Array): readonly Drape[] {
  const whole = new Int16Array(new Uint8Array(bytes).buffer);
  const drapes: Drape[] = [];
  for (let at = 0; at < whole.length; ) {
    const rows = whole[at]!;
    const count = rows * (HANGINGS.across + 1) * 3;
    drapes.push({ rows, points: Float32Array.from(whole.subarray(at + 1, at + 1 + count), (steps) => steps * HANGINGS.unit) });
    at += 1 + count;
  }
  return drapes;
}

export interface Chime {
  readonly at: Vec3;
  readonly cord: number;
}

export const CHIME = { tubes: 7, ring: 0.115, reach: 0.0135, longest: 0.78, shortest: 0.52, disc: 0.15, sail: 1.02 } as const;

export const CHIMES: readonly Chime[] = [
  { at: [11.7, 4.3, -2.7], cord: 0.36 },
  { at: [11.7, 4.3, 2.7], cord: 0.36 },
  { at: [7.7, 4.15, -2.9], cord: 0.55 },
  { at: [7.7, 4.15, 2.9], cord: 0.55 },
  { at: [-4.9, 4.4, -6.5], cord: 4.8 },
  { at: [-4.9, 4.4, 6.5], cord: 4.8 },
];

export const chimesOf = (shrine: Shrine): readonly Vec3[] => CHIMES.map(({ at: [front, height, side] }) => fromShrine(shrine, [front, height - CHIME.longest / 2, side]));

export const tubeLength = (index: number): number => CHIME.longest * (CHIME.shortest / CHIME.longest) ** (index / (CHIME.tubes - 1));
