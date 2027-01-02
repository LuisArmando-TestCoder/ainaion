/** @central Anything built that stands in the land of roots, whatever it is and wherever it stands. A Building brings three solids: `masonry`, carved as finely as one likes and drawn on its own; `afar`, the same walls with no more than is seen from a distance, if they have any; `fittings`, the small parts that are left out from afar; and `footings`, a few plain closed stones that join the skin of the roots, which is split near the eye and searched at every step. The footings are felt and never drawn: one stands on them and grass takes root in them, so they lie a finger under the masonry. `joinedBuildings` lays all of them in one mesh with a tile for each part. `buildingProblems` says what is wrong with a building in its surroundings: footings that are open or too many, or stones that touch the rock around. Every building belongs under a test with it. BUILDING holds the limits. */
import { distanceBetween } from '../../math/vec3.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import { groundCellsOf } from '../../world/roots/root-ground.ts';
import { withStones } from './with-stones.ts';
import type { RootSolid } from './root-mesh.ts';
import type { StrandTile } from './root-strands.ts';

export const BUILDING = { footings: 300, askedInCell: 200, clearOfRockFrom: 0.05, welded: 4096 } as const;

export interface Building {
  readonly name: string;
  readonly at: Spot;
  readonly masonry: RootSolid;
  readonly afar?: RootSolid;
  readonly fittings: RootSolid;
  readonly footings: RootSolid;
}

export type BuildingSeen = 'always' | 'closeBy' | 'near' | 'afar';

export const BUILDING_SEEN = { closeBy: 16, near: 60 } as const;

export function isShown(seen: BuildingSeen, metres: number): boolean {
  switch (seen) {
    case 'always': return true;
    case 'closeBy': return metres < BUILDING_SEEN.closeBy;
    case 'afar': return metres >= BUILDING_SEEN.closeBy;
    case 'near': return metres < BUILDING_SEEN.near;
  }
}

export interface BuildingTile extends StrandTile {
  readonly seen: BuildingSeen;
}

export interface JoinedBuildings {
  readonly solid: RootSolid;
  readonly tiles: readonly BuildingTile[];
}

const EMPTY: RootSolid = { corners: new Float32Array(0), normals: new Float32Array(0), triangles: new Uint32Array(0) };

const cornerAt = ({ corners }: RootSolid, corner: number): Spot => [corners[corner * 3]!, corners[corner * 3 + 1]!, corners[corner * 3 + 2]!];
const cornersOf = (solid: RootSolid): readonly Spot[] => Array.from({ length: solid.corners.length / 3 }, (_, corner) => cornerAt(solid, corner));

export function joinedBuildings(buildings: readonly Building[]): JoinedBuildings {
  let first = 0;
  const parts = buildings.flatMap(({ at, masonry, afar, fittings }) => [
    { at, solid: masonry, seen: afar ? 'closeBy' as const : 'always' as const },
    { at, solid: afar ?? EMPTY, seen: 'afar' as const },
    { at, solid: fittings, seen: 'near' as const },
  ]).filter(({ solid }) => solid.triangles.length > 0);
  const tiles = parts.map(({ at, solid, seen }): BuildingTile => {
    const radius = cornersOf(solid).reduce((most, corner) => Math.max(most, distanceBetween(corner, at)), 0);
    const tile = { centre: at, radius, first, count: solid.triangles.length, seen };
    first += tile.count;
    return tile;
  });
  return { solid: withStones(EMPTY, parts.map(({ solid }) => solid)), tiles };
}

function openEdges(solid: RootSolid): number {
  const keys = cornersOf(solid).map((corner) => corner.map((metres) => Math.round(metres * BUILDING.welded)).join());
  const turns = new Map<string, number>();
  for (let at = 0; at < solid.triangles.length; at += 3) for (let side = 0; side < 3; side++) {
    const [from, to] = [keys[solid.triangles[at + side]!]!, keys[solid.triangles[at + ((side + 1) % 3)]!]!];
    if (from === to) continue;
    const [edge, turn] = from < to ? [`${from};${to}`, 1] : [`${to};${from}`, -1];
    turns.set(edge, (turns.get(edge) ?? 0) + turn);
  }
  return [...turns.values()].filter((turn) => turn !== 0).length;
}

export function buildingProblems({ name, at, masonry, fittings, footings }: Building, stone: (x: number, y: number, z: number) => number): readonly string[] {
  const { starts } = groundCellsOf(footings);
  const asked = starts.reduce((most, next, cell) => Math.max(most, cell === 0 ? 0 : next - starts[cell - 1]!), 0);
  const [split, open] = [footings.triangles.length / 3, openEdges(footings)];
  const inRock = [masonry, fittings].flatMap(cornersOf).filter((corner) => corner[1] > at[1] + BUILDING.clearOfRockFrom && stone(...corner) >= 0);
  return [
    ...(split > BUILDING.footings ? [`${name} puts ${split} triangles in the skin that is split near the eye`] : []),
    ...(asked > BUILDING.askedInCell ? [`${name} makes a step ask ${asked} triangles`] : []),
    ...(open > 0 ? [`${name} has ${open} open edges in its footings, so one sinks into them`] : []),
    ...(inRock.length > 0 ? [`${name} stands in the rock at ${inRock.length} corners, first at ${inRock[0]!.map(Math.round).join()}`] : []),
  ];
}
