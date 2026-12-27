/** @central The caves as the being meets them. Under the hill the ground is the floor of the caves, and past the last hall the flat floor and straight walls of the white rooms; on the land the outcrop adds its rock and its throat to the ground that is there. The being is attended to before each step, because the caves hang over the very land they open in and only the being's own height tells the two apart. The floating book is walked around only while it floats: once it is taken, its place is open floor. */
import { length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { BOOK, bookHome, isInBook } from '../world/cave/cave-book.ts';
import { caveFloorAt, caveRoofAt, type CaveFloor, shareInAir } from '../world/cave/cave-floor.ts';
import { CAVE_MOUTH, moundRock, mouthFloor, mouthRock } from '../world/cave/cave-mouth.ts';
import type { Spot } from '../world/cave/cave-plan.ts';
import { cavePools, POOL_SHORE } from '../world/cave/cave-view.ts';
import type { CaveShape } from '../world/cave/cave-shape.ts';
import { CAVE_SPACE, type CaveSpace } from '../world/cave/cave-space.ts';
import { ceilingOver, galleryClearance, type GalleryPlan } from '../world/cave/gallery-plan.ts';
import type { Sight } from '../world/voxel-sight.ts';
import { type CaveDrips, createCaveDrips, type FallingDrops } from './cave-drips.ts';
import type { Halls } from '../life/monster.ts';
import type { Ground, WalkerState } from './walker.ts';

export const CAVERN = {
  wallRises: 9,
  shoulder: 0.28,
  outcrop: { step: 0.4, halvings: 5, top: 13, headroom: 1.9, startsAt: 1.1, cell: 0.25, near: 26, shutUntilOpen: -0.6 },
  lookStep: 0.3,
  poolWithin: 5,
} as const;

export interface Drip {
  readonly position: Vec3;
  readonly strength: number;
  readonly waterDepth: number;
}

export interface Caverns {
  readonly open: (floor: CaveFloor) => void;
  readonly isOpen: () => boolean;
  readonly attend: (position: Vec3) => void;
  readonly leave: () => void;
  readonly holds: (position: Vec3) => boolean;
  readonly isBeneath: () => boolean;
  readonly dripped: (being: Vec3, seconds: number) => readonly Drip[];
  readonly falling: (sinceStep: number) => FallingDrops | undefined;
  readonly withCaves: (land: Ground, standing?: () => Vec3) => Ground;
  readonly halls: Halls;
  readonly holdsRock: (point: Vec3) => boolean;
  readonly sight: (open: Sight) => Sight;
  readonly placeAt: (at: readonly [x: number, z: number]) => Vec3 | undefined;
  readonly landOf: (position: Vec3) => Vec3;
  readonly kept?: (walker: WalkerState) => WalkerState;
}

export function createCaverns(space: CaveSpace, shape: CaveShape, gallery: GalleryPlan, isBookFloating: () => boolean = () => true): Caverns {
  const { plan } = shape;
  const { centre, reach } = CAVE_MOUTH;
  const outcropReach = Math.max(...reach) + Math.hypot(centre[0], centre[2]) + 3;
  let floor: CaveFloor | undefined;
  const pools = cavePools(plan);
  const book = bookHome(shape);
  const isBookAt = (x: number, z: number): boolean => isInBook([x, 0, z], book) && isBookFloating();
  let isBeneath = false;
  let waterLevel = -Infinity;
  let drips: CaveDrips | undefined;
  const outcrop = new Map<number, number>();

  const inRooms = (x: number, z: number): Spot | undefined => (z >= plan.gallery[2] - 0.5 ? [x - plan.gallery[0], 0, z - plan.gallery[2]] : undefined);
  const heightUnder = (x: number, z: number): number => {
    const room = inRooms(x, z);
    const wall = plan.gallery[1] + CAVERN.wallRises;
    if (room) return galleryClearance(gallery, room[0], room[2]) < CAVERN.shoulder ? wall : plan.gallery[1];
    const under = floor && caveFloorAt(floor, x, z);
    if (under !== undefined) return isBookAt(x, z) ? under + CAVERN.wallRises : under;
    return z < 1.5 ? 0 : (shape.column(x, z)?.floor ?? 0) + CAVERN.wallRises;
  };

  const highestRock = (x: number, z: number): number => {
    const { step, halvings, top, headroom, startsAt } = CAVERN.outcrop;
    const rock = mouthRock(shape, x, z);
    const column = shape.column(x, z);
    const refined = (air: number, solid: number): number => {
      let [open, shut] = [air, solid];
      for (let halving = 0; halving < halvings; halving++) {
        const middle = (open + shut) / 2;
        if (rock(middle) > 0) shut = middle;
        else open = middle;
      }
      return open;
    };
    if (column && z < CAVE_MOUTH.closesTo) {
      const middle = mouthFloor(column.floor, z) + startsAt;
      if (rock(middle) <= 0 && moundRock(x, middle + headroom, z) > -1.5) {
        let low = middle;
        while (rock(low) <= 0 && low > middle - 3) low -= step;
        let high = middle;
        while (rock(high) <= 0 && high < middle + headroom) high += step;
        if (high - low >= headroom) return rock(low) > 0 ? refined(low + step, low) : -Infinity;
      }
    }
    for (let y: number = top; y > -2; y -= step) if (rock(y) > 0) return refined(y + step, y);
    return -Infinity;
  };
  const outcropAt = (x: number, z: number): number => {
    const { cell } = CAVERN.outcrop;
    const at = (column: number, row: number): number => {
      const key = (row + 512) * 1024 + column + 512;
      const known = outcrop.get(key);
      if (known !== undefined) return known;
      const height = highestRock(column * cell, row * cell);
      outcrop.set(key, height);
      return height;
    };
    const [u, v] = [x / cell, z / cell];
    const [column, row] = [Math.floor(u), Math.floor(v)];
    const [a, b, c, d] = [at(column, row), at(column + 1, row), at(column, row + 1), at(column + 1, row + 1)];
    if (Math.min(a, b, c, d) === -Infinity) return Math.max(a, b, c, d);
    const [s, t] = [u - column, v - row];
    return (a + (b - a) * s) * (1 - t) + (c + (d - c) * s) * t;
  };

  const landUnder = (direction: Vec3, radius: number): number => {
    if (!floor) return radius;
    const up = normalize(direction);
    const [x, y, z] = space.mouthLocalOf(scale(up, radius));
    if (Math.hypot(x, y, z) > outcropReach) return radius;
    const height = outcropAt(x, z);
    return height === -Infinity ? radius : Math.max(radius, length(space.mouthWorldOf([x, height, z])));
  };
  const beneath = (direction: Vec3): number => {
    const [x, , z] = space.localOf(scale(normalize(direction), CAVE_SPACE.radius));
    return CAVE_SPACE.radius + heightUnder(x, z);
  };

  const levelOver = ([x, y, z]: Spot): number => {
    const pool = pools.find(({ at, radius }) => Math.hypot(at[0] - x, at[2] - z) < radius * POOL_SHORE && Math.abs(at[1] - y) < CAVERN.poolWithin);
    return pool ? CAVE_SPACE.radius + pool.at[1] : -Infinity;
  };

  const isAir = (x: number, y: number, z: number): boolean => {
    const room = inRooms(x, z);
    if (room) return y > plan.gallery[1] && y < plan.gallery[1] + ceilingOver(room[2]) && galleryClearance(gallery, room[0], room[2]) > 0;
    if (z < 0.6) return true;
    const low = floor && caveFloorAt(floor, x, z);
    return low !== undefined && y >= low && y <= caveRoofAt(floor!, x, z)! && !(y < low + BOOK.blocks.height && isBookAt(x, z));
  };

  return {
    open: (laid) => {
      floor = laid;
      drips = createCaveDrips(plan, laid);
    },
    isOpen: () => floor !== undefined,
    attend: (position) => {
      isBeneath = space.holds(position);
      waterLevel = isBeneath ? levelOver(space.localOf(position)) : -Infinity;
    },
    leave: () => {
      isBeneath = false;
    },
    holds: space.holds,
    isBeneath: () => isBeneath,
    dripped: (being, seconds) => (isBeneath && drips ? drips.step(space.localOf(being), seconds) : []).map(({ at, ...landing }) => ({ ...landing, position: space.worldOf(at) })),
    falling: (sinceStep) => (isBeneath ? drips?.falling(sinceStep) : undefined),
    withCaves: (land, standing) => {
      const isUnder = (): boolean => (standing ? space.holds(standing()) : isBeneath);
      const levelNow = (): number => (standing ? levelOver(space.localOf(standing())) : waterLevel);
      return {
        ...land,
        get sea() {
          return isUnder() ? levelNow() : (land.sea ?? -Infinity);
        },
        under: (direction) => (isUnder() ? { radius: beneath(direction) } : { radius: landUnder(direction, land.under(direction).radius) }),
        looseAt: (direction) => (isUnder() ? 0 : (land.looseAt?.(direction) ?? 0)),
        kindAt: (direction) => {
          if (isUnder()) return 'rock';
          const radius = land.under(direction).radius;
          return landUnder(direction, radius) > radius ? 'rock' : (land.kindAt?.(direction) ?? 'rock');
        },
      };
    },
    halls: { holds: space.holds, under: (direction) => ({ radius: beneath(direction) }), waterRadius: 0 },
    holdsRock: (point) => {
      if (!floor) return false;
      const [x, y, z] = space.mouthLocalOf(point);
      return Math.hypot(x, y, z) < outcropReach && mouthRock(shape, x, z)(y) > 0;
    },
    sight: (open) => {
      const clearShare: Sight['clearShare'] = (from, to) => (space.holds(from) ? shareInAir(isAir, space.localOf(from), space.localOf(to), CAVERN.lookStep) : open.clearShare(from, to));
      return { clearShare, clear: (from, to) => clearShare(from, to) === 1 };
    },
    placeAt: ([x, z]) => {
      const height = heightUnder(x, z);
      return floor ? space.worldOf([x, height, z]) : undefined;
    },
    landOf: (position) => (space.holds(position) ? space.mouthFoot : position),
  };
}
