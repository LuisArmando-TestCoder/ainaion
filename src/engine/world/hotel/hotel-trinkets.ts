/** @central The small things that lie and stand about in the rooms of both hotels: clocks for a shelf, a folding screen, an open book, rolls of cloth and stacks of logs, a stool, sacks, loaves and a boat to sleep in. Each is told where it stands and builds itself out of the shared parts, inside the box it takes up. */
import { curvedProfile, ringOf } from '../../mappings/geometry/index.ts';
import { around, type Reach } from '../burrow/index.ts';
import { OPEN_SIZE, SHUT_SIZE } from '../cave/book-measures.ts';
import type { HotelSpot } from './hotel-measures.ts';
import type { HotelPaint } from './hotel-paints.ts';
import { carriable, type Furnished, type Placed, type PlatePart, type Rod, type Room, sorted, standing, standingIn, together, type Turned } from './hotel-pieces.ts';
import { liesOn, sitsOn } from './hotel-uses.ts';
import { wayIn } from './hotel-wonders.ts';

const SCREEN = { leaves: 4, leaf: 0.45, folds: 0.13, tall: 1.7, post: 0.014, rails: [0.05, 0.42, 1.66] } as const;
const OPEN_PAGES = { rises: 0.034, thick: 0.014, steps: 8 } as const;
const CLOTHBOUND = { board: 0.005, edge: 0.005 } as const;
const BOAT = { beam: 0.69, keel: 0.46, gunwale: 0.74, prow: 0.17, bows: 0.1, strakes: 4, lap: 0.009 } as const;

const KEYS = { pitch: [0.17, 0.2], bar: 0.014, deep: 0.05, ring: 0.017, shank: 0.07, bit: 0.016 } as const;

type Dial = { readonly at: readonly [ahead: number, up: number, aside: number]; readonly radius: number };

const dialParts = (room: Room, { at: [ahead, up, aside], radius }: Dial): { readonly plates: readonly PlatePart[]; readonly rods: readonly Rod[] } => {
  const on = (away: number, over: number, out: number): HotelSpot => room.spot(ahead + away, up + over, aside - out);
  const ring = (wide: number, out: number): readonly HotelSpot[] => ringOf(wide, 24).map(([away, over]) => on(away, over, out));
  const mark = (turn: number, [from, to]: Reach, girth: number, out: number): Rod => ({ paint: 'lacquer', sides: 4, points: [from, to].map((far) => on(far * radius * Math.sin(turn), far * radius * Math.cos(turn), out)), girths: [girth, girth * 0.6] });
  return {
    plates: [
      { paint: 'linen', outer: ring(radius, 0), thick: wayIn(room, [0, 0, -0.004]), shows: 'inlaid' },
      { paint: 'gilt', outer: ring(radius * 1.16, 0), inner: ring(radius * 0.97, 0), thick: wayIn(room, [0, 0, -0.014]), shows: 'backed' },
    ],
    rods: [...Array.from({ length: 12 }, (_, nth) => mark((nth / 12) * 2 * Math.PI, [0.78, 0.9], radius * 0.025, 0.005)), mark(1.05, [-0.12, 0.5], radius * 0.05, 0.008), mark(-0.95, [-0.15, 0.74], radius * 0.035, 0.011)],
  };
};

export function mantelClock(room: Room, [ahead, up, aside]: HotelSpot, tall: number): Furnished {
  const { place, spot } = room;
  const [half, deep] = [tall * 0.34, tall * 0.25];
  const arch = [[-half, 0.08 * tall], [half, 0.08 * tall], ...ringOf(half, 24).slice(0, 13).map(([away, over]) => [away, over + tall * 0.58] as const)] as const;
  return carriable(standingIn('mantel clock', place(around(ahead, half * 2.3), [up, up + tall], around(aside, deep * 1.3), 'wood'), {
    plates: [{ paint: 'wood', outer: arch.map(([away, over]) => spot(ahead + away, up + over, aside + deep / 2)), thick: wayIn(room, [0, 0, -deep]) }],
    blocks: [place(around(ahead, half * 2.24), [up, up + 0.08 * tall], around(aside, deep * 1.25), 'darkwood', 'soft')],
    turned: [{ at: spot(ahead, up + tall * 0.9, aside), paint: 'gilt', sides: 14, outline: curvedProfile([[0.022, 0], [0.01, 0.01], [0.016, 0.02], [0.002, tall * 0.1]], 2) }],
  }, dialParts(room, { at: [ahead, up + tall * 0.55, aside - deep / 2 - 0.001], radius: half * 0.68 })), { by: 'rim', out: [half * 1.12, deep * 0.625], up: 0.04 * tall, radius: 0.04 * tall, kilograms: 2 });
}

export function alarmClock(room: Room, [ahead, up, aside]: HotelSpot, wide: number): Furnished {
  const { place, spot } = room;
  const [radius, deep] = [wide / 2, wide * 0.5];
  const middle = up + radius * 1.12;
  const bell = (side: number): Turned => ({ at: spot(ahead + side * radius * 0.55, middle + radius * 0.86, aside), paint: 'gilt', sides: 16, outline: curvedProfile([[radius * 0.36, 0], [radius * 0.32, radius * 0.16], [radius * 0.06, radius * 0.3], [0.002, radius * 0.34]], 2) });
  const strut = (points: readonly HotelSpot[], girth: number): Rod => ({ paint: 'gilt', sides: 8, points, girths: points.map(() => girth) });
  return carriable(standingIn('alarm clock', place(around(ahead, wide), [up, up + wide * 1.3], around(aside, deep), 'brass'), {
    rods: [
      { paint: 'brass', sides: 28, staysAfar: true, points: [-0.5, -0.42, 0.42, 0.5].map((share) => spot(ahead, middle, aside + share * deep)), girths: [radius * 0.9, radius, radius, radius * 0.9] },
      ...[-1, 1].map((side) => strut([spot(ahead + side * radius * 0.5, middle - radius * 0.7, aside), spot(ahead + side * radius * 0.72, up, aside)], radius * 0.08)),
      strut([-1, -0.5, 0.5, 1].map((side) => spot(ahead + side * radius * 0.55, middle + radius * (Math.abs(side) === 1 ? 1.18 : 1.4), aside)), radius * 0.05),
    ],
    turned: [bell(-1), bell(1)],
  }, dialParts(room, { at: [ahead, middle, aside - deep / 2 - 0.001], radius: radius * 0.76 })), { by: 'rim', out: [radius * 0.5, radius * 0.06], up: radius * 2.52, radius: radius * 0.05, kilograms: 0.5 });
}

export function foldingScreen({ place, spot }: Room, ahead: number, aside: number): Furnished {
  const { leaves, leaf, folds, tall, post, rails } = SCREEN;
  const joint = (nth: number, up: number): HotelSpot => spot(ahead + nth * leaf, up, aside + (nth % 2 ? -folds : 0));
  const bar = (from: HotelSpot, to: HotelSpot): Rod => ({ paint: 'lacquer', sides: 8, staysAfar: true, points: [from, to], girths: [post, post] });
  const span = [ahead, ahead + leaves * leaf] as const;
  const [foot, middle, head] = rails;
  const panel = (nth: number, [low, high]: Reach, paint: HotelPaint): PlatePart => {
    const [one, other] = [joint(nth, low), joint(nth + 1, low)];
    return { paint, outer: [one, other, joint(nth + 1, high), joint(nth, high)], thick: [0, 0, 0.004] };
  };
  return standingIn('screen', place(span, [0, tall], [aside - folds - post, aside + post], 'silk'), {
    bodies: [place(span, [0, tall], [aside - folds, aside], 'silk')],
    plates: Array.from({ length: leaves }, (_, nth) => [panel(nth, [middle, head], nth % 2 ? 'silk' : 'chart'), panel(nth, [foot, middle], 'wood')]).flat(),
    rods: [
      ...Array.from({ length: leaves + 1 }, (_, nth) => bar(joint(nth, 0), joint(nth, tall))),
      ...Array.from({ length: leaves }, (_, nth) => rails.map((up) => bar(joint(nth, up), joint(nth + 1, up)))).flat(),
    ],
  });
}

export function pileOfBooks(place: Placed, [ahead, up, aside]: HotelSpot, cloths: readonly HotelPaint[]): Furnished {
  const { tall, deep, thick } = SHUT_SIZE;
  const high = cloths.length * thick;
  const { board, edge } = CLOTHBOUND;
  const blocks = cloths.flatMap((cloth, nth) => {
    const foot = up + nth * thick;
    const boards = [foot, foot + thick - board].map((from) => place(around(ahead, tall), [from, from + board], around(aside, deep), cloth, 'soft'));
    return [...boards, place(around(ahead, tall - 2 * edge), [foot + board, foot + thick - board], around(aside, deep - 2 * edge), 'linen', 'soft')];
  });
  return carriable(standing('books', { blocks }), { by: 'rim', out: [tall / 2, deep / 2], up: high / 2, radius: thick / 2, kilograms: 0.75 * cloths.length });
}

export function openBook({ place, spot }: Room, [ahead, up, aside]: HotelSpot, name = 'open book'): Furnished {
  const { long, tall: wide } = OPEN_SIZE;
  const { rises, thick, steps } = OPEN_PAGES;
  const leaf = (side: number, paint: HotelPaint, lift: number) => ({ paint, behind: spot(ahead, up - 1, aside), steps: [steps, 1] as const, at: (across: number, down: number): HotelSpot => spot(ahead + side * across * (long / 2 - 0.012), up + 0.004 + lift * Math.sin(Math.PI * Math.min(1, across * 0.9 + 0.1)) ** 0.6 + 0.012 * (1 - across), aside + (down - 0.5) * (wide - 0.024)) });
  return carriable(standingIn(name, place(around(ahead, long), [up, up + rises + thick], around(aside, wide), 'linen'), {
    blocks: [place(around(ahead, long), [up, up + 0.006], around(aside, wide), 'velvet', 'soft')],
    sheets: [leaf(-1, 'chart', rises), leaf(1, 'chart', rises)],
    rods: [{ paint: 'velvet', sides: 4, points: [spot(ahead, up + 0.02, aside - wide / 2 + 0.01), spot(ahead + 0.006, up + 0.02, aside), spot(ahead + 0.02, up + 0.006, aside + wide / 2 + 0.03)], girths: [0.004, 0.004, 0.005] }],
  }), { by: 'rim', out: [long / 2, wide / 2], up: rises / 2, radius: rises / 2, kilograms: 1.2 });
}

export function keyRack({ place, spot }: Room, [ahead, up, wall]: HotelSpot, [columns, rows]: readonly [number, number]): Furnished {
  const { pitch: [beside, above], bar, deep, ring, shank, bit } = KEYS;
  const way = -Math.sign(wall);
  const out = (from: number, to: number): Reach => sorted(wall + way * from, wall + way * to);
  const [long, tall] = [columns * beside, rows * above];
  const hung = [...Array(columns * rows).keys()].filter((nth) => (nth * 7) % 11 !== 3).map((nth) => [ahead + ((nth % columns) + 0.5) * beside, up + (Math.floor(nth / columns) + 0.78) * above] as const);
  const rod = (points: readonly HotelSpot[], girth: number, staysAfar = false): Rod => ({ paint: 'brass', sides: 6, staysAfar, points, girths: points.map(() => girth) });
  return standingIn('key wall', place([ahead - bar, ahead + long + bar], [up - bar, up + tall + bar], out(0, deep + 0.01), 'wood'), {
    blocks: [
      place([ahead, ahead + long], [up, up + tall], out(0, 0.012), 'darkwood', 'soft'),
      ...Array.from({ length: columns + 1 }, (_, nth) => place(around(ahead + nth * beside, bar), [up, up + tall], out(0, deep), 'wood', 'soft')),
      ...Array.from({ length: rows + 1 }, (_, nth) => place([ahead - bar, ahead + long + bar], around(up + nth * above, bar), out(0, deep - 0.004), 'wood', 'soft')),
    ],
    rods: hung.flatMap(([along, hook]) => {
      const at = (over: number, off = 0.026, aside = 0): HotelSpot => spot(along + aside, hook + over, wall + way * off);
      const loop = ringOf(ring, 8).concat(ringOf(ring, 1)).map(([away, over]) => at(over - ring, 0.026, away));
      return [rod(loop, 0.0035), rod([at(-2 * ring), at(-2 * ring - shank)], 0.0045, true), ...[0.006, 0.024].map((over) => rod([at(over - 2 * ring - shank), at(over - 2 * ring - shank, 0.026, bit)], 0.0045)), rod([at(-0.004, 0.01), at(-0.004, 0.036), at(0.006, 0.04)], 0.003)];
    }),
  });
}

interface Stacked {
  readonly ahead: Reach;
  readonly wall: number;
  readonly girth: number;
  readonly paints: readonly HotelPaint[];
  readonly core?: HotelPaint;
}

export function stacked(name: string, { place, spot }: Room, { ahead, wall, girth, paints, core }: Stacked): Furnished {
  const way = -Math.sign(wall);
  const laid = [3, 2, 1].flatMap((row, above) => Array.from({ length: row }, (_, nth) => ({ up: girth * (1 + above * 1.74), out: girth * (1.05 + above + 2.04 * nth) })));
  return standingIn(name, place(ahead, [0, girth * 5.5], wall < 0 ? [wall, wall + girth * 6.2] : [wall - girth * 6.2, wall], 'wood'), {
    bodies: [place(ahead, [0, girth * 4], around(wall + way * girth * 3.1, girth * 6), 'wood')],
    rods: laid.flatMap(({ up, out }, nth): readonly Rod[] => {
      const shift = 0.03 * Math.sin(nth * 2.4);
      const at = (far: number): HotelSpot => spot(far + shift, up, wall + way * out);
      const [from, to] = [ahead[0] + 0.05, ahead[1] - 0.05];
      const rough = core ? 1 : 0.94 + 0.06 * Math.sin(nth * 3.7);
      const roll: Rod = { paint: paints[nth % paints.length]!, sides: 16, staysAfar: true, points: [at(from), at((from + to) / 2), at(to)], girths: [girth * rough, girth * (core ? 1 : 0.97), girth * 0.98 * rough] };
      return core ? [roll, { paint: core, sides: 8, points: [at(from - 0.015), at(to + 0.015)], girths: [girth * 0.3, girth * 0.3] }] : [roll];
    }),
  });
}

export function stool({ place, spot }: Room, ahead: number, aside: number): Furnished {
  const leg = curvedProfile([[0.02, 0], [0.03, 0.03], [0.022, 0.07], [0.034, 0.18], [0.024, 0.25], [0.034, 0.3]], 2);
  return standing('stool', {
    blocks: [place(around(ahead, 0.36), [0.34, 0.46], around(aside, 0.8), 'velvet'), place(around(ahead, 0.34), [0.3, 0.345], around(aside, 0.78), 'wood', 'soft')],
    turned: [-1, 1].flatMap((side) => [-1, 1].map((end): Turned => ({ at: spot(ahead + side * 0.125, 0, aside + end * 0.34), paint: 'wood', sides: 14, outline: leg }))),
    bodies: [place(around(ahead, 0.36), [0, 0.34], around(aside, 0.8), 'wood')],
    accepts: [sitsOn(place, { ahead: around(ahead, 0.36), aside: around(aside, 0.8), tall: 0.46, on: 'padded' })],
  });
}

export function sack({ place, spot }: Room, ahead: number, aside: number): Furnished {
  const at = spot(ahead, 0, aside);
  return standingIn('sandbag', place(around(ahead, 0.4), [0, 0.45], around(aside, 0.4), 'linen', 'shades'), {
    turned: [{ at, paint: 'linen', sides: 22, flutes: 11, hollow: 0.1, outline: curvedProfile([[0.1, 0], [0.185, 0.03], [0.195, 0.13], [0.15, 0.26], [0.05, 0.34], [0.045, 0.36], [0.09, 0.43], [0.05, 0.42], [0.002, 0.39]], 2) }],
    rods: [{ paint: 'darkwood', sides: 6, points: ringOf(0.052, 10).concat(ringOf(0.052, 1)).map(([one, other]) => spot(ahead + one, 0.35, aside + other)), girths: Array.from({ length: 11 }, () => 0.01) }],
    bodies: [place(around(ahead, 0.32), [0, 0.34], around(aside, 0.32), 'linen')],
  });
}

export const plate = (at: HotelSpot): Furnished => carriable(standing('plate', { turned: [{ at: at, paint: 'marble', outline: [[0.06, 0], [0.1, 0.012], [0.125, 0.025], [0.09, 0.016], [0, 0.014]] }] }), { by: 'rim', out: [0.125, 0.125], up: 0.018, radius: 0.007, kilograms: 0.4, isRound: true });

export const loaf = (at: HotelSpot, wide: number): Furnished => carriable(standing('dough', { turned: [{ at, paint: 'linen', sides: 20, outline: curvedProfile([[wide * 0.86, 0], [wide, wide * 0.3], [wide * 0.84, wide * 0.7], [wide * 0.4, wide * 0.95], [0.002, wide]], 2) }] }), { by: 'rim', out: [wide, wide], up: wide * 0.3, radius: wide * 0.3, kilograms: 0.8, isRound: true });

export const loaves = ({ spot }: Room, [ahead, up, aside]: HotelSpot): Furnished => together(([[-0.22, 0.05, 0.1], [0, -0.06, 0.095], [0.21, 0.04, 0.085]] as const).map(([along, beside, wide]) => loaf(spot(ahead + along, up, aside + beside), wide)));

export function boat(room: Room, ahead: number, aside: number): Furnished {
  const { place, spot } = room;
  const { beam, keel, gunwale, prow, bows, strakes, lap } = BOAT;
  const half = 1.1;
  const rim = (share: number): number => gunwale + prow * Math.abs(2 * share - 1) ** 2.5;
  const swell = (share: number): number => beam - bows * (2 * share - 1) ** 2;
  const along = (share: number): number => ahead + (share - 0.5) * 2 * half;
  const hull = (side: number) => ({ behind: spot(ahead, 0.5, aside), paint: 'wood' as const, steps: [10, 6] as const, at: (across: number, down: number): HotelSpot => {
    const out = swell(across) - (beam - keel) * down ** 2;
    return spot(along(across), rim(across) * (1 - down), aside + side * out);
  } });
  const rail = (side: number): Rod => ({ paint: 'darkwood', sides: 10, staysAfar: true, points: Array.from({ length: 9 }, (_, nth) => spot(along(nth / 8), rim(nth / 8), aside + side * swell(nth / 8))), girths: Array.from({ length: 9 }, () => 0.032) });
  const lapped = (side: number, down: number): Rod => ({ paint: 'darkwood', sides: 5, points: Array.from({ length: 7 }, (_, nth) => hull(side).at(nth / 6, down)), girths: Array.from({ length: 7 }, () => lap) });
  const transom = (end: number): PlatePart => {
    const [low, high] = [keel - bows, beam - bows];
    return { paint: 'wood', outer: [[-low, 0.02], [low, 0.02], [high * 0.97, 0.5], [high, rim(0)], [-high, rim(0)], [-high * 0.97, 0.5]].map(([beside, up]) => spot(ahead + end * (half - 0.03), up!, aside + beside!)), thick: wayIn(room, [end * 0.03, 0, 0]) };
  };
  return standingIn('boat', place(around(ahead, 2 * half + 0.04), [0, 0.95], around(aside, 1.46), 'wood'), {
    blocks: [
      place(around(ahead, 1.98), [0.1, 0.5], around(aside, 0.86), 'darkwood', 'shades'),
      place(around(ahead, 1.88), [0.5, 0.72], around(aside, 1.06), 'quilt', 'soft'),
      place([ahead + 0.5, ahead + 0.9], [0.72, 0.84], around(aside, 0.84), 'linen', 'soft'),
    ],
    accepts: [liesOn(place, { ahead: around(ahead, 1.88), aside: around(aside, 1.28), tall: 0.74 })],
    sheets: [hull(-1), hull(1)],
    rods: [-1, 1].flatMap((side) => [rail(side), ...[1, 2, 3].map((nth) => lapped(side, nth / strakes))]),
    plates: [transom(-1), transom(1)],
    bodies: [place(around(ahead, 2 * half), [0, 0.5], around(aside, 2 * beam), 'wood')],
  });
}
