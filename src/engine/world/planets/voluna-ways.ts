/** @central The ways of Voluna: where the paths of its woods begin, and the great bridge that carries the road over the rift of the stone roots. The road comes out of the wood, swings over the lawn of the plateau to the western gate, and goes on from the eastern one. Places by the great rift are metres across and inward from its head, as in roots/gorge.ts. */
import { scale, type Vec3 } from '../../math/vec3.ts';
import { type Bridge, bridgeBetween, MASONRY } from '../bridges/index.ts';
import { gradientNoise3, smoothstep } from '../noise.ts';
import type { Frame } from '../planet-sky.ts';
import type { PlanetRecipe, Reading } from '../planet-recipe.ts';
import type { RiverLand } from '../rivers/index.ts';
import { plainAt } from '../roots/gorge.ts';
import { PLATEAU_BALL, wayTo } from '../roots/salar.ts';
import { type TrailLand, trailsIn } from '../trails/index.ts';

export const VOLUNA_TRAILS = { offRoots: 14, overSea: 0.6 } as const;

export const GREAT_BRIDGE = { inward: 600, across: [-214, 150], deep: 170 } as const;

export const GREAT_ROAD = { every: 1.15, spotted: 3.5, swings: 26, swingMetres: 120, salt: 590, west: [-534, 744], east: [470, 690] } as const;

type Spot = readonly [across: number, inward: number];

const onLawn = (rift: Frame, [x, z]: Spot): Vec3 => scale(wayTo(rift, x, z), PLATEAU_BALL + plainAt(x, z));

export function greatBridgeIn(rift: Frame): Bridge {
  const { inward, across: [west, east], deep } = GREAT_BRIDGE;
  return bridgeBetween(onLawn(rift, [west, inward]), onLawn(rift, [east, inward]), deep);
}

function swingingTo(from: Spot, to: Spot, salt: number): readonly Spot[] {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(dx, dz);
  const count = Math.round(long / GREAT_ROAD.every);
  return Array.from({ length: count + 1 }, (_, index) => {
    const share = index / count;
    const eased = smoothstep(0, 0.25, share) * (1 - smoothstep(0.75, 1, share));
    const aside = 2 * GREAT_ROAD.swings * eased * gradientNoise3((share * long) / GREAT_ROAD.swingMetres, 0.5, 0.5, salt);
    return [from[0] + dx * share - (dz / long) * aside, from[1] + dz * share + (dx / long) * aside];
  });
}

const greatRoads = (): readonly (readonly Spot[])[] => {
  const { inward, across: [west, east] } = GREAT_BRIDGE;
  return [swingingTo([west, inward], GREAT_ROAD.west, GREAT_ROAD.salt), swingingTo([east, inward], GREAT_ROAD.east, GREAT_ROAD.salt + 1)];
};

export function greatWaySpots(): readonly Spot[] {
  const { inward, across: [west, east] } = GREAT_BRIDGE;
  const steps = Math.ceil((east - west) / GREAT_ROAD.spotted);
  const over = Array.from({ length: steps + 1 }, (_, step): Spot => [west + ((east - west) * step) / steps, inward]);
  const apart = Math.round(GREAT_ROAD.spotted / GREAT_ROAD.every);
  return [...over, ...greatRoads().flatMap((spots) => spots.filter((_, index) => index % apart === 0))];
}

const greatRoadIn = (rift: Frame): readonly (readonly Vec3[])[] => greatRoads().map((spots) => spots.slice(Math.ceil(MASONRY.road.apron.long / GREAT_ROAD.every)).map((spot) => onLawn(rift, spot)));

export interface VolunaWays {
  readonly rift: Frame;
  readonly metresOut: (up: Vec3) => number;
  readonly startsAt: (seed: number) => Vec3;
  readonly rivers: RiverLand;
  readonly clearings: Reading;
}

export const volunaTrails = ({ rift, metresOut, startsAt, rivers, clearings }: VolunaWays, ground: Pick<PlanetRecipe, 'terrain' | 'landforms'>): TrailLand =>
  trailsIn({ startsAt, clearings, isOpen: (up) => metresOut(up) > VOLUNA_TRAILS.offRoots, overHeight: ground.terrain.seaLevel + VOLUNA_TRAILS.overSea, great: { bridge: greatBridgeIn(rift), roads: greatRoadIn(rift) } }, rivers, ground);
