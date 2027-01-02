/** @central The things of the hotel that stand in one room alone, and that one remembers it by: a telescope on a desk and the planets, a tea table, a small stage, a grand piano and a harp, a ship's wheel, chessmen as tall as a child, an alchemist's still, a shell of a bath, crystals, and a fountain among leaves. */
import { curvedProfile, hungFolds, ringOf } from '../../mappings/geometry/index.ts';
import { around } from '../burrow/index.ts';
import type { HotelSpot } from './hotel-measures.ts';
import type { HotelPaint } from './hotel-paints.ts';
import { carriable, type Furnished, HOTEL_PIECES, type Placed, type PlatePart, type Rod, type Room, type SheetPart, standing, standingIn, together, type Turned } from './hotel-pieces.ts';
import { facing, laysOn, sitsOn, type Way } from './hotel-uses.ts';

const TURN = 2 * Math.PI;
const STAGE = { floor: 0.32, folds: 7, wide: 0.9, pelmet: 0.3 } as const;
const PIANO = { low: 0.66, top: 0.98, lid: 0.62, strings: 22 } as const;
const HARP_STRINGS = 22;
const WHEEL = { middle: 1.25, radius: 0.52, rim: 0.1, spokes: 8, handle: 0.22 } as const;
const FOUNTAIN = { jets: 8, sides: 36 } as const;

export const TELESCOPE = 'telescope';
export const bodyOf = ([ahead, up, aside]: HotelSpot, half: number, tall: number): Furnished['bodies'][number] => ({ low: [ahead - half, up, aside - half], high: [ahead + half, up + tall, aside + half] });

export const wayIn = ({ spot }: Room, [ahead, up, aside]: HotelSpot): HotelSpot => {
  const [here, there] = [spot(0, 0, 0), spot(ahead, up, aside)];
  return [there[0] - here[0], there[1] - here[1], there[2] - here[2]];
};

export const DESK_TELESCOPE = { pieces: 11, long: 0.94, rises: 0.4, middle: 0.4, wide: 0.085, flares: 0.06, eyepiece: 0.035 } as const;

export function telescope({ place, spot }: Room, ahead: number, aside: number, base: number = HOTEL_PIECES.table.top): Furnished {
  const { pieces, long, rises, middle, wide, flares, eyepiece } = DESK_TELESCOPE;
  const on = (along: number): HotelSpot => spot(ahead + along * long, base + middle - along * rises, aside);
  const half = (along: number): number => (wide + flares * Math.max(0, -along)) / 2;
  const band = (along: number, thick: number): Rod => ({ paint: 'brass', sides: 18, points: [on(along - thick / 2), on(along + thick / 2)], girths: [half(along) + 0.006, half(along) + 0.006] });
  const reach = (long / 2) * 1.14;
  const rise = rises / 2 + wide;
  return standingIn(TELESCOPE, place(around(ahead, 2 * reach), [base, base + middle + rise], around(aside, 0.34), 'brass'), {
    turned: [{ at: spot(ahead, base, aside), paint: 'brass', sides: 24, outline: curvedProfile([[0.17, 0], [0.16, 0.03], [0.035, 0.06], [0.026, 0.27], [0.06, 0.31], [0.012, 0.37]], 2) }],
    rods: [
      { paint: 'lacquer', sides: 18, points: [on(-0.47), on(-0.15), on(0.38)], girths: [half(-0.47), half(-0.15), half(0.38)] },
      { paint: 'brass', sides: 18, points: [on(0.36), on(0.44), on(0.455), on(0.5)], girths: [0.03, 0.026, eyepiece / 2, eyepiece * 0.62] },
      { paint: 'brass', sides: 18, points: [on(-0.5), on(-0.44)], girths: [half(-0.5) + 0.014, half(-0.44) + 0.008] },
      { paint: 'glass', sides: 18, points: [on(-0.506), on(-0.499)], girths: [half(-0.5) - 0.006, half(-0.5) - 0.004] },
      ...Array.from({ length: 3 }, (_, nth) => band(-0.2 + (nth * 2) / pieces, 0.02)),
    ],
  });
}

const ball = (at: HotelSpot, radius: number, paint: HotelPaint): Turned => ({ at, paint, sides: 20, outline: Array.from({ length: 11 }, (_, nth) => [Math.max(0.002, radius * Math.sin((nth / 10) * Math.PI)), radius * (1 - Math.cos((nth / 10) * Math.PI))]) });

export function planets({ spot }: Room, ahead: number, aside: number): Furnished {
  const [, floor] = spot(0, 0, 0);
  const at = spot(ahead, 0, aside);
  const rings = [0.32, 0.52, 0.74];
  return standing('planets', {
    turned: [
      { at, paint: 'gilt', sides: 24, outline: curvedProfile([[0.34, 0], [0.3, 0.06], [0.07, 0.14], [0.05, 0.9], [0.09, 0.96], [0.02, 1.3]], 3) },
      ball([at[0], floor + 1.16, at[2]], 0.13, 'glow'),
      ...rings.map((wide, nth): Turned => ({ at: [at[0], floor + 1.24 + nth * 0.05, at[2]], paint: 'brass', sides: 48, outline: [[wide + 0.012, 0], [wide + 0.012, 0.02], [wide - 0.012, 0.02], [wide - 0.012, 0], [wide + 0.012, 0]] })),
      ...rings.map((wide, nth): Turned => ball([at[0] + wide * Math.cos(nth * 2.2), floor + 1.2 + nth * 0.05, at[2] + wide * Math.sin(nth * 2.2)], 0.05 + 0.02 * nth, nth === 1 ? 'pottery' : 'marble')),
    ],
    bodies: [bodyOf(at, 0.3, 1.4)],
  });
}

const SET_ON = 'tea table';
const TEAPOT = { belly: [[0.07, 0], [0.12, 0.05], [0.12, 0.12], [0.05, 0.17], [0.015, 0.2], [0.02, 0.225]], spout: [[0.1, 0.06], [0.15, 0.09], [0.175, 0.16]], handle: [[-0.095, 0.14], [-0.16, 0.15], [-0.175, 0.1], [-0.11, 0.05]], reach: 0.19, half: 0.12 } as const;
const TEACUP = [[0.025, 0], [0.045, 0.03], [0.05, 0.07], [0.042, 0.068], [0.03, 0.02]] as const;

export function teapot({ place, spot }: Room, [ahead, up, aside]: HotelSpot): Furnished {
  const { belly, spout, handle, reach, half } = TEAPOT;
  const bent = (points: readonly (readonly [out: number, up: number])[], girths: readonly number[]): Rod => ({ paint: 'pottery', sides: 10, staysAfar: true, points: points.map(([out, over]) => spot(ahead + out, up + over, aside)), girths });
  const made = standingIn(SET_ON, place(around(ahead, 2 * reach), [up, up + belly.at(-1)![1]], around(aside, 2 * half), 'pottery'), {
    turned: [{ at: spot(ahead, up, aside), paint: 'pottery', outline: curvedProfile(belly, 3) }],
    rods: [bent(spout, [0.026, 0.018, 0.012]), bent(handle, [0.01, 0.009, 0.009, 0.01])],
  });
  return carriable(made, { by: 'stem', up: 0.17, radius: 0.05, kilograms: 1.4 }, 'teapot');
}

export const teacup = (at: HotelSpot): Furnished => carriable(standing(SET_ON, { turned: [{ at, paint: 'marble', outline: curvedProfile(TEACUP, 3) }] }), { by: 'stem', up: 0.045, radius: 0.047, kilograms: 0.3 }, 'cup');

export const TEA_TABLE = { long: 1.3, wide: 0.9, tall: 0.36 } as const;

export function lowTable(place: Placed, ahead: number, aside: number): Furnished {
  const { long, wide, tall } = TEA_TABLE;
  return standing('tea table', {
    accepts: [laysOn(place, { ahead: around(ahead, long), aside: around(aside, wide), tall })],
    blocks: [
      place(around(ahead, long), [0.29, tall], around(aside, wide), 'lacquer', 'shades'),
      ...[-1, 1].flatMap((one) => [-1, 1].map((other) => place(around(ahead + one * 0.56, 0.08), [0, 0.29], around(aside + other * 0.36, 0.08), 'lacquer', 'soft'))),
    ],
  });
}

export function teaTable(room: Room, ahead: number, aside: number): Furnished {
  const { tall } = TEA_TABLE;
  const cups = [[-0.35, 0.2], [0.3, 0.25], [-0.25, -0.25], [0.38, -0.2]] as const;
  return together([
    lowTable(room.place, ahead, aside),
    teapot(room, [ahead, tall, aside + 0.2]),
    ...cups.map(([away, beside]) => teacup(room.spot(ahead + away, tall, aside + beside))),
  ]);
}

export function stage({ place, spot, deep }: Room, ahead: readonly [number, number], half: number, tall: number): Furnished {
  const [from, to] = ahead;
  const { floor, folds, wide, pelmet } = STAGE;
  const height = tall - floor;
  const hung = hungFolds(folds, 0.055);
  const behind = spot(from - 9, height / 2, 0);
  const curtain = (side: number): SheetPart => ({
    paint: 'plush',
    behind,
    steps: [folds * 10, 8],
    at: (across, down) => {
      const gathered = 1 - 0.42 * Math.exp(-(((down - 0.62) / 0.2) ** 2));
      return spot(to - 0.14 + hung(across, down), tall - 0.06 - down * (height - 0.07), side * (half - 0.03 - across * wide * gathered));
    },
  });
  const swags = 5;
  const valance: SheetPart = {
    paint: 'plush',
    behind,
    steps: [swags * 8, 5],
    at: (across, down) => {
      const swag = Math.abs(Math.sin(across * swags * Math.PI));
      return spot(to - 0.06 + 0.05 * swag * Math.sin(down * 3), tall - down * (pelmet + 0.2 * swag ** 0.7), (2 * across - 1) * half);
    },
  };
  const backdrop = hungFolds(13, 0.035);
  const tie = (side: number): Rod => ({ paint: 'gilt', sides: 8, points: [0, 0.35, 0.7, 1].map((share) => spot(to - 0.14 + 0.1 * Math.sin(share * Math.PI), floor + height * (0.42 - 0.07 * Math.sin(share * 2)), side * (half - 0.02 - share * wide * 0.58))), girths: [0.02, 0.024, 0.024, 0.018] });
  return standingIn('stage', place(ahead, [0, tall], [-half, half], 'parquet'), {
    blocks: [
      place(ahead, [0, floor], [-half, half], 'parquet'),
      ...[-0.5, 0, 0.5].map((share) => place([to - 0.08, to], [floor, floor + 0.1], around(share * half, 0.16), 'gilt', 'soft')),
    ],
    sheets: [curtain(-1), curtain(1), valance, { paint: 'plush', behind, steps: [78, 3], at: (across, down) => spot(Math.min(deep, from + 0.06 + backdrop(across, down)), tall - down * height, (2 * across - 1) * half) }],
    rods: [tie(-1), tie(1), { paint: 'gilt', sides: 12, points: [-1, 1].map((side) => spot(to - 0.1, tall + 0.01, side * (half + 0.06))), girths: [0.035, 0.035] }],
  });
}

export function piano({ place, spot }: Room, ahead: number, aside: number): Furnished {
  const { low, top, lid, strings } = PIANO;
  const bend = curvedProfile([[0, 0.75], [0.36, 0.745], [0.66, 0.6], [0.92, 0.28], [1.14, 0.08], [1.36, -0.05], [1.5, -0.32], [1.42, -0.62], [1.2, -0.75], [0.6, -0.75], [0, -0.75]], 4, 0);
  const within = bend.map(([along, beside]) => [0.05 + along * 0.94, beside * 0.93 - 0.01] as const);
  const on = (outline: readonly (readonly [number, number])[], up: number): readonly HotelSpot[] => outline.map(([along, beside]) => spot(ahead + along, up, aside + beside));
  const lifted = bend.map(([along, beside]): HotelSpot => {
    const open = beside + 0.75;
    return spot(ahead + along, top + 0.012 + open * Math.sin(lid), aside - 0.75 + open * Math.cos(lid));
  });
  const leg = (along: number, beside: number): Turned => ({ at: spot(ahead + along, 0, aside + beside), paint: 'lacquer', sides: 16, outline: curvedProfile([[0.025, 0], [0.04, 0.03], [0.03, 0.06], [0.045, 0.2], [0.07, 0.5], [0.055, 0.56], [0.075, 0.6], [0.075, low]], 2) });
  const keys = Array.from({ length: 20 }, (_, nth) => nth).filter((nth) => ![2, 6].includes(nth % 7));
  const bodies = [[-0.75, 0.75, 0, 0.45], [-0.75, 0.68, 0.45, 0.85], [-0.75, 0.45, 0.85, 1.2], [-0.75, 0.1, 1.2, 1.5]].map(([one, other, near, far]) => place([ahead + near!, ahead + far!], [low, top], [aside + one!, aside + other!], 'lacquer'));
  return standingIn('piano', place([ahead - 0.3, ahead + 1.5], [0, top + 0.9], around(aside, 1.5), 'lacquer'), {
    bodies,
    plates: [
      { paint: 'lacquer', outer: on(bend, low), inner: on(within, low), thick: [0, top - low, 0] },
      { paint: 'gilt', outer: on(within, top - 0.1), thick: [0, 0.012, 0] },
      { paint: 'lacquer', outer: lifted, thick: [0, 0.022, 0] },
    ],
    rods: [
      ...Array.from({ length: strings }, (_, nth): Rod => {
        const share = nth / (strings - 1);
        return { paint: 'iron', sides: 3, points: [spot(ahead + 0.14, top - 0.06, aside - 0.62 + share * 1.2), spot(ahead + 1.36 - 1.02 * share ** 0.8, top - 0.06, aside - 0.62 + share * 1.12)], girths: [0.003, 0.003] };
      }),
      { paint: 'lacquer', sides: 6, points: [spot(ahead + 0.5, top - 0.02, aside + 0.6), spot(ahead + 0.5, top + 0.012 + 1.36 * Math.sin(lid), aside - 0.75 + 1.36 * Math.cos(lid))], girths: [0.011, 0.009], staysAfar: true },
      ...[-0.05, 0.05].map((beside): Rod => ({ paint: 'brass', sides: 8, points: [spot(ahead - 0.1, 0.05, aside + beside), spot(ahead + 0.12, 0.06, aside + beside)], girths: [0.016, 0.01] })),
    ],
    turned: [leg(0.12, -0.64), leg(0.12, 0.62), leg(1.28, -0.5)],
    blocks: [
      place([ahead + 0.06, ahead + 0.5], [low + 0.02, top - 0.11], around(aside, 1.36), 'lacquer', 'shades'),
      place([ahead - 0.3, ahead + 0.02], [low - 0.06, low + 0.04], around(aside, 1.5), 'lacquer'),
      ...[-1, 1].map((side) => place([ahead - 0.3, ahead + 0.02], [low + 0.04, low + 0.14], around(aside + side * 0.715, 0.07), 'lacquer', 'soft')),
      place([ahead - 0.27, ahead - 0.03], [low + 0.04, low + 0.06], around(aside, 1.34), 'marble', 'soft'),
      ...keys.map((nth) => place([ahead - 0.17, ahead - 0.03], [low + 0.06, low + 0.076], around(aside - 0.6 + nth * 0.063, 0.028), 'lacquer', 'soft')),
      place([ahead + 0.04, ahead + 0.06], [top, top + 0.24], around(aside, 0.66), 'gilt', 'soft'),
      place([ahead - 0.01, ahead + 0.06], [top, top + 0.015], around(aside, 0.66), 'lacquer', 'soft'),
      place([ahead - 0.03, ahead + 0.005], [low + 0.06, top], around(aside, 1.36), 'lacquer', 'soft'),
    ],
  });
}

export function harp({ place, spot }: Room, ahead: number, aside: number): Furnished {
  const on = (along: number, up: number): HotelSpot => spot(ahead + along, up, aside);
  const soundAt = (along: number): number => 1.3 - 1.16 * Math.min(1, Math.max(0, (along + 0.42) / 0.66)) ** 1.15;
  const neck = curvedProfile([[0, 1.36], [0.1, 1.5], [0.28, 1.5], [0.46, 1.48], [0.62, 1.58], [0.76, 1.78], [0.86, 1.84]], 4, 0).map(([along, up]) => [along - 0.45, up] as const);
  const neckAt = (along: number): number => neck.reduce((best, each) => (Math.abs(each[0] - along) < Math.abs(best[0] - along) ? each : best))[1];
  const sound = Array.from({ length: 9 }, (_, nth) => -0.44 + (nth / 8) * 0.66);
  return standingIn('harp', place(around(ahead, 0.96), [0, 1.92], around(aside, 0.4), 'gilt'), {
    bodies: [place(around(ahead, 0.95), [0, 0.12], around(aside, 0.4), 'gilt'), place([ahead + 0.36, ahead + 0.46], [0.12, 1.8], around(aside, 0.1), 'gilt')],
    blocks: [place(around(ahead, 0.95), [0.03, 0.12], around(aside, 0.4), 'gilt', 'soft')],
    turned: [
      { at: spot(ahead + 0.41, 0.12, aside), paint: 'gilt', sides: 20, outline: curvedProfile([[0.085, 0], [0.085, 0.05], [0.055, 0.09], [0.066, 0.13], [0.04, 0.17]], 2) },
      { at: spot(ahead + 0.41, 0.12, aside), paint: 'gilt', flutes: 10, hollow: 0.12, outline: [[0.04, 0.16], [0.04, 0.2], [0.036, 1.44], [0.036, 1.48]] },
      { at: spot(ahead + 0.41, 0.12, aside), paint: 'gilt', sides: 20, outline: curvedProfile([[0.036, 1.46], [0.06, 1.5], [0.045, 1.54], [0.085, 1.66], [0.09, 1.72], [0.04, 1.76], [0.045, 1.79], [0.005, 1.82]], 2) },
      ...[-1, 1].flatMap((end) => [-1, 1].map((side): Turned => ({ at: spot(ahead + end * 0.4, 0, aside + side * 0.14), paint: 'gilt', sides: 10, outline: [[0.02, 0], [0.036, 0.015], [0.03, 0.035]] }))),
    ],
    rods: [
      { paint: 'wood', sides: 14, points: sound.map((along) => on(along - 0.045, soundAt(along))), girths: sound.map((_, nth) => 0.06 + 0.075 * (nth / 8)) },
      { paint: 'gilt', sides: 12, points: neck.map(([along, up]) => on(along, up)), girths: neck.map((_, nth) => 0.048 + 0.022 * Math.sin((nth / (neck.length - 1)) * Math.PI)) },
      ...Array.from({ length: HARP_STRINGS }, (_, nth): Rod => {
        const along = -0.34 + (nth / (HARP_STRINGS - 1)) * 0.66;
        return { paint: nth % 7 === 0 ? 'velvet' : 'linen', sides: 3, points: [on(along, Math.max(0.16, soundAt(along))), on(along, neckAt(along))], girths: [0.0035, 0.0035], staysAfar: true };
      }),
    ],
  });
}

export function shipsWheel(room: Room, ahead: number, aside: number): Furnished {
  const { place, spot } = room;
  const { middle, radius, rim, spokes, handle } = WHEEL;
  const face = (outline: readonly (readonly [number, number])[], out: number): readonly HotelSpot[] => outline.map(([beside, up]) => spot(ahead - out, middle + up, aside + beside));
  const spokeAt = (nth: number): Rod => {
    const turn = (nth / spokes) * TURN;
    const shares = [[0.08, 0.02], [0.2, 0.017], [0.3, 0.03], [0.4, 0.017], [radius - rim, 0.02], [radius + 0.02, 0.02], [radius + 0.05, 0.013], [radius + handle * 0.5, 0.025], [radius + handle * 0.9, 0.019], [radius + handle, 0.008]] as const;
    return { paint: 'wood', sides: 10, points: shares.map(([far]) => spot(ahead - 0.165, middle + far * Math.sin(turn), aside + far * Math.cos(turn))), girths: shares.map(([, girth]) => girth), staysAfar: true };
  };
  const ringed = (outer: number, inner: number, from: number, thick: number, paint: HotelPaint): PlatePart => ({ paint, outer: face(ringOf(outer, 40), from), inner: face(ringOf(inner, 40), from), thick: wayIn(room, [thick, 0, 0]) });
  return standingIn("ship's wheel", place([ahead - 0.26, ahead + 0.11], [0, middle + radius + handle], around(aside, 2 * (radius + handle)), 'wood'), {
    bodies: [place(around(ahead, 0.22), [0, middle], around(aside, 0.26), 'darkwood')],
    turned: [{ at: spot(ahead, 0, aside), paint: 'darkwood', sides: 16, outline: curvedProfile([[0.17, 0], [0.17, 0.06], [0.11, 0.12], [0.075, 0.3], [0.1, 0.8], [0.075, 1.02], [0.1, 1.08], [0.1, 1.36], [0.07, 1.4], [0.005, 1.42]], 2) }],
    plates: [ringed(radius, radius - rim, 0.2, 0.07, 'wood'), ringed(radius - 0.025, radius - rim + 0.025, 0.206, 0.082, 'brass')],
    rods: [
      ...Array.from({ length: spokes }, (_, nth) => spokeAt(nth)),
      { paint: 'wood', sides: 24, points: [spot(ahead - 0.21, middle, aside), spot(ahead - 0.1, middle, aside)], girths: [0.115, 0.115] },
      { paint: 'brass', sides: 24, points: [-0.25, -0.24, -0.215, -0.205].map((out) => spot(ahead + out, middle, aside)), girths: [0.02, 0.05, 0.075, 0.08] },
      { paint: 'brass', sides: 12, points: [spot(ahead - 0.2, middle, aside), spot(ahead, middle, aside)], girths: [0.035, 0.035] },
    ],
  });
}

export function chest(place: Placed, ahead: number, aside: number, looks: Way): Furnished {
  return standing('chest', { blocks: [
    place(around(ahead, 0.95), [0, 0.42], around(aside, 0.5), 'wood', 'shades'),
    place(around(ahead, 0.97), [0.42, 0.56], around(aside, 0.52), 'darkwood', 'soft'),
    ...[-0.32, 0.32].map((away) => place(around(ahead + away, 0.06), [0, 0.57], around(aside, 0.54), 'brass', 'soft')),
  ], accepts: [sitsOn(facing(place, ahead, aside, [0, looks]), { ahead: around(0, 0.5), aside: around(0, 0.95), tall: 0.57, on: 'padded' })] });
}

const CHESSMEN = {
  pawn: [[0.24, 0], [0.24, 0.1], [0.14, 0.2], [0.09, 0.55], [0.16, 0.6], [0.08, 0.64], [0.16, 0.76], [0.13, 0.9], [0.005, 0.97]],
  rook: [[0.28, 0], [0.28, 0.12], [0.17, 0.26], [0.14, 0.75], [0.23, 0.85], [0.23, 1.08], [0.17, 1.08], [0.17, 1], [0.005, 1]],
  queen: [[0.3, 0], [0.3, 0.13], [0.17, 0.3], [0.1, 1.05], [0.2, 1.12], [0.1, 1.17], [0.22, 1.42], [0.15, 1.4], [0.07, 1.46], [0.005, 1.54]],
  king: [[0.31, 0], [0.31, 0.13], [0.18, 0.3], [0.11, 1.15], [0.22, 1.22], [0.12, 1.27], [0.21, 1.55], [0.05, 1.64], [0.04, 1.7], [0.09, 1.74], [0.04, 1.78], [0.005, 1.86]],
} as const;

export const chessman = ({ spot }: Room, kind: keyof typeof CHESSMEN, isDark: boolean, ahead: number, aside: number): Furnished => standing(kind, {
  turned: [{ at: spot(ahead, 0, aside), paint: isDark ? 'lacquer' : 'marble', sides: 24, outline: kind === 'rook' ? CHESSMEN[kind] : curvedProfile(CHESSMEN[kind], 2) }],
  bodies: [bodyOf(spot(ahead, 0, aside), 0.2, CHESSMEN[kind].at(-1)![1])],
});

export function still({ spot }: Room, ahead: number, aside: number): Furnished {
  const at = spot(ahead, 0, aside);
  return standing('still', {
    turned: [
      { at, paint: 'slate', outline: [[0.42, 0], [0.4, 0.3], [0.34, 0.34]] },
      { at, paint: 'brass', sides: 28, outline: curvedProfile([[0.2, 0.36], [0.42, 0.55], [0.46, 0.8], [0.36, 1.05], [0.12, 1.2], [0.08, 1.55], [0.13, 1.6], [0.02, 1.7]], 3) },
      { at, paint: 'gem', outline: [[0.36, 0.33], [0.3, 0.37], [0.005, 0.37]] },
    ],
    bodies: [bodyOf(at, 0.36, 1.6)],
  });
}

export function crystals({ place, spot }: Room, ahead: number, aside: number, tall: number): Furnished {
  const shards = [[0, 0, 1], [0.17, 0.09, 0.66], [-0.15, 0.13, 0.5], [0.04, -0.19, 0.72], [-0.13, -0.13, 0.36], [0.2, -0.1, 0.3], [-0.02, 0.22, 0.42]] as const;
  return standingIn('crystals', place(around(ahead, 0.58), [0, tall], around(aside, 0.62), 'gem'), {
    rods: shards.map(([along, beside, share]): Rod => {
      const high = tall * share;
      const leans = 0.55 * (1.1 - share);
      const on = (up: number): HotelSpot => spot(ahead + along * (1 + (leans * up) / 0.3), up, aside + beside * (1 + (leans * up) / 0.3));
      const wide = 0.05 + 0.06 * share;
      return { paint: 'gem', sides: 6, isCut: true, points: [on(0), on(high * 0.72), on(high)], girths: [wide * 0.8, wide, 0.004] };
    }),
    bodies: [bodyOf(spot(ahead, 0, aside), 0.25, tall * 0.8)],
  });
}

export function fountain({ spot }: Room, ahead: number, aside: number): Furnished {
  const at = spot(ahead, 0, aside);
  const { jets, sides } = FOUNTAIN;
  const jet = (nth: number): Rod => {
    const turn = ((nth + 0.5) / jets) * TURN;
    const arc = Array.from({ length: 7 }, (_, step) => step / 6);
    return { paint: 'linen', sides: 5, staysAfar: true, points: arc.map((share) => spot(ahead + (0.37 + 0.24 * share) * Math.cos(turn), 1.19 + 0.1 * share - 0.86 * share ** 2, aside + (0.37 + 0.24 * share) * Math.sin(turn))), girths: arc.map((share) => 0.011 - 0.005 * share) };
  };
  return standing('fountain', {
    turned: [
      { at, paint: 'marble', sides, outline: curvedProfile([[0.85, 0], [0.88, 0.1], [0.8, 0.16], [0.84, 0.44], [0.9, 0.48], [0.9, 0.52], [0.76, 0.525], [0.74, 0.42]], 2) },
      { at, paint: 'water', sides, outline: [[0.75, 0.45], [0.005, 0.45]] },
      { at, paint: 'marble', sides: 20, outline: curvedProfile([[0.2, 0.42], [0.1, 0.55], [0.07, 0.72], [0.1, 0.9], [0.08, 0.96]], 3) },
      { at, paint: 'marble', flutes: 14, hollow: 0.05, outline: [[0.08, 0.95], [0.17, 1], [0.29, 1.08], [0.37, 1.16], [0.4, 1.2], [0.38, 1.21], [0.32, 1.17]] },
      { at, paint: 'water', sides: 28, outline: [[0.35, 1.185], [0.005, 1.185]] },
      { at, paint: 'gilt', sides: 20, outline: curvedProfile([[0.06, 1.16], [0.03, 1.35], [0.09, 1.44], [0.05, 1.54], [0.005, 1.62]], 3) },
    ],
    rods: Array.from({ length: jets }, (_, nth) => jet(nth)),
    bodies: [bodyOf(at, 0.72, 1.2)],
  });
}

export function shellBath({ spot }: Room, ahead: number, aside: number): Furnished {
  const at = spot(ahead, 0, aside);
  return standing('bath', {
    turned: [
      { at, paint: 'marble', flutes: 18, hollow: 0.09, outline: [[0.5, 0], [0.56, 0.03], [0.7, 0.13], [0.86, 0.28], [0.97, 0.46], [1.02, 0.6], [1, 0.64]] },
      { at, paint: 'marble', sides: 40, outline: [[1, 0.63], [0.9, 0.62], [0.84, 0.48]] },
      { at, paint: 'water', sides: 40, outline: [[0.87, 0.55], [0.005, 0.55]] },
      { at, paint: 'gilt', sides: 40, outline: curvedProfile([[1.005, 0.6], [1.035, 0.63], [1, 0.665], [0.955, 0.645], [0.95, 0.61]], 2) },
    ],
    bodies: [bodyOf(at, 0.76, 0.6)],
  });
}
