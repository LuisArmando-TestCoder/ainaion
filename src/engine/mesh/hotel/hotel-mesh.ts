/** @central The faces of a hotel, room by room. A face belongs to the room that looks at it and wears its finish, a face nobody can ever look at is not made, and the edge of an opening belongs to the rooms on both of its sides. Arches, their frames, the bars of the windows and all that is turned are laid over the blocks. Each corner carries its place, its facing, its paint and the dice of its piece. */
import { boulderFaces, bitsOf, chanceOf, type Raised, raisedFaces, restingFace, sinkBits, sweptFaces } from '../../mappings/geometry/index.ts';
import { normalize, type Vec3 } from '../../math/vec3.ts';
import { type Block, block, type Doorway, OUTSIDE, type Stone, type StonePaint } from '../../world/burrow/index.ts';
import { type Hotel, HOTEL_DOORS, HOTEL_PAINTS, type HotelPaint, type Grain, type HotelSpot, type RaisedPart, type RockPart, type Rod, type Solid, type Sprout, type Turned } from '../../world/hotel/index.ts';

export const HOTEL_MESH = { floats: 11, turnedSides: 16, arch: 12, trim: { wide: 0.11, proud: 0.035 }, bar: 0.018, glassAt: 0.26, leaf: { steps: 5, folds: 0.3, widest: 0.42 }, rock: { near: 4, plain: 1 }, rodFrom: 0.009, carpet: { thinnerThan: 0.03, each: 0.5, hem: 0.03, waves: 0.011, lifts: 0.02, edge: 0.005 }, planks: { wide: 0.14, rise: 0.007, bevel: 0.005, tip: 0.03 } } as const;

export type Fineness = 'near' | 'plain';

type Axis = 0 | 1 | 2;

interface Extra {
  readonly sinks?: Vec3;
  readonly height?: number;
  readonly rests?: Vec3;
  readonly within?: readonly [number, number];
}

type Emit = (corners: readonly HotelSpot[], normals: Vec3 | readonly Vec3[], paint: HotelPaint, dice?: number | readonly number[], extras?: readonly Extra[]) => void;

const AXES: readonly Axis[] = [0, 1, 2];
const PACKED = 3;
const EVERYWHERE = 60;
const NEAR = 0.004;
const OPEN_AIR: Block = block([-EVERYWHERE, 0], [-EVERYWHERE, EVERYWHERE], [-EVERYWHERE, EVERYWHERE]);
const isTriple = (normals: Vec3 | readonly Vec3[]): normals is Vec3 => typeof normals[0] === 'number';
const diceAt = ([x, y, z]: HotelSpot): number => {
  const mixed = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return mixed - Math.floor(mixed);
};

const WITHIN = { most: 16, steps: 32767 } as const;
const withinBits = ([one, other]: readonly [number, number]): number => {
  const half = (metres: number): number => Math.round(Math.max(-1, Math.min(1, metres / WITHIN.most)) * WITHIN.steps) & 0xffff;
  return (half(one) | (half(other) << 16)) >>> 0;
};
export const WITHIN_SPAN = WITHIN.most;

function collector(): { readonly emit: Emit; readonly floats: () => Float32Array<ArrayBuffer> } {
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
      const [plain, packed] = [HOTEL_MESH.floats - PACKED, PACKED];
      const corners = floats.length / plain;
      const laid = new Float32Array(corners * HOTEL_MESH.floats);
      const words = new Uint32Array(laid.buffer);
      for (let corner = 0; corner < corners; corner++) {
        for (let nth = 0; nth < plain; nth++) laid[corner * HOTEL_MESH.floats + nth] = floats[corner * plain + nth]!;
        for (let nth = 0; nth < packed; nth++) words[corner * HOTEL_MESH.floats + plain + nth] = bits[corner * packed + nth]!;
      }
      return laid;
    },
  };
}

const unit = (axis: Axis, sign: number): Vec3 => [axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0];

const STONE_PAINTS = { treads: 'treads', rail: 'wood', post: 'brass' } as const satisfies Record<StonePaint, HotelPaint>;

function finishOf({ cellNamed, wearOf }: Hotel, name: string, normal: Vec3): HotelPaint {
  if (name === OUTSIDE) return 'mortar';
  const { floor, wall, ceiling } = wearOf(cellNamed(name));
  if (normal[1] > 0) return floor;
  return normal[1] < 0 ? ceiling : wall;
}

function facesToward(air: Block, solid: Block, emit: Emit, paintOf: (normal: Vec3) => HotelPaint): void {
  const dice = diceAt(solid.low);
  for (const axis of AXES) for (const sign of [-1, 1]) {
    const at = sign < 0 ? solid.low[axis] : solid.high[axis];
    if (at + sign * NEAR <= air.low[axis] || at + sign * NEAR >= air.high[axis]) continue;
    const [u, v] = AXES.filter((other) => other !== axis) as [Axis, Axis];
    const reach = [u, v].map((other) => [Math.max(solid.low[other], air.low[other]), Math.min(solid.high[other], air.high[other])] as const);
    if (reach.some(([from, to]) => to - from < NEAR)) continue;
    const [[u0, u1], [v0, v1]] = reach as [readonly [number, number], readonly [number, number]];
    const corner = (across: number, along: number): HotelSpot => AXES.map((other) => (other === axis ? at : other === u ? across : along)) as unknown as HotelSpot;
    const normal = unit(axis, sign);
    emit([corner(u0, v0), corner(u1, v0), corner(u1, v1), corner(u0, v1)], normal, paintOf(normal), dice);
  }
}

export const LEAF_CODE = { steps: 32, chance: 0.99 } as const;
const RIBBED = [1, 0, -1, 0] as const;
const leafCode = (aside: number, along: number, own: number): number => {
  const { steps, chance } = LEAF_CODE;
  return 1 + Math.round((aside * 0.5 + 0.5) * (steps - 1)) + steps * Math.round(along * (steps - 1)) + own * chance;
};

function turnedFaces({ at, paint, outline, sides: turnedSides = HOTEL_MESH.turnedSides }: Turned, emit: Emit): void {
  const around = Array.from({ length: turnedSides + 1 }, (_, nth) => (nth / turnedSides) * 2 * Math.PI);
  const widest = Math.max(...outline.map(([radius]) => radius));
  const own = diceAt(at);
  const diceOn = (side: number, radius: number): number => (paint === 'leaf' ? leafCode(RIBBED[side % RIBBED.length]!, radius / widest, own) : own);
  outline.slice(1).forEach(([radius, up], nth) => {
    const [before, under] = outline[nth]!;
    const long = Math.max(1e-6, Math.hypot(radius - before, up - under));
    const [out, rise] = [(up - under) / long, (before - radius) / long];
    around.slice(1).forEach((turn, side) => {
      const from = around[side]!;
      const corner = (angle: number, wide: number, high: number): HotelSpot => [at[0] + wide * Math.cos(angle), at[1] + high, at[2] + wide * Math.sin(angle)];
      const facing = (angle: number): Vec3 => [out * Math.cos(angle), rise, out * Math.sin(angle)];
      emit([corner(from, before, under), corner(turn, before, under), corner(turn, radius, up), corner(from, radius, up)], [facing(from), facing(turn), facing(turn), facing(from)], paint, [diceOn(side, before), diceOn(side + 1, before), diceOn(side + 1, radius), diceOn(side, radius)], [under, under, up, up].map((over): Extra => ({ within: [over, 0] })));
    });
  });
}

function sproutFaces({ foot, turn, rise, droops, long, wide, own }: Sprout, emit: Emit): void {
  const { steps, folds, widest } = HOTEL_MESH.leaf;
  const [ahead, aside] = [Math.cos(turn), Math.sin(turn)];
  const rows = Array.from({ length: steps + 1 }, (_, step) => {
    const along = step / steps;
    const slope = rise - droops * along;
    const [out, up] = [(Math.cos(rise) + Math.cos(slope)) * 0.5 * along * long, (Math.sin(rise) + Math.sin(slope)) * 0.5 * along * long];
    const half = wide * 0.5 * Math.sin(Math.PI * Math.min(1, along) ** (Math.log(0.5) / Math.log(widest)));
    const normal: Vec3 = [-Math.sin(slope) * ahead, Math.cos(slope), -Math.sin(slope) * aside];
    const edge = (side: number): { readonly at: HotelSpot; readonly normal: Vec3; readonly code: number } => ({
      at: [foot[0] + ahead * out - aside * half * side, foot[1] + up + folds * half * Math.abs(side), foot[2] + aside * out + ahead * half * side],
      normal: normalize([normal[0] + aside * folds * side, normal[1], normal[2] - ahead * folds * side]),
      code: leafCode(side, along, own),
    });
    return [edge(-1), edge(0), edge(1)] as const;
  });
  rows.slice(1).forEach((over, step) => {
    const under = rows[step]!;
    for (const side of [0, 1] as const) {
      const corners = [under[side], under[side + 1]!, over[side + 1]!, over[side]];
      emit(corners.map(({ at }) => at), corners.map(({ normal }) => normal), 'leaf', corners.map(({ code }) => code));
    }
  });
}

const GRAINS: readonly Grain[] = ['ahead', 'up', 'aside'];
const LEAST_CHANCE = 0.999;
const grained = (own: number, grain: Grain): number => GRAINS.indexOf(grain) + (own - Math.floor(own)) * LEAST_CHANCE;

interface Worn {
  readonly paint: HotelPaint;
  readonly dice: number;
}

const layRaised = (piece: Raised, { paint, dice }: Worn, fineness: Fineness, emit: Emit): void => (fineness === 'near' ? raisedFaces : restingFace)(piece, (corners) => emit(corners.map(({ at }) => at), corners.map(({ normal }) => normal), paint, dice, corners));

const raisedPart = (part: RaisedPart, fineness: Fineness, emit: Emit): void => layRaised(part, { paint: part.paint, dice: grained(part.own, part.grain) }, fineness, emit);

const rockPart = (rock: RockPart, fineness: Fineness, emit: Emit): void => boulderFaces(rock, HOTEL_MESH.rock[fineness], rock.away, (corners) => emit(corners.map(({ at }) => at), corners.map(({ normal }) => normal), rock.paint, grained(rock.own, 'aside')));

const rodPart = ({ paint, sides, ...limb }: Rod, fineness: Fineness, emit: Emit): void => {
  if (fineness === 'plain' && Math.max(...limb.girths) < HOTEL_MESH.rodFrom) return;
  sweptFaces(limb, fineness === 'near' ? sides : 3, (corners) => emit(corners.map(({ at }) => at), corners.map(({ normal }) => normal), paint, diceAt(limb.points[0]!)));
};

const isCarpet = ({ paint, low, high }: Stone | Solid): boolean => paint === 'rug' && high[1] - low[1] < HOTEL_MESH.carpet.thinnerThan;

function carpetFaces({ low, high }: Block, emit: Emit): void {
  const { each, hem, waves, lifts, edge } = HOTEL_MESH.carpet;
  const own = diceAt(low);
  const isLongAhead = high[0] - low[0] > high[2] - low[2];
  const stepsAlong = ([from, to]: readonly [number, number]): readonly number[] => {
    const count = 2 * Math.ceil((to - from) / each / 2);
    return [from, from + hem, ...Array.from({ length: count - 1 }, (_, nth) => from + ((nth + 1) / count) * (to - from)), to - hem, to];
  };
  const [aheads, asides] = [stepsAlong([low[0], high[0]]), stepsAlong([low[2], high[2]])];
  const withinOf = (from: number, to: number, at: number): number => Math.min(at - from, to - at);
  const heightAt = (ahead: number, aside: number): number => {
    const [end, side] = [withinOf(low[0], high[0], ahead), withinOf(low[2], high[2], aside)];
    const wave = Math.sin(ahead * 2.9 + own * 9 + 1.3 * Math.sin(aside * 2.1)) * Math.sin(aside * 3.7 + own * 5);
    const curls = lifts * Math.max(0, 1 - Math.hypot(end, side) / 0.35) * chanceOf(own, Math.round(ahead), Math.round(aside));
    return low[1] + (Math.min(end, side) <= 0 ? edge : high[1] - low[1] + waves * Math.max(0, wave)) + curls;
  };
  const cornerAt = (ahead: number, aside: number): { readonly at: HotelSpot; readonly normal: Vec3; readonly extra: Extra } => {
    const probe = 0.05;
    const slope = (away: HotelSpot): number => heightAt(Math.min(high[0] - hem, Math.max(low[0] + hem, ahead + away[0])), Math.min(high[2] - hem, Math.max(low[2] + hem, aside + away[2])));
    const [end, side] = [withinOf(low[0], high[0], ahead), withinOf(low[2], high[2], aside)];
    return { at: [ahead, heightAt(ahead, aside), aside], normal: normalize([slope([-probe, 0, 0]) - slope([probe, 0, 0]), 2 * probe, slope([0, 0, -probe]) - slope([0, 0, probe])]), extra: { within: isLongAhead ? [end, side] : [side, end] } };
  };
  const grid = aheads.map((ahead) => asides.map((aside) => cornerAt(ahead, aside)));
  grid.slice(1).forEach((row, nth) => row.slice(1).forEach((corner, over) => {
    const four = [grid[nth]![over]!, row[over]!, corner, grid[nth]![over + 1]!];
    emit(four.map(({ at }) => at), four.map(({ normal }) => normal), 'rug', grained(own, isLongAhead ? 'ahead' : 'aside'), four.map(({ extra }) => extra));
  }));
}

type Flat = readonly [along: number, up: number];

interface ArchFace {
  readonly spotOf: (flat: Flat, through: number) => HotelSpot;
  readonly facing: (along: number, up: number, through: number) => Vec3;
  readonly half: number;
  readonly spring: number;
  readonly top: number;
  readonly floor: number;
  readonly rise: number;
}

function archFace({ low, high, through, rise }: Doorway): ArchFace {
  const along: Axis = through === 0 ? 2 : 0;
  const middle = (low[along] + high[along]) / 2;
  return {
    spotOf: ([away, up], at) => (through === 0 ? [at, up, middle + away] : [middle + away, up, at]),
    facing: (away, up, at) => (through === 0 ? [at, up, away] : [away, up, at]),
    half: (high[along] - low[along]) / 2,
    spring: high[1] - rise,
    top: high[1],
    floor: low[1],
    rise,
  };
}

const archPoints = (half: number, rise: number, spring: number): readonly Flat[] => Array.from({ length: HOTEL_MESH.arch + 1 }, (_, nth): Flat => {
  const turn = (nth / HOTEL_MESH.arch) * Math.PI;
  return [half * Math.cos(turn), spring + rise * Math.sin(turn)];
});

const liningOf = ({ closes, from }: Doorway): HotelPaint => (closes === 'glass' ? 'carved' : from === OUTSIDE ? 'stone' : 'wood');

function archOver(hotel: Hotel, doorway: Doorway, name: string, emit: Emit): void {
  const { spotOf, facing, half, spring, top, floor, rise } = archFace(doorway);
  const { low, high, through, from } = doorway;
  const isBefore = name === from;
  const [at, sign] = isBefore ? [low[through], -1] : [high[through], 1];
  const { trim } = HOTEL_MESH;
  const points = archPoints(half, rise, spring);
  const wall = finishOf(hotel, name, facing(0, 0, sign));
  const isPane = doorway.closes === 'glass';
  const frame: HotelPaint = isPane ? 'marble' : 'wood';
  const outer = archPoints(half + trim.wide, rise + trim.wide, spring);
  points.slice(1).forEach((point, nth) => {
    const before = points[nth]!;
    emit([spotOf(before, at), spotOf([before[0], top], at), spotOf([point[0], top], at), spotOf(point, at)], facing(0, 0, sign), wall, 0);
    const [across, up] = [(before[0] + point[0]) / 2 / half, (before[1] + point[1] - 2 * spring) / 2 / rise];
    const size = Math.hypot(across, up);
    const nthDice = (nth * 0.31) % 1;
    emit([spotOf(before, low[through]), spotOf(before, high[through]), spotOf(point, high[through]), spotOf(point, low[through])], facing(-across / size, -up / size, 0), liningOf(doorway), grained(nthDice, 'aside'));
    if (name === OUTSIDE) return;
    const proud = at + sign * trim.proud;
    const [one, other] = [outer[nth]!, outer[nth + 1]!];
    emit([spotOf(before, proud), spotOf(one, proud), spotOf(other, proud), spotOf(point, proud)], facing(0, 0, sign), frame, nthDice);
    emit([spotOf(one, at), spotOf(one, proud), spotOf(other, proud), spotOf(other, at)], facing(across / size, up / size, 0), frame, nthDice);
    emit([spotOf(before, at), spotOf(before, proud), spotOf(point, proud), spotOf(point, at)], facing(-across / size, -up / size, 0), frame, nthDice);
  });
  if (name === OUTSIDE) return;
  const slab = (aside: readonly [number, number], up: readonly [number, number], proud: number): void => {
    const corners = [spotOf([aside[0], up[0]], at), spotOf([aside[1], up[1]], at + sign * proud)] as const;
    const whole: Solid = { low: AXES.map((axis) => Math.min(corners[0][axis], corners[1][axis])) as unknown as HotelSpot, high: AXES.map((axis) => Math.max(corners[0][axis], corners[1][axis])) as unknown as HotelSpot, paint: frame };
    facesToward(hotel.cellNamed(name), whole, emit, () => frame);
  };
  for (const side of [-1, 1]) slab([side * half, side * (half + trim.wide)].sort((one, other) => one - other) as [number, number], [floor, spring], trim.proud);
  if (isPane) slab([-half - trim.wide - 0.05, half + trim.wide + 0.05], [floor - 0.06, floor], 0.12);
}

function barsOf({ low, high }: Doorway, emit: Emit): void {
  const { bar, glassAt } = HOTEL_MESH;
  const middle = (low[2] + high[2]) / 2;
  const cross = low[1] + (high[1] - low[1]) * 0.52;
  const ahead = [low[0] + glassAt - 0.02, low[0] + glassAt + 0.02] as const;
  for (const each of [block(ahead, [low[1], high[1]], [middle - bar, middle + bar]), block(ahead, [cross - bar, cross + bar], [low[2], high[2]])]) facesToward({ low, high }, each, emit, () => 'darkwood');
}

const doorwaysOf = ({ doorways }: Hotel, name: string): readonly Doorway[] => doorways.filter(({ from, to, closes }) => (from === name && !(name === OUTSIDE && closes === 'glass')) || to === name);

export function meshOfCell(hotel: Hotel, name: string, fineness: Fineness = 'near'): Float32Array<ArrayBuffer> {
  const { emit, floats } = collector();
  const isOutside = name === OUTSIDE;
  const air: Block = isOutside ? OPEN_AIR : hotel.cellNamed(name);
  const things = isOutside ? hotel.front.furnished : hotel.furniture.get(name)!;
  const painted = ({ paint }: Stone | Solid, normal: Vec3): HotelPaint => (paint === undefined ? finishOf(hotel, name, normal) : paint in STONE_PAINTS ? STONE_PAINTS[paint as StonePaint] : (paint as HotelPaint));
  const stones: readonly (Stone | Solid)[] = isOutside ? hotel.front.built : hotel.stone.ofCell.get(name)!;
  things.raised.forEach((each) => raisedPart(each, fineness, emit));
  things.rocks.forEach((each) => rockPart(each, fineness, emit));
  for (const solid of [...stones, ...things.blocks]) {
    if (isCarpet(solid)) carpetFaces(solid, emit);
    else facesToward(air, solid, emit, (normal) => painted(solid, normal));
  }
  for (const doorway of doorwaysOf(hotel, name)) {
    const lining = liningOf(doorway);
    for (const stone of hotel.stone.ofDoorway.get(doorway)!) facesToward(doorway, stone, emit, () => (stone.paint ? STONE_PAINTS[stone.paint] : lining));
    archOver(hotel, doorway, name, emit);
    if (doorway.closes === 'glass') barsOf(doorway, emit);
  }
  things.turned.forEach((each) => turnedFaces(each, emit));
  things.rods.forEach((each) => rodPart(each, fineness, emit));
  things.sprouts.forEach((each) => sproutFaces(each, emit));
  return floats();
}

export interface DoorLeaf {
  readonly hinge: readonly [ahead: number, aside: number];
  readonly turns: number;
  readonly floats: Float32Array<ArrayBuffer>;
}

export function leavesOf({ cellNamed }: Hotel, doorway: Doorway): readonly DoorLeaf[] {
  if (doorway.closes !== 'door') return [];
  const { spotOf, facing, half, spring, floor, rise } = archFace(doorway);
  const { low, high, through } = doorway;
  const { inset, thick, turns } = HOTEL_DOORS;
  const isInto = doorway.from === OUTSIDE || cellNamed(doorway.to).kind === 'room';
  const near = isInto ? high[through] - inset - thick : low[through] + inset;
  const swings = (through === 0 ? 1 : -1) * (isInto ? 1 : -1);
  const topAt = (away: number): number => spring + rise * Math.sqrt(Math.max(0, 1 - (away / half) ** 2));
  const leaf = (from: number, to: number, hingeAt: number): DoorLeaf => {
    const { emit, floats } = collector();
    const { wide, rise, bevel, tip } = HOTEL_MESH.planks;
    const slices = Math.max(3, Math.round((to - from) / wide));
    const [inner, outer] = [near + rise, near + thick - rise];
    const faces = [{ at: inner, sign: -1 }, { at: outer, sign: 1 }] as const;
    const edgesAt = (nth: number): number => from + ((to - from) * nth) / slices;
    for (let slice = 0; slice < slices; slice++) {
      const [one, other] = [edgesAt(slice), edgesAt(slice + 1)];
      const own = chanceOf(doorway.low[0], doorway.low[2], from, slice);
      for (const { at, sign } of faces) layRaised({ outline: [spotOf([one, floor + 0.01], at), spotOf([one, topAt(one)], at), spotOf([other, topAt(other)], at), spotOf([other, floor + 0.01], at)], out: facing(0, 0, sign), rise: rise * (0.7 + 0.3 * own), bevel, level: rise }, { paint: 'plank', dice: grained(own, 'up') }, 'near', emit);
      emit([spotOf([one, topAt(one)], near), spotOf([one, topAt(one)], near + thick), spotOf([other, topAt(other)], near + thick), spotOf([other, topAt(other)], near)], [0, 1, 0], 'plank', grained(own, 'up'));
    }
    for (const side of [from, to]) emit([spotOf([side, floor], near), spotOf([side, topAt(side)], near), spotOf([side, topAt(side)], near + thick), spotOf([side, floor], near + thick)], facing(side === to ? 1 : -1, 0, 0), 'plank', grained(0.37, 'up'));
    const free = hingeAt === from ? to - 0.09 : from + 0.09;
    const inwards = Math.sign(free - hingeAt);
    const end = free - inwards * 0.05;
    for (const up of [0.35, 1.5]) for (const { at, sign } of faces) {
      const on = (along: number, over: number): HotelSpot => spotOf([along, floor + up + over], at + sign * rise);
      const strap: readonly HotelSpot[] = [on(hingeAt + inwards * 0.01, 0), on(hingeAt + inwards * 0.01, 0.07), on(end - inwards * tip, 0.055), on(end, 0.035), on(end - inwards * tip, 0.015)];
      layRaised({ outline: strap, out: facing(0, 0, sign), rise: 0.006, bevel: 0.002 }, { paint: 'iron', dice: grained(0.2 + up / 9, 'up') }, 'near', emit);
      for (const share of [0.12, 0.5, 0.88]) {
        const middle = hingeAt + (end - hingeAt) * share;
        const stud = Array.from({ length: 6 }, (_, nth) => on(middle + 0.013 * Math.cos((nth * Math.PI) / 3), 0.035 + 0.013 * Math.sin((nth * Math.PI) / 3)));
        layRaised({ outline: stud, out: facing(0, 0, sign), rise: 0.012, bevel: 0.006 }, { paint: 'iron', dice: grained(share, 'up') }, 'near', emit);
      }
    }
    for (const at of [near - 0.05, near + thick + 0.05]) turnedFaces({ at: spotOf([free, floor + 1.02], at), paint: 'brass', outline: [[0.005, -0.04], [0.035, -0.02], [0.04, 0], [0.035, 0.02], [0.005, 0.04]] }, emit);
    const hinge = spotOf([hingeAt, 0], near);
    return { hinge: [hinge[0], hinge[2]], turns: turns * swings * (hingeAt === to ? 1 : -1), floats: floats() };
  };
  return rise > 0.9 ? [leaf(-half, 0, -half), leaf(0, half, half)] : [leaf(-half, half, half)];
}

