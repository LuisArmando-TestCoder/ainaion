/** @central The faces of a hotel, room by room. A face belongs to the room that looks at it and wears its finish, a face nobody can ever look at is not made, and the edge of an opening belongs to the rooms on both of its sides. Arches, their frames, the bars of the windows and all that is turned are laid over the blocks. Each corner carries its place, its facing, its paint and the dice of its piece. */
import { normalize, type Vec3 } from '../../math/vec3.ts';
import { type Block, block, type Doorway, OUTSIDE, type Stone, type StonePaint } from '../../world/burrow/index.ts';
import { type Hotel, HOTEL_DOORS, HOTEL_PAINTS, type HotelPaint, type HotelSpot, type Solid, type Sprout, type Turned } from '../../world/hotel/index.ts';

export const HOTEL_MESH = { floats: 8, turnedSides: 16, arch: 12, trim: { wide: 0.11, proud: 0.035 }, bar: 0.018, glassAt: 0.26, leaf: { steps: 5, folds: 0.3, widest: 0.42 } } as const;

type Axis = 0 | 1 | 2;
type Emit = (corners: readonly HotelSpot[], normals: Vec3 | readonly Vec3[], paint: HotelPaint, dice?: number | readonly number[]) => void;

const AXES: readonly Axis[] = [0, 1, 2];
const EVERYWHERE = 60;
const NEAR = 0.004;
const OPEN_AIR: Block = block([-EVERYWHERE, 0], [-EVERYWHERE, EVERYWHERE], [-EVERYWHERE, EVERYWHERE]);
const isTriple = (normals: Vec3 | readonly Vec3[]): normals is Vec3 => typeof normals[0] === 'number';
const diceAt = ([x, y, z]: HotelSpot): number => {
  const mixed = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return mixed - Math.floor(mixed);
};

function collector(): { readonly emit: Emit; readonly floats: () => Float32Array<ArrayBuffer> } {
  const floats: number[] = [];
  return {
    emit: (corners, normals, paint, dice = 0) => {
      for (let nth = 1; nth < corners.length - 1; nth++) for (const which of [0, nth, nth + 1]) floats.push(...corners[which]!, ...(isTriple(normals) ? normals : normals[which]!), HOTEL_PAINTS.indexOf(paint), typeof dice === 'number' ? dice : dice[which]!);
    },
    floats: () => Float32Array.from(floats),
  };
}

const unit = (axis: Axis, sign: number): Vec3 => [axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0];

const STONE_PAINTS = { treads: 'treads', rail: 'wood', post: 'brass' } as const satisfies Record<StonePaint, HotelPaint>;

function finishOf({ cellNamed, wearOf }: Hotel, name: string, normal: Vec3): HotelPaint {
  if (name === OUTSIDE) return 'ashlar';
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

function turnedFaces({ at, paint, outline }: Turned, emit: Emit): void {
  const { turnedSides } = HOTEL_MESH;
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
      emit([corner(from, before, under), corner(turn, before, under), corner(turn, radius, up), corner(from, radius, up)], [facing(from), facing(turn), facing(turn), facing(from)], paint, [diceOn(side, before), diceOn(side + 1, before), diceOn(side + 1, radius), diceOn(side, radius)]);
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

function archOver(hotel: Hotel, doorway: Doorway, name: string, emit: Emit): void {
  const { spotOf, facing, half, spring, top, floor, rise } = archFace(doorway);
  const { low, high, through, from } = doorway;
  const isBefore = name === from;
  const [at, sign] = isBefore ? [low[through], -1] : [high[through], 1];
  const { trim } = HOTEL_MESH;
  const points = archPoints(half, rise, spring);
  const wall = finishOf(hotel, name, facing(0, 0, sign));
  const isPane = doorway.closes === 'glass';
  const frame: HotelPaint = name === OUTSIDE || isPane ? 'marble' : 'wood';
  const outer = archPoints(half + trim.wide, rise + trim.wide, spring);
  points.slice(1).forEach((point, nth) => {
    const before = points[nth]!;
    emit([spotOf(before, at), spotOf([before[0], top], at), spotOf([point[0], top], at), spotOf(point, at)], facing(0, 0, sign), wall, 0);
    const [across, up] = [(before[0] + point[0]) / 2 / half, (before[1] + point[1] - 2 * spring) / 2 / rise];
    const size = Math.hypot(across, up);
    emit([spotOf(before, low[through]), spotOf(before, high[through]), spotOf(point, high[through]), spotOf(point, low[through])], facing(-across / size, -up / size, 0), isPane ? 'carved' : 'wood', 0);
    const proud = at + sign * trim.proud;
    const [one, other] = [outer[nth]!, outer[nth + 1]!];
    emit([spotOf(before, proud), spotOf(one, proud), spotOf(other, proud), spotOf(point, proud)], facing(0, 0, sign), frame, nth * 0.31);
    emit([spotOf(one, at), spotOf(one, proud), spotOf(other, proud), spotOf(other, at)], facing(across / size, up / size, 0), frame, nth * 0.31);
    emit([spotOf(before, at), spotOf(before, proud), spotOf(point, proud), spotOf(point, at)], facing(-across / size, -up / size, 0), frame, nth * 0.31);
  });
  const slab = (aside: readonly [number, number], up: readonly [number, number], proud: number): void => {
    const corners = [spotOf([aside[0], up[0]], at), spotOf([aside[1], up[1]], at + sign * proud)] as const;
    const whole: Solid = { low: AXES.map((axis) => Math.min(corners[0][axis], corners[1][axis])) as unknown as HotelSpot, high: AXES.map((axis) => Math.max(corners[0][axis], corners[1][axis])) as unknown as HotelSpot, paint: frame };
    facesToward(name === OUTSIDE ? OPEN_AIR : hotel.cellNamed(name), whole, emit, () => frame);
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

export function meshOfCell(hotel: Hotel, name: string): Float32Array<ArrayBuffer> {
  const { emit, floats } = collector();
  const isOutside = name === OUTSIDE;
  const air: Block = isOutside ? OPEN_AIR : hotel.cellNamed(name);
  const things = isOutside ? hotel.front.furnished : hotel.furniture.get(name)!;
  const painted = ({ paint }: Stone | Solid, normal: Vec3): HotelPaint => (paint === undefined ? finishOf(hotel, name, normal) : paint in STONE_PAINTS ? STONE_PAINTS[paint as StonePaint] : (paint as HotelPaint));
  const stones: readonly (Stone | Solid)[] = isOutside ? hotel.front.built : hotel.stone.ofCell.get(name)!;
  for (const solid of [...stones, ...things.blocks]) facesToward(air, solid, emit, (normal) => painted(solid, normal));
  for (const doorway of doorwaysOf(hotel, name)) {
    const lining: HotelPaint = doorway.closes === 'glass' ? 'carved' : 'wood';
    for (const stone of hotel.stone.ofDoorway.get(doorway)!) facesToward(doorway, stone, emit, () => (stone.paint ? STONE_PAINTS[stone.paint] : lining));
    archOver(hotel, doorway, name, emit);
    if (doorway.closes === 'glass') barsOf(doorway, emit);
  }
  things.turned.forEach((each) => turnedFaces(each, emit));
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
    const slices = 8;
    for (let slice = 0; slice < slices; slice++) {
      const [one, other] = [from + ((to - from) * slice) / slices, from + ((to - from) * (slice + 1)) / slices];
      for (const [at, sign] of [[near, -1], [near + thick, 1]] as const) emit([spotOf([one, floor + 0.01], at), spotOf([one, topAt(one)], at), spotOf([other, topAt(other)], at), spotOf([other, floor + 0.01], at)], facing(0, 0, sign), 'wood', 0.37);
      emit([spotOf([one, topAt(one)], near), spotOf([one, topAt(one)], near + thick), spotOf([other, topAt(other)], near + thick), spotOf([other, topAt(other)], near)], [0, 1, 0], 'wood', 0.37);
    }
    for (const side of [from, to]) emit([spotOf([side, floor], near), spotOf([side, topAt(side)], near), spotOf([side, topAt(side)], near + thick), spotOf([side, floor], near + thick)], facing(side === to ? 1 : -1, 0, 0), 'wood', 0.37);
    const free = hingeAt === from ? to - 0.09 : from + 0.09;
    for (const up of [0.35, 1.5]) for (const at of [near - 0.008, near + thick + 0.008]) emit([spotOf([from + 0.02, floor + up], at), spotOf([to - 0.02, floor + up], at), spotOf([to - 0.02, floor + up + 0.07], at), spotOf([from + 0.02, floor + up + 0.07], at)], facing(0, 0, at < near ? -1 : 1), 'brass', 0.2);
    for (const at of [near - 0.05, near + thick + 0.05]) turnedFaces({ at: spotOf([free, floor + 1.02], at), paint: 'brass', outline: [[0.005, -0.04], [0.035, -0.02], [0.04, 0], [0.035, 0.02], [0.005, 0.04]] }, emit);
    const hinge = spotOf([hingeAt, 0], near);
    return { hinge: [hinge[0], hinge[2]], turns: turns * swings * (hingeAt === to ? 1 : -1), floats: floats() };
  };
  return rise > 0.9 ? [leaf(-half, 0, -half), leaf(0, half, half)] : [leaf(-half, half, half)];
}

