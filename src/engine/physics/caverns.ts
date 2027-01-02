/** @central The caves as the being meets them. Under the hill the ground is the floor of the caves, and past the last hall the flat floor and straight walls of the white rooms. They lie as deep under Voluna as the pass that leads to them, and pull as weakly as the depth there says. The being is attended to before each step, because the caves hang over the very land they open in and only the being's own height tells the two apart. Whoever is found inside the rock, because the caves were another shape when they left, is set down on the nearest step of the way. The floating book is walked around only while it floats: once it is taken, its place is open floor. */
import { type Footing, isWithin, type LayeredBody } from '../mappings/collision/index.ts';
import type { Accepting } from '../mappings/levels/index.ts';
import type { BuiltFrame } from '../world/bridges/bridge-ground.ts';
import { type RestingPlace, restsInBent } from '../world/resting-places.ts';
import { length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { PURE } from '../world/ground-kind.ts';
import { bookHome, isInBook } from '../world/cave/cave-book.ts';
import { caveFloorAt, caveRoofAt, type CaveFloor, shareInAir, slotUnder } from '../world/cave/cave-floor.ts';
import { type Spot, wayPoints } from '../world/cave/cave-plan.ts';
import { cavePools, POOL_SHORE } from '../world/cave/cave-view.ts';
import type { CaveShape } from '../world/cave/cave-shape.ts';
import { CAVE_SPACE, type CaveSpace } from '../world/cave/cave-space.ts';
import { bodyOfRooms, type LaidRoom, type RoomBodies } from '../world/cave/lantern-room.ts';
import { ceilingOver, galleryClearance, type GalleryPlan } from '../world/cave/gallery-plan.ts';
import type { Sight } from '../world/voxel-sight.ts';
import { type CaveDrips, createCaveDrips, type FallingDrops } from './cave-drips.ts';
import type { Halls } from '../life/monster.ts';
import { solidIn, stonesWhile, woodWhile } from './surface.ts';
import { gravityOf, type Ground, type WalkerState } from './walker.ts';
import { weightAt } from '../gravity/pull.ts';
import { VOLUNA_MASS } from '../world/planets/voluna.ts';
import { planRoots } from '../world/roots/root-plan.ts';
import { ROOT_SPACE } from '../world/roots/root-space.ts';

export const CAVERN = {
  wallRises: 9,
  shoulder: 0.28,
  lookStep: 0.3,
  poolWithin: 5,
  buried: 0.8,
  mouth: { behind: 0.6, half: 1.5 },
} as const;

export interface Drip {
  readonly position: Vec3;
  readonly strength: number;
  readonly waterDepth: number;
}

export interface CaveFittings {
  readonly rooms: readonly LaidRoom[];
  readonly accepts: readonly Accepting[];
  readonly firmOver?: ReadonlyMap<number, number>;
}

export interface Caverns {
  readonly open: (floor: CaveFloor, { rooms, accepts }?: CaveFittings) => void;
  readonly rests: () => readonly RestingPlace[];
  readonly isOpen: () => boolean;
  readonly attend: (position: Vec3) => void;
  readonly arrive?: (position: Vec3) => void;
  readonly leave: () => void;
  readonly holds: (position: Vec3) => boolean;
  readonly isBeneath: () => boolean;
  readonly dripped: (being: Vec3, seconds: number) => readonly Drip[];
  readonly falling: (sinceStep: number) => FallingDrops | undefined;
  readonly withCaves: (land: Ground, standing?: () => Vec3, isThere?: (position: Vec3) => boolean) => Ground;
  readonly halls: Halls;
  readonly sight: (open: Sight) => Sight;
  readonly placeAt: (at: readonly [x: number, z: number]) => Vec3 | undefined;
  readonly kept?: (walker: WalkerState) => WalkerState;
  readonly floorMoves?: (standing: Vec3) => Vec3 | undefined;
}

export interface StandingThings extends Footing, Pick<LayeredBody, 'outside'> {}

export interface Underground extends Caverns {
  readonly holdsRock: (point: Vec3) => boolean;
  readonly landOf: (position: Vec3) => Vec3;
}

export function createCaverns(space: CaveSpace, shape: CaveShape, gallery: GalleryPlan, isBookFloating: () => boolean = () => true, things?: StandingThings): Caverns {
  const { plan } = shape;
  let floor: CaveFloor | undefined;
  let firmOver: ReadonlyMap<number, number> = new Map();
  let furnished: RoomBodies | undefined;
  let rests: readonly RestingPlace[] = [];
  const frameAt = (at: Spot): BuiltFrame => {
    const foot = space.worldOf(at);
    return { foot, up: normalize(foot), ahead: space.across, aside: space.inward };
  };
  const pools = cavePools(plan);
  const book = bookHome(shape);
  const isBookAt = (x: number, z: number): boolean => isInBook([x, 0, z], book) && isBookFloating();
  const doorRadius = ROOT_SPACE.radius + planRoots().pass[1];
  const underVoluna = (position: Vec3): number => doorRadius + length(position) - CAVE_SPACE.radius;
  let isBeneath = false;
  let here: Vec3 = frameAt([0, 0, 0]).foot;
  let waterLevel = -Infinity;
  let drips: CaveDrips | undefined;

  const inRooms = (x: number, z: number): Spot | undefined => (z >= plan.gallery[2] - 0.5 ? [x - plan.gallery[0], 0, z - plan.gallery[2]] : undefined);
  const heightUnder = (x: number, z: number): number => {
    const room = inRooms(x, z);
    const wall = plan.gallery[1] + CAVERN.wallRises;
    if (room) return galleryClearance(gallery, room[0], room[2]) < CAVERN.shoulder || isBookAt(x, z) ? wall : plan.gallery[1];
    const under = floor && caveFloorAt(floor, x, z);
    if (under !== undefined) return furnished?.topAt(x, z, under) ?? under;
    return z < 1.5 ? 0 : (shape.column(x, z)?.floor ?? 0) + CAVERN.wallRises;
  };

  const isRockAt = (x: number, z: number): boolean => !inRooms(x, z) && heightUnder(x, z) > (shape.column(x, z)?.floor ?? 0) + CAVERN.wallRises / 2;
  const isInRock = ([x, , z]: Spot): boolean => isRockAt(x, z) && [-1, 1].every((side) => isRockAt(x + side * CAVERN.buried, z) && isRockAt(x, z + side * CAVERN.buried));
  const way = wayPoints(plan);
  const nearestOnWay = ([x, , z]: Spot): Spot => way.reduce((best, next) => (Math.hypot(next[0] - x, next[2] - z) < Math.hypot(best[0] - x, best[2] - z) ? next : best));

  const beneath = (direction: Vec3): number => {
    const [x, , z] = space.localOf(scale(normalize(direction), CAVE_SPACE.radius));
    return CAVE_SPACE.radius + heightUnder(x, z);
  };

  const roamedUnder = (direction: Vec3): number => {
    const [x, , z] = space.localOf(scale(normalize(direction), CAVE_SPACE.radius));
    const firm = floor && firmOver.get(slotUnder(floor, x, z));
    return Math.max(beneath(direction), CAVE_SPACE.radius + (firm ?? -Infinity));
  };

  const underfoot = (direction: Vec3, standing: Vec3): number => {
    const bare = beneath(direction);
    return Math.max(bare, things?.topOver(scale(normalize(direction), bare), standing) ?? -Infinity);
  };

  const levelOver = ([x, y, z]: Spot): number => {
    const pool = pools.find(({ at, radius }) => Math.hypot(at[0] - x, at[2] - z) < radius * POOL_SHORE && Math.abs(at[1] - y) < CAVERN.poolWithin);
    return pool ? CAVE_SPACE.radius + pool.at[1] : -Infinity;
  };

  const isRockIn = ([x, y, z]: Spot): boolean => {
    if (inRooms(x, z)) return !isAir(x, y, z) || isBookAt(x, z);
    const column = shape.column(x, z);
    return column === undefined || shape.rock(column, y) > 0 || (furnished?.holds([x, y, z]) ?? false);
  };

  const isAir = (x: number, y: number, z: number): boolean => {
    const room = inRooms(x, z);
    if (room) return y > plan.gallery[1] && y < plan.gallery[1] + ceilingOver(room[2]) && galleryClearance(gallery, room[0], room[2]) > 0;
    if (z < 0.6) return true;
    const low = floor && caveFloorAt(floor, x, z);
    return low !== undefined && y >= low && y <= caveRoofAt(floor!, x, z)!;
  };

  return {
    open: (laid, fittings) => {
      floor = laid;
      firmOver = fittings?.firmOver ?? firmOver;
      furnished = fittings && bodyOfRooms(fittings.rooms);
      rests = restsInBent(frameAt, fittings?.accepts ?? []);
      drips = createCaveDrips(plan, laid);
    },
    rests: () => rests,
    isOpen: () => floor !== undefined,
    attend: (position) => {
      isBeneath = space.holds(position);
      here = position;
      waterLevel = isBeneath ? levelOver(space.localOf(position)) : -Infinity;
    },
    leave: () => {
      isBeneath = false;
    },
    holds: space.holds,
    kept: (walker) => {
      if (!floor || !space.holds(walker.position)) return walker;
      const here = space.localOf(walker.position);
      const [x, y, z] = here;
      const { behind, half } = CAVERN.mouth;
      if (z >= -behind) return isInRock(here) ? { ...walker, position: space.worldOf(nearestOnWay(here)) } : walker;
      const at: Spot = [Math.max(-half, Math.min(half, x)), z < -behind - 1 ? 0 : Math.max(0, y), -behind];
      return { ...walker, position: space.worldOf(at) };
    },
    isBeneath: () => isBeneath,
    dripped: (being, seconds) => (isBeneath && drips ? drips.step(space.localOf(being), seconds) : []).map(({ at, ...landing }) => ({ ...landing, position: space.worldOf(at) })),
    falling: (sinceStep) => (isBeneath ? drips?.falling(sinceStep) : undefined),
    withCaves: (land, standing) => {
      const isUnder = (): boolean => (standing ? space.holds(standing()) : isBeneath);
      const isSolidOnLand = solidIn(land);
      const levelNow = (): number => (standing ? levelOver(space.localOf(standing())) : waterLevel);
      return {
        ...land,
        get sea() {
          return isUnder() ? levelNow() : (land.sea ?? -Infinity);
        },
        ...(land.wood && { wood: woodWhile(land.wood, () => !isUnder()) }),
        ...(land.stones && { stones: stonesWhile(land.stones, () => !isUnder()) }),
        under: (direction) => (isUnder() ? { radius: underfoot(direction, standing?.() ?? here) } : land.under(direction)),
        ...((things ?? land.freeAt) && { freeAt: (point, within) => (isUnder() ? (things?.outside(point, within) ?? Infinity) : (land.freeAt?.(point, within) ?? Infinity)) }),
        isOpenAir: (position) => !isUnder() && land.isOpenAir?.(position) !== false,
        pullAt: (position) => (isUnder() ? weightAt(VOLUNA_MASS, underVoluna(position)) : gravityOf(land, position)),
        looseAt: (direction) => (isUnder() ? 0 : (land.looseAt?.(direction) ?? 0)),
        isSolid: (point) => (isUnder() ? isRockIn(space.localOf(point)) || (things !== undefined && isWithin(things, point)) : isSolidOnLand(point)),
        mixAt: (direction) => (isUnder() ? PURE.rock : (land.mixAt?.(direction) ?? PURE.rock)),
      };
    },
    halls: { holds: space.holds, under: (direction) => ({ radius: roamedUnder(direction) }), waterRadius: 0 },
    sight: (open) => {
      const clearShare: Sight['clearShare'] = (from, to) => (space.holds(from) ? shareInAir(isAir, space.localOf(from), space.localOf(to), CAVERN.lookStep) : open.clearShare(from, to));
      return { clearShare, clear: (from, to) => clearShare(from, to) === 1 };
    },
    placeAt: ([x, z]) => {
      const height = heightUnder(x, z);
      return floor ? space.worldOf([x, height, z]) : undefined;
    },
  };
}
