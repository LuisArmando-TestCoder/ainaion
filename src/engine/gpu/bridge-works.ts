/** @central Lays the bridges of a planet and the road to the greatest of them on a shelf of works, so they are drawn like everything else that people built. A long bridge is cut into slices along its way: only what is in view is drawn, its small parts only from near, and the inside of a tower only from close by. A slice is left out only when no part of its ball is in the view that is being drawn, whichever eye that view belongs to. The gates stand last on the shelf and are moved up and down. BRIDGES_SEEN holds how far off each level is still seen. */
import { mappedPatiently, type Patient } from '../math/patience.ts';
import { goneFrom } from '../mappings/geometry/index.ts';
import { type Place, PLACELESS } from '../mappings/places/index.ts';
import { add, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { gateMesh, masonryMeshPatiently, ROAD, roadPiece, STONE_ORDER, timberMesh } from '../mesh/bridges/index.ts';
import { ballOf, slicedAlong, slicedBy } from '../mesh/measured.ts';
import { WORK_VERTEX_FLOATS } from '../mesh/work-shapes.ts';
import { type Bridge, type BridgeName, type BuiltFrame, type Gate, gatesIn, GATES, isMasonry } from '../world/bridges/index.ts';
import type { Walled } from './laid-walls.ts';
import { shelveWorks, type StandingWork, type WorksShelf } from './mountain-works-pass.ts';

export const BRIDGES_SEEN = { slice: 48, detail: 600, fine: 95, inside: 60, gate: 600, road: 130, roadStones: 24, within: { planks: 150, railed: 220, arched: 380, stone: 900, fortress: 2600 } satisfies Readonly<Record<BridgeName, number>> } as const;

const SLICES_AT_ONCE = 2;

const alongBridge = (mesh: Float32Array<ArrayBuffer>): readonly Float32Array<ArrayBuffer>[] => slicedAlong(mesh, WORK_VERTEX_FLOATS, BRIDGES_SEEN.slice);
const byTower = (mesh: Float32Array<ArrayBuffer>): readonly Float32Array<ArrayBuffer>[] => slicedBy(mesh, WORK_VERTEX_FLOATS, (at) => Math.floor(mesh[at + WORK_VERTEX_FLOATS - 1]! / STONE_ORDER.length));

const placeOn = ({ foot, up, ahead, aside }: BuiltFrame, [x, y, z]: Vec3): Vec3 => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));

export function standingOn(frame: BuiltFrame, mesh: Float32Array<ArrayBuffer>, within: number, own: number): StandingWork {
  const { foot, ahead } = frame;
  const { middle, reach } = ballOf(mesh, WORK_VERTEX_FLOATS);
  return { mesh, foot, ahead, own, middle: placeOn(frame, middle), within, reach };
}

const timberWorks = (bridge: Bridge, seed: number, own: number): readonly StandingWork[] => alongBridge(timberMesh(bridge, seed)).map((mesh) => standingOn(bridge, mesh, BRIDGES_SEEN.within[bridge.level.name], own));

export function* stoneWorksPatiently(bridge: Bridge, seed: number, own: number): Patient<readonly StandingWork[]> {
  const { whole, detail, fine, inside } = yield* masonryMeshPatiently(bridge, seed);
  const standing: StandingWork[] = [];
  for (const [mesh, slicesOf, within] of [
    [whole, alongBridge, BRIDGES_SEEN.within[bridge.level.name]],
    [detail, alongBridge, BRIDGES_SEEN.detail],
    [fine, alongBridge, BRIDGES_SEEN.fine],
    [inside, byTower, BRIDGES_SEEN.inside],
  ] as const) {
    yield;
    const slices = slicesOf(mesh);
    yield;
    standing.push(...(yield* mappedPatiently(slices, (slice) => standingOn(bridge, slice, within, own), SLICES_AT_ONCE)));
  }
  return standing;
}

type PlaceAt = (up: Vec3) => Place;
const noPlace: PlaceAt = () => PLACELESS;

function roadWorks(line: readonly Vec3[], seed: number, placeAt: PlaceAt): readonly StandingWork[] {
  const { roadStones, road } = BRIDGES_SEEN;
  const worn = goneFrom(ROAD.worn.rounds);
  return Array.from({ length: Math.ceil((line.length - 1) / roadStones) }, (_, index) => index).flatMap((index): readonly StandingWork[] => {
    const pieceAs = (isWorn: boolean, beyond: number, within: number): StandingWork => {
      const { mesh, foot, ahead } = roadPiece(line, { from: index * roadStones, to: (index + 1) * roadStones }, seed + index, isWorn);
      return { mesh, foot, ahead, own: 0, middle: foot, beyond, within, reach: roadStones, place: placeAt(normalize(foot)) };
    };
    return [pieceAs(true, 0, worn), pieceAs(false, worn, road)];
  });
}

type Roads = readonly (readonly Vec3[])[];

export interface BridgeShelf extends WorksShelf {
  readonly layRoads: (roads: Roads) => void;
}

export function createBridgeShelf(device: GPUDevice, bridges: readonly Bridge[], roads: Roads, seed: number, placeAt: PlaceAt = noPlace): BridgeShelf {
  const timber = bridges.filter((bridge) => !isMasonry(bridge)).flatMap((bridge, index) => timberWorks(bridge, seed + index, index));
  const laid = (lines: Roads): readonly StandingWork[] => lines.flatMap((line, index) => roadWorks(line, seed + 100 * index, placeAt));
  const shelf = shelveWorks(device, 'bridges', [...timber, ...laid(roads)]);
  return { ...shelf, layRoads: (lines) => shelf.relay(timber.length, laid(lines)) };
}

export interface MasonryShelf extends WorksShelf {
  readonly walls: readonly Walled[];
  readonly liftGates: (lifts: readonly number[]) => void;
}

function gateStanding(bridge: Bridge, gate: Gate, own: number): StandingWork {
  const work = standingOn(bridge, gateMesh(gate), BRIDGES_SEEN.gate, own);
  return { ...work, reach: work.reach + GATES.lift };
}

export function* createMasonryShelfPatiently(device: GPUDevice, bridges: readonly Bridge[], seed: number, placeAt: PlaceAt = noPlace): Patient<MasonryShelf> {
  const ofStone = bridges.filter(isMasonry);
  const standing: StandingWork[] = [];
  const placed = (bridge: Bridge, work: StandingWork): StandingWork => ({ ...work, place: placeAt(bridge.up) });
  const walls: Walled[] = [];
  for (const [index, bridge] of ofStone.entries()) {
    const works = yield* stoneWorksPatiently(bridge, seed + index, index);
    walls.push({ worldOf: (local) => placeOn(bridge, local), faces: works.map(({ mesh }) => ({ mesh })), row: standing.length });
    standing.push(...works.map((work) => placed(bridge, work)));
  }
  yield;
  const gates = ofStone.flatMap((bridge, index) => gatesIn(bridge).map((gate) => ({ bridge, work: placed(bridge, gateStanding(bridge, gate, index)) })));
  const shelf = shelveWorks(device, 'stone bridges', [...standing, ...gates.map(({ work }) => work)]);
  const hung = gates.map(() => 0);
  return {
    ...shelf,
    walls,
    liftGates: (lifts) => gates.forEach(({ bridge: { foot, up } }, index) => {
      const lift = lifts[index] ?? 0;
      if (hung[index] === lift) return;
      hung[index] = lift;
      shelf.moveTo(standing.length + index, add(foot, scale(up, lift)));
    }),
  };
}
