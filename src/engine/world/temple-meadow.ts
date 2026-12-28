/** @central Where the prairie grows in the temple: on every floor one walks on, in the open courts and inside the great hall, where boards and bricks lay before. The ground is told as a list of flat shapes, boxes and rounds. A `bed` carries grass and flowers at its own height, and a `bare` shape is whatever stands or lies there: a column, a wall, a flight of steps, the raked gravel round the tree. Where shapes lie over one another the highest one counts, so a bed ends by itself at the foot of the next platform, at a pillar and at a step. Grass stays low for `shortFor` metres round the things people sit on. The hall is a flat room, while the courts follow the curve of the planet, so its shapes are given in hall space, and its gallery is a second storey over the same ground. The shaders that sow the blades and the flowers read the very same list, and `bedUnder` is their twin, which the feet and the tests ask. */
import { madeOnce } from '../math/made-once.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { HALL_FLOOR_THINGS } from './hall-floor-things.ts';
import { summitRadius } from './mount.ts';
import { SHRINE } from './shrine.ts';
import { danceColumns, type Flight, flightsOf, levelsOf, onTemple, seatsOf, smallShrinesOf, type SmallShrine, TEMPLE, type Temple, walkColumns } from './temple.ts';
import { TORII } from './torii.ts';

export const FLOORS = ['courts', 'hall', 'gallery'] as const;

export interface FloorShape {
  readonly floor: (typeof FLOORS)[number];
  readonly isBed: boolean;
  readonly isRound: boolean;
  readonly middle: readonly [ahead: number, aside: number];
  readonly half: readonly [ahead: number, aside: number];
  readonly turn: number;
  readonly top: number;
  readonly shortFor: number;
}

export interface Bed {
  readonly radius: number;
  readonly lush: number;
}

export const TEMPLE_MEADOW = { shortest: 0.3, over: 0.02, storeys: 2, mostShapes: 512, reach: 135 } as const;

const { over } = TEMPLE_MEADOW;
const FLAT = { isRound: false, turn: 0, shortFor: 0 } as const;

type Floor = FloorShape['floor'];
type Span = readonly [from: number, to: number];
type Point = readonly [ahead: number, aside: number];

const across = (floor: Floor, isBed: boolean, x: Span, z: Span, top: number, shortFor = 0): FloorShape => ({ ...FLAT, floor, isBed, middle: [(x[0] + x[1]) / 2, (z[0] + z[1]) / 2], half: [Math.abs(x[1] - x[0]) / 2, Math.abs(z[1] - z[0]) / 2], top, shortFor });
const bed = (floor: Floor, x: Span, z: Span, top: number): FloorShape => across(floor, true, x, z, top);
const boxOn = (floor: Floor, [x, z]: Point, [deep, wide]: Point, low: number, shortFor = 0): FloorShape => across(floor, false, [x - deep, x + deep], [z - wide, z + wide], low + over, shortFor);
const roundOn = (floor: Floor, middle: Point, reach: number, low: number, shortFor = 0): FloorShape => ({ ...FLAT, floor, isBed: false, isRound: true, middle, half: [reach, reach], top: low + over, shortFor });

function flightShape({ axis, edge, sign, count, deep, middle, half, high }: Flight): FloorShape {
  const run: Span = [edge, edge + sign * count * deep];
  const wide: Span = [middle - half, middle + half];
  return axis === 'x' ? across('courts', false, run, wide, high - over) : across('courts', false, wide, run, high - over);
}

function shrineShapes({ at: [x, z], low, faces: [fx, fz] }: SmallShrine): readonly FloorShape[] {
  const { half, deep, gate, gateScale } = TEMPLE.shrines;
  const [out, wide] = [deep + 0.7, half + 0.45];
  const pillar = (side: number): Point => [x + fx * gate - fz * side * TORII.footApart * gateScale, z + fz * gate + fx * side * TORII.footApart * gateScale];
  return [boxOn('courts', [x + fx * 0.2, z + fz * 0.2], [Math.abs(fx) * out + Math.abs(fz) * wide, Math.abs(fz) * out + Math.abs(fx) * wide], low), ...[1, -1].map((side) => roundOn('courts', pillar(side), TORII.pillarRadius * 1.6 * gateScale, low))];
}

function courtShapes(temple: Pick<Temple, 'landings'>): readonly FloorShape[] {
  const { laid, court, stair, rim, walk, dance, lamps, lamp, guardians, giant, tower, pagoda, shelters, bench, gravel } = TEMPLE;
  const levels = levelsOf(temple);
  const floorAt = ([x, z]: Point): number => Math.max(laid, ...levels.filter((level) => x > level.x[0] && x < level.x[1] && z > level.z[0] && z < level.z[1]).map(({ top }) => top));
  const stage = floorAt(dance.at) + dance.floor;
  const steps = dance.half + 1.1;
  return [
    bed('courts', [court.to, rim.at - 0.6], [-stair.half - 1.5, stair.half + 1.5], laid),
    bed('courts', [court.to, 38], [-13, 13], laid - 0.01),
    ...levels.map(({ x, z, top }) => bed('courts', x, z, top)),
    ...[1, -1].map((sign) => bed('courts', [walk.from - 0.8, walk.to + 0.8], [sign * (walk.inner - 0.8), sign * (walk.outer + 0.8)], court.top + walk.floor)),
    boxOn('courts', dance.at, [steps, steps], stage - 2 * over),
    bed('courts', [dance.at[0] - steps + 0.9, dance.at[0] + steps - 0.9], [dance.at[1] - steps + 0.9, dance.at[1] + steps - 0.9], stage),
    ...danceColumns.map((at) => roundOn('courts', at, dance.column, stage)),
    ...flightsOf.map(flightShape),
    roundOn('courts', [0, 0], gravel + 0.4, court.top + 0.06),
    ...lamps.map((at) => roundOn('courts', at, lamp.reach, floorAt(at))),
    ...guardians.at.map((at) => roundOn('courts', at, guardians.reach, laid)),
    { ...boxOn('courts', giant.at, giant.base.half, laid), turn: giant.turn },
    ...walkColumns.map((at) => roundOn('courts', at, walk.reach * 1.7, court.top + walk.floor)),
    ...tower.at.map((at) => boxOn('courts', at, [tower.half, tower.half], laid)),
    boxOn('courts', pagoda.at, [pagoda.base, pagoda.base], floorAt(pagoda.at)),
    ...shelters.at.flatMap(([x, z]) => [1, -1].flatMap((front) => [1, -1].map((side) => roundOn('courts', [x + front * shelters.half, z + side * shelters.half], shelters.column * 1.7, floorAt([x, z]))))),
    ...seatsOf(temple).map(({ at, low, isAlong }) => boxOn('courts', at, isAlong ? [bench.half, bench.deep] : [bench.deep, bench.half], low, 0.5)),
    ...smallShrinesOf(temple).flatMap(shrineShapes),
  ];
}

function wallShapes(floor: Floor, low: number): readonly FloorShape[] {
  const { hall, door } = SHRINE;
  const thick = hall.wall / 2;
  const [front, side] = [hall.front + thick, hall.side + thick];
  const { posts } = HALL_FLOOR_THINGS;
  return [
    boxOn(floor, [-front, 0], [thick, side + thick], low),
    ...[1, -1].flatMap((sign) => [
      boxOn(floor, [0, sign * side], [front + thick, thick], low),
      across(floor, false, [hall.front, hall.front + hall.wall], [sign * door.side, sign * (hall.side + hall.wall)], low + over),
      ...posts.side.map((at) => roundOn(floor, [at, sign * hall.side], posts.reach, low)),
      ...posts.across.map((at) => roundOn(floor, [sign * hall.front, at], posts.reach, low)),
    ]),
  ];
}

function hallShapes(): readonly FloorShape[] {
  const { hall, plinth, step, column, altar, censer, drum, bell, attendants, porch, cushions, cushion, benches, bench, flight, gallery } = SHRINE;
  const { props, sit } = HALL_FLOOR_THINGS;
  return [
    bed('hall', [-plinth.back, plinth.front], [-plinth.side, plinth.side], -0.01),
    bed('hall', [-hall.front, hall.front + hall.wall + 0.3], [-hall.side, hall.side], 0),
    ...wallShapes('hall', 0),
    ...[1, -1].flatMap((front) => [1, -1].map((side) => roundOn('hall', [front * column.front, side * column.side], 0.62, 0))),
    across('hall', false, [plinth.front, plinth.front + step.count * step.deep], [-step.side, step.side], over),
    across('hall', false, [-hall.front, altar.front + altar.deep + 0.12], [altar.side - altar.wide - 0.12, altar.side + altar.wide + 0.12], over),
    ...[censer, drum, bell].map(({ front, side, reach }) => roundOn('hall', [front, side], reach, 0, sit)),
    ...attendants.map((at) => roundOn('hall', at, 0.62, 0)),
    ...porch.sides.map((side) => roundOn('hall', [porch.front, side], 0.36, 0)),
    ...[1, -1].flatMap((sign) => [across('hall', false, [flight.from, flight.landing + flight.rail], [sign * (flight.inner - flight.rail), sign * flight.outer], over), ...props.front.map((front) => roundOn('hall', [front, sign * gallery.side], 0.27, 0))]),
    ...props.side.map((side) => roundOn('hall', [gallery.front, side], 0.27, 0)),
    ...cushions.hall.map((at) => roundOn('hall', at, cushion.reach, 0, sit)),
    ...benches.map((at) => boxOn('hall', at, [bench.half, bench.deep], 0, sit)),
  ];
}

function galleryShapes(): readonly FloorShape[] {
  const { hall, gallery: { level, front, side }, flight, balcony, cushions, cushion, porch } = SHRINE;
  const { sit, edge } = HALL_FLOOR_THINGS;
  return [
    bed('gallery', [front + edge, hall.front + hall.wall], [-hall.side, hall.side], level),
    ...[1, -1].flatMap((sign) => [bed('gallery', [-hall.front, front + edge], [sign * (side + edge), sign * hall.side], level), bed('gallery', [flight.to + edge, flight.landing], [sign * flight.inner, sign * (side + edge)], level)]),
    bed('gallery', [hall.front + hall.wall, balcony.front], [-balcony.side, balcony.side], level),
    ...wallShapes('gallery', level),
    ...cushions.gallery.map((at) => roundOn('gallery', at, cushion.reach, level, sit)),
    ...[1, -1].map((sign) => roundOn('gallery', [porch.front, sign * porch.sides[4]], 0.24, level)),
  ];
}

const shapesWith = madeOnce((landings: Temple['landings']): readonly FloorShape[] => [...courtShapes({ landings }), ...hallShapes(), ...galleryShapes()]);
export const floorShapesOf = ({ landings }: Pick<Temple, 'landings'>): readonly FloorShape[] => shapesWith(landings);

export const isGallery = ({ floor }: FloorShape): boolean => floor === 'gallery';

function metresWithin({ middle, half, turn, isRound }: FloorShape, [x, z]: Point): number {
  const [dx, dz] = [x - middle[0], z - middle[1]];
  if (isRound) return half[0] - Math.hypot(dx, dz);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return Math.min(half[0] - Math.abs(dx * cos + dz * sin), half[1] - Math.abs(dz * cos - dx * sin));
}

export function bedUnder(temple: Temple, direction: Vec3, storey = 0, keeps = 0): Bed | undefined {
  if (dot(direction, temple.up) < Math.cos(TEMPLE_MEADOW.reach / summitRadius)) return undefined;
  const { shrine } = temple;
  const upright = dot(direction, shrine.up);
  const base = length(shrine.floor);
  const inCourts = onTemple(temple, direction);
  const flat = scale(direction, base / upright);
  const inHall: Point = [dot(flat, shrine.front), dot(flat, shrine.side)];
  let highest = -Infinity;
  let isBed = false;
  let lush = 1;
  for (const shape of floorShapesOf(temple)) {
    if (isGallery(shape) !== (storey === 1)) continue;
    const isCourt = shape.floor === 'courts';
    const within = metresWithin(shape, isCourt ? inCourts : inHall) + (shape.isBed ? 0 : keeps);
    if (shape.shortFor > 0) lush = Math.min(lush, TEMPLE_MEADOW.shortest + (1 - TEMPLE_MEADOW.shortest) * smoothstep(0, shape.shortFor, -within));
    const radius = isCourt ? summitRadius + shape.top : (base + shape.top) / upright;
    if (within <= 0 || radius <= highest) continue;
    highest = radius;
    isBed = shape.isBed;
  }
  return isBed ? { radius: highest, lush } : undefined;
}

export function isOnMeadow(temple: Temple, position: Vec3): boolean {
  const [direction, radius] = [normalize(position), length(position)];
  return Array.from({ length: TEMPLE_MEADOW.storeys }).some((_, storey) => Math.abs((bedUnder(temple, direction, storey)?.radius ?? -Infinity) - radius) < 0.3);
}
