/** @central The ways of Voluna: where its small rifts may open, where the paths of its woods begin, and the great bridge that carries the road over the rift of the stone roots. The road comes out of the wood, swings over the lawn of the plateau to the western gate, and goes on from the eastern one. Places by the great rift are metres across and inward from its head, as in roots/gorge.ts. */
import { scale, type Vec3 } from '../../math/vec3.ts';
import { type Bridge, bridgeBetween } from '../bridges/index.ts';
import { gradientNoise3, smoothstep } from '../noise.ts';
import type { Frame } from '../planet-sky.ts';
import type { PlanetRecipe, Reading } from '../planet-recipe.ts';
import { riftsLand, type RiftsLand } from '../rifts-land.ts';
import type { RiverLand } from '../rivers/index.ts';
import { plainAt } from '../roots/gorge.ts';
import { PLATEAU_BALL, wayTo } from '../roots/salar.ts';
import { type TrailLand, trailsIn } from '../trails/index.ts';

export const VOLUNA_RIFTS = { half: 24, deep: 26, wall: 10, lineMetres: 340, openMetres: 280, opens: [0.04, 0.4], salt: 664 } as const;

export const VOLUNA_TRAILS = { offRoots: 14, overSea: 0.6 } as const;

export const GREAT_BRIDGE = { inward: 600, across: [-196, 138], deep: 170 } as const;

export const GREAT_ROAD = { every: 1.15, swings: 26, swingMetres: 120, salt: 590, west: [-534, 744], east: [470, 690] } as const;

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

function greatRoadIn(rift: Frame): readonly (readonly Vec3[])[] {
  const { inward, across: [west, east] } = GREAT_BRIDGE;
  return [swingingTo([west, inward], GREAT_ROAD.west, GREAT_ROAD.salt), swingingTo([east, inward], GREAT_ROAD.east, GREAT_ROAD.salt + 1)].map((spots) => spots.map((spot) => onLawn(rift, spot)));
}

export const volunaRifts = (radius: number, where: Reading): RiftsLand => riftsLand(VOLUNA_RIFTS, radius, where);

export interface VolunaWays {
  readonly rift: Frame;
  readonly metresOut: (up: Vec3) => number;
  readonly startsAt: (seed: number) => Vec3;
  readonly rivers: RiverLand;
  readonly rifts: RiftsLand;
  readonly clearings: Reading;
}

export const volunaTrails = ({ rift, metresOut, startsAt, rivers, rifts, clearings }: VolunaWays, ground: Pick<PlanetRecipe, 'terrain' | 'landforms'>): TrailLand =>
  trailsIn({ startsAt, clearings, isOpen: (up) => metresOut(up) > VOLUNA_TRAILS.offRoots, overHeight: ground.terrain.seaLevel + VOLUNA_TRAILS.overSea, great: { bridge: greatBridgeIn(rift), roads: greatRoadIn(rift) } }, { rivers, rifts }, ground);
