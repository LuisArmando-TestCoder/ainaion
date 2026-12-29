/** @central Where the refrain may be looked for. Each kind of place is told to writing/bare-walls.ts as a context: what is solid there, what is already taken, and where people stand. The walls themselves are found, never named. A new kind of place needs a context here and its measures in REFRAIN_PLACES. */
import type { Vec3 } from '../../math/vec3.ts';
import { wayPoints } from '../cave/cave-plan.ts';
import type { CaveShape } from '../cave/cave-shape.ts';
import { turfAt } from '../cave/cave-turf.ts';
import type { WallSign } from '../script/wall-sign.ts';
import { ceilingOver, GALLERY, GALLERY_LEFT, type GalleryPlan } from '../cave/gallery-plan.ts';
import { aimedAt, carvingWallIn, isOnPanel } from '../roots/carving.ts';
import type { RootShape } from '../roots/root-shape.ts';
import { floorAt, isOpenFloor, pierStandsNear, type SanctuaryPlan, stoneFills } from '../sanctuary-plan.ts';
import { REFRAIN } from '../script/refrain.ts';
import { FULL_TURN } from '../turns.ts';
import { besideSigns, rulesWith, type WallContext, writeOnBareWalls, type Writing } from '../writing/bare-walls.ts';
import { REFRAIN_PLACES } from './refrain-places.ts';

const READERS = { ruinEvery: 4, apartFromPiers: 0.35, roomOf: 1.6, caveFromMouth: 12, apartFromSigns: 1.5, lowTurf: 0.1 } as const;

export function ruinContext(plan: SanctuaryPlan): WallContext {
  const rings = [...plan.walks.map(([from, to]) => (from + to) / 2), ...plan.halls.map(({ middle }) => middle)];
  const readers = rings.flatMap((radius) => {
    const count = Math.round((FULL_TURN * radius) / READERS.ruinEvery);
    return Array.from({ length: count }, (_, step) => (step / count) * FULL_TURN)
      .filter((angle) => isOpenFloor(plan, radius, angle, 0.5))
      .map((angle): Vec3 => [radius * Math.cos(angle), floorAt(plan, radius), radius * Math.sin(angle)]);
  });
  return { readers, isSolid: ([x, y, z]) => stoneFills(plan, Math.hypot(x, z), Math.atan2(z, x), y), isTaken: ([x, , z]) => pierStandsNear(plan, Math.hypot(x, z), Math.atan2(z, x), READERS.apartFromPiers), isMirrored: true };
}

export function caveContext(shape: CaveShape, signs: readonly WallSign[]): WallContext {
  const readers = wayPoints(shape.plan).filter(([, , z]) => z > READERS.caveFromMouth);
  const isSolid = ([x, y, z]: Vec3): boolean => {
    const column = shape.column(x, z);
    return !column || shape.rock(column, y) > 0;
  };
  const isBesideSigns = besideSigns(signs, READERS.apartFromSigns);
  return { readers, isSolid, isTaken: (spot) => turfAt(shape, spot[0], spot[2]) > READERS.lowTurf || isBesideSigns(spot), isMirrored: false };
}

export function galleryContext({ walls, slots }: GalleryPlan, signs: readonly WallSign[]): WallContext {
  const { cell, side, wall, workReach } = GALLERY;
  const readers = Array.from({ length: side * side }, (_, index): Vec3 => [GALLERY_LEFT + ((index % side) + 0.5) * cell, 0, (Math.floor(index / side) + 0.5) * cell]);
  const isSolid = ([x, y, z]: Vec3): boolean =>
    y < 0 || y > ceilingOver(z) || walls.some(({ fromX, fromZ, toX, toZ }) => x > Math.min(fromX, toX) - wall / 2 && x < Math.max(fromX, toX) + wall / 2 && z > Math.min(fromZ, toZ) - wall / 2 && z < Math.max(fromZ, toZ) + wall / 2);
  const isBesideSigns = besideSigns(signs, READERS.apartFromSigns);
  const isTaken = (spot: Vec3): boolean => slots.some(({ at, scale }) => Math.hypot(at[0] - spot[0], at[2] - spot[2]) < workReach * scale) || isBesideSigns(spot);
  return { readers, isSolid, isTaken, isMirrored: false };
}

export function roomsContext({ stone, plan: { rooms } }: Pick<RootShape, 'stone' | 'plan'>, signs: readonly WallSign[]): WallContext {
  const readers = rooms.flatMap(({ hollow: { heart: [x, y, z] } }) => [0, 1, 2, 3].map((quarter): Vec3 => {
    const angle = (quarter * FULL_TURN) / 4;
    return [x + READERS.roomOf * Math.cos(angle), y, z + READERS.roomOf * Math.sin(angle)];
  }));
  const panels = rooms.filter(({ hollow }) => hollow.opening).map((room) => ({ wall: carvingWallIn(room), eye: room.hollow.heart, reach: room.hollow.radius + 1 }));
  const isOnCarving = (spot: Vec3): boolean => panels.some(({ wall, eye, reach }) => {
    const way: Vec3 = [spot[0] - eye[0], spot[1] - eye[1], spot[2] - eye[2]];
    const aimed = Math.hypot(...way) < reach ? aimedAt(wall, eye, way) : undefined;
    return aimed !== undefined && isOnPanel(aimed.at);
  });
  const isBesideSigns = besideSigns(signs, READERS.apartFromSigns / 2);
  return { readers, isSolid: (spot) => stone(...spot) > 0, isTaken: (spot) => isOnCarving(spot) || isBesideSigns(spot), isMirrored: false };
}

const onRuins = new WeakMap<SanctuaryPlan, readonly Writing[]>();

export function refrainOnRuin(plan: SanctuaryPlan): readonly Writing[] {
  const known = onRuins.get(plan) ?? writeOnBareWalls(REFRAIN, ruinContext(plan), rulesWith({ ...REFRAIN_PLACES.ruins, seed: plan.seed }));
  onRuins.set(plan, known);
  return known;
}

export const refrainInCaves = (shape: CaveShape, signs: readonly WallSign[]): readonly Writing[] => writeOnBareWalls(REFRAIN, caveContext(shape, signs), rulesWith(REFRAIN_PLACES.caves));
export const refrainInGallery = (plan: GalleryPlan, signs: readonly WallSign[]): readonly Writing[] => writeOnBareWalls(REFRAIN, galleryContext(plan, signs), rulesWith(REFRAIN_PLACES.gallery));
export const refrainInRooms = (shape: Pick<RootShape, 'stone' | 'plan'>, signs: readonly WallSign[]): readonly Writing[] => writeOnBareWalls(REFRAIN, roomsContext(shape, signs), rulesWith(REFRAIN_PLACES.rooms));
