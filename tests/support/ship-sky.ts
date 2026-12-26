/** @central The sky the flock is flown through in tests: the real tree and whales, whales brought down to the height of the ships, and a flight that is watched at every step. */
import { askedForStunt, createShipFlock, FLOCK, type FlockSurroundings, type ShipFlock, stepShipFlock, STUNT } from '../../src/engine/life/index.ts';
import { scale, type Vec3 } from '../../src/engine/math/vec3.ts';
import { treeSiteOn } from '../../src/engine/world/glow-tree.ts';
import { SHIP_REACH } from '../../src/engine/world/ship.ts';
import { FIRST_HOME } from '../../src/engine/world/sky.ts';
import { type Whale, WHALES } from '../../src/engine/world/space-whale.ts';
import { PLANET, WORLD_SEED } from '../../src/engine/world/terrain-params.ts';
import { treeRooms } from '../../src/engine/world/tree-room.ts';
import { sunLine, whaleRooms } from '../../src/engine/world/whale-room.ts';

export const STEP = 1 / 60;
export const HOME: Vec3 = scale(FIRST_HOME, PLANET.radius + 10);
const TREE = treeRooms(treeSiteOn(WORLD_SEED, { under: () => ({ radius: PLANET.radius + 12 }) }));
export const LOW_WHALES: readonly Whale[] = WHALES.map((whale, index) => ({ ...whale, altitude: FLOCK.overheadHeights[1] + index * 25 }));
export const HULL = FLOCK.scale * SHIP_REACH;
export const MOST_PULL = 230;
const EAGER_SPELL = 40;

export const around = (seconds: number, viewer: Vec3, whales: readonly Whale[]): FlockSurroundings => ({ seconds, viewer, closed: [...TREE, ...whaleRooms(seconds, whales)], shunned: sunLine(viewer, seconds, whales), closingSoon: whaleRooms(seconds + STUNT.longestSeconds, whales) });

export interface Watched {
  readonly flock: ShipFlock;
  readonly before: ShipFlock;
  readonly now: FlockSurroundings;
}

export interface Flown {
  readonly start: number;
  readonly seconds: number;
  readonly viewer?: Vec3;
  readonly whales?: readonly Whale[];
  readonly eager?: boolean;
  readonly stunts?: number;
}

export function fly({ start, seconds, viewer = HOME, whales = WHALES, eager = false }: Flown, watch: (moment: Watched) => void): void {
  let flock = createShipFlock(around(start, viewer, whales));
  for (let step = 1; step <= seconds / STEP; step++) {
    const now = around(start + step * STEP, viewer, whales);
    const before = eager && step * STEP % (2 * EAGER_SPELL) < EAGER_SPELL && !flock.stunt ? askedForStunt(flock) : flock;
    flock = stepShipFlock(before, now, STEP);
    watch({ flock, before, now });
  }
}

export const pairs = <T>(items: readonly T[]): readonly (readonly [T, T])[] => items.flatMap((item, index) => items.slice(index + 1).map((other) => [item, other] as const));
