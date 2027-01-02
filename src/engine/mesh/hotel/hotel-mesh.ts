/** @central The faces of a hotel, room by room. A face belongs to the room that looks at it and wears its finish, a face nobody can ever look at is not made, and the edge of an opening belongs to the rooms on both of its sides. Arches, their frames, the bars of the windows and all that is turned are laid over the blocks. Each corner carries its place, its facing, its paint and the dice of its piece. */
import { boulderFaces, casingFaces, chanceOf, drapedFaces, plateFaces, type Raised, raisedFaces, restingFace, sidesFor, type SweptCorner, sweptFaces } from '../../mappings/geometry/index.ts';
import { add, normalize, type Vec3 } from '../../math/vec3.ts';
import { type Block, block, type Doorway, middleOf, OUTSIDE, type Stone, type StonePaint } from '../../world/burrow/index.ts';
import { type Hotel, HOTEL_DOORS, type HotelFinish, type HotelPaint, type Furnished, type Furnishing, type HotelSpot, type HousedThing, type PlatePart, type RaisedPart, type RockPart, type Rod, type SheetPart, type Solid, type Sprout } from '../../world/hotel/index.ts';
import { carpetFaces } from './hotel-carpet.ts';
import { AXES, type Axis, collector, diceAt, type Emit, facesSeen, type Fineness, grained, grainOf, leafCode, HOTEL_STRAYS, turnedFaces } from './hotel-corners.ts';
import { aboveOn, dressFace, type Dressing, handrailFaces, postFaces, railFaces, stepFaces } from './hotel-joinery.ts';
import { type CellMesh, joinedCell, reachedIn } from './hotel-reach.ts';
import { solidFaces } from './hotel-solids.ts';

export type { Fineness } from './hotel-corners.ts';
export { CORNER_FLOATS, LEAF_CODE, WITHIN_SPAN } from './hotel-corners.ts';

export const HOTEL_MESH = { arch: 12, casing: [[0, 0], [0.026, 0.004], [0.026, 0.05], [0.034, 0.06], [0.036, 0.09], [0.026, 0.11], [0, 0.11]], sill: { wide: 0.16, tall: 0.06, proud: 0.12 }, bar: 0.018, glassAt: 0.26, leaf: { steps: { near: 5, plain: 3 }, folds: 0.3, widest: 0.42 }, rock: { near: 4, plain: 1 }, rodFrom: 0.009, planks: { wide: 0.14, rise: 0.007, bevel: 0.005, tip: 0.03 } } as const;

function finishOf({ cellNamed, wearOf }: Hotel, name: string, normal: Vec3): HotelFinish {
  if (name === OUTSIDE) return 'mortar';
  const { floor, wall, ceiling } = wearOf(cellNamed(name));
  if (normal[1] > 0) return floor;
  return normal[1] < 0 ? ceiling : wall;
}

function facesToward(air: Block, solid: Block, emit: Emit, paintOf: (normal: Vec3) => HotelPaint): void {
  const dice = grained(diceAt(solid.low), grainOf(solid));
  for (const { corners, normal } of facesSeen(air, solid)) emit(corners, normal, paintOf(normal), dice);
}

function sproutFaces({ foot, turn, rise, droops, long, wide, own }: Sprout, fineness: Fineness, emit: Emit): void {
  const { steps: { [fineness]: steps }, folds, widest } = HOTEL_MESH.leaf;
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

const spotsOf = (corners: readonly SweptCorner[]): readonly HotelSpot[] => corners.map(({ at }) => at);
const waysOf = (corners: readonly SweptCorner[]): readonly Vec3[] => corners.map(({ normal }) => normal);

interface Worn {
  readonly paint: HotelPaint;
  readonly dice: number;
}

const layRaised = (piece: Raised, { paint, dice }: Worn, fineness: Fineness, emit: Emit): void => (fineness === 'near' ? raisedFaces : restingFace)(piece, (corners) => emit(corners.map(({ at }) => at), corners.map(({ normal }) => normal), paint, dice, corners));

const raisedPart = (part: RaisedPart, fineness: Fineness, emit: Emit): void => layRaised(part, { paint: part.paint, dice: grained(part.own, part.grain) }, fineness, emit);

const rockPart = (rock: RockPart, fineness: Fineness, emit: Emit): void => boulderFaces(rock, HOTEL_MESH.rock[fineness], rock.away, (corners) => emit(corners.map(({ at }) => at), corners.map(({ normal }) => normal), rock.paint, grained(rock.own, 'aside')));

const SHEET_AFAR = 0.6;

const sheetPart = ({ paint, at, behind, steps }: SheetPart, fineness: Fineness, emit: Emit): void => {
  const fewer = (count: number): number => (fineness === 'near' ? count : Math.ceil(count * SHEET_AFAR));
  drapedFaces(at, behind, [fewer(steps[0]), fewer(steps[1])], (corners) => emit(spotsOf(corners), waysOf(corners), paint, grained(diceAt(at(0.5, 0.5)), 'up')));
};

const platePart = ({ paint, ...plate }: PlatePart, emit: Emit): void => plateFaces(plate, (corners) => emit(spotsOf(corners), waysOf(corners), paint, grained(diceAt(plate.outer[0]!), 'ahead')));

const rodPart = ({ paint, sides, isCut = false, staysAfar = false, ...limb }: Rod, fineness: Fineness, emit: Emit): void => {
  const girth = Math.max(...limb.girths);
  if (fineness === 'plain' && girth < HOTEL_MESH.rodFrom && !staysAfar) return;
  sweptFaces(limb, isCut ? sides : sidesFor(girth, HOTEL_STRAYS[fineness], sides), (corners) => emit(spotsOf(corners), isCut ? normalize(corners.map(({ normal }) => normal).reduce(add)) : waysOf(corners), paint, diceAt(limb.points[0]!)));
};

const EVERYWHERE = 60;
export const OPEN_AIR: Block = block([-EVERYWHERE, 0], [-EVERYWHERE, EVERYWHERE], [-EVERYWHERE, EVERYWHERE]);

const THIN_AS_A_CARPET = 0.03;
const isCarpet = ({ paint, low, high }: Stone | Solid): boolean => paint === 'rug' && high[1] - low[1] < THIN_AS_A_CARPET;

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

export function archOver(hotel: Hotel, doorway: Doorway, name: string, emit: Emit): void {
  const { spotOf, facing, half, spring, top, floor, rise } = archFace(doorway);
  const { low, high, through, from } = doorway;
  const isBefore = name === from;
  const [at, sign] = isBefore ? [low[through], -1] : [high[through], 1];
  const points = archPoints(half, rise, spring);
  const wall = aboveOn(finishOf(hotel, name, facing(0, 0, sign)));
  const isPane = doorway.closes === 'glass';
  const frame: HotelPaint = isPane ? 'marble' : 'wood';
  points.slice(1).forEach((point, nth) => {
    const before = points[nth]!;
    emit([spotOf(before, at), spotOf([before[0], top], at), spotOf([point[0], top], at), spotOf(point, at)], facing(0, 0, sign), wall, grained(0, 'up'));
    const [across, up] = [(before[0] + point[0]) / 2 / half, (before[1] + point[1] - 2 * spring) / 2 / rise];
    const size = Math.hypot(across, up);
    const nthDice = (nth * 0.31) % 1;
    emit([spotOf(before, low[through]), spotOf(before, high[through]), spotOf(point, high[through]), spotOf(point, low[through])], facing(-across / size, -up / size, 0), liningOf(doorway), grained(nthDice, 'aside'));
  });
  if (name === OUTSIDE) return;
  const around = (wider: number): readonly HotelSpot[] => [[half + wider, floor] as const, ...archPoints(half + wider, rise + wider, spring), [-half - wider, floor] as const].map((flat) => spotOf(flat, at));
  casingFaces(around, facing(0, 0, sign), HOTEL_MESH.casing, (corners, nth) => emit(corners.map((each) => each.at), corners.map(({ normal }) => normal), frame, grained(nth * 0.31, 'up'), corners));
  if (!isPane) return;
  const { wide, tall, proud } = HOTEL_MESH.sill;
  const corners = [spotOf([-half - wide, floor - tall], at), spotOf([half + wide, floor], at + sign * proud)] as const;
  const sill: Block = { low: AXES.map((axis) => Math.min(corners[0][axis], corners[1][axis])) as unknown as HotelSpot, high: AXES.map((axis) => Math.max(corners[0][axis], corners[1][axis])) as unknown as HotelSpot };
  facesToward(hotel.cellNamed(name), sill, emit, () => frame);
}

export function barsIn({ low, high, closes }: Doorway): readonly Stone[] {
  if (closes !== 'glass') return [];
  const { bar, glassAt } = HOTEL_MESH;
  const middle = (low[2] + high[2]) / 2;
  const cross = low[1] + (high[1] - low[1]) * 0.52;
  const ahead = [low[0] + glassAt - 0.02, low[0] + glassAt + 0.02] as const;
  return [block(ahead, [low[1], high[1]], [middle - bar, middle + bar]), block(ahead, [cross - bar, cross + bar], [low[2], high[2]])];
}

const STONES: Readonly<Record<StonePaint, (air: Block, stone: Stone | Solid, emit: Emit) => void>> = {
  treads: stepFaces,
  rail: (_, rail, emit) => railFaces(rail, emit),
  post: (_, post, emit) => postFaces(post, emit),
};
const isStonePaint = (paint: Stone['paint'] | HotelFinish): paint is StonePaint => paint !== undefined && paint in STONES;

export const doorwaysOf = ({ doorways }: Hotel, name: string): readonly Doorway[] => doorways.filter(({ from, to, closes }) => (from === name && !(name === OUTSIDE && closes === 'glass')) || to === name);

export const airOf = ({ cellNamed }: Hotel, name: string): Block => (name === OUTSIDE ? OPEN_AIR : cellNamed(name));

export const dressingOf = (hotel: Hotel, name: string, fineness: Fineness, isPainted = false): Dressing => {
  const air = airOf(hotel, name);
  const isCell = name !== OUTSIDE;
  return { floor: air.low[1], ceiling: air.high[1], isCell, hasCoffers: isCell && finishOf(hotel, name, [0, -1, 0]) === 'coffers', middle: [middleOf(air, 0), middleOf(air, 1), middleOf(air, 2)], fineness, isPainted, room: air, finishOn: (normal) => finishOf(hotel, name, normal), openings: doorwaysOf(hotel, name) };
};

export function blockFaces(air: Block, solid: Solid, dressing: Dressing, emit: Emit): void {
  if (isCarpet(solid)) carpetFaces(solid, emit);
  else solidFaces(air, solid, dressing, emit);
}

function thingFaces({ blocks = [], turned = [], raised = [], rocks = [], rods = [], plates = [], sheets = [], sprouts = [] }: Furnishing, air: Block, dressing: Dressing, emit: Emit): void {
  const { fineness } = dressing;
  raised.forEach((each) => raisedPart(each, fineness, emit));
  rocks.forEach((each) => rockPart(each, fineness, emit));
  blocks.forEach((solid) => blockFaces(air, solid, dressing, emit));
  turned.forEach((each) => turnedFaces(each, fineness, emit));
  rods.forEach((each) => rodPart(each, fineness, emit));
  plates.forEach((each) => platePart(each, emit));
  sheets.forEach((each) => sheetPart(each, fineness, emit));
  sprouts.forEach((each) => sproutFaces(each, fineness, emit));
}

export function stoneFaces(hotel: Hotel, name: string, dressing: Dressing, stone: Stone | Solid, emit: Emit): void {
  const air = airOf(hotel, name);
  if (isStonePaint(stone.paint)) STONES[stone.paint](air, stone, emit);
  else if (stone.paint !== undefined) solidFaces(air, stone as Solid, dressing, emit);
  else for (const face of facesSeen(air, stone)) dressFace(face, finishOf(hotel, name, face.normal), dressing, grainOf(stone), emit);
}

function shellFaces(hotel: Hotel, name: string, dressing: Dressing, emit: Emit): void {
  const stones: readonly (Stone | Solid)[] = name === OUTSIDE ? hotel.front.built : hotel.stone.ofCell.get(name)!;
  for (const stone of stones) stoneFaces(hotel, name, dressing, stone, emit);
  hotel.stone.handrails.get(name)?.forEach((each) => handrailFaces(each, emit));
  for (const doorway of doorwaysOf(hotel, name)) {
    const lining = liningOf(doorway);
    for (const stone of hotel.stone.ofDoorway.get(doorway)!) {
      if (stone.paint) STONES[stone.paint](doorway, stone, emit);
      else facesToward(doorway, stone, emit, () => lining);
    }
    archOver(hotel, doorway, name, emit);
    for (const bar of barsIn(doorway)) facesToward(doorway, bar, emit, () => 'darkwood');
  }
}

const laidWith = (lay: (emit: Emit) => void): Float32Array<ArrayBuffer> => {
  const { emit, floats } = collector();
  lay(emit);
  return floats();
};

export const thingsIn = ({ front, furniture }: Hotel, name: string): Furnished => (name === OUTSIDE ? front.furnished : furniture.get(name)!);

export const meshOfCell = (hotel: Hotel, name: string, fineness: Fineness = 'near'): Float32Array<ArrayBuffer> => laidWith((emit) => {
  const dressing = dressingOf(hotel, name, fineness);
  shellFaces(hotel, name, dressing, emit);
  thingFaces(thingsIn(hotel, name), airOf(hotel, name), dressing, emit);
});

export function cellOf(hotel: Hotel, name: string): CellMesh {
  const air = airOf(hotel, name);
  const laidAs = (things: Furnishing, fineness: Fineness, isPainted = false): Float32Array<ArrayBuffer> => laidWith((emit) => thingFaces(things, air, dressingOf(hotel, name, fineness, isPainted), emit));
  const shell = laidWith((emit) => shellFaces(hotel, name, dressingOf(hotel, name, 'near'), emit));
  return joinedCell(air, shell, reachedIn(thingsIn(hotel, name)).map(({ things, until, isHeld }) => ({ until, near: () => laidAs(things, 'near'), plain: laidAs(things, 'plain'), ...(isHeld && { painted: laidAs(things, 'plain', true) }) })));
}

export const meshOfThing = (hotel: Hotel, { cell, piece }: HousedThing, fineness: Fineness): Float32Array<ArrayBuffer> => laidWith((emit) => thingFaces(piece, airOf(hotel, cell), dressingOf(hotel, cell, fineness), emit));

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
    for (const at of [near - 0.05, near + thick + 0.05]) turnedFaces({ at: spotOf([free, floor + 1.02], at), paint: 'brass', outline: [[0.005, -0.04], [0.035, -0.02], [0.04, 0], [0.035, 0.02], [0.005, 0.04]] }, 'near', emit);
    const hinge = spotOf([hingeAt, 0], near);
    return { hinge: [hinge[0], hinge[2]], turns: turns * swings * (hingeAt === to ? 1 : -1), floats: floats() };
  };
  return rise > 0.9 ? [leaf(-half, 0, -half), leaf(0, half, half)] : [leaf(-half, half, half)];
}

