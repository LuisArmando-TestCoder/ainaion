/** @central The things of the hotel that stand in one room alone, and that one remembers it by: a telescope on a desk and the planets, a tea table, a small stage, a grand piano and a harp, a ship's wheel, chessmen as tall as a child, an alchemist's still, a shell of a bath, crystals, and a fountain among leaves. */
import { around } from '../burrow/index.ts';
import type { HotelSpot } from './hotel-measures.ts';
import type { HotelPaint } from './hotel-paints.ts';
import { type Furnished, HOTEL_PIECES, type Placed, type Room, standing, type Turned } from './hotel-pieces.ts';

const TURN = 2 * Math.PI;
export const TELESCOPE = 'telescope';
export const bodyOf = ([ahead, up, aside]: HotelSpot, half: number, tall: number): Furnished['bodies'][number] => ({ low: [ahead - half, up, aside - half], high: [ahead + half, up + tall, aside + half] });

export const DESK_TELESCOPE = { pieces: 11, long: 0.94, rises: 0.4, middle: 0.4, wide: 0.085, flares: 0.06, eyepiece: 0.035 } as const;

export function telescope({ place, spot }: Room, ahead: number, aside: number, base: number = HOTEL_PIECES.table.top): Furnished {
  const { pieces, long, rises, middle, wide, flares, eyepiece } = DESK_TELESCOPE;
  return standing(TELESCOPE, {
    turned: [{ at: spot(ahead, base, aside), paint: 'brass', outline: [[0.17, 0], [0.16, 0.03], [0.035, 0.06], [0.026, 0.27], [0.06, 0.31], [0.012, 0.37]] }],
    blocks: Array.from({ length: pieces }, (_, nth) => {
      const along = nth / (pieces - 1) - 0.5;
      const across = nth === pieces - 1 ? eyepiece : wide + flares * Math.max(0, -along) + (nth === 0 ? 0.025 : 0);
      return place(around(ahead + along * long, (long / pieces) * 1.25), around(base + middle - along * rises, across), around(aside, across), nth % 5 === 0 ? 'brass' : 'lacquer', 'soft');
    }),
  });
}

const ball = (at: HotelSpot, radius: number, paint: HotelPaint): Turned => ({ at, paint, outline: Array.from({ length: 7 }, (_, nth) => [Math.max(0.002, radius * Math.sin((nth / 6) * Math.PI)), radius * (1 - Math.cos((nth / 6) * Math.PI))]) });

export function planets({ spot }: Room, ahead: number, aside: number): Furnished {
  const [, floor] = spot(0, 0, 0);
  const at = spot(ahead, 0, aside);
  const rings = [0.32, 0.52, 0.74];
  return standing('planets', {
    turned: [
      { at, paint: 'gilt', outline: [[0.34, 0], [0.3, 0.06], [0.07, 0.14], [0.05, 0.9], [0.09, 0.96], [0.02, 1.3]] },
      ball([at[0], floor + 1.16, at[2]], 0.13, 'glow'),
      ...rings.map((wide, nth): Turned => ({ at: [at[0], floor + 1.24 + nth * 0.05, at[2]], paint: 'brass', outline: [[wide + 0.012, 0], [wide + 0.012, 0.02], [wide - 0.012, 0.02], [wide - 0.012, 0], [wide + 0.012, 0]] })),
      ...rings.map((wide, nth): Turned => ball([at[0] + wide * Math.cos(nth * 2.2), floor + 1.2 + nth * 0.05, at[2] + wide * Math.sin(nth * 2.2)], 0.05 + 0.02 * nth, nth === 1 ? 'pottery' : 'marble')),
    ],
    bodies: [bodyOf(at, 0.3, 1.4)],
  });
}

export function teaTable({ place, spot }: Room, ahead: number, aside: number): Furnished {
  const [, top] = spot(0, 0.36, 0);
  const cups = [[-0.35, 0.2], [0.3, 0.25], [-0.25, -0.25], [0.38, -0.2]] as const;
  const at = spot(ahead, 0.36, aside);
  return standing('tea table', {
    blocks: [
      place(around(ahead, 1.3), [0.29, 0.36], around(aside, 0.9), 'lacquer', 'shades'),
      ...[-1, 1].flatMap((one) => [-1, 1].map((other) => place(around(ahead + one * 0.56, 0.08), [0, 0.29], around(aside + other * 0.36, 0.08), 'lacquer', 'soft'))),
    ],
    turned: [
      { at, paint: 'pottery', outline: [[0.07, 0], [0.12, 0.05], [0.12, 0.12], [0.05, 0.17], [0.015, 0.2], [0.02, 0.225]] },
      ...cups.map(([away, beside]): Turned => ({ at: [at[0] + away, top, at[2] + beside], paint: 'marble', outline: [[0.025, 0], [0.045, 0.03], [0.05, 0.07], [0.042, 0.068], [0.03, 0.02]] })),
    ],
  });
}

export function stage({ place }: Room, ahead: readonly [number, number], half: number, tall: number): Furnished {
  const folds = 5;
  const [from, to] = ahead;
  return standing('stage', { blocks: [
    place(ahead, [0, 0.32], [-half, half], 'parquet'),
    ...[-1, 1].flatMap((side) => Array.from({ length: folds }, (_, nth) => place([to - 0.2 - (nth % 2) * 0.07, to - 0.06], [0.32, tall], around(side * (half - 0.12 - nth * 0.17), 0.17), 'velvet', 'soft'))),
    place([to - 0.3, to - 0.04], [tall - 0.42, tall], [-half, half], 'velvet', 'soft'),
    place([to - 0.32, to - 0.02], [tall - 0.5, tall - 0.42], [-half, half], 'gilt', 'soft'),
    place([from, from + 0.04], [0.32, tall], [-half, half], 'velvet', 'soft'),
    ...[-0.5, 0, 0.5].map((share) => place([to - 0.08, to], [0.32, 0.42], around(share * half, 0.16), 'gilt', 'soft')),
  ] });
}

export function piano({ place }: Room, ahead: number, aside: number): Furnished {
  const body = [[-0.75, 0.75, 0], [-0.75, 0.68, 0.45], [-0.75, 0.45, 0.85], [-0.75, 0.1, 1.2]] as const;
  return standing('piano', { blocks: [
    ...body.map(([from, to, along], nth) => place([ahead + along, ahead + (body[nth + 1]?.[2] ?? 1.5)], [0.66, 0.98], [aside + from, aside + to], 'lacquer', nth === 0 ? 'shades' : 'solid')),
    place([ahead - 0.3, ahead], [0.6, 0.7], around(aside, 1.5), 'lacquer'),
    place([ahead - 0.27, ahead - 0.06], [0.7, 0.72], around(aside, 1.34), 'linen', 'soft'),
    ...Array.from({ length: 20 }, (_, nth) => nth).filter((nth) => ![2, 6].includes(nth % 7)).map((nth) => place([ahead - 0.17, ahead - 0.06], [0.72, 0.735], around(aside - 0.6 + nth * 0.063, 0.028), 'lacquer', 'soft')),
    ...body.slice(0, 3).map(([from, to, along], nth) => place([ahead + along, ahead + body[nth + 1]![2]], [1.35 + nth * 0.16, 1.38 + nth * 0.16], [aside + from, aside + to], 'lacquer', 'soft')),
    place([ahead + 0.02, ahead + 0.05], [0.98, 1.36], around(aside, 0.7), 'gilt', 'soft'),
    ...([[0.12, -0.66], [0.12, 0.62], [1.3, -0.5]] as const).map(([along, beside]) => place(around(ahead + along, 0.09), [0, 0.66], around(aside + beside, 0.09), 'lacquer', 'soft')),
  ] });
}

export function harp({ place }: Room, ahead: number, aside: number): Furnished {
  const strings = 12;
  return standing('harp', { blocks: [
    place(around(ahead, 0.95), [0, 0.12], around(aside, 0.4), 'gilt'),
    place([ahead + 0.36, ahead + 0.46], [0.12, 1.8], around(aside, 0.1), 'gilt'),
    ...Array.from({ length: strings }, (_, nth) => {
      const share = nth / (strings - 1);
      return place(around(ahead - 0.38 + share * 0.72, 0.012), [0.14 + 0.5 * (1 - share), 1.35 + 0.36 * share ** 2], around(aside, 0.012), 'linen', 'soft');
    }),
    ...Array.from({ length: 8 }, (_, nth) => {
      const share = nth / 7;
      return place(around(ahead - 0.4 + share * 0.8, 0.13), [1.33 + 0.4 * share ** 2, 1.46 + 0.4 * share ** 2], around(aside, 0.12), 'gilt', 'soft');
    }),
    ...Array.from({ length: 8 }, (_, nth) => {
      const share = nth / 7;
      return place(around(ahead - 0.44 + share * 0.62, 0.12), [1.35 - share * 1.2 - 0.18, 1.35 - share * 1.2], around(aside, 0.22), 'gilt', 'soft');
    }),
  ] });
}

export function shipsWheel({ place }: Room, ahead: number, aside: number): Furnished {
  const [middle, radius, spokes] = [1.25, 0.52, 16];
  return standing("ship's wheel", { blocks: [
    place(around(ahead, 0.22), [0, middle], around(aside, 0.26), 'darkwood'),
    ...Array.from({ length: spokes }, (_, nth) => {
      const turn = (nth / spokes) * TURN;
      return place([ahead - 0.2, ahead - 0.13], around(middle + radius * Math.sin(turn), 0.17), around(aside + radius * Math.cos(turn), 0.17), 'wood', 'soft');
    }),
    place([ahead - 0.19, ahead - 0.14], around(middle, 0.05), around(aside, 1.5), 'wood', 'soft'),
    place([ahead - 0.19, ahead - 0.14], [middle - 0.75, middle + 0.75], around(aside, 0.05), 'wood', 'soft'),
    place([ahead - 0.23, ahead - 0.11], around(middle, 0.2), around(aside, 0.2), 'brass', 'soft'),
  ] });
}

export function chest(place: Placed, ahead: number, aside: number): Furnished {
  return standing('chest', { blocks: [
    place(around(ahead, 0.95), [0, 0.42], around(aside, 0.5), 'wood', 'shades'),
    place(around(ahead, 0.97), [0.42, 0.56], around(aside, 0.52), 'darkwood', 'soft'),
    ...[-0.32, 0.32].map((away) => place(around(ahead + away, 0.06), [0, 0.57], around(aside, 0.54), 'brass', 'soft')),
  ] });
}

const CHESSMEN = {
  pawn: [[0.24, 0], [0.24, 0.1], [0.14, 0.2], [0.09, 0.55], [0.16, 0.6], [0.08, 0.64], [0.16, 0.76], [0.13, 0.9], [0.005, 0.97]],
  rook: [[0.28, 0], [0.28, 0.12], [0.17, 0.26], [0.14, 0.75], [0.23, 0.85], [0.23, 1.08], [0.17, 1.08], [0.17, 1], [0.005, 1]],
  queen: [[0.3, 0], [0.3, 0.13], [0.17, 0.3], [0.1, 1.05], [0.2, 1.12], [0.1, 1.17], [0.22, 1.42], [0.15, 1.4], [0.07, 1.46], [0.005, 1.54]],
  king: [[0.31, 0], [0.31, 0.13], [0.18, 0.3], [0.11, 1.15], [0.22, 1.22], [0.12, 1.27], [0.21, 1.55], [0.05, 1.64], [0.04, 1.7], [0.09, 1.74], [0.04, 1.78], [0.005, 1.86]],
} as const;

export const chessman = ({ spot }: Room, kind: keyof typeof CHESSMEN, isDark: boolean, ahead: number, aside: number): Furnished => standing(kind, {
  turned: [{ at: spot(ahead, 0, aside), paint: isDark ? 'lacquer' : 'marble', outline: CHESSMEN[kind] }],
  bodies: [bodyOf(spot(ahead, 0, aside), 0.2, CHESSMEN[kind].at(-1)![1])],
});

export function still({ spot }: Room, ahead: number, aside: number): Furnished {
  const at = spot(ahead, 0, aside);
  return standing('still', {
    turned: [
      { at, paint: 'slate', outline: [[0.42, 0], [0.4, 0.3], [0.34, 0.34]] },
      { at, paint: 'brass', outline: [[0.2, 0.36], [0.42, 0.55], [0.46, 0.8], [0.36, 1.05], [0.12, 1.2], [0.08, 1.55], [0.13, 1.6], [0.02, 1.7]] },
      { at, paint: 'gem', outline: [[0.36, 0.33], [0.3, 0.37], [0.005, 0.37]] },
    ],
    bodies: [bodyOf(at, 0.36, 1.6)],
  });
}

export function crystals({ spot }: Room, ahead: number, aside: number, tall: number): Furnished {
  const at = spot(ahead, 0, aside);
  const shards = [[0, 0, 1], [0.17, 0.09, 0.66], [-0.15, 0.13, 0.5], [0.04, -0.19, 0.72], [-0.13, -0.13, 0.36]] as const;
  return standing('crystals', {
    turned: shards.map(([x, z, share]): Turned => ({ at: [at[0] + x, at[1], at[2] + z], paint: 'gem', outline: [[0.07, 0], [0.12, tall * share * 0.35], [0.1, tall * share * 0.75], [0.003, tall * share]] })),
    bodies: [bodyOf(at, 0.25, tall * 0.8)],
  });
}

export function fountain({ spot }: Room, ahead: number, aside: number): Furnished {
  const at = spot(ahead, 0, aside);
  return standing('fountain', {
    turned: [
      { at, paint: 'marble', outline: [[0.85, 0], [0.88, 0.1], [0.8, 0.16], [0.84, 0.48], [0.9, 0.52], [0.74, 0.52], [0.72, 0.42]] },
      { at, paint: 'water', outline: [[0.74, 0.43], [0.005, 0.43]] },
      { at, paint: 'marble', outline: [[0.16, 0.4], [0.08, 0.55], [0.07, 0.95], [0.36, 1.12], [0.4, 1.2], [0.32, 1.17]] },
      { at, paint: 'water', outline: [[0.33, 1.165], [0.005, 1.165]] },
      { at, paint: 'gilt', outline: [[0.05, 1.16], [0.03, 1.35], [0.09, 1.42], [0.005, 1.6]] },
    ],
    bodies: [bodyOf(at, 0.72, 1.2)],
  });
}

export function shellBath({ spot }: Room, ahead: number, aside: number): Furnished {
  const at = spot(ahead, 0, aside);
  return standing('bath', {
    turned: [
      { at, paint: 'marble', outline: [[0.5, 0], [0.62, 0.08], [0.95, 0.4], [1.02, 0.62], [0.96, 0.64], [0.88, 0.5]] },
      { at, paint: 'water', outline: [[0.9, 0.52], [0.005, 0.52]] },
      { at, paint: 'gilt', outline: [[1.025, 0.61], [1.04, 0.64], [0.98, 0.67], [0.95, 0.64]] },
    ],
    bodies: [bodyOf(at, 0.76, 0.6)],
  });
}
