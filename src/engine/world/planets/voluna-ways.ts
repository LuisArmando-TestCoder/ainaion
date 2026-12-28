/** @central The ways of Voluna: where the paths of its woods begin, and the great bridge that carries the road over the rift of the stone roots. The road comes out of the wood, swings over the lawn of the plateau to the western gate, and goes on from the eastern one. `isBuiltOn` tells whether stone of that bridge stands within so many metres of a place, where nothing may grow. Places by the great rift are metres across and inward from its head, as in roots/gorge.ts. */
import { add, dot, length, scale, type Vec3 } from '../../math/vec3.ts';
import { approachLong, type Bridge, bridgeBetween, columnsOf, landUnder, levelFor, masonryPlan, type PartColumns } from '../bridges/index.ts';
import { gradientNoise3, smoothstep } from '../noise.ts';
import type { Frame } from '../planet-sky.ts';
import type { PlanetRecipe, Reading } from '../planet-recipe.ts';
import type { RiverLand } from '../rivers/index.ts';
import { GORGE, plainAt } from '../roots/gorge.ts';
import { lipHeightAt, RIFT_LIPS } from '../roots/rift-lip.ts';
import { PLATEAU_BALL, RIFT_FRAME, wayTo } from '../roots/salar.ts';
import { type TrailLand, trailsIn } from '../trails/index.ts';

export const VOLUNA_TRAILS = { offRoots: 14, overSea: 0.6 } as const;

export const GREAT_BRIDGE = { inward: 600, across: [-214, 150], deep: 170, clears: { beyond: 8, within: 12 } } as const;

export const GREAT_ROAD = { every: 1.15, spotted: 3.5, swings: 26, swingMetres: 120, salt: 590, west: [-534, 744], east: [470, 690] } as const;

type Spot = readonly [across: number, inward: number];

const onLawn = (rift: Frame, [x, z]: Spot): Vec3 => scale(wayTo(rift, x, z), PLATEAU_BALL + plainAt(x, z));

function onBrink(rift: Frame, across: number): Vec3 {
  const { inward, across: [west, east], clears: { beyond, within } } = GREAT_BRIDGE;
  const out = Math.sign(across);
  const { half } = levelFor(east - west);
  const stops = (from: number, to: number): readonly number[] => Array.from({ length: Math.ceil((to - from) / RIFT_LIPS.every) + 1 }, (_, index) => Math.min(to, from + index * RIFT_LIPS.every));
  const [from, to] = [across - out * within, across + out * beyond].toSorted((one, other) => one - other) as [number, number];
  const highest = Math.max(...stops(from, to).flatMap((x) => stops(inward - half, inward + half).map((z) => lipHeightAt(x, z))));
  return scale(wayTo(rift, across, inward), PLATEAU_BALL + GORGE.rim + highest);
}

export function greatBridgeIn(rift: Frame): Bridge {
  const { across: [west, east], deep } = GREAT_BRIDGE;
  const bridge = bridgeBetween(onBrink(rift, west), onBrink(rift, east), deep);
  const { foot, ahead, up, aside } = bridge;
  return { ...bridge, landAt: (front, side) => {
    const at = add(foot, add(scale(ahead, front), scale(aside, side)));
    const wide = PLATEAU_BALL / dot(at, rift.up);
    const height = PLATEAU_BALL + GORGE.rim + lipHeightAt(dot(at, rift.across) * wide, dot(at, rift.inward) * wide);
    return (height * dot(at, up)) / length(at) - length(foot);
  } };
}

export const BUILT_GROUND = { headroom: 2.6, probes: 10, rings: [0, 0.5, 1] } as const;

interface BuiltGround {
  readonly bridge: Bridge;
  readonly columns: PartColumns;
}

let builtGround: BuiltGround | undefined;

export function isBuiltOn(across: number, inward: number, metres: number): boolean {
  const { inward: way, across: [west, east] } = GREAT_BRIDGE;
  const { beside, half } = levelFor(east - west);
  const outside = beside + half + metres;
  if (Math.abs(inward - way) > outside || across < west - outside || across > east + outside) return false;
  if (!builtGround) {
    const bridge = greatBridgeIn(RIFT_FRAME);
    builtGround = { bridge, columns: columnsOf(masonryPlan(bridge).parts) };
  }
  const { bridge, columns } = builtGround;
  const at = wayTo(RIFT_FRAME, across, inward);
  const flat = scale(at, length(bridge.foot) / dot(at, bridge.up));
  const [front, side] = [dot(flat, bridge.ahead), dot(flat, bridge.aside)];
  const { headroom, probes, rings } = BUILT_GROUND;
  return rings.some((share) => Array.from({ length: share === 0 ? 1 : probes }, (_, probe) => (probe / probes) * 2 * Math.PI).some((turn) => {
    const [x, z] = [front + Math.cos(turn) * share * metres, side + Math.sin(turn) * share * metres];
    const land = landUnder(bridge, x, z);
    return columns.spansAt(x, z).some(({ low, top }) => low < land + headroom && top > land);
  }));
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

function greatRoadIn(rift: Frame): readonly (readonly Vec3[])[] {
  const bridge = greatBridgeIn(rift);
  return greatRoads().map((spots, index) => spots.slice(Math.ceil(approachLong(bridge, index === 0 ? -1 : 1) / GREAT_ROAD.every)).map((spot) => onLawn(rift, spot)));
}

export interface VolunaWays {
  readonly rift: Frame;
  readonly metresOut: (up: Vec3) => number;
  readonly startsAt: (seed: number) => Vec3;
  readonly rivers: RiverLand;
  readonly clearings: Reading;
}

export const volunaTrails = ({ rift, metresOut, startsAt, rivers, clearings }: VolunaWays, ground: Pick<PlanetRecipe, 'terrain' | 'landforms'>): TrailLand =>
  trailsIn({ startsAt, clearings, isOpen: (up) => metresOut(up) > VOLUNA_TRAILS.offRoots, overHeight: ground.terrain.seaLevel + VOLUNA_TRAILS.overSea, great: { bridge: greatBridgeIn(rift), roads: greatRoadIn(rift) } }, rivers, ground);
