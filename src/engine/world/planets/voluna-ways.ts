/** @central The ways of Voluna: where the paths of its woods begin, and the great bridge that carries the road over the rift of the stone roots. The road sets out from the last tread before either gate, straight on from the bridge, and finds its own way over the lawn round whatever is built there (trails/joined-way.ts); from the western gate it goes on into the wood, where the paths take it up, and from the eastern one out onto the salt. `isBuiltOn` tells whether stone of that bridge stands within so many metres of a place, where nothing may grow. Places by the great rift are metres across and inward from its head, as in roots/gorge.ts. */
import { hurried, type Patient } from '../../math/patience.ts';
import { add, dot, length, scale, type Vec3 } from '../../math/vec3.ts';
import { approachLong, type Bridge, bridgeBetween, columnsOf, landUnder, levelFor, masonryPlan, type PartColumns } from '../bridges/index.ts';
import type { Frame } from '../planet-sky.ts';
import type { PlanetRecipe, Reading } from '../planet-recipe.ts';
import type { RiverLand } from '../rivers/index.ts';
import { GORGE, intoWall, plainAt } from '../roots/gorge.ts';
import { lipHeightAt, RIFT_LIPS } from '../roots/rift-lip.ts';
import { PLATEAU_BALL, RIFT_FRAME, wayTo } from '../roots/salar.ts';
import { JOINED_WAY, joinWayPatiently, type TrailCountry, type TrailLand, trailsIn } from '../trails/index.ts';

export const VOLUNA_TRAILS = { offRoots: 14, overSea: 0.6, shown: 0.97 } as const;

export const GREAT_BRIDGE = { inward: 600, across: [-214, 150], deep: 170, clears: { beyond: 8, within: 12 } } as const;

export const GREAT_ROAD = { offTreads: 0.6, offRift: 12, spotted: 3.5, salt: 590, west: [-534, 744], east: [470, 690] } as const;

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

let built: BuiltGround | undefined;

function builtGround(): BuiltGround {
  if (!built) {
    const bridge = greatBridgeIn(RIFT_FRAME);
    built = { bridge, columns: columnsOf(masonryPlan(bridge).parts) };
  }
  return built;
}

export function isBuiltOn(across: number, inward: number, metres: number): boolean {
  const { inward: way, across: [west, east] } = GREAT_BRIDGE;
  const { beside, half } = levelFor(east - west);
  const outside = beside + half + metres;
  if (Math.abs(inward - way) > outside || across < west - outside || across > east + outside) return false;
  const { bridge, columns } = builtGround();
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

const spotOn = ({ foot, ahead }: Bridge, front: number): Spot => {
  const at = add(foot, scale(ahead, front));
  const wide = PLATEAU_BALL / dot(at, RIFT_FRAME.up);
  return [dot(at, RIFT_FRAME.across) * wide, dot(at, RIFT_FRAME.inward) * wide];
};

const isFreeLawn = ([x, z]: Spot, metres: number): boolean => intoWall(x, GORGE.rim, z) > GREAT_ROAD.offRift + metres && !isBuiltOn(x, z, metres);

let laidRoads: readonly (readonly Spot[])[] | undefined;

function* greatRoadsPatiently(): Patient<readonly (readonly Spot[])[]> {
  if (laidRoads) return laidRoads;
  const { offTreads, salt } = GREAT_ROAD;
  const { bridge } = builtGround();
  yield;
  const roads: (readonly Spot[])[] = [];
  for (const [side, end] of [['west', -1], ['east', 1]] as const) {
    const front = end * (bridge.long / 2 + approachLong(bridge, end) + offTreads);
    const [at, further] = [front, front + end].map((metres) => spotOn(bridge, metres)) as [Spot, Spot];
    const road = yield* joinWayPatiently({ at, leaves: [further[0] - at[0], further[1] - at[1]] }, [{ at: GREAT_ROAD[side] }], { isFree: isFreeLawn, seed: salt + end });
    if (!road) throw new Error(`No free ground leads from the ${side}ern gate to ${GREAT_ROAD[side].join(', ')}.`);
    roads.push(road);
  }
  laidRoads = roads;
  return roads;
}

export const greatRoads = (): readonly (readonly Spot[])[] => hurried(greatRoadsPatiently());

export function greatWaySpots(): readonly Spot[] {
  const roads = greatRoads();
  const [west, east] = roads.map(([first]) => first!) as [Spot, Spot];
  const steps = Math.ceil((east[0] - west[0]) / GREAT_ROAD.spotted);
  const over = Array.from({ length: steps + 1 }, (_, step): Spot => [west[0] + ((east[0] - west[0]) * step) / steps, west[1] + ((east[1] - west[1]) * step) / steps]);
  const apart = Math.round(GREAT_ROAD.spotted / JOINED_WAY.every);
  return [...over, ...roads.flatMap((spots) => spots.filter((_, index) => index % apart === 0))];
}

function* greatRoadsIn(rift: Frame): Patient<readonly (readonly Vec3[])[]> {
  return (yield* greatRoadsPatiently()).map((spots) => spots.map((spot) => onLawn(rift, spot)));
}

export interface VolunaWays {
  readonly rift: Frame;
  readonly metresOut: (up: Vec3) => number;
  readonly startsAt: (seed: number) => Vec3;
  readonly rivers: RiverLand;
  readonly clearings: Reading;
  readonly woodsOpen: Reading;
  readonly troddenOf: NonNullable<TrailCountry['troddenOf']>;
}

export const volunaTrails = ({ rift, metresOut, startsAt, rivers, clearings, woodsOpen, troddenOf }: VolunaWays, ground: Pick<PlanetRecipe, 'terrain' | 'landforms'>): TrailLand =>
  trailsIn({ startsAt, clearings, troddenOf, isShown: (up) => woodsOpen.measure(up, 0) > VOLUNA_TRAILS.shown, isOpen: (up) => metresOut(up) > VOLUNA_TRAILS.offRoots, overHeight: ground.terrain.seaLevel + VOLUNA_TRAILS.overSea, great: { bridge: greatBridgeIn(rift), roads: () => greatRoadsIn(rift) } }, rivers, ground);
