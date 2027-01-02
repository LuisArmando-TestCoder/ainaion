/** @central The lantern rooms of the caves. A room is a description and nothing else: which rest between two great caves it furnishes, its colours, its rug and laser figures, and a list of pieces, each at an angle and a distance from the heart of the ring of seats, with what it holds. `furnishRoom` lays a description on a place: every piece stands on the rock that is there, slides toward the heart until it clears the walls, and is left out with all it holds if it never does, so one description fits any rest. What it gives back is plain data that goes from one thread to another: where each thing stands, the rug as it lies on the rock, and what shines, burns and throws its beams. `bodyOfRooms` is the same things as hands and feet meet them. */
import { bounded, isWithin, type LayeredBody, metTowards, placed, type Standing, together } from '../../mappings/collision/index.ts';
import { add, cross, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { linearOf } from '../colour.ts';
import type { MossTorch } from './cave-life.ts';
import type { CavePlace, Spot } from './cave-plan.ts';
import { BEAM_LEAVES_AT, bodyOf, BURNING_TIPS, CAGE, LANTERN_THINGS, type LanternThing, LAVA_GLASS, OIL_FLAME, SCREEN_SIZE, THING_FORMS } from './lantern-things.ts';

type Furnishing = Exclude<LanternThing, 'rug'>;

export interface HeldPiece {
  readonly thing: Furnishing;
  readonly ahead: number;
  readonly aside: number;
  readonly lift?: number;
  readonly turns?: number;
  readonly tint?: string;
  readonly laser?: number;
}

export interface RoomPiece {
  readonly thing: Furnishing;
  readonly angle: number;
  readonly out: number;
  readonly turns?: number;
  readonly onRug?: boolean;
  readonly tint?: string;
  readonly holds?: readonly HeldPiece[];
}

export interface LaserFigure {
  readonly tint: string;
  readonly points: number;
  readonly size: number;
  readonly inner: number;
  readonly turnsIn: number;
}

export interface RoomDescription {
  readonly nook: number;
  readonly restShare: number;
  readonly rug: { readonly radius: number; readonly points: number; readonly rings: readonly string[] };
  readonly lasers: readonly LaserFigure[];
  readonly pieces: readonly RoomPiece[];
}

export const LANTERN_ROOM = {
  reach: 11, seenFrom: 42,
  slides: { by: 0.1, most: 0.8 }, clears: 0.12,
  tableBlocks: 0.14, lampBlocks: 0.06, screenBlocks: 0.2, blocksFrom: 0.3,
  rug: { rings: 20, sectors: 64, thick: 0.014, hem: 0.1, drapes: 0.07 },
  power: { lava: 1.6, oil: 2.5, cage: 1.4 },
  flame: { lava: 0.06, oil: 0.014, cage: 0.012 },
  halo: { lava: 1.6, oil: 2.2, cage: 1.4 },
  burns: { ashtray: 1, 'incense holder': 0.7 },
} as const;

const OIL_TINT = '#ffb04a';
const CASSETTE_TINTS = ['#e2721b', '#1c7f78', '#c4266a', '#e8b93a', '#5a3aa0', '#d9d0bd'] as const;
const cassettes = (at: readonly (readonly [ahead: number, aside: number, turns: number, lift?: number])[], from = 0): readonly HeldPiece[] => at.map(([ahead, aside, turns, lift = 0], nth) => ({ thing: 'cassette', ahead, aside, turns, lift, tint: CASSETTE_TINTS[(from + nth) % CASSETTE_TINTS.length]! }));
const loose = (at: readonly (readonly [angle: number, out: number, turns: number])[], from = 0): readonly RoomPiece[] => at.map(([angle, out, turns], nth) => ({ thing: 'cassette', angle, out, turns, onRug: true, tint: CASSETTE_TINTS[(from + nth) % CASSETTE_TINTS.length]! }));

export const LANTERN_ROOMS: readonly RoomDescription[] = [{
  nook: 1,
  restShare: 0.42,
  rug: { radius: 1.95, points: 14, rings: ['#3d1560', '#eadab6', '#b6225f', '#0f6f6b', '#e8a92a', '#d9661a', '#7a1f4d'] },
  lasers: [
    { tint: '#1dff52', points: 7, size: 0.95, inner: 0.35, turnsIn: 47 },
    { tint: '#ff1d55', points: 5, size: 1.5, inner: 0.4, turnsIn: -71 },
  ],
  pieces: [
    { thing: 'low table', angle: -102, out: 2.78, holds: [{ thing: 'lava lamp', ahead: -0.1, aside: -0.07, tint: '#ff2d86' }, { thing: 'ashtray', ahead: 0.11, aside: 0.08, turns: 30 }] },
    { thing: 'low table', angle: 102, out: 2.78, holds: [{ thing: 'lava lamp', ahead: -0.1, aside: 0.07, tint: '#ff5a14' }, { thing: 'incense holder', ahead: 0.11, aside: -0.08, turns: 200 }] },
    { thing: 'low table', angle: -156, out: 2.78, holds: [{ thing: 'oil lamp', ahead: -0.08, aside: -0.06 }, ...cassettes([[0.1, 0.06, 20], [0.1, 0.063, 34, 0.0118], [0.02, 0.15, -50]])] },
    { thing: 'low table', angle: 156, out: 2.78, holds: [{ thing: 'lava lamp', ahead: -0.08, aside: 0.06, tint: '#22e07a' }, ...cassettes([[0.12, -0.05, -15], [0.02, -0.15, 70]], 3)] },
    { thing: 'lattice screen', angle: -90, out: 4 },
    { thing: 'lattice screen', angle: -115, out: 4, holds: [{ thing: 'laser projector', ahead: 0.01, aside: 0, laser: 0 }] },
    { thing: 'lattice screen', angle: 90, out: 4 },
    { thing: 'lattice screen', angle: 115, out: 4, holds: [{ thing: 'laser projector', ahead: 0.01, aside: 0, laser: 1 }] },
    { thing: 'low table', angle: -103, out: 4.75, holds: [{ thing: 'oil lamp', ahead: 0, aside: 0 }] },
    { thing: 'low table', angle: 103, out: 4.75, holds: [{ thing: 'oil lamp', ahead: 0, aside: 0 }] },
    { thing: 'lattice lantern', angle: -25, out: 1.5, turns: 20, onRug: true, tint: '#ffbe5c' },
    ...loose([[38, 1.55, 20], [47, 1.28, -35], [29, 1.22, 70], [41, 1.36, 110]], 1),
  ],
}];

export interface LaidThing extends Omit<Standing, 'size'> {
  readonly kind: number;
  readonly tint: Spot;
  readonly own: number;
}

export interface LaidLamp {
  readonly at: Spot;
  readonly tint: Spot;
  readonly power: number;
  readonly flame: number;
  readonly halo: number;
  readonly dish: readonly [drop: number, radius: number];
  readonly aims?: readonly [x: number, z: number];
  readonly cage?: readonly [cos: number, sin: number];
}

export interface LaidScreen {
  readonly middle: Spot;
  readonly out: readonly [x: number, z: number];
}

export interface LaidLaser extends Omit<LaserFigure, 'tint'> {
  readonly from: Spot;
  readonly tint: Spot;
}

export interface LaidRug {
  readonly radius: number;
  readonly points: number;
  readonly rings: readonly Spot[];
  readonly heights: Float32Array<ArrayBuffer>;
}

export interface LaidRoom {
  readonly heart: Spot;
  readonly depth: number;
  readonly rug: LaidRug;
  readonly things: readonly LaidThing[];
  readonly lamps: readonly LaidLamp[];
  readonly screens: readonly LaidScreen[];
  readonly lasers: readonly LaidLaser[];
  readonly smokes: readonly { readonly at: Spot; readonly amount: number }[];
}

export interface RoomGround {
  readonly topAt: (x: number, z: number) => number | undefined;
  readonly isRock: (at: Spot) => boolean;
}

const UP: Vec3 = [0, 1, 0];
const radiansOf = (degrees: number): number => (degrees * Math.PI) / 180;
const turnedBy = ([x, y, z]: Vec3, radians: number): Vec3 => [x * Math.cos(radians) + z * Math.sin(radians), y, z * Math.cos(radians) - x * Math.sin(radians)];
const outOf = ({ at, ahead, up }: Pick<Standing, 'at' | 'ahead' | 'up'>, [x, y, z]: Vec3): Vec3 => add(at, add(add(scale(ahead, x), scale(up, y)), scale(normalize(cross(up, ahead)), z)));
const chanceAt = ([x, , z]: Vec3): number => {
  const mixed = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return mixed - Math.floor(mixed);
};

export const rugSlot = (ring: number, sector: number): number => ring * LANTERN_ROOM.rug.sectors + (sector % LANTERN_ROOM.rug.sectors);

function rugOn({ radius, points, rings }: RoomDescription['rug'], heart: Spot, { topAt }: RoomGround): LaidRug {
  const { rings: most, sectors, thick, drapes } = LANTERN_ROOM.rug;
  const heights = new Float32Array((most + 1) * sectors);
  for (let ring = 0; ring <= most; ring++) {
    for (let sector = 0; sector < sectors; sector++) {
      const [out, turn] = [(ring / most) * radius, (sector / sectors) * 2 * Math.PI];
      const [x, z] = [heart[0] + out * Math.cos(turn), heart[2] + out * Math.sin(turn)];
      heights[rugSlot(ring, sector)] = Math.max(...([[0, 0], [drapes, 0], [-drapes, 0], [0, drapes], [0, -drapes]] as const).map(([dx, dz]) => topAt(x + dx, z + dz) ?? heart[1])) + thick;
    }
  }
  return { radius, points, rings: rings.map(linearOf), heights };
}

export function rugTopAt({ heart, rug }: Pick<LaidRoom, 'heart' | 'rug'>, x: number, z: number): number | undefined {
  const { rings, sectors } = LANTERN_ROOM.rug;
  const out = (Math.hypot(x - heart[0], z - heart[2]) / rug.radius) * rings;
  if (out >= rings) return undefined;
  const turn = ((Math.atan2(z - heart[2], x - heart[0]) / (2 * Math.PI) + 1) % 1) * sectors;
  const [ring, sector] = [Math.floor(out), Math.floor(turn)];
  const [s, t] = [out - ring, turn - sector];
  const at = (up: number, round: number): number => rug.heights[rugSlot(ring + up, sector + round)]!;
  return (at(0, 0) * (1 - t) + at(0, 1) * t) * (1 - s) + (at(1, 0) * (1 - t) + at(1, 1) * t) * s;
}

const LAMP_AT = {
  'lava lamp': { up: LAVA_GLASS.belly, power: LANTERN_ROOM.power.lava, flame: LANTERN_ROOM.flame.lava, halo: LANTERN_ROOM.halo.lava },
  'oil lamp': { up: OIL_FLAME.low + OIL_FLAME.tall * 0.45, power: LANTERN_ROOM.power.oil, flame: LANTERN_ROOM.flame.oil, halo: LANTERN_ROOM.halo.oil },
  'lattice lantern': { up: CAGE.flame, power: LANTERN_ROOM.power.cage, flame: LANTERN_ROOM.flame.cage, halo: LANTERN_ROOM.halo.cage },
} as const;
const isLamp = (thing: Furnishing): thing is keyof typeof LAMP_AT => thing in LAMP_AT;
const isBurning = (thing: Furnishing): thing is keyof typeof BURNING_TIPS => thing in BURNING_TIPS;

export function furnishRoom(described: RoomDescription, { at: place, heart, depth }: Pick<CavePlace, 'at' | 'heart' | 'depth'>, ground: RoomGround): LaidRoom {
  const toward = Math.atan2(place[2] - heart[2], place[0] - heart[0]);
  const rug = rugOn(described.rug, heart, ground);
  const floorAt = (x: number, z: number, onRug: boolean): number | undefined => (onRug ? rugTopAt({ heart, rug }, x, z) : undefined) ?? ground.topAt(x, z);
  const spotAt = (angle: number, out: number, onRug: boolean): Spot | undefined => {
    const turn = toward + radiansOf(angle);
    const [x, z] = [heart[0] + out * Math.cos(turn), heart[2] + out * Math.sin(turn)];
    const y = floorAt(x, z, onRug);
    return y === undefined ? undefined : [x, y, z];
  };
  const isFree = ([x, y, z]: Spot, { wide, tall }: { readonly wide: number; readonly tall: number }): boolean => Array.from({ length: 12 }, (_, nth) => (nth / 12) * 2 * Math.PI).every((turn) => [Math.min(0.5, tall), tall].every((up) => !ground.isRock([x + (wide + LANTERN_ROOM.clears) * Math.cos(turn), y + up + LANTERN_ROOM.clears, z + (wide + LANTERN_ROOM.clears) * Math.sin(turn)])));
  const standingOf = (piece: RoomPiece): Omit<Standing, 'size'> | undefined => {
    const { by, most } = LANTERN_ROOM.slides;
    for (let slid = 0; slid <= most; slid += by) {
      const at = spotAt(piece.angle, piece.out - slid, piece.onRug ?? false);
      if (!at || !isFree(at, THING_FORMS[piece.thing])) continue;
      const inward = normalize(sub([heart[0], 0, heart[2]], [at[0], 0, at[2]]));
      const ahead = turnedBy(inward, radiansOf(piece.turns ?? 0));
      if (!piece.onRug) return { at, ahead, up: UP };
      const aside = cross(UP, ahead);
      const climbs = (way: Vec3): Vec3 => sub([at[0] + way[0] * 0.05, floorAt(at[0] + way[0] * 0.05, at[2] + way[2] * 0.05, true) ?? at[1], at[2] + way[2] * 0.05], at);
      const up = normalize(cross(climbs(aside), climbs(ahead)));
      const leaned = up[1] < 0 ? scale(up, -1) : up;
      return { at, up: leaned, ahead: normalize(sub(ahead, scale(leaned, ahead[0] * leaned[0] + ahead[1] * leaned[1] + ahead[2] * leaned[2]))) };
    }
    return undefined;
  };
  const room = { things: [] as LaidThing[], lamps: [] as LaidLamp[], screens: [] as LaidScreen[], lasers: [] as LaidLaser[], smokes: [] as { at: Spot; amount: number }[] };
  const lay = (thing: Furnishing, standing: Omit<Standing, 'size'>, tint: Spot, surface: readonly [drop: number, radius: number], laser?: number): void => {
    room.things.push({ kind: LANTERN_THINGS.indexOf(thing), ...standing, tint, own: chanceAt(standing.at) });
    if (isLamp(thing)) {
      const { up, power, flame, halo } = LAMP_AT[thing];
      const level = normalize([standing.ahead[0], 0, standing.ahead[2]]);
      room.lamps.push({ at: outOf(standing, [0, up, 0]), tint, power, flame, halo, dish: [up + surface[0], surface[1]], ...(thing === 'oil lamp' && { aims: [level[0], level[2]] as const }), ...(thing === 'lattice lantern' && { cage: [level[0], level[2]] as const }) });
    }
    if (isBurning(thing)) room.smokes.push({ at: outOf(standing, BURNING_TIPS[thing]), amount: LANTERN_ROOM.burns[thing] });
    if (thing === 'lattice screen') room.screens.push({ middle: outOf(standing, [0, SCREEN_SIZE.up, 0]), out: [standing.ahead[0], standing.ahead[2]] });
    const figure = laser === undefined ? undefined : described.lasers[laser];
    if (figure) room.lasers.push({ ...figure, tint: linearOf(figure.tint), from: outOf(standing, BEAM_LEAVES_AT) });
  };
  for (const piece of described.pieces) {
    const standing = standingOf(piece);
    if (!standing) continue;
    lay(piece.thing, standing, linearOf(piece.tint ?? OIL_TINT), [0, 0]);
    const surface = THING_FORMS[piece.thing].surface;
    if (!surface) continue;
    for (const { thing, ahead, aside, lift = 0, turns = 0, tint = OIL_TINT, laser } of piece.holds ?? []) {
      const at = outOf(standing, [ahead, surface.up + lift, aside]);
      const aimed = laser === undefined ? undefined : normalize(sub(heart, at));
      const faced = aimed ?? turnedBy(standing.ahead, radiansOf(turns));
      const up = aimed ? normalize(sub(UP, scale(aimed, aimed[1]))) : UP;
      lay(thing, { at, ahead: faced, up }, linearOf(tint), [0.02, surface.half], laser);
    }
  }
  return { heart, depth, rug, ...room };
}

const bodies = new Map<number, LayeredBody>();
const bodyOfKind = (kind: number): LayeredBody => {
  const known = bodies.get(kind) ?? bodyOf(THING_FORMS[LANTERN_THINGS[kind] as Furnishing]);
  bodies.set(kind, known);
  return known;
};

const rugBody = (room: LaidRoom): LayeredBody => {
  const { radius, heights } = room.rug;
  const [low, high] = heights.reduce<readonly [number, number]>(([least, most], height) => [Math.min(least, height), Math.max(most, height)], [Infinity, -Infinity]);
  const middle: Vec3 = [room.heart[0], (low + high) / 2, room.heart[2]];
  return bounded(middle, Math.hypot(radius, (high - low) / 2 + LANTERN_ROOM.rug.thick), ([x, y, z]) => {
    const top = rugTopAt(room, x, z);
    const beyond = Math.hypot(x - room.heart[0], z - room.heart[2]) - radius;
    if (top === undefined) return Math.max(beyond, 1e-3);
    return Math.max(y - top, top - 3 * LANTERN_ROOM.rug.thick - y, beyond) / 2;
  });
};

const grownBy = (body: LayeredBody, metres: number): LayeredBody => bounded(body.middle, body.reach + metres, (at, fine, within) => body.outside(at, fine, within + metres) - metres);
const blocksBy = (thing: LanternThing): number => (thing === 'lattice screen' ? LANTERN_ROOM.screenBlocks : thing === 'low table' ? LANTERN_ROOM.tableBlocks : LANTERN_ROOM.lampBlocks);

export interface RoomBodies {
  readonly holds: (at: Vec3) => boolean;
  readonly topAt: (x: number, z: number, floor: number) => number;
}

export function bodyOfRooms(rooms: readonly LaidRoom[]): RoomBodies {
  const standing = rooms.flatMap(({ things }) => things.map((thing) => ({ kind: LANTERN_THINGS[thing.kind]!, body: placed(bodyOfKind(thing.kind), { ...thing, size: 1 }) })));
  const touched = together([...rooms.map(rugBody), ...standing.map(({ body }) => body)]);
  const trodden = rooms.map((room) => ({
    heart: room.heart,
    body: together([rugBody(room), ...standing.filter(({ body }) => Math.hypot(body.middle[0] - room.heart[0], body.middle[2] - room.heart[2]) < LANTERN_ROOM.reach).map(({ kind, body }) => (THING_FORMS[kind as Furnishing].tall < LANTERN_ROOM.blocksFrom ? body : grownBy(body, blocksBy(kind))))]),
  }));
  return {
    holds: (at) => isWithin(touched, at),
    topAt: (x, z, floor) => {
      const near = trodden.find(({ heart }) => Math.hypot(x - heart[0], z - heart[2]) < LANTERN_ROOM.reach);
      if (!near) return floor;
      const from = floor + THING_FORMS['lattice screen'].tall + 1;
      const met = metTowards(near.body, [x, from, z], [0, -1, 0], from - floor);
      return met === undefined ? floor : from - met;
    },
  };
}

export const dimmedRests = (moss: readonly MossTorch[], rests: readonly { readonly heart: Spot; readonly restShare: number }[]): readonly MossTorch[] => moss.map((torch) => {
  const rest = rests.find(({ heart }) => torch.reach === 0 && torch.hasHalo && Math.hypot(torch.at[0] - heart[0], torch.at[1] - heart[1] - 1.6, torch.at[2] - heart[2]) < 0.9);
  return rest ? { ...torch, power: torch.power * rest.restShare } : torch;
});

export const roomHalos = ({ lamps, depth }: LaidRoom): readonly MossTorch[] => lamps.map(({ at, tint, halo }) => ({ at, out: [0, 0, 0], reach: 0, power: halo, colour: tint, depth, hasHalo: true }));
