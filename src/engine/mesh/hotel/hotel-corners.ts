/** @central The corners every face of a hotel is laid with, and the few plain shapes all of its rooms use: the sides of a block that can be seen from a room, and whatever a lathe has turned. A corner carries its place, the way it looks, its paint, a chance of its own with the way its grain runs, where it settles from afar, and how far it lies from the edges of its piece. */
import { bitsOf, sidesFor, sinkBits, thinned } from '../../mappings/geometry/index.ts';
import { add, normalize, type Vec3 } from '../../math/vec3.ts';
import type { Block } from '../../world/burrow/index.ts';
import { type Grain, HOTEL_PAINTS, type HotelPaint, type HotelSpot, type Turned } from '../../world/hotel/index.ts';

export const CORNER_FLOATS = 11;
const TURNED_SIDES = 16;
export const HOTEL_STRAYS = { near: 0.0012, plain: 0.008 } as const;

export type Fineness = 'near' | 'plain';

export type Axis = 0 | 1 | 2;

export interface Extra {
  readonly sinks?: Vec3;
  readonly height?: number;
  readonly rests?: Vec3;
  readonly within?: readonly [number, number];
}

export type Emit = (corners: readonly HotelSpot[], normals: Vec3 | readonly Vec3[], paint: HotelPaint, dice?: number | readonly number[], extras?: readonly Extra[]) => void;

export const AXES: readonly Axis[] = [0, 1, 2];
const PACKED = 3;
export const NEAR = 0.004;
const isTriple = (normals: Vec3 | readonly Vec3[]): normals is Vec3 => typeof normals[0] === 'number';
export const diceAt = ([x, y, z]: HotelSpot): number => {
  const mixed = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return mixed - Math.floor(mixed);
};

const WITHIN = { most: 16, steps: 32767 } as const;
const withinBits = ([one, other]: readonly [number, number]): number => {
  const half = (metres: number): number => Math.round(Math.max(-1, Math.min(1, metres / WITHIN.most)) * WITHIN.steps) & 0xffff;
  return (half(one) | (half(other) << 16)) >>> 0;
};
export const WITHIN_SPAN = WITHIN.most;

export function collector(): { readonly emit: Emit; readonly floats: () => Float32Array<ArrayBuffer> } {
  const floats: number[] = [];
  const bits: number[] = [];
  const layExtra = ({ sinks = [0, 0, 0], height = 0, rests = [0, 0, 0], within = [0, 0] }: Extra): void => void bits.push(sinkBits(sinks, height), bitsOf(rests, 0), withinBits(within));
  return {
    emit: (corners, normals, paint, dice = 0, extras) => {
      for (let nth = 1; nth < corners.length - 1; nth++) for (const which of [0, nth, nth + 1]) {
        floats.push(...corners[which]!, ...(isTriple(normals) ? normals : normals[which]!), HOTEL_PAINTS.indexOf(paint), typeof dice === 'number' ? dice : dice[which]!);
        layExtra(extras?.[which] ?? {});
      }
    },
    floats: () => {
      const [plain, packed] = [CORNER_FLOATS - PACKED, PACKED];
      const corners = floats.length / plain;
      const laid = new Float32Array(corners * CORNER_FLOATS);
      const words = new Uint32Array(laid.buffer);
      for (let corner = 0; corner < corners; corner++) {
        for (let nth = 0; nth < plain; nth++) laid[corner * CORNER_FLOATS + nth] = floats[corner * plain + nth]!;
        for (let nth = 0; nth < packed; nth++) words[corner * CORNER_FLOATS + plain + nth] = bits[corner * packed + nth]!;
      }
      return laid;
    },
  };
}

export const unit = (axis: Axis, sign: number): Vec3 => [axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0];

const GRAINS: readonly Grain[] = ['ahead', 'up', 'aside'];
export const LEAST_CHANCE = 0.999;
export const grained = (own: number, grain: Grain): number => GRAINS.indexOf(grain) + (own - Math.floor(own)) * LEAST_CHANCE;

export interface Face {
  readonly corners: readonly [HotelSpot, HotelSpot, HotelSpot, HotelSpot];
  readonly normal: Vec3;
}

export function facesSeen(air: Block, solid: Block): readonly Face[] {
  return AXES.flatMap((axis) => [-1, 1].flatMap((sign): readonly Face[] => {
    const at = sign < 0 ? solid.low[axis] : solid.high[axis];
    if (at + sign * NEAR <= air.low[axis] || at + sign * NEAR >= air.high[axis]) return [];
    const [u, v] = AXES.filter((other) => other !== axis) as [Axis, Axis];
    const reach = [u, v].map((other) => [Math.max(solid.low[other], air.low[other]), Math.min(solid.high[other], air.high[other])] as const);
    if (reach.some(([from, to]) => to - from < NEAR)) return [];
    const [[u0, u1], [v0, v1]] = reach as [readonly [number, number], readonly [number, number]];
    const corner = (across: number, along: number): HotelSpot => AXES.map((other) => (other === axis ? at : other === u ? across : along)) as unknown as HotelSpot;
    return [{ corners: [corner(u0, v0), corner(u1, v0), corner(u1, v1), corner(u0, v1)], normal: unit(axis, sign) }];
  }));
}

export const longestOf = ({ low, high }: Block): Axis => AXES.reduce((most, axis) => (high[axis] - low[axis] > high[most] - low[most] ? axis : most));
export const grainOf = (solid: Block): Grain => GRAINS[longestOf(solid)]!;

export const LEAF_CODE = { steps: 32, chance: 0.99 } as const;
const RIBBED = [1, 0, -1, 0] as const;
export const leafCode = (aside: number, along: number, own: number): number => {
  const { steps, chance } = LEAF_CODE;
  return 1 + Math.round((aside * 0.5 + 0.5) * (steps - 1)) + steps * Math.round(along * (steps - 1)) + own * chance;
};

const CREASE = Math.cos(0.9);
const THINNED = 0.006;
const PER_FLUTE = { near: 4, plain: 2, widest: 0.4 } as const;
const FLUTE_DEEP = 0.07;

type Slope = readonly [out: number, rise: number];

const meanOf = (one: Slope, other: Slope | undefined): Slope => {
  if (other === undefined || one[0] * other[0] + one[1] * other[1] < CREASE) return one;
  const long = Math.hypot(one[0] + other[0], one[1] + other[1]);
  return [(one[0] + other[0]) / long, (one[1] + other[1]) / long];
};

export function turnedFaces({ at, paint, outline: whole, flutes = 0, hollow = FLUTE_DEEP, isCut = false, sides: most = TURNED_SIDES }: Turned, fineness: Fineness, emit: Emit): void {
  const widest = Math.max(...whole.map(([radius]) => radius));
  const sides = flutes > 0 ? flutes * (widest > PER_FLUTE.widest ? PER_FLUTE.near : PER_FLUTE[fineness]) : isCut ? most : sidesFor(widest, HOTEL_STRAYS[fineness], most);
  const outline = fineness === 'near' || whole.length < 3 ? whole : thinned(whole, THINNED);
  const turns = Array.from({ length: sides + 1 }, (_, nth) => (nth / sides) * 2 * Math.PI);
  const own = diceAt(at);
  const diceOn = (side: number, radius: number): number => (paint === 'leaf' ? leafCode(RIBBED[side % RIBBED.length]!, radius / widest, own) : grained(own, 'up'));
  const slopes = outline.slice(1).map(([radius, up], nth): Slope => {
    const [before, under] = outline[nth]!;
    const long = Math.max(1e-6, Math.hypot(radius - before, up - under));
    return [(up - under) / long, (before - radius) / long];
  });
  const isFluted = (row: number): boolean => flutes > 0 && row > 0 && row < outline.length - 1;
  const hollowAt = (turn: number, row: number): readonly [share: number, leans: number] => (isFluted(row) ? [1 - hollow * Math.abs(Math.sin((turn * flutes) / 2)), (hollow * flutes * Math.sin(turn * flutes)) / (4 * Math.max(0.2, Math.abs(Math.sin((turn * flutes) / 2))))] : [1, 0]);
  slopes.forEach((slope, nth) => {
    const ends = [meanOf(slope, slopes[nth - 1]), meanOf(slope, slopes[nth + 1])] as const;
    const cornerAt = (side: number, end: 0 | 1): { readonly at: HotelSpot; readonly normal: Vec3; readonly dice: number; readonly extra: Extra } => {
      const [radius, up] = outline[nth + end]!;
      const turn = turns[side]!;
      const [share, leans] = hollowAt(turn, nth + end);
      const [out, rise] = ends[end];
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      return { at: [at[0] + radius * share * cos, at[1] + up, at[2] + radius * share * sin], normal: normalize([out * (cos - leans * sin), rise, out * (sin + leans * cos)]), dice: diceOn(side, radius), extra: { within: [up, 0] } };
    };
    for (let side = 0; side < sides; side++) {
      const four = [cornerAt(side, 0), cornerAt(side + 1, 0), cornerAt(side + 1, 1), cornerAt(side, 1)];
      const turned = four.map(({ normal }) => normal);
      emit(four.map((each) => each.at), isCut ? normalize(turned.reduce(add)) : turned, paint, four.map(({ dice }) => dice), four.map(({ extra }) => extra));
    }
  });
}
