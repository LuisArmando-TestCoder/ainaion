/** @central The rock of the caves as a formula. A column of the plan gathers the tunnels and chambers near it and blends their floors and depths; a height on that column then gives metres to the rock, below zero in open air. Each chamber hollows the rock in its own way, listed in HOLLOWS, and the last hall squares itself and loses its roughness until it is a white hallway. The mesh, the walkable floor and the light all read this one shape. */
import { CAVE_SHAPES, CHAMBERS, type CaveShapeName } from './cave-look.ts';
import type { CavePlan, CaveTunnel, Spot } from './cave-plan.ts';
import { fbm3, gradientNoise3, smoothstep } from '../noise.ts';

export const CAVE_ROCK = {
  bucket: 6,
  reach: 4.5,
  waist: 0.36,
  chamberWaist: 0.2,
  melts: 1.1,
  floorMelts: 0.35,
  roughness: { tunnel: 0.75, chamber: 0.32, floor: 0.11 },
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

export const poolDepthOf = (radius: number): number => Math.min(CAVE_ROCK.poolDepth.most, CAVE_ROCK.poolDepth.least + CAVE_ROCK.poolDepth.perMetre * radius);

type Hollow = (around: number, rise: number) => number;

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const overhead = (count: number): readonly Spot[] =>
  Array.from({ length: count }, (_, index): Spot => {
    const y = (index + 0.5) / count;
    const flat = Math.sqrt(1 - y * y);
    return [flat * Math.cos(index * GOLDEN), y, flat * Math.sin(index * GOLDEN)];
  });
const CUPS = overhead(26);
const FACETS = overhead(19);

const norm = (power: number): Hollow => (_, rise) => {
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

const POINTED = norm(1.35);
const FLARED = norm(0.92);
const BOXED = norm(3.2);

export const HOLLOWS: Readonly<Record<CaveShapeName, Hollow>> = {
  dome: () => 1,
  ribbed: (around, rise) => 1.05 - 0.2 * Math.abs(Math.cos(5 * around)) ** 9 * (1 - 0.5 * Math.max(0, rise)),
  shell: (around, rise) => 1 - 0.26 * Math.max(0, rise) * Math.cos(around) + 0.13 * Math.abs(Math.sin(8 * around)) * (1 - 0.7 * Math.abs(rise)),
  ripples: (_, rise) => 1 + 0.085 * Math.cos(10 * Math.PI * Math.asin(Math.max(-1, Math.min(1, rise))) * 0.62),
  ogive: (around, rise) => POINTED(around, rise) * (1.06 - 0.1 * Math.abs(Math.cos(4 * around)) ** 6),
  cups: (around, rise) => 0.96 + towards(CUPS, around, rise, (dot) => 0.2 * Math.sqrt(Math.max(0, 1 - (Math.acos(Math.min(1, dot)) / 0.32) ** 2))),
  terraces: (around, rise) => {
    const step = Math.max(0, rise) * 5;
    return BOXED(around, rise) * (1.04 - 0.032 * (Math.floor(step) + smoothstep(0.75, 1, step - Math.floor(step))));
  },
  geode: (around, rise) => towards(FACETS, around, Math.max(0, rise), (dot) => Math.min(1.14, 0.93 / Math.max(0.5, dot))),
  bell: (around, rise) => FLARED(around, rise) * 1.12,
  petals: (around, rise) => 1.08 - 0.3 * (1 - Math.abs(Math.cos(2.5 * around)) ** 0.7) * (1 - 0.75 * Math.max(0, rise)),
};

interface Piece {
  readonly from: Spot;
  readonly to: Spot;
  readonly width: number;
  readonly height: number;
  readonly fromDepth: number;
  readonly toDepth: number;
  readonly isHall: boolean;
}

interface Hollowed {
  readonly at: Spot;
  readonly radius: number;
  readonly height: number;
  readonly depth: number;
  readonly pool: number;
  readonly hollow: Hollow;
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
  readonly around: number;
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
  const waist = section.height * (section.hollow ? CAVE_ROCK.chamberWaist : CAVE_ROCK.waist);
  const [wide, tall] = [section.width, section.height - waist];
  if (section.power > 2) {
    const [u, v] = [section.aside / wide, Math.max(0, y - section.floor) / section.height];
    const round = (u ** section.power + v ** section.power) ** (1 / section.power);
    return (round - 1) * Math.min(wide, section.height);
  }
  const [u, v] = [section.aside / wide, (y - section.floor - waist) / tall];
  const round = Math.hypot(u, v);
  if (round < 1e-3) return -Math.min(wide, tall);
  const full = section.hollow ? section.hollow(section.around, v / round) : 1;
  return (round * (round - full)) / Math.max(1e-3, Math.hypot(u / wide, v / tall));
}

function piecesOf(tunnel: CaveTunnel, plan: CavePlan, isHall: boolean): Piece[] {
  const depthOf = (place: number, other: number): number => plan.places[place]?.depth ?? plan.places[other]!.depth;
  const [from, to] = [depthOf(tunnel.from, tunnel.to), depthOf(tunnel.to, tunnel.from)];
  const count = tunnel.points.length - 1;
  return tunnel.points.slice(1).map((point, index) => ({
    from: tunnel.points[index]!,
    to: point,
    width: tunnel.width,
    height: tunnel.height,
    fromDepth: from + ((to - from) * index) / count,
    toDepth: from + ((to - from) * (index + 1)) / count,
    isHall,
  }));
}

function hollowedPlaces(plan: CavePlan): Hollowed[] {
  return plan.places.flatMap(({ at, chamber, nook, radius, depth }): Hollowed[] => {
    if (chamber !== undefined) {
      const { height, shape, pool } = CHAMBERS[chamber]!;
      return [{ at, radius, height, depth, pool, hollow: HOLLOWS[shape] }];
    }
    return nook === undefined ? [] : [{ at, radius, height: 4, depth, pool: 0, hollow: HOLLOWS[CAVE_SHAPES[nook % 4]!] }];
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
  for (const chamber of chambers) grow(chamber.at, chamber.radius * 1.2 + 2, chamber.height * 1.2 + 2);
  return { min: min as unknown as Spot, max: max as unknown as Spot };
}

export function shapeCave(plan: CavePlan): CaveShape {
  const pieces = [...[...plan.tunnels, plan.throat].flatMap((tunnel) => piecesOf(tunnel, plan, false)), ...piecesOf(plan.hall, plan, true)];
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
    spread(chamber.at[0] - wide, chamber.at[2] - wide, chamber.at[0] + wide, chamber.at[2] + wide, (bucket) => bucket.chambers.push(chamber));
  }
  const hallStarts = plan.places[plan.exit]!.at[2] + plan.places[plan.exit]!.radius;

  const column = (x: number, z: number): CaveColumn | undefined => {
    const [bx, bz] = [Math.floor((x - bounds.min[0]) / CAVE_ROCK.bucket), Math.floor((z - bounds.min[2]) / CAVE_ROCK.bucket)];
    const bucket = bx < 0 || bz < 0 || bx >= across || bz >= away ? undefined : buckets[bz * across + bx];
    if (!bucket) return undefined;
    const sections: Section[] = [];
    let [floors, depths, rough, weights, square, inside] = [0, 0, 0, 0, 0, -Infinity];
    const weigh = (share: number, floor: number, depth: number, roughness: number): void => {
      const weight = Math.max(1e-6, 1.35 - share) ** 3;
      floors += floor * weight;
      depths += depth * weight;
      rough += roughness * weight;
      weights += weight;
      inside = Math.max(inside, 1 - share);
    };
    for (const { from, to, width, height, fromDepth, toDepth, isHall } of bucket.pieces) {
      const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
      const along = Math.max(0, Math.min(1, ((x - from[0]) * dx + (z - from[2]) * dz) / (dx * dx + dz * dz)));
      const aside = Math.hypot(x - from[0] - dx * along, z - from[2] - dz * along);
      if (aside > width + CAVE_ROCK.reach) continue;
      const floor = from[1] + (to[1] - from[1]) * along;
      const hall = isHall ? smoothstep(hallStarts, plan.gallery[2], z) : 0;
      square = Math.max(square, hall);
      const outside = hall * CAVE_ROCK.hallOutside;
      sections.push({ aside, floor, width: width + outside, height: height + outside, around: 0, power: hall > CAVE_ROCK.squareFrom ? 2 + 22 * smoothstep(CAVE_ROCK.squareFrom, 1, hall) : 2 });
      weigh(aside / width, floor, fromDepth + (toDepth - fromDepth) * along, CAVE_ROCK.roughness.tunnel);
    }
    for (const { at, radius, height, depth, pool, hollow } of bucket.chambers) {
      const [dx, dz] = [x - at[0], z - at[2]];
      const aside = Math.hypot(dx, dz);
      if (aside > radius * 1.2 + CAVE_ROCK.reach) continue;
      sections.push({ aside, floor: at[1], width: radius, height, around: Math.atan2(dz, dx), power: 2, hollow });
      const deepest = poolDepthOf(pool);
      const sunk = pool > 0 ? deepest * smoothstep(1, 0.45, aside / pool) : 0;
      weigh(aside / radius, at[1] - sunk, depth, CAVE_ROCK.roughness.chamber);
      if (sunk > 0) weigh(-1.5 * (sunk / deepest), at[1] - sunk, depth, CAVE_ROCK.roughness.chamber);
    }
    if (sections.length === 0) return undefined;
    const calm = 1 - square;
    const bumps = CAVE_ROCK.roughness.floor * calm * 2 * gradientNoise3(x / CAVE_ROCK.floorMetres, 0.5, z / CAVE_ROCK.floorMetres, CAVE_ROCK.noise);
    return { x, z, floor: floors / weights + bumps - square * CAVE_ROCK.hallFloorUnder, depth: depths / weights, roughness: rough / weights, square, inside, sections };
  };

  const wall = (here: CaveColumn, y: number): number => {
    let metres = Infinity;
    for (const section of here.sections) metres = metres === Infinity ? sectionWall(section, y) : smoothMin(metres, sectionWall(section, y), CAVE_ROCK.melts);
    if (metres > 3 || metres < -3) return metres;
    const scale = CAVE_ROCK.roughMetres;
    const bumps = fbm3(here.x / scale, y / scale, here.z / scale, CAVE_ROCK.noise, 3);
    const calm = 1 - here.square;
    const poking = here.square > 0 ? Math.max(0, bumps + 0.35) * CAVE_ROCK.breaksThrough * calm : 0;
    return metres + bumps * here.roughness * 1.6 * calm + poking;
  };

  return { plan, bounds, column, wall, rock: (here, y) => smoothMax(wall(here, y), here.floor - y, CAVE_ROCK.floorMelts) };
}
