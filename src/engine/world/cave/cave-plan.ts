/** @central The plan of the caves, drawn before any rock is carved: the great caves of CHAMBERS strung on one way, turning left and right as it goes down, and between every two of them a broad place to rest, a few steps from either. Each cave says how the way crosses it, straight along its axis or swaying from side to side. CAVE holds the size of what lies between. Dark clefts open high in the ends of the blue gorge, too high to climb into. Plan metres run x across, y up and z into the hill, and the mouth is the origin. */
import { diceOf } from '../sanctuary-plan.ts';
import { CHAMBERS, type ChamberLook, chamberNamed, REST_LOOKS } from './cave-look.ts';
import { GALLERY_HALL } from './gallery-plan.ts';

type Dice = () => number;

export const CAVE = {
  seed: 1,
  starts: [0, -0.35, 12],
  between: 8,
  falls: 1.5,
  bend: 1.1,
  restRadius: 9.5,
  restHeartAside: 4.7,
  mouthWidth: 1.45,
  mouthHeight: 3,
  width: [2.6, 3.4],
  height: [4.4, 6.2],
  hall: 26,
  pieces: 9,
  walkMetres: 3,
  clefts: { aside: 0.62, up: 3.6, deep: 6.5, width: 1.5, height: 3.4, turned: [0.95, -1.1] },
} as const;

export type Spot = readonly [x: number, y: number, z: number];

export interface CavePlace {
  readonly at: Spot;
  readonly along: readonly [x: number, z: number];
  readonly long: number;
  readonly chamber?: number;
  readonly nook?: number;
  readonly radius: number;
  readonly depth: number;
  readonly walk: readonly Spot[];
  readonly heart: Spot;
}

export interface CaveTunnel {
  readonly points: readonly Spot[];
  readonly width: number;
  readonly height: number;
  readonly fromDepth: number;
  readonly toDepth: number;
}

export interface CavePlan {
  readonly places: readonly CavePlace[];
  readonly tunnels: readonly CaveTunnel[];
  readonly clefts: readonly CaveTunnel[];
  readonly throat: CaveTunnel;
  readonly hall: CaveTunnel;
  readonly gallery: Spot;
}

const headingOf = (degrees: number): readonly [number, number] => [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];

export function spotIn({ at, along }: Pick<CavePlace, 'at' | 'along'>, forth: number, aside: number, up = 0): Spot {
  return [at[0] + along[0] * forth + along[1] * aside, at[1] + up, at[2] + along[1] * forth - along[0] * aside];
}

function placeFrom(edge: Spot, heading: readonly [number, number], radius: number, long: number, sways: number, rest: Pick<CavePlace, 'chamber' | 'nook' | 'depth'>): CavePlace {
  const at: Spot = [edge[0] + heading[0] * (radius + long), edge[1], edge[2] + heading[1] * (radius + long)];
  const place = { at, along: heading };
  const steps = long > 0 ? Math.max(1, Math.round((2 * long) / CAVE.walkMetres)) : 0;
  const turns = sways > 0 && rest.chamber !== CHAMBERS.length - 1 ? 2 : 1;
  const walk = steps === 0 ? [at] : Array.from({ length: steps + 1 }, (_, index) => spotIn(place, long * ((2 * index) / steps - 1), sways * Math.sin((turns * Math.PI * index) / steps)));
  return { ...place, ...rest, radius, long, walk, heart: rest.nook === undefined ? at : spotIn(place, 0, rest.nook % 2 ? CAVE.restHeartAside : -CAVE.restHeartAside) };
}

function levelled(share: number, metres: number, flatFrom: number, flatTo: number): number {
  const slope = Math.max(1e-3, metres - flatFrom - flatTo);
  return Math.max(0, Math.min(1, (share * metres - flatFrom) / slope));
}

function windingBetween(from: CavePlace, to: CavePlace, dice: Dice): Spot[] {
  const [start, end] = [from.walk.at(-1)!, to.walk[0]!];
  const [dx, dz] = [end[0] - start[0], end[2] - start[2]];
  const flat = Math.hypot(dx, dz);
  const sway = (dice() * 2 - 1) * CAVE.bend;
  return Array.from({ length: CAVE.pieces + 1 }, (_, index): Spot => {
    const share = index / CAVE.pieces;
    const aside = sway * Math.sin(Math.PI * share);
    const fall = levelled(share, flat, from.radius + 1, to.radius + 1);
    return [start[0] + dx * share - (dz / flat) * aside, start[1] + (end[1] - start[1]) * fall, start[2] + dz * share + (dx / flat) * aside];
  });
}

function cleftsIn(place: CavePlace): CaveTunnel[] {
  const { aside, up, deep, width, height, turned } = CAVE.clefts;
  return [1, -1].map((end, index): CaveTunnel => {
    const turn = turned[index]!;
    const from = (metres: number, rise: number): Spot => spotIn(place, end * (place.long + place.radius * aside + metres * Math.cos(turn)), place.radius * Math.sin(turn) + metres * Math.sin(turn), up + rise);
    return { points: [from(0, 0), from(deep / 2, 0.4), from(deep, 1.2)], width, height, fromDepth: place.depth, toDepth: place.depth };
  });
}

export function planCave(seed: number = CAVE.seed): CavePlan {
  const dice = diceOf(seed, 1);
  const places: CavePlace[] = [];
  let edge: Spot = CAVE.starts;
  const lay = (heading: readonly [number, number], radius: number, long: number, sways: number, rest: Pick<CavePlace, 'chamber' | 'nook' | 'depth'>): void => {
    const place = placeFrom(edge, heading, radius, long, sways, rest);
    places.push(place);
    const reach = place.radius + place.long + CAVE.between;
    edge = [place.at[0] + heading[0] * reach, place.at[1] - CAVE.falls, place.at[2] + heading[1] * reach];
  };
  CHAMBERS.forEach(({ turns, radius, long, sways }: ChamberLook, chamber) => {
    lay(headingOf(turns), radius, long, sways, { chamber, depth: chamber });
    const next = CHAMBERS[chamber + 1];
    if (next) lay(headingOf((turns + next.turns) / 2), CAVE.restRadius, 0, 0, { nook: chamber, depth: chamber + 0.5 });
  });
  const between = ([low, high]: readonly [number, number]): number => low + (high - low) * dice();
  const tunnels = places.slice(1).map((to, index): CaveTunnel => {
    const from = places[index]!;
    return { points: windingBetween(from, to, dice), width: between(CAVE.width), height: between(CAVE.height), fromDepth: from.depth, toDepth: to.depth };
  });
  const [first, last] = [places[0]!, places.at(-1)!];
  const [entry, exit] = [first.walk[0]!, last.walk.at(-1)!];
  const gallery: Spot = [exit[0], exit[1], exit[2] + last.radius + CAVE.hall];
  const throat: CaveTunnel = { points: [[0, 0, -8], [0, 0, 5], [0, -0.3, 9], entry], width: CAVE.mouthWidth, height: CAVE.mouthHeight, fromDepth: 0, toDepth: 0 };
  const hall: CaveTunnel = { points: [exit, [gallery[0], gallery[1], gallery[2] + 2]], width: GALLERY_HALL.width, height: GALLERY_HALL.height, fromDepth: last.depth, toDepth: last.depth };
  return { places, tunnels, clefts: cleftsIn(places.find(({ chamber }) => chamber === chamberNamed('lagoon'))!), throat, hall, gallery };
}

export const restLook = (nook: number): (typeof REST_LOOKS)[number] => REST_LOOKS[nook % REST_LOOKS.length]!;

export const lookOf = ({ chamber }: CavePlace): ChamberLook | undefined => (chamber === undefined ? undefined : CHAMBERS[chamber]);

export function metresToAxis({ at, along, long }: Pick<CavePlace, 'at' | 'along' | 'long'>, x: number, z: number): number {
  const [dx, dz] = [x - at[0], z - at[2]];
  const forth = Math.max(-long, Math.min(long, dx * along[0] + dz * along[1]));
  return Math.hypot(dx - along[0] * forth, dz - along[1] * forth);
}

export function metresToWay(points: readonly Spot[], x: number, z: number): number {
  let nearest = Infinity;
  for (let index = 1; index < points.length; index++) {
    const [a, b] = [points[index - 1]!, points[index]!];
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const share = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / Math.max(1e-9, dx * dx + dz * dz)));
    nearest = Math.min(nearest, Math.hypot(x - a[0] - dx * share, z - a[2] - dz * share));
  }
  return nearest;
}

export function wayPoints({ places, tunnels, throat, hall }: CavePlan): readonly Spot[] {
  const inside = throat.points.filter(([, , z]) => z >= 0);
  return [...inside, ...places.flatMap(({ walk }, index) => [...walk.slice(1), ...(tunnels[index]?.points.slice(1) ?? [])]), ...hall.points.slice(1)];
}
