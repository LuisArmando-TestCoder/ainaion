/** @central The things of the second hotel that stand in one room alone: the lamp of a lighthouse, a wall of clockwork, easels, the ribs of a whale, glowing mushrooms, a honeycomb, a loom, a balloon to sleep under, a carousel, a tent, a pond of lotus, barrels, a kitchen range and an organ. */
import { curvedProfile, ringOf, toothedOf } from '../../mappings/geometry/index.ts';
import { around, type Reach } from '../burrow/index.ts';
import type { HotelSpot } from './hotel-measures.ts';
import type { HotelPaint } from './hotel-paints.ts';
import { basin, type Furnished, type Furnishing, type PlatePart, type Rod, type Room, type SheetPart, type Solid, standing, standingIn, together, type Turned } from './hotel-pieces.ts';
import { laysOn, liesOn } from './hotel-uses.ts';
import { bodyOf, wayIn } from './hotel-wonders.ts';

const TURN = 2 * Math.PI;
type Outline = readonly (readonly [along: number, up: number])[];

const BEACON = { bars: 10, lens: 16, sides: 32 } as const;
const GEAR = { thick: 0.045, tooth: 0.06, rim: 0.8, arms: 5 } as const;
const MUSHROOM = { sides: 32, gills: 22 } as const;
const HONEYCOMB = { pitch: 0.41, rows: 6, wax: 0.028 } as const;
const LOOM = { wide: 1.5, threads: 42 } as const;
const TENT = { strips: 7, falls: 1.1, sags: 0.12, valance: 0.3 } as const;
const LOTUS = [{ count: 9, long: 0.24, lies: 0.25, starts: 0, paint: 'plush' }, { count: 7, long: 0.2, lies: 0.8, starts: 0.3, paint: 'linen' }, { count: 5, long: 0.15, lies: 1.3, starts: 0.1, paint: 'linen' }] as const;

const counted = <T>(count: number, each: (nth: number) => T): readonly T[] => Array.from({ length: count }, (_, nth) => each(nth));

export function beacon({ spot }: Room, ahead: number, aside: number): Furnished {
  const at = spot(ahead, 0, aside);
  const { bars, lens, sides } = BEACON;
  return standing('beacon', {
    turned: [
      { at, paint: 'ashlar', sides, outline: [[0.62, 0], [0.62, 0.12], [0.5, 0.18], [0.48, 0.6], [0.6, 0.66]] },
      { at, paint: 'brass', sides, outline: [[0.6, 0.66], [0.6, 0.72], [0.36, 0.76]] },
      { at, paint: 'gem', sides: lens, isCut: true, outline: [[0.34, 0.78], [0.41, 0.86], [0.37, 0.95], [0.46, 1.03], [0.41, 1.12], [0.49, 1.25], [0.41, 1.38], [0.46, 1.47], [0.37, 1.55], [0.41, 1.64], [0.34, 1.72]] },
      { at, paint: 'brass', sides, outline: curvedProfile([[0.57, 1.7], [0.57, 1.76], [0.44, 1.84], [0.26, 2.02], [0.09, 2.1], [0.1, 2.18], [0.005, 2.3]], 2) },
      ...[1.02, 1.48].map((up): Turned => ({ at, paint: 'brass', sides, outline: [[0.545, up], [0.545, up + 0.022], [0.52, up + 0.022], [0.52, up], [0.545, up]] })),
    ],
    rods: counted(bars, (nth): Rod => {
      const turn = (nth / bars) * TURN;
      const on = (up: number): HotelSpot => spot(ahead + 0.535 * Math.cos(turn), up, aside + 0.535 * Math.sin(turn));
      return { paint: 'brass', sides: 8, staysAfar: true, points: [on(0.7), on(1.72)], girths: [0.014, 0.014] };
    }),
    lamps: [{ at: spot(ahead, 1.25, aside), power: 15 }],
    bodies: [bodyOf(at, 0.46, 2.1)],
  });
}

interface GearAt {
  readonly at: readonly [along: number, up: number];
  readonly radius: number;
  readonly teeth: number;
  readonly off: number;
  readonly paint: HotelPaint;
}

function gear(room: Room, wall: number, { at: [along, up], radius, teeth, off, paint }: GearAt): Furnishing {
  const way = -Math.sign(wall);
  const { thick, tooth, rim, arms } = GEAR;
  const on = (away: number, over: number, out: number): HotelSpot => room.spot(along + away, up + over, wall + way * (off + out));
  const across = (metres: number): HotelSpot => wayIn(room, [0, 0, way * metres]);
  const ring = (outer: Outline, inner: Outline, out: number, deep: number): PlatePart => ({ paint, outer: outer.map(([away, over]) => on(away, over, out)), inner: inner.map(([away, over]) => on(away, over, out)), thick: across(deep), shows: 'backed' });
  const toothed = toothedOf(radius, teeth, tooth);
  return {
    plates: [ring(toothed, ringOf(radius * rim, toothed.length), 0, thick), ring(ringOf(radius * 0.26, 20), ringOf(radius * 0.1, 20), -0.006, thick + 0.012)],
    rods: [
      ...counted(arms, (nth): Rod => {
        const turn = (nth / arms) * TURN;
        const reach = (far: number): HotelSpot => on(far * radius * Math.cos(turn), far * radius * Math.sin(turn), thick / 2);
        return { paint, sides: 6, staysAfar: true, points: [reach(0.2), reach(0.5), reach(rim + 0.03)], girths: [0.03 * radius + 0.012, 0.02 * radius + 0.006, 0.03 * radius + 0.01] };
      }),
      { paint: 'iron', sides: 10, points: [on(0, 0, -off), on(0, 0, thick + 0.03)], girths: [radius * 0.1, radius * 0.1] },
    ],
  };
}

export function clockwork(room: Room, ahead: number, wall: number): Furnished {
  const { place, spot } = room;
  const inward = (from: number, to: number): Reach => (wall < 0 ? [wall + from, wall + to] : [wall - to, wall - from]);
  const out = (metres: number): number => wall - Math.sign(wall) * metres;
  const swing = (share: number, up: number): HotelSpot => spot(ahead + 0.16 * share, up, out(0.25));
  const hand = (away: number, over: number, far: number): Rod => ({ paint: 'lacquer', sides: 6, staysAfar: true, points: [spot(ahead - away * 0.12, 2.05 - over * 0.12, out(0.29)), spot(ahead + away * far * 0.7, 2.05 + over * far * 0.7, out(0.29)), spot(ahead + away * far, 2.05 + over * far, out(0.29))], girths: [0.012, 0.024, 0.004] });
  const hours = ringOf(0.62, 12);
  return standingIn('clockwork', place([ahead - 1.72, ahead + 1.72], [0, 3.02], inward(0, 0.34), 'brass'),
    gear(room, wall, { at: [ahead, 2.05], radius: 0.72, teeth: 32, off: 0.1, paint: 'brass' }),
    gear(room, wall, { at: [ahead + 1.12, 1.55], radius: 0.4, teeth: 18, off: 0.16, paint: 'gilt' }),
    gear(room, wall, { at: [ahead + 1.05, 2.55], radius: 0.36, teeth: 16, off: 0.05, paint: 'iron' }),
    gear(room, wall, { at: [ahead - 1.02, 1.5], radius: 0.38, teeth: 17, off: 0.15, paint: 'gilt' }),
    gear(room, wall, { at: [ahead - 1.1, 2.5], radius: 0.5, teeth: 22, off: 0.04, paint: 'brass' }),
    {
      rods: [
        hand(0, 1, 0.58),
        hand(0.94, 0.34, 0.4),
        ...hours.map(([away, over]): Rod => ({ paint: 'lacquer', sides: 6, points: [spot(ahead + away, 2.05 + over, out(0.15)), spot(ahead + away, 2.05 + over, out(0.17))], girths: [0.022, 0.022] })),
        { paint: 'gilt', sides: 8, staysAfar: true, points: [swing(0, 2), swing(1, 0.72)], girths: [0.012, 0.012] },
        { paint: 'gilt', sides: 24, points: [-0.03, -0.02, 0.02, 0.03].map((deep) => spot(ahead + 0.17, 0.6, out(0.25 + deep))), girths: [0.12, 0.155, 0.155, 0.12] },
      ],
      blocks: [place([ahead - 1.6, ahead + 1.6], [0, 0.3], inward(0, 0.34), 'darkwood', 'shades')],
    });
}

export function easel({ place, spot }: Room, ahead: number, aside: number): Furnished {
  const pole = (from: HotelSpot, to: HotelSpot): Rod => ({ paint: 'wood', sides: 6, staysAfar: true, points: [from, to], girths: [0.026, 0.02] });
  return standingIn('easel', place([ahead - 0.1, ahead + 0.5], [0, 1.85], around(aside, 1.15), 'wood'), {
    blocks: [
      place(around(ahead - 0.05, 0.13), [0.72, 0.765], around(aside, 1), 'wood', 'soft'),
      place([ahead - 0.07, ahead - 0.03], [0.765, 1.68], around(aside, 1.15), 'picture', 'shades'),
    ],
    rods: [
      ...[-1, 1].map((side) => pole(spot(ahead - 0.04, 0, aside + side * 0.48), spot(ahead + 0.02, 1.84, aside + side * 0.05))),
      pole(spot(ahead + 0.46, 0, aside), spot(ahead + 0.03, 1.8, aside)),
      pole(spot(ahead, 1.66, aside - 0.16), spot(ahead, 1.66, aside + 0.16)),
    ],
    bodies: [bodyOf(spot(ahead + 0.15, 0, aside), 0.35, 1.5)],
  });
}

const RIB = { steps: 11, thick: 0.24, spine: 0.3, met: 3, girths: [0.15, 0.075], sides: 12 } as const;

export function whaleRib({ place, spot, half, tall }: Room, ahead: number): Furnished {
  const { steps, thick, spine, met, girths: [widest, least], sides } = RIB;
  const wide = half - 0.2;
  const top = tall - spine;
  const springs = top - 0.06;
  const reachAt = (up: number): number => wide * Math.sqrt(Math.max(0, 1 - (up / tall) ** 2.6));
  const boxesOn = (side: number): readonly Solid[] => counted(steps, (nth) => {
    const [from, to] = [(nth / steps) * springs, ((nth + 1) / steps) * springs];
    const [outer, inner] = [reachAt(from) + 0.06, Math.min(reachAt(to) - 0.06, reachAt(from) - thick)];
    return place(around(ahead, 0.26 - nth * 0.012), [from, to], side < 0 ? [-outer, -inner] : [inner, outer], 'linen', nth < met ? 'solid' : 'soft');
  });
  const turns = counted(steps * 3 + 1, (nth) => (nth / (steps * 3)) * Math.PI);
  const rib: Rod = {
    paint: 'linen',
    sides,
    points: turns.map((turn) => spot(ahead, (tall - spine * 0.5) * Math.sin(turn) ** (1 / 1.3), (wide - thick / 3) * Math.cos(turn))),
    girths: turns.map((turn) => least + (widest - least) * (1 - Math.sin(turn)) ** 1.2),
  };
  const boxes = [-1, 1].flatMap(boxesOn);
  const vertebra: Rod = { paint: 'linen', sides, points: [-0.3, -0.24, -0.12, 0, 0.12, 0.24, 0.3].map((along) => spot(ahead + along, tall - spine * 0.5, 0)), girths: [0.1, 0.17, 0.13, 0.12, 0.13, 0.17, 0.1] };
  return {
    ...together([{ rods: [rib, vertebra], bodies: boxes.filter(({ isSoft }) => !isSoft) }]),
    stands: [...boxes, place(around(ahead, 0.34), [top - 0.06, tall], [-reachAt(top) - 0.05, reachAt(top) + 0.05], 'linen')].map(({ low, high }) => ({ name: 'rib', low, high })),
  };
}

export function mushroom({ spot }: Room, ahead: number, aside: number, tall: number, power = 0): Furnished {
  const at = spot(ahead, 0, aside);
  const wide = tall * 0.42;
  const { sides, gills } = MUSHROOM;
  return standing('mushroom', {
    turned: [
      { at, paint: 'linen', sides: 18, outline: curvedProfile([[0.11 + tall * 0.06, 0], [0.07 + tall * 0.035, tall * 0.1], [0.05 + tall * 0.025, tall * 0.4], [0.05 + tall * 0.03, tall * 0.68]], 3) },
      { at, paint: 'linen', sides: 18, outline: curvedProfile([[0.05 + tall * 0.03, tall * 0.56], [0.08 + tall * 0.07, tall * 0.525], [0.06 + tall * 0.06, tall * 0.55]], 2) },
      { at, paint: 'gem', flutes: gills, hollow: 0.08, outline: [[0.05, tall * 0.655], [wide * 0.35, tall * 0.69], [wide * 0.75, tall * 0.7], [wide * 0.97, tall * 0.672]] },
      { at, paint: 'silk', sides, outline: curvedProfile([[wide * 0.95, tall * 0.668], [wide, tall * 0.685], [wide * 0.95, tall * 0.78], [wide * 0.72, tall * 0.9], [wide * 0.34, tall * 0.985], [0.005, tall]], 3) },
    ],
    lamps: power > 0 ? [{ at: spot(ahead, tall * 0.55, aside), power }] : [],
    bodies: [bodyOf(at, 0.14, tall * 0.8)],
  });
}

export function honeycomb(room: Room, ahead: number, wall: number): Furnished {
  const { place, spot } = room;
  const { pitch, rows, wax } = HONEYCOMB;
  const way = -Math.sign(wall);
  const inward = (from: number, to: number): Reach => (wall < 0 ? [wall + from, wall + to] : [wall - to, wall - from]);
  const radius = pitch / Math.sqrt(3);
  const cells = counted(rows, (row) => counted(6 - (row % 2), (nth) => ({ along: ahead + (nth + 0.5 + (row % 2) * 0.5) * pitch, up: 0.3 + radius + row * radius * 1.5, deep: 0.16 + 0.05 * ((row + nth) % 3), isFull: (row * 3 + nth * 5) % 4 !== 0 }))).flat();
  const hexagon = (along: number, up: number, wide: number, out: number): readonly HotelSpot[] => ringOf(wide, 6, Math.PI / 2).map(([away, over]) => spot(along + away, up + over, wall + way * out));
  return standingIn('honeycomb', place([ahead, ahead + 6 * pitch], [0, 0.4 + rows * radius * 1.5 + radius * 0.5], inward(0, 0.4), 'gilt'), {
    plates: cells.flatMap(({ along, up, deep, isFull }): readonly PlatePart[] => [
      { paint: 'gilt', outer: hexagon(along, up, radius * 0.985, 0), inner: hexagon(along, up, radius - wax, 0), thick: wayIn(room, [0, 0, way * deep]), shows: 'backed' },
      { paint: isFull ? 'gem' : 'lacquer', outer: hexagon(along, up, radius - wax, 0), thick: wayIn(room, [0, 0, way * (isFull ? deep - 0.018 : 0.03)]), shows: 'inlaid' },
    ]),
    blocks: [place([ahead, ahead + 6 * pitch], [0, 0.26], inward(0, 0.4), 'gilt', 'shades')],
  });
}

export function loom({ place, spot }: Room, ahead: number, aside: number): Furnished {
  const { wide, threads } = LOOM;
  const beam = (along: number, up: number, girth: number, paint: HotelPaint): Rod => ({ paint, sides: 14, points: [-1, 1].map((side) => spot(ahead + along, up, aside + side * (wide / 2 + 0.1))), girths: [girth, girth] });
  const at = (nth: number): number => aside - (wide - 0.3) / 2 + (nth / (threads - 1)) * (wide - 0.3);
  return standingIn('loom', place(around(ahead, 1.36), [0, 1.9], around(aside, wide + 0.2), 'wood'), {
    bodies: [place(around(ahead, 1.3), [0, 0.78], around(aside, wide + 0.1), 'wood')],
    blocks: [
      ...[-0.6, 0.6].flatMap((along) => [-1, 1].map((side) => place(around(ahead + along, 0.1), [0, along < 0 ? 1.1 : 1.9], around(aside + side * wide / 2, 0.1), 'wood', 'soft'))),
      ...[-1, 1].map((side) => place([ahead - 0.55, ahead + 0.55], [0.28, 0.36], around(aside + side * wide / 2, 0.07), 'wood', 'soft')),
      place([ahead - 0.56, ahead + 0.1], [0.77, 0.782], around(aside, wide - 0.24), 'quilt', 'shades'),
      place(around(ahead + 0.14, 0.035), [0.66, 0.74], around(aside, wide - 0.14), 'wood', 'soft'),
      place(around(ahead + 0.14, 0.035), [0.98, 1.05], around(aside, wide - 0.14), 'wood', 'soft'),
      place([ahead - 0.65, ahead + 0.65], [0, 0.12], around(aside, wide), 'darkwood'),
    ],
    rods: [
      beam(-0.6, 0.72, 0.062, 'darkwood'),
      { ...beam(-0.6, 0.72, 0.078, 'quilt'), points: [-1, 1].map((side) => spot(ahead - 0.6, 0.72, aside + side * (wide / 2 - 0.12))) },
      beam(0.6, 0.72, 0.06, 'darkwood'),
      beam(0.6, 1.8, 0.07, 'darkwood'),
      { paint: 'gilt', sides: 8, points: [-0.16, -0.08, 0.08, 0.16].map((away) => spot(ahead - 0.02, 0.8, aside + 0.2 + away)), girths: [0.004, 0.026, 0.026, 0.004] },
      ...counted(threads, (nth): Rod => ({ paint: nth % 5 === 0 ? 'velvet' : 'linen', sides: 3, staysAfar: true, points: [spot(ahead + 0.08, 0.776, at(nth)), spot(ahead + 0.56, 0.776, at(nth)), spot(ahead + 0.61, 0.82, at(nth)), spot(ahead + 0.61, 1.76, at(nth))], girths: [0.005, 0.005, 0.005, 0.005] })),
    ],
  });
}

export function balloonBed({ place, spot, tall }: Room, ahead: number, aside: number): Furnished {
  const [long, wide, rim] = [2.2, 1.7, 0.72];
  const at = spot(ahead, 0, aside);
  const top = tall - 0.06;
  return standing('balloon', {
    accepts: [liesOn(place, { ahead: around(ahead, long - 0.2), aside: around(aside, wide), tall: rim })],
    blocks: [
      ...[-1, 1].map((side) => place([ahead - long / 2, ahead + long / 2], [0, rim], around(aside + side * (wide / 2 - 0.05), 0.1), 'wood', side > 0 ? 'solid' : 'shades')),
      ...[-1, 1].map((end) => place(around(ahead + end * (long / 2 - 0.05), 0.1), [0, rim + (end > 0 ? 0.25 : 0)], around(aside, wide), 'wood')),
      place([ahead - long / 2 + 0.1, ahead + long / 2 - 0.1], [0.1, 0.55], around(aside, wide - 0.2), 'linen', 'shades'),
      place([ahead - long / 2 + 0.1, ahead + long / 2 - 0.7], [0.5, rim - 0.02], around(aside, wide - 0.2), 'quilt', 'soft'),
      place([ahead + long / 2 - 0.6, ahead + long / 2 - 0.2], [0.55, 0.8], around(aside, wide - 0.5), 'linen', 'soft'),
    ],
    rods: [
      ...[-1, 1].flatMap((end) => [-1, 1].flatMap((side): readonly Rod[] => {
        const foot = spot(ahead + end * (long / 2 - 0.05), rim, aside + side * (wide / 2 - 0.05));
        const rope = (turn: number): Rod => ({ paint: 'linen', sides: 6, staysAfar: true, points: [foot, spot(ahead + 1.06 * Math.cos(turn), top - 1, aside + 1.06 * Math.sin(turn))], girths: [0.011, 0.009] });
        const turn = Math.atan2(side * wide, end * long);
        return [rope(turn - 0.18), rope(turn + 0.18)];
      })),
      ...[-1, 1].map((side): Rod => ({ paint: 'plush', sides: 10, points: [-1, 1].map((end) => spot(ahead + end * (long / 2 - 0.04), rim, aside + side * (wide / 2 - 0.05))), girths: [0.055, 0.055] })),
    ],
    turned: [
      { at, paint: 'gilt', sides: 36, outline: curvedProfile([[1.08, top - 1.06], [1.12, top - 1.02], [1.08, top - 0.97], [1.05, top - 1.02]], 2) },
      { at, paint: 'plush', flutes: 14, hollow: -0.07, outline: [[1.02, top - 1.02], [1.08, top - 0.9], [1.13, top - 0.68], [1.1, top - 0.42], [0.92, top - 0.2], [0.6, top - 0.07], [0.3, top - 0.02], [0.02, top]] },
      { at, paint: 'brass', sides: 16, outline: curvedProfile([[0.03, top - 1.3], [0.1, top - 1.26], [0.13, top - 1.16], [0.1, top - 1.14]], 2) },
      { at, paint: 'glow', sides: 12, outline: curvedProfile([[0.02, top - 1.18], [0.09, top - 1.08], [0.05, top - 0.92], [0.005, top - 0.8]], 2) },
    ],
    lamps: [{ at: spot(ahead, top - 1.05, aside), power: 9 }],
  });
}

function horse({ spot }: Room, { ahead, aside, isAlong, heads, coat, lift }: { readonly ahead: number; readonly aside: number; readonly isAlong: boolean; readonly heads: 1 | -1; readonly coat: HotelPaint; readonly lift: number }): Furnishing {
  const on = (along: number, up: number, beside: number): HotelSpot => (isAlong ? spot(ahead + along * heads, up + lift, aside + beside) : spot(ahead + beside, up + lift, aside + along * heads));
  const limb = (paint: HotelPaint, sides: number, line: readonly (readonly [along: number, up: number, girth: number])[], beside = 0): Rod => {
    const smooth = curvedProfile(line.map(([along, up]) => [along, up] as const), 2, -Infinity);
    return { paint, sides, staysAfar: true, points: smooth.map(([along, up]) => on(along, up, beside)), girths: smooth.map((_, nth) => (nth % 2 === 0 ? line[nth / 2]![2] : (line[(nth - 1) / 2]![2] + line[(nth + 1) / 2]![2]) / 2)) };
  };
  return {
    rods: [
      limb(coat, 14, [[-0.37, 0.88, 0.05], [-0.28, 0.88, 0.125], [-0.1, 0.84, 0.118], [0.1, 0.85, 0.122], [0.24, 0.9, 0.125], [0.33, 0.95, 0.06]]),
      limb(coat, 12, [[0.2, 0.92, 0.11], [0.3, 1.08, 0.082], [0.34, 1.24, 0.062], [0.38, 1.34, 0.05]]),
      limb(coat, 10, [[0.33, 1.32, 0.045], [0.4, 1.31, 0.062], [0.5, 1.22, 0.042], [0.57, 1.15, 0.038], [0.59, 1.13, 0.02]]),
      limb('gilt', 6, [[0.1, 1.02, 0.03], [0.2, 1.18, 0.042], [0.27, 1.32, 0.036], [0.37, 1.4, 0.016]]),
      limb('gilt', 6, [[-0.36, 0.92, 0.024], [-0.46, 0.9, 0.042], [-0.52, 0.72, 0.046], [-0.5, 0.56, 0.008]]),
      ...[-0.03, 0.03].map((beside) => limb(coat, 5, [[0.36, 1.36, 0.016], [0.36, 1.44, 0.003]], beside)),
      ...[[0.07, 0.36, 0.5], [-0.07, 0.3, 0.58]].map(([beside, out, down]) => limb(coat, 8, [[0.22, 0.86, 0.06], [out!, 0.7, 0.034], [out! - 0.06, down!, 0.022], [out! - 0.08, down! - 0.05, 0.032]], beside)),
      ...[[0.07, -0.36, 0.5], [-0.07, -0.28, 0.44]].map(([beside, out, down]) => limb(coat, 8, [[-0.25, 0.86, 0.075], [out! + 0.04, 0.68, 0.038], [out! - 0.06, down!, 0.022], [out! - 0.04, down! - 0.05, 0.032]], beside)),
    ],
    sheets: [{ paint: 'plush', behind: on(0, 0.845, 0), steps: [4, 8], at: (across, down) => {
      const turn = (down - 0.5) * 3.4;
      const girth = 0.135 + 0.03 * (2 * across - 1) ** 2 * Math.cos(turn) ** 2;
      return on(-0.13 + across * 0.26, 0.845 + girth * Math.cos(turn), girth * Math.sin(turn));
    } }],
  };
}

export function carousel(room: Room, ahead: number, aside: number): Furnished {
  const { spot, tall } = room;
  const at = spot(ahead, 0, aside);
  const ride = 0.98;
  const high = Math.min(tall - 0.05, 3.2);
  const horses = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
  return standing('carousel', ...horses.map(([on, by], nth) => horse(room, { ahead: ahead + on * ride, aside: aside + by * ride, isAlong: on === 0, heads: nth < 2 ? 1 : -1, coat: nth % 2 ? 'lacquer' : 'marble', lift: nth % 2 ? 0.16 : 0 })), {
    turned: [
      { at, paint: 'boards', sides: 40, outline: [[1.5, 0], [1.5, 0.22], [0.005, 0.22]] },
      { at, paint: 'gilt', sides: 40, outline: [[1.52, 0.17], [1.53, 0.2], [1.52, 0.24], [1.46, 0.24]] },
      { at, paint: 'gilt', sides: 24, outline: curvedProfile([[0.34, 0.22], [0.34, 0.3], [0.22, 0.42], [0.19, 1], [0.24, 1.2], [0.19, 1.4], [0.2, high - 1], [0.34, high - 0.7]], 2) },
      { at, paint: 'plush', flutes: 16, hollow: -0.05, outline: [[1.46, high - 0.92], [1.5, high - 0.7], [1.2, high - 0.5], [0.8, high - 0.34], [0.4, high - 0.18], [0.12, high - 0.07], [0.005, high]] },
      { at, paint: 'gilt', sides: 40, outline: curvedProfile([[1.5, high - 0.98], [1.58, high - 0.95], [1.6, high - 0.9], [1.52, high - 0.87]], 2) },
      ...horses.map(([on, by]): Turned => ({ at: spot(ahead + on * ride, 0, aside + by * ride), paint: 'brass', outline: [[0.02, 0.22], [0.02, high - 0.8]] })),
      ...counted(8, (nth): Turned => ({ at: [at[0] + 1.5 * Math.cos((nth / 8) * TURN), at[1] + high - 1.05, at[2] + 1.5 * Math.sin((nth / 8) * TURN)], paint: 'glow', outline: [[0.005, -0.05], [0.045, 0], [0.005, 0.05]] })),
    ],
    lamps: [{ at: spot(ahead, high - 1.1, aside), power: 11 }],
    bodies: [bodyOf(at, 1.25, 1.5)],
  });
}

export function tent({ place, spot, deep, half, tall }: Room, from: number): Furnished {
  const { strips, falls, sags, valance } = TENT;
  const wide = (half - 0.05) / strips;
  const until = deep - 0.04;
  const upAt = (away: number): number => tall - 0.06 - falls * (away / half) ** 1.5;
  return together([-1, 1].flatMap((side) => counted(strips, (nth) => {
    const [cloth, other]: readonly [HotelPaint, HotelPaint] = nth % 2 ? ['silk', 'plush'] : ['plush', 'silk'];
    const edges: Reach = side < 0 ? [-(nth + 1) * wide, -nth * wide] : [nth * wide, (nth + 1) * wide];
    const at = (along: number, across: number): HotelSpot => {
      const away = (nth + across) * wide;
      return spot(from + along * (until - from), upAt(away) - sags * (Math.sin(along * 3 * Math.PI) ** 2 * 0.6 + Math.sin(across * Math.PI) * 0.4), side * away);
    };
    return standingIn('tent', place([from, until], [upAt(nth * wide) - 0.2, upAt(nth * wide) + 0.03], edges, cloth), {
      sheets: [
        { paint: cloth, behind: spot((from + until) / 2, tall + 9, 0), steps: [12, 3], at },
        { paint: other, behind: spot(until, tall, 0), steps: [8, 2], at: (across, down) => {
          const [ahead, up, aside] = at(0, across);
          return [ahead, up - down * valance * (0.45 + 0.55 * Math.sin(across * Math.PI)), aside];
        } },
      ],
      rods: [{ paint: 'gilt', sides: 5, points: [spot(from, upAt((nth + 0.5) * wide) - valance, side * (nth + 0.5) * wide), spot(from, upAt((nth + 0.5) * wide) - valance - 0.07, side * (nth + 0.5) * wide)], girths: [0.012, 0.022] }],
    });
  })));
}

export function lotusPond({ place, spot }: Room, ahead: Reach, aside: Reach): Furnished {
  const [middle, beside] = [(ahead[0] + ahead[1]) / 2, (aside[0] + aside[1]) / 2];
  const [long, wide] = [(ahead[1] - ahead[0]) / 2 - 0.62, (aside[1] - aside[0]) / 2 - 0.62];
  const level = 0.4 * 0.82;
  const leaves = [[-0.9, -0.7, 0.3], [-0.2, 0.85, 0.34], [0.55, -0.35, 0.28], [0.95, 0.8, 0.3], [-0.95, 0.55, 0.22], [0.9, -0.95, 0.24]] as const;
  const open = leaves.filter((_, nth) => nth % 2 === 0);
  return standing('lotus pond', basin(place, ahead, aside, 0.4, 'marble'), {
    turned: [
      ...leaves.map(([along, away, size]): Turned => ({ at: spot(middle + along * long, level, beside + away * wide), paint: 'leaf', sides: 28, outline: [[size, 0.035], [size * 0.93, 0.014], [0.005, 0.01]] })),
      ...open.map(([along, away]): Turned => ({ at: spot(middle + along * long, level, beside + away * wide), paint: 'glow', sides: 12, outline: curvedProfile([[0.01, 0.03], [0.035, 0.1], [0.045, 0.14], [0.005, 0.15]], 2) })),
    ],
    sheets: open.flatMap(([along, away]) => LOTUS.flatMap(({ count, long: reach, lies, starts, paint }) => counted(count, (nth): SheetPart => {
      const turn = starts + (nth / count) * TURN;
      return { paint, behind: spot(middle + along * long, level - 1, beside + away * wide), steps: [4, 5], at: (across, down) => {
        const half = reach * 0.34 * Math.sin(Math.PI * Math.min(1, down * 0.96 + 0.04) ** 0.8) * (2 * across - 1);
        const bend = lies + (1.25 - lies) * down ** 1.6;
        const out = 0.03 + reach * down * Math.cos(bend * 0.7);
        return spot(middle + along * long + out * Math.cos(turn) - half * Math.sin(turn), level + 0.025 + reach * down * Math.sin(bend * 0.7) + 0.5 * Math.abs(half) * (2 * across - 1) ** 2, beside + away * wide + out * Math.sin(turn) + half * Math.cos(turn));
      } };
    }))),
    lamps: [{ at: spot(middle, 0.75, beside), power: 4 }],
  });
}

export function barrel({ place, spot }: Room, ahead: number, aside: number, tall = 1.1): Furnished {
  const at = spot(ahead, 0, aside);
  const wide = tall * 0.36;
  const hoop = (up: number, radius: number): Turned => ({ at, paint: 'iron', sides: 24, outline: [[radius, up], [radius + 0.012, up + 0.01], [radius + 0.012, up + 0.05], [radius, up + 0.06]] });
  return standing('barrel', {
    accepts: [laysOn(place, { ahead: around(ahead, 1.4 * wide * 0.74), aside: around(aside, 1.4 * wide * 0.74), tall: tall - 0.03 })],
    turned: [{ at, paint: 'wood', sides: 24, outline: [...curvedProfile([[wide * 0.8, 0], [wide * 0.95, tall * 0.25], [wide, tall * 0.5], [wide * 0.95, tall * 0.75], [wide * 0.8, tall]], 2), [wide * 0.74, tall], [wide * 0.73, tall - 0.03], [0.005, tall - 0.03]] }, hoop(tall * 0.12, wide * 0.88), hoop(tall * 0.34, wide * 0.985), hoop(tall * 0.62, wide * 0.985), hoop(tall * 0.82, wide * 0.9)],
    bodies: [bodyOf(at, wide * 0.8, tall)],
  });
}

export function range({ place, spot, half, tall }: Room, ahead: Reach): Furnished {
  const deep = 0.85;
  const wall = -half;
  const middle = (ahead[0] + ahead[1]) / 2;
  const pots = [[-0.9, 0.2, 'brass'], [-0.3, 0.26, 'pottery'], [0.35, 0.22, 'brass'], [0.95, 0.17, 'slate']] as const;
  return standing('range', {
    blocks: [
      place(ahead, [0, 0.88], [wall, wall + deep], 'mosaic', 'shades'),
      place([ahead[0] - 0.05, ahead[1] + 0.05], [0.88, 0.94], [wall, wall + deep + 0.05], 'slate', 'soft'),
      ...[-0.75, 0.75].flatMap((away) => [place(around(middle + away, 0.62), [0.22, 0.66], [wall + deep - 0.02, wall + deep + 0.012], 'slate', 'soft'), place(around(middle + away, 0.5), [0.28, 0.58], [wall + deep, wall + deep + 0.02], 'charred', 'soft')]),
      place([ahead[0], ahead[1]], [2.1, 2.5], [wall, wall + deep], 'mosaic', 'soft'),
      place([ahead[0] + 0.3, ahead[1] - 0.3], [2.5, tall], [wall, wall + deep * 0.6], 'mosaic', 'soft'),
    ],
    turned: pots.map(([away, size, paint]): Turned => ({ at: spot(middle + away, 0.94, wall + 0.42), paint, sides: 24, outline: [[size * 0.84, 0], [size * 0.96, size * 0.06], [size, size * 0.3], [size, size * 0.96], [size * 1.05, size], [size * 0.96, size * 1.03], [size * 0.8, size * 1.12], [size * 0.4, size * 1.22], [0.03, size * 1.26], [0.05, size * 1.4], [0.04, size * 1.48], [0.005, size * 1.5]] })),
    rods: pots.flatMap(([away, size, paint]) => [-1, 1].map((side): Rod => ({ paint, sides: 8, points: [[0.98, 0.62], [1.22, 0.66], [1.22, 0.82], [0.98, 0.84]].map(([out, up]) => spot(middle + away + side * size * out!, 0.94 + size * up!, wall + 0.42)), girths: [0.014, 0.014, 0.014, 0.014] }))),
    flames: [-0.75, 0.75].map((away) => ({ burns: 'hearth', share: 0.5, from: spot(middle + away - 0.17, 0.3, wall + deep + 0.04), to: spot(middle + away + 0.17, 0.3, wall + deep + 0.04) })),
    lamps: [{ at: spot(middle, 0.6, wall + deep + 0.25), power: 5 }],
  });
}

export function organ({ place, spot }: Room, ahead: number, aside: number): Furnished {
  const pipes = 13;
  const sharps = counted(21, (nth) => nth).filter((nth) => ![2, 6].includes(nth % 7));
  return standing('organ', {
    blocks: [
      place(around(ahead, 0.7), [0, 1.05], around(aside, 2.6), 'wood', 'shades'),
      place(around(ahead, 0.78), [1.05, 1.13], around(aside, 2.7), 'gilt', 'soft'),
      ...[0, 1].flatMap((manual) => [
        place([ahead + 0.35, ahead + 0.64 - manual * 0.15], [0.66 + manual * 0.08, 0.74 + manual * 0.08], around(aside, 1.3), 'lacquer', 'soft'),
        place([ahead + 0.36, ahead + 0.63 - manual * 0.15], [0.74 + manual * 0.08, 0.756 + manual * 0.08], around(aside, 1.2), 'marble', 'soft'),
        ...sharps.map((nth) => place([ahead + 0.36, ahead + 0.57 - manual * 0.15], [0.756 + manual * 0.08, 0.768 + manual * 0.08], around(aside - 0.56 + nth * 0.056, 0.026), 'lacquer', 'soft')),
      ]),
    ],
    turned: counted(pipes, (nth) => {
      const off = Math.abs(nth - (pipes - 1) / 2) / ((pipes - 1) / 2);
      const [wide, tall] = [0.085, 1.2 + 0.95 * (1 - off) + 0.35 * off ** 3];
      return { at: spot(ahead, 1.13, aside + (nth - (pipes - 1) / 2) * 0.195), paint: 'gilt', outline: [[0.03, 0], [wide, 0.22], [wide * 0.8, 0.27], [wide, 0.33], [wide, tall], [wide + 0.012, tall + 0.03], [wide * 0.7, tall + 0.03]] };
    }),
  });
}
