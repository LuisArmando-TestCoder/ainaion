/** @central The rock of the caves as a formula. A column of the plan gathers the tunnels and chambers near it and blends their floors and depths; a height on that column then gives metres to the rock, below zero in open air. Each cave hollows the rock around its axis in its own way, listed in HOLLOWS, and the last hall squares itself and loses its roughness until it is a white hallway. The mesh, the walkable floor and the light all read this one shape. */
import type { CaveShapeName } from './cave-look.ts';
import { type CavePlan, type CaveTunnel, lookOf, metresToAxis, restLook, type Spot, spotIn } from './cave-plan.ts';
import { CAVE_MOUTH, mouthAir } from './cave-mouth.ts';
import { fbm3, gradientNoise3, smoothstep } from '../noise.ts';

export const CAVE_ROCK = {
  bucket: 6,
  reach: 4.5,
  waist: 0.36,
  restWaist: 0.2,
  restRough: 0.3,
  melts: 1.1,
  floorMelts: 0.35,
  roughness: { tunnel: 0.6, floor: 0.11, filmed: 0.012 },
  roughMetres: 3.6,
  floorMetres: 1.7,
  noise: 77,
  poolDepth: { least: 0.8, perMetre: 0.16, most: 2.3 },
  waterBelowFloor: 0.14,
  squareFrom: 0.25,
  hallOutside: 0.07,
  hallFloorUnder: 0.05,
  breaksThrough: 0.62,
  galleryEdge: 0.12,
} as const;

export const FILM_SILL = { rises: 0.38, dropsFrom: -0.75, dropsUntil: -0.1, wide: 0.55, falls: 0.3, waterEnds: 0.15 } as const;

function sillAt(beyondWall: number): number {
  const { rises, dropsFrom, dropsUntil, wide, falls } = FILM_SILL;
  return beyondWall < wide ? (rises + 1) * smoothstep(dropsFrom, dropsUntil, beyondWall) - 1 : rises - falls * (beyondWall - wide);
}

export const poolDepthOf = (radius: number): number => Math.min(CAVE_ROCK.poolDepth.most, CAVE_ROCK.poolDepth.least + CAVE_ROCK.poolDepth.perMetre * radius);

type Hollow = (around: number, rise: number, forth: number) => number;

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const overhead = (count: number): readonly Spot[] =>
  Array.from({ length: count }, (_, index): Spot => {
    const y = (index + 0.5) / count;
    const flat = Math.sqrt(1 - y * y);
    return [flat * Math.cos(index * GOLDEN), y, flat * Math.sin(index * GOLDEN)];
  });
const CUPS = overhead(26);

const norm = (power: number) => (_: number, rise: number): number => {
  const up = Math.max(0, rise);
  return (Math.sqrt(1 - up * up) ** power + up ** power) ** (-1 / power);
};

const towards = (spots: readonly Spot[], around: number, rise: number, most: (dot: number) => number): number => {
  const flat = Math.sqrt(Math.max(0, 1 - rise * rise));
  const [x, z] = [flat * Math.cos(around), flat * Math.sin(around)];
  let best = -1;
  for (const spot of spots) best = Math.max(best, x * spot[0] + rise * spot[1] + z * spot[2]);
  return most(best);
};

const SQUARED = norm(4.6);
const UPRIGHT = norm(5);
const TALL = norm(2.5);
const rib = (metres: number, every: number, sharp: number): number => Math.abs(Math.cos((Math.PI * metres) / every)) ** sharp;

export const HOLLOWS: Readonly<Record<CaveShapeName, Hollow>> = {
  bore: (_, rise, forth) => 1 - 0.035 * rib(forth, 4.6, 6) * Math.max(0, rise + 0.4),
  arches: (around, rise, forth) => 1.04 - 0.2 * rib(forth + 3, 9, 12) * Math.max(0, rise + 0.15) + 0.05 * Math.sin(3 * around),
  grotto: (around, rise, forth) => 0.95 + 0.09 * Math.cos(3 * around + forth * 0.3) + towards(CUPS, around, rise, (dot) => 0.15 * Math.sqrt(Math.max(0, 1 - (Math.acos(Math.min(1, dot)) / 0.34) ** 2))),
  nave: (around, rise) => SQUARED(around, rise) * (1 - 0.1 * smoothstep(0.62, 0.95, rise)),
  hallway: (around, rise, forth) => TALL(around, rise) * (1.03 - 0.11 * rib(forth, 13, 10) * smoothstep(-0.2, 0.5, rise)),
  dome: (around, rise) => 1.01 - 0.03 * Math.abs(Math.cos(6 * around)) ** 7 * (1 - Math.max(0, rise)),
  petals: (around, rise) => 1.08 - 0.26 * (1 - Math.abs(Math.cos(2.5 * around)) ** 0.7) * (1 - 0.75 * Math.max(0, rise)),
  tower: (around, rise) => UPRIGHT(around, rise) * (1.02 + 0.05 * Math.cos(5 * around)),
  ripples: (_, rise) => 1 + 0.085 * Math.cos(10 * Math.PI * Math.asin(Math.max(-1, Math.min(1, rise))) * 0.62),
  cups: (around, rise) => 0.96 + towards(CUPS, around, rise, (dot) => 0.2 * Math.sqrt(Math.max(0, 1 - (Math.acos(Math.min(1, dot)) / 0.32) ** 2))),
};

interface Piece {
  readonly from: Spot;
  readonly to: Spot;
  readonly width: number;
  readonly height: number;
  readonly fromDepth: number;
  readonly toDepth: number;
  readonly isHall: boolean;
  readonly isAloft: boolean;
}

interface Hollowed {
  readonly at: Spot;
  readonly along: readonly [x: number, z: number];
  readonly long: number;
  readonly waist: number;
  readonly rough: number;
  readonly isFilmed: boolean;
  readonly radius: number;
  readonly height: number;
  readonly depth: number;
  readonly pools: readonly Sunk[];
  readonly hollow: Hollow;
}

interface Sunk {
  readonly at: Spot;
  readonly radius: number;
}

interface Bucket {
  readonly pieces: Piece[];
  readonly chambers: Hollowed[];
}

interface Section {
  readonly aside: number;
  readonly floor: number;
  readonly width: number;
  readonly height: number;
  readonly waist: number;
  readonly around: number;
  readonly forth: number;
  readonly power: number;
  readonly hollow?: Hollow;
}

export interface CaveColumn {
  readonly x: number;
  readonly z: number;
  readonly floor: number;
  readonly depth: number;
  readonly roughness: number;
  readonly square: number;
  readonly inside: number;
  readonly sections: readonly Section[];
}

export interface CaveBounds {
  readonly min: Spot;
  readonly max: Spot;
}

export interface CaveShape {
  readonly plan: CavePlan;
  readonly bounds: CaveBounds;
  readonly column: (x: number, z: number) => CaveColumn | undefined;
  readonly wall: (column: CaveColumn, y: number) => number;
  readonly rock: (column: CaveColumn, y: number) => number;
}

function smoothMin(a: number, b: number, melts: number): number {
  const near = Math.max(0, melts - Math.abs(a - b)) / melts;
  return Math.min(a, b) - near * near * melts * 0.25;
}

const smoothMax = (a: number, b: number, melts: number): number => -smoothMin(-a, -b, melts);

function sectionWall(section: Section, y: number): number {
  const waist = section.height * section.waist;
  const [wide, tall] = [section.width, section.height - waist];
  if (section.power > 2) {
    const [u, v] = [section.aside / wide, Math.max(0, y - section.floor) / section.height];
    const round = (u ** section.power + v ** section.power) ** (1 / section.power);
    return (round - 1) * Math.min(wide, section.height);
  }
  const [u, v] = [section.aside / wide, (y - section.floor - waist) / tall];
  const round = Math.hypot(u, v);
  if (round < 1e-3) return -Math.min(wide, tall);
  const full = section.hollow ? section.hollow(section.around, v / round, section.forth) : 1;
  return (round * (round - full)) / Math.max(1e-3, Math.hypot(u / wide, v / tall));
}

function piecesOf({ points, width, height, fromDepth, toDepth }: CaveTunnel, { isHall = false, isAloft = false } = {}): Piece[] {
  const count = points.length - 1;
  const depthAt = (index: number): number => fromDepth + ((toDepth - fromDepth) * index) / count;
  return points.slice(1).map((point, index) => ({ from: points[index]!, to: point, width, height, fromDepth: depthAt(index), toDepth: depthAt(index + 1), isHall, isAloft }));
}

function hollowedPlaces({ places }: CavePlan): Hollowed[] {
  return places.map((place): Hollowed => {
    const { at, along, long, radius, depth, nook = 0 } = place;
    const look = lookOf(place);
    const own = { at, along, long, radius, depth };
    if (!look) return { ...own, height: restLook(nook).height, waist: CAVE_ROCK.restWaist, rough: CAVE_ROCK.restRough, isFilmed: false, pools: [], hollow: HOLLOWS[restLook(nook).shape] };
    const { height, waist, rough, film, pools, shape } = look;
    return { ...own, height, waist, rough, isFilmed: film > 0, pools: pools.map((pool) => ({ at: spotIn(place, pool.along, pool.aside), radius: pool.radius })), hollow: HOLLOWS[shape] };
  });
}

function boundsOf(pieces: readonly Piece[], chambers: readonly Hollowed[]): CaveBounds {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const grow = ([x, y, z]: Spot, wide: number, tall: number): void => {
    const [low, high] = [[x - wide, y - 2.5, z - wide], [x + wide, y + tall, z + wide]];
    for (const axis of [0, 1, 2]) {
      min[axis] = Math.min(min[axis]!, low[axis]!);
      max[axis] = Math.max(max[axis]!, high[axis]!);
    }
  };
  for (const piece of pieces) for (const end of [piece.from, piece.to]) grow(end, piece.width + 2.5, piece.height + 2);
  for (const chamber of chambers) for (const forth of [-chamber.long, chamber.long]) grow(spotIn(chamber, forth, 0), chamber.radius * 1.2 + 2, chamber.height * 1.2 + 2);
  return { min: min as unknown as Spot, max: max as unknown as Spot };
}

export function shapeCave(plan: CavePlan): CaveShape {
  const pieces = [...[...plan.tunnels, plan.throat].flatMap((tunnel) => piecesOf(tunnel)), ...plan.clefts.flatMap((cleft) => piecesOf(cleft, { isAloft: true })), ...piecesOf(plan.hall, { isHall: true })];
  const chambers = hollowedPlaces(plan);
  const bounds = boundsOf(pieces, chambers);
  const across = Math.ceil((bounds.max[0] - bounds.min[0]) / CAVE_ROCK.bucket) + 1;
  const away = Math.ceil((bounds.max[2] - bounds.min[2]) / CAVE_ROCK.bucket) + 1;
  const buckets: (Bucket | undefined)[] = Array.from({ length: across * away });
  const spread = (lowX: number, lowZ: number, highX: number, highZ: number, put: (bucket: Bucket) => void): void => {
    const cell = (metres: number, from: number, most: number): number => Math.max(0, Math.min(most - 1, Math.floor((metres - from) / CAVE_ROCK.bucket)));
    for (let row = cell(lowZ, bounds.min[2], away); row <= cell(highZ, bounds.min[2], away); row++) {
      for (let column = cell(lowX, bounds.min[0], across); column <= cell(highX, bounds.min[0], across); column++) put((buckets[row * across + column] ??= { pieces: [], chambers: [] }));
    }
  };
  for (const piece of pieces) {
    const wide = piece.width + CAVE_ROCK.reach;
    spread(Math.min(piece.from[0], piece.to[0]) - wide, Math.min(piece.from[2], piece.to[2]) - wide, Math.max(piece.from[0], piece.to[0]) + wide, Math.max(piece.from[2], piece.to[2]) + wide, (bucket) => bucket.pieces.push(piece));
  }
  for (const chamber of chambers) {
    const wide = chamber.radius * 1.2 + CAVE_ROCK.reach;
    const [across, deep] = [Math.abs(chamber.along[0]) * chamber.long + wide, Math.abs(chamber.along[1]) * chamber.long + wide];
    spread(chamber.at[0] - across, chamber.at[2] - deep, chamber.at[0] + across, chamber.at[2] + deep, (bucket) => bucket.chambers.push(chamber));
  }
  const caveShare = (z: number): number => smoothstep(CAVE_MOUTH.becomesCave.from, CAVE_MOUTH.becomesCave.to, z);
  const hallStarts = plan.hall.points[0]![2] + plan.places.at(-1)!.radius;

  const column = (x: number, z: number): CaveColumn | undefined => {
    const [bx, bz] = [Math.floor((x - bounds.min[0]) / CAVE_ROCK.bucket), Math.floor((z - bounds.min[2]) / CAVE_ROCK.bucket)];
    const bucket = bx < 0 || bz < 0 || bx >= across || bz >= away ? undefined : buckets[bz * across + bx];
    if (!bucket) return undefined;
    const sections: Section[] = [];
    let [floors, depths, rough, uneven, weights, square, inside, sill] = [0, 0, 0, 0, 0, 0, -Infinity, -Infinity];
    const weigh = (share: number, floor: number, depth: number, roughness: number, bumpy: number = CAVE_ROCK.roughness.floor): void => {
      const weight = Math.max(1e-6, 1.35 - share) ** 3;
      floors += floor * weight;
      depths += depth * weight;
      rough += roughness * weight;
      uneven += bumpy * weight;
      weights += weight;
      inside = Math.max(inside, 1 - share);
    };
    for (const chamber of bucket.chambers) {
      const { at, along, radius, height, depth, pools, hollow, waist, rough: own, isFilmed } = chamber;
      const aside = metresToAxis(chamber, x, z);
      if (aside > radius * 1.2 + CAVE_ROCK.reach) continue;
      const [dx, dz] = [x - at[0], z - at[2]];
      const [forth, over] = [dx * along[0] + dz * along[1], dx * along[1] - dz * along[0]];
      const beyond = Math.sign(forth) * Math.max(0, Math.abs(forth) - chamber.long);
      sections.push({ aside, floor: at[1], width: radius, height, waist, around: Math.atan2(over, beyond), forth, power: 2, hollow });
      weigh(aside / radius, at[1], depth, own, isFilmed ? CAVE_ROCK.roughness.filmed : CAVE_ROCK.roughness.floor);
      if (isFilmed) sill = Math.max(sill, at[1] + sillAt(aside - radius));
      if (isFilmed && aside < radius) weigh(-1.5, at[1], depth, own, CAVE_ROCK.roughness.filmed);
      for (const pool of pools) {
        const deepest = poolDepthOf(pool.radius);
        const sunk = smoothstep(1, 0.45, Math.hypot(x - pool.at[0], z - pool.at[2]) / pool.radius);
        if (sunk <= 0) continue;
        weigh(-2.5 * sunk, at[1] - deepest * sunk, depth, own);
      }
    }
    const inRoom = inside;
    for (const { from, to, width, height, fromDepth, toDepth, isHall, isAloft } of bucket.pieces) {
      const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
      const along = Math.max(0, Math.min(1, ((x - from[0]) * dx + (z - from[2]) * dz) / (dx * dx + dz * dz)));
      const aside = Math.hypot(x - from[0] - dx * along, z - from[2] - dz * along);
      if (aside > width + CAVE_ROCK.reach) continue;
      const floor = from[1] + (to[1] - from[1]) * along;
      const hall = isHall ? smoothstep(hallStarts, plan.gallery[2], z) : 0;
      square = Math.max(square, hall);
      const outside = hall * CAVE_ROCK.hallOutside;
      sections.push({ aside, floor, width: width + outside, height: height + outside, waist: CAVE_ROCK.waist, around: 0, forth: 0, power: hall > CAVE_ROCK.squareFrom ? 2 + 22 * smoothstep(CAVE_ROCK.squareFrom, 1, hall) : 2 });
      if (isAloft && inRoom > 0) continue;
      weigh(aside / width, floor, fromDepth + (toDepth - fromDepth) * along, CAVE_ROCK.roughness.tunnel);
    }
    if (sections.length === 0) return undefined;
    const calm = 1 - square;
    const bumps = (uneven / weights) * calm * 2 * gradientNoise3(x / CAVE_ROCK.floorMetres, 0.5, z / CAVE_ROCK.floorMetres, CAVE_ROCK.noise) * caveShare(z);
    return { x, z, floor: Math.max(floors / weights, sill) + bumps - square * CAVE_ROCK.hallFloorUnder, depth: depths / weights, roughness: rough / weights, square, inside, sections };
  };

  const deepWall = (here: CaveColumn, y: number): number => {
    let metres = Infinity;
    for (const section of here.sections) metres = metres === Infinity ? sectionWall(section, y) : smoothMin(metres, sectionWall(section, y), CAVE_ROCK.melts);
    if (metres > 3 || metres < -3) return metres;
    const scale = CAVE_ROCK.roughMetres;
    const bumps = fbm3(here.x / scale, y / scale, here.z / scale, CAVE_ROCK.noise, 3);
    const calm = 1 - here.square;
    const poking = here.square > 0 ? Math.max(0, bumps + 0.35) * CAVE_ROCK.breaksThrough * calm : 0;
    return metres + bumps * here.roughness * 1.6 * calm + poking;
  };

  const wall = (here: CaveColumn, y: number): number => {
    const share = caveShare(here.z);
    if (share >= 1) return deepWall(here, y);
    const mouth = -mouthAir(here.x, y);
    return mouth + (deepWall(here, y) - mouth) * share;
  };

  const rock = (here: CaveColumn, y: number): number => {
    const melts = CAVE_MOUTH.cornerMelts + (CAVE_ROCK.floorMelts - CAVE_MOUTH.cornerMelts) * caveShare(here.z);
    const hollow = smoothMax(wall(here, y), here.floor - y, melts);
    return here.z > CAVE_MOUTH.becomesCave.to ? hollow : Math.min(hollow, Math.max(here.z - CAVE_MOUTH.lipAt, here.floor - CAVE_MOUTH.lipReachesDown - y, y - CAVE_MOUTH.openUntil));
  };

  return { plan, bounds, column, wall, rock };
}
