/** @central Everything about the caves that takes long to work out, made in one go and packed into plain arrays that can be handed from one thread to another without copying: the walkable floor, the lit rock in tiles, the outcrop on the land, and the rows of plants, creatures and moss lights. */
import type { Accepting } from '../../mappings/levels/index.ts';
import type { Patient } from '../../math/patience.ts';
import { add } from '../../math/vec3.ts';
import { ownWords } from '../../world/cave/plant-stance.ts';
import { raiseFloor, caveFloorAt, layCaveFloorPatiently, CAVE_FLOOR, type CaveFloor } from '../../world/cave/cave-floor.ts';
import { MEDUSA_PARTING } from '../../world/cave/medusa-parting.ts';
import { firmTops, softTops, type FirmPlant, isFirm, type CaveCreature, type CavePlant, CAVE_WILD, CREATURE_KINDS, growCaveLife, PLANT_KINDS, type MossTorch, stoolsAmong } from '../../world/cave/cave-life.ts';
import { CHAMBERS } from '../../world/cave/cave-look.ts';
import { planCave, type Spot } from '../../world/cave/cave-plan.ts';
import { shapeCave } from '../../world/cave/cave-shape.ts';
import type { LaidSods } from '../strewn/sods.ts';
import { sowMeadow } from './cave-meadow.ts';
import { crystalsOnWalls } from './cave-crystals.ts';
import { caveYields } from './cave-yields.ts';
import { type CrystalField, crystalField } from '../crystal/crystal-field.ts';
import { type CaveDens, layDens } from './cave-dens.ts';
import { CAVE_TILE_METRES, CAVE_VERTEX_BYTES, type CaveTile, caveTilesPatiently, gathered, lightOn } from './cave-mesh.ts';
import { riftMesh } from '../roots/rift-mesh.ts';
import { bakeSignsPatiently, type SignAtlas } from '../script/sign-atlas.ts';
import { clearOfWriting, mossBesideWriting, type WallSign, writeInHallway, writeUpTower } from '../../world/cave/cave-writing.ts';
import { writeOnDome } from '../../world/cave/dome-writing.ts';
import { writeStory } from '../../world/cave/story-writing.ts';
import { isClearOfLittleOne } from '../../world/cave/medusa-tower.ts';
import { BOOK } from '../../world/cave/book-measures.ts';
import { bookHome } from '../../world/cave/cave-book.ts';
import { layOnSmoothWall, SMOOTH_WALL } from './smooth-wall.ts';
import { shadowOnFlat, layWriting, type WritingMesh } from './writing-mesh.ts';
import { joinedWriting, layFlat } from '../script/flat-ink.ts';
import { dimmedRests, furnishRoom, LANTERN_ROOM, LANTERN_ROOMS, type LaidRoom, roomHalos } from '../../world/cave/lantern-room.ts';
import { rockTopNear } from './rock-top.ts';
import { planGallery } from '../../world/cave/gallery-plan.ts';
import { writeInGallery } from '../../world/clues/clue-walls.ts';
import { refrainInCaves, refrainInGallery } from '../../world/clues/refrain.ts';

export const LIFE_ROW_FLOATS = { plants: 16, creatures: 12 } as const;
export const TORCH_ROW_FLOATS = 8;

export interface RockTile {
  readonly centre: Spot;
  readonly radius: number;
  readonly first: number;
  readonly count: number;
  readonly baseVertex: number;
}

export interface LifeRun {
  readonly kind: number;
  readonly centre: Spot;
  readonly radius: number;
  readonly tall: number;
  readonly first: number;
  readonly count: number;
}

export const metresToRun = ({ centre, radius, tall }: LifeRun, eye: Spot): number => {
  const across = Math.hypot(eye[0] - centre[0], eye[2] - centre[2]);
  const above = Math.abs(eye[1] - centre[1]);
  return Math.max(Math.hypot(across, above) - radius, Math.hypot(Math.max(0, across - radius), Math.max(0, above - tall)));
};

export interface LifeRows {
  readonly rows: Float32Array<ArrayBuffer>;
  readonly runs: readonly LifeRun[];
}

export interface RockSkin {
  readonly vertices: ArrayBuffer;
  readonly triangles: Uint16Array<ArrayBuffer>;
  readonly tiles: readonly RockTile[];
}

export interface LitRoom extends LaidRoom {
  readonly lit: readonly Spot[];
}

export interface CaveLoad {
  readonly floor: CaveFloor;
  readonly rock: RockSkin;
  readonly firmOver: ReadonlyMap<number, number>;
  readonly firm: readonly FirmPlant[];
  readonly rift: RockSkin;
  readonly meadow: LaidSods;
  readonly plants: LifeRows;
  readonly crystals: CrystalField;
  readonly creatures: LifeRows;
  readonly medusas: readonly CaveCreature[];
  readonly torches: Float32Array<ArrayBuffer>;
  readonly dens: CaveDens;
  readonly signs: SignAtlas;
  readonly writing: WritingMesh;
  readonly bookShadow: Float32Array<ArrayBuffer>;
  readonly rooms: readonly LitRoom[];
  readonly accepts: readonly Accepting[];
}

function joined(tiles: readonly CaveTile[]): RockSkin {
  const vertices = new Uint8Array(tiles.reduce((sum, tile) => sum + tile.vertices.byteLength, 0));
  const total = tiles.reduce((sum, tile) => sum + tile.triangles.length, 0);
  const triangles = new Uint16Array(total + (total % 2));
  let [bytes, first] = [0, 0];
  const placed = tiles.map(({ centre, radius, vertices: own, triangles: corners }): RockTile => {
    vertices.set(new Uint8Array(own), bytes);
    triangles.set(corners, first);
    const tile = { centre, radius, first, count: corners.length, baseVertex: bytes / CAVE_VERTEX_BYTES };
    bytes += own.byteLength;
    first += corners.length;
    return tile;
  });
  return { vertices: vertices.buffer, triangles, tiles: placed };
}

const NOWHERE: Spot = [0, 0, 0];
const MEDUSA_LAYER_METRES = 3;
const STRAYS_METRES = 1.6;

interface Living {
  readonly kind: number;
  readonly at: Spot;
  readonly reach: number;
  readonly layer?: { readonly index: number; readonly tall: number };
  readonly row: readonly number[];
}

function rowsOf(all: readonly Living[], floats: number): LifeRows {
  const groups = new Map<string, Living[]>();
  for (const each of all) {
    const key = [each.kind, each.layer?.index, ...each.at.map((metres) => Math.floor(metres / CAVE_TILE_METRES))].join('|');
    const group = groups.get(key);
    if (group) group.push(each);
    else groups.set(key, [each]);
  }
  const rows = new Float32Array(Math.max(1, all.length) * floats);
  let first = 0;
  const runs = [...groups.values()].map((group): LifeRun => {
    group.forEach(({ row }, index) => rows.set(row, (first + index) * floats));
    const [low, high] = [0, 1, 2].map((axis) => group.map(({ at }) => at[axis]!)).reduce<[number[], number[]]>(([lows, highs], places) => [[...lows, Math.min(...places)], [...highs, Math.max(...places)]], [[], []]);
    const centre = low.map((value, axis) => (value + high[axis]!) / 2) as unknown as Spot;
    const radius = Math.max(...group.map(({ at, reach }) => Math.hypot(at[0] - centre[0], at[1] - centre[1], at[2] - centre[2]) + reach));
    const tall = Math.max(...group.map(({ at, reach, layer }) => Math.abs(at[1] - centre[1]) + (layer?.tall ?? reach)));
    const run = { kind: group[0]!.kind, centre, radius, tall, first, count: group.length };
    first += group.length;
    return run;
  });
  return { rows, runs };
}

const torchRow = ({ at, out, power, colour, depth }: MossTorch): readonly number[] => [at[0] + out[0] * 0.25, at[1] + out[1] * 0.25, at[2] + out[2] * 0.25, power, ...colour, depth];

export function* loadCavePatiently(): Patient<CaveLoad> {
  const shape = shapeCave(planCave());
  const floor = yield* layCaveFloorPatiently(shape);
  const { moss: spread, plants: grown, creatures } = growCaveLife(shape, floor);
  const home = bookHome(shape);
  const written = [...writeUpTower(shape), ...writeInHallway(shape), ...writeOnDome(shape)];
  yield;
  const story = writeStory(shape);
  const isOnRoughWall = ({ at }: WallSign): boolean => shape.column(at[0], at[2])!.roughness > SMOOTH_WALL.roughest;
  yield;
  const refrain = refrainInCaves(shape, [...written, ...story]).map(({ signs }) => signs);
  yield;
  const rests = LANTERN_ROOMS.flatMap((described) => shape.plan.places.flatMap((place) => (place.nook === described.nook ? [{ described, place, heart: place.heart, restShare: described.restShare }] : [])));
  const moss = dimmedRests(mossBesideWriting(spread, [...written, ...refrain.flat()]), rests);
  const plants = clearOfWriting(grown, [...written, ...story, ...refrain.flat()]).filter(({ at }) => isClearOfLittleOne(shape, at));
  yield;
  const deepest = CHAMBERS.length - 1;
  const near = gathered(moss);
  const lightAt = ({ at, size, along }: Pick<CavePlant, 'at' | 'size' | 'along'>): readonly [number, number, number] => {
    const out = 0.5 * Math.min(size, 1.6);
    return lightOn([at[0] + along[0] * out, at[1] + along[1] * out, at[2] + along[2] * out], along, near(at[0], at[2]), floor).colour;
  };
  const crystals = crystalField(crystalsOnWalls(plants, lightAt));
  yield;
  const lit = plants.filter(({ kind }) => kind !== 'crystal').map(({ kind, at, size, yaw, along, depth, phase }): Living => {
    const own = PLANT_KINDS.indexOf(kind);
    const [apart, bent] = ownWords({ phase });
    const colour = lightAt({ at, size, along });
    return { kind: own * CAVE_WILD.bodies + Math.floor(phase * CAVE_WILD.bodies), at, reach: size * 1.6 + 0.3, row: [...at, size, yaw, depth, phase, apart, ...colour, own, ...along, bent] };
  });
  yield;
  const straysBy = ({ kind, home: [x, y, z], size }: CaveCreature): number => {
    if (kind !== 'jelly') return STRAYS_METRES;
    return y - size * MEDUSA_PARTING.hangs < (caveFloorAt(floor, x, z) ?? y) + MEDUSA_PARTING.metBelow ? MEDUSA_PARTING.farthestAside : 0;
  };
  const counted = { newt: 0, jelly: 0, moth: 0 };
  const middle = shape.plan.places.at(-1)!.at;
  const roaming = creatures.map((creature): Living => {
    const { kind, home, out, roams, size, pace, phase, depth, swirls } = creature;
    return { kind: CREATURE_KINDS.indexOf(kind), at: swirls ? [middle[0], home[1], middle[2]] : home, reach: roams * 1.4 + size + straysBy(creature) + (swirls?.orbit ?? 0), ...(swirls && { layer: { index: Math.floor(home[1] / MEDUSA_LAYER_METRES), tall: 1 + size * 1.25 + straysBy(creature) } }), row: [...(kind === 'newt' ? out : home), size, roams, pace, phase, depth, CREATURE_KINDS.indexOf(kind), counted[kind]++, swirls?.pace ?? 0, 0] };
  });
  const rift = joined([riftMesh()]);
  const yieldsAt = caveYields({ words: [...written, ...story, ...refrain.flat()], plants, dens: creatures.filter(({ kind }) => kind === 'newt').map(({ home: at }) => ({ at })), rooms: rests.map(({ heart: at }) => ({ at })) });
  yield;
  const rock = joined(yield* caveTilesPatiently(shape, floor, moss, deepest, yieldsAt));
  yield;
  const meadow = sowMeadow(shape, rock);
  const isRock = ([x, y, z]: Spot): boolean => {
    const column = shape.column(x, z);
    return column === undefined || shape.rock(column, y) > 0;
  };
  const rooms = rests.map(({ described, place }): LitRoom => {
    const room = furnishRoom(described, place, { topAt: rockTopNear(rock, place.heart, LANTERN_ROOM.reach), isRock });
    return { ...room, lit: [room.heart, ...room.things.map(({ at }) => at)].map((at) => lightAt({ at, size: 0.5, along: [0, 1, 0] })) };
  });
  yield;
  const torches = new Float32Array([...moss.filter(({ hasHalo }) => hasHalo), ...rooms.flatMap(roomHalos)].flatMap(torchRow));
  raiseFloor(floor, softTops(floor, plants, CAVE_FLOOR.cell));
  const firmOver = firmTops(floor, plants, CAVE_FLOOR.cell);
  const roamed: CaveFloor = { ...floor, floors: floor.floors.slice() };
  raiseFloor(roamed, firmOver);
  yield;
  const dens = layDens(creatures, rock, roamed);
  yield;
  const gallery = planGallery();
  const inGallery = [writeInGallery(gallery, NOWHERE), ...refrainInGallery(gallery, writeInGallery(gallery, NOWHERE)).map(({ signs }) => signs)];
  const hung = inGallery.map((signs) => layFlat(signs.map((sign) => ({ ...sign, at: add(shape.plan.gallery, sign.at) }))));
  const writing = joinedWriting([layWriting([...written, ...story.filter(isOnRoughWall)], rock), ...refrain.map((signs) => layWriting(signs, rock)), layOnSmoothWall(story.filter((sign) => !isOnRoughWall(sign)), shape), ...hung]);
  const bookShadow = shadowOnFlat([home[0], home[1] - BOOK.hovers, home[2]], BOOK.shadow * BOOK.size);
  const signs = yield* bakeSignsPatiently();
  return { floor, firmOver, firm: plants.filter(isFirm), rock, rift, meadow, dens, signs, writing, bookShadow, rooms, accepts: stoolsAmong(plants), plants: rowsOf(lit, LIFE_ROW_FLOATS.plants), crystals, creatures: rowsOf(roaming, LIFE_ROW_FLOATS.creatures), medusas: creatures.filter(({ kind }) => kind === 'jelly'), torches };
}

export const buffersOf = ({ floor, rock, rift, meadow, plants, crystals, creatures, torches, dens, signs, writing, bookShadow, rooms }: CaveLoad): ArrayBuffer[] =>
  [...rooms.map(({ rug }) => rug.heights.buffer), crystals.rows.buffer, meadow.rows, floor.floors.buffer, floor.roofs.buffer, rock.vertices, rock.triangles.buffer, rift.vertices, rift.triangles.buffer, plants.rows.buffer, creatures.rows.buffer, torches.buffer, dens.homes.buffer, dens.heights.buffer, dens.open.buffer, writing.vertices.buffer, bookShadow.buffer, ...signs.copies.map(({ buffer }) => buffer)] as ArrayBuffer[];
