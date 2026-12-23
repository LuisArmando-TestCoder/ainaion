/** @central The lighthouse: a round banded tower on the shore nearest home that the being can enter and climb. It is built from the same walkable blocks as the ruin. Inside, a door leads to an open shaft, and a stair hugging the wall rises one full turn to the top of the wall, which is the gallery. A slim column in the middle of the shaft carries the lantern and its roof. Because the walkable ground is a height field, nothing walkable lies above anything else walkable: the stair makes exactly one turn. */
import { scale, type Vec3 } from '../math/vec3.ts';
import { nearestWhere, ringAround } from './places.ts';
import { ruinOn, RUINS, type Block, type Ruin } from './ruins.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const LIGHTHOUSE = {
  outerRadius: 4.5,
  wallThickness: 1,
  stairWidth: 1,
  treads: 20,
  rise: 0.5,
  doorHalfWidth: 0.75,
  doorHeight: 2.5,
  columnRadius: 0.6,
  lanternAbove: 0.75,
  lanternHeight: 1.5,
  lanternHalf: 1,
  roofHalf: 1.5,
  roofThickness: 0.5,
  bandMetres: 2,
  shoreAbove: 1,
  shoreBelow: 4.5,
  flatWithin: 1,
  seaWithinMetres: 18,
  searchRings: 220,
  searchRingMetres: 6,
  viewMetres: 12,
} as const;

export const LIGHTHOUSE_PAINT = {
  pale: [0.92, 0.9, 0.86],
  band: [0.78, 0.22, 0.2],
  glow: [9, 5.5, 2.2],
  course: 0.5,
} as const;

const FULL_TURN = Math.PI * 2;
const CELL = RUINS.cell;

export function lighthouseWallHeight(): number {
  return LIGHTHOUSE.treads * LIGHTHOUSE.rise;
}

export function lighthouseLantern(): { readonly from: number; readonly to: number } {
  const from = lighthouseWallHeight() + LIGHTHOUSE.lanternAbove;
  return { from, to: from + LIGHTHOUSE.lanternHeight };
}

function treadOf(x: number, z: number): number {
  const turn = Math.atan2(x, z);
  const share = (turn < 0 ? turn + FULL_TURN : turn) / FULL_TURN;
  return Math.floor(share * LIGHTHOUSE.treads + 0.5) % LIGHTHOUSE.treads;
}

function columnAt(x: number, z: number): Block | null {
  const [midX, midZ] = [x + CELL / 2, z + CELL / 2];
  const far = Math.hypot(midX, midZ);
  const column = (top: number, bottom = -RUINS.buried): Block => ({ min: [x, bottom, z], max: [x + CELL, top, z + CELL] });
  const wallFrom = LIGHTHOUSE.outerRadius - LIGHTHOUSE.wallThickness;
  const inDoorway = Math.abs(midX) < LIGHTHOUSE.doorHalfWidth && midZ > 0;
  if (far >= LIGHTHOUSE.outerRadius) return null;
  if (far >= wallFrom) return inDoorway ? column(lighthouseWallHeight(), LIGHTHOUSE.doorHeight) : column(lighthouseWallHeight());
  if (far >= wallFrom - LIGHTHOUSE.stairWidth) {
    const tread = treadOf(midX, midZ);
    return tread === 0 || inDoorway ? null : column(tread * LIGHTHOUSE.rise);
  }
  return far < LIGHTHOUSE.columnRadius ? column(lighthouseLantern().from) : null;
}

function crown(): readonly Block[] {
  const lantern = lighthouseLantern();
  const slab = (half: number, bottom: number, top: number): Block => ({ min: [-half, bottom, -half], max: [half, top, half] });
  return [
    slab(LIGHTHOUSE.lanternHalf, lantern.from, lantern.to),
    slab(LIGHTHOUSE.roofHalf, lantern.to, lantern.to + LIGHTHOUSE.roofThickness),
    slab(LIGHTHOUSE.lanternHalf, lantern.to + LIGHTHOUSE.roofThickness, lantern.to + LIGHTHOUSE.roofThickness * 2),
  ];
}

export function lighthouseBlocks(): readonly Block[] {
  const cells = Math.ceil(LIGHTHOUSE.outerRadius / CELL);
  const columns: Block[] = [];
  for (let i = -cells; i < cells; i++) {
    for (let k = -cells; k < cells; k++) {
      const block = columnAt(i * CELL, k * CELL);
      if (block) columns.push(block);
    }
  }
  return [...columns, ...crown()];
}

const BLOCKS = lighthouseBlocks();

export function lighthouseNear(home: Vec3, radiusUnder: (direction: Vec3) => number): Ruin | null {
  const sea = PLANET.radius + TERRAIN.seaLevel;
  const onShore = (direction: Vec3): boolean => {
    const here = radiusUnder(direction);
    if (here < sea + LIGHTHOUSE.shoreAbove || here > sea + LIGHTHOUSE.shoreBelow) return false;
    if (!ringAround(direction, LIGHTHOUSE.outerRadius, 8).every((around) => Math.abs(radiusUnder(around) - here) < LIGHTHOUSE.flatWithin)) return false;
    return ringAround(direction, LIGHTHOUSE.seaWithinMetres, 12).some((around) => radiusUnder(around) < sea);
  };
  const site = nearestWhere(home, onShore, LIGHTHOUSE.searchRings, LIGHTHOUSE.searchRingMetres);
  if (!site) return null;
  return { ...ruinOn(scale(site, radiusUnder(site)), scale(home, radiusUnder(home))), blocks: BLOCKS, look: 'banded' };
}
