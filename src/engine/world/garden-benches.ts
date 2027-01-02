/** @central Where the benches of the gardens stand, laid once for a planet: the card draws this list (`benchRows`), and the feet and whoever sits down ask the same one. One cell of the lattice in twenty may hold a bench. A bench stands beside a path and looks at it. */
import { type Accepting, takesSitter } from '../mappings/levels/index.ts';
import { madeOnce } from '../math/made-once.ts';
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { BuiltFrame } from './bridges/bridge-ground.ts';
import { dominantFace } from './cube-sphere.ts';
import { GARDEN_BENCH, GARDEN_OBJECT_LAYER, GARDEN_OBJECTS, metresFromPillar } from './garden-objects.ts';
import { GARDENS, type GardenSite, gardenSiteNear, gardenSites, tangentBasis } from './garden-sites.ts';
import { type GardenGround, gardenAt, gardenRings, sectorAt } from './garden.ts';
import { bladeDirection, cellOf, layoutOf, projectOntoFace } from './grass-field.ts';
import { hash3 } from './noise.ts';
import { type Planet, seaRadiusOf, surfaceRadius } from './planet.ts';
import { type RestingPlace, restsIn } from './resting-places.ts';
import { PLANET } from './terrain-params.ts';
import { TORII } from './torii.ts';

export const GARDEN_BENCHES = { around: 8 } as const;

export interface LaidBench extends BuiltFrame {
  readonly cell: Cell;
  readonly turn: number;
}

export interface GardenBenches {
  readonly all: readonly LaidBench[];
  readonly near: (position: Vec3) => readonly LaidBench[];
  readonly rests: (position: Vec3) => readonly RestingPlace[];
  readonly topAt: (direction: Vec3) => number;
}

interface Garden {
  readonly benches: readonly LaidBench[];
  readonly rests: readonly RestingPlace[];
}

type Cell = readonly [x: number, y: number, face: number];

const FULL_TURN = 2 * Math.PI;
const layout = layoutOf(GARDEN_OBJECT_LAYER, PLANET.radius);
const MOST = 0xffff;
export const benchNumbers = { from: Math.ceil(GARDEN_OBJECTS.lampShare * MOST), to: Math.floor((GARDEN_OBJECTS.lampShare + GARDEN_OBJECTS.benchShare) * MOST) } as const;
const ownNumber = ([x, y, face]: Cell, seed: number): number => hash3(x, y, face, seed + 100 + GARDEN_OBJECT_LAYER.salt) & MOST;
const middleOf = ([x, y, face]: Cell): Vec3 => bladeDirection(face, x, y, 0.5, 0.5, layout) as Vec3;
const onFlat = (direction: Vec3): Vec3 => scale(normalize(direction), PLANET.radius);

const { top, thick, half, planks, wide } = GARDEN_BENCH;
const SEAT = { deep: planks.at(-1)! + wide / 2, half, tall: top + thick / 2 };
const SITS: readonly Accepting[] = [takesSitter({ front: SEAT.deep, back: -SEAT.deep, tall: SEAT.tall, half: SEAT.half, on: 'hard' })];
const NO_GARDEN: Garden = { benches: [], rests: [] };

function cellOn(face: number, direction: Vec3): Cell | undefined {
  const place = projectOntoFace(face, direction);
  return place && [cellOf(place.s, layout), cellOf(place.t, layout), face];
}

const roundAbout = (east: Vec3, north: Vec3): readonly Vec3[] => Array.from({ length: GARDEN_BENCHES.around }, (_, nth): Vec3 => {
  const turn = (nth / GARDEN_BENCHES.around) * FULL_TURN;
  return add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn)));
});

function cellsRound({ centre, east, north }: GardenSite, seed: number): readonly Cell[] {
  const rim = roundAbout(east, north).map((way) => normalize(add(centre, scale(way, GARDENS.radius))));
  const reach = Math.ceil(GARDENS.radius / GARDEN_OBJECT_LAYER.spacing) + 2;
  const span = Array.from({ length: 2 * reach + 1 }, (_, nth) => nth - reach);
  return [...new Set(rim.map(dominantFace))].flatMap((face) => {
    const middle = cellOn(face, normalize(centre));
    if (!middle) return [];
    return span.flatMap((x) => span.map((y): Cell => [middle[0] + x, middle[1] + y, face])).filter((cell) => mayHoldBench(cell, seed) && dominantFace(middleOf(cell)) === face);
  });
}

function isKeptForGate({ centre, east, north, id }: GardenSite, cell: Cell): boolean {
  const direction = middleOf(cell);
  const offset = sub(onFlat(direction), centre);
  const [x, y] = [dot(offset, east), dot(offset, north)];
  const far = Math.hypot(x, y);
  if (Math.abs(far - GARDENS.radius) > GARDEN_OBJECTS.gateSearchMetres) return false;
  const sector = sectorAt(Math.atan2(y, x) / FULL_TURN, far, gardenRings(id) - 1, id);
  if (sector.toSpoke <= GARDENS.gateHalfWidth) return true;
  const swing = ((sector.along < 0 ? -1 : 1) * sector.toSpoke) / far;
  const [cos, sin] = [Math.cos(swing), Math.sin(swing)];
  const radial = add(scale(east, (x * cos - y * sin) / far), scale(north, (y * cos + x * sin) / far));
  const gate = normalize(add(centre, scale(radial, GARDENS.radius - GARDEN_OBJECTS.gateFromRimMetres)));
  const away = scale(sub(direction, gate), PLANET.radius);
  const aside = scale(cross(gate, radial), TORII.footApart);
  const holdsGate = cellOn(cell[2], gate)?.every((value, axis) => value === cell[axis]) ?? false;
  return holdsGate || Math.min(distanceBetween(away, aside), distanceBetween(away, scale(aside, -1))) < metresFromPillar('bench');
}

const isLeaning = (way: Vec3): boolean => dot(way, way) > GARDEN_OBJECTS.leansNowhere;
const mayHoldBench = (cell: Cell, seed: number): boolean => {
  const own = ownNumber(cell, seed);
  return own >= benchNumbers.from && own <= benchNumbers.to;
};

function benchIn(planet: Planet, site: GardenSite, cell: Cell): readonly LaidBench[] {
  const groundAt = (direction: Vec3): GardenGround => gardenAt(onFlat(direction), planet.seed).ground;
  const up = middleOf(cell);
  if (gardenSiteNear(onFlat(up), planet.seed)?.id !== site.id) return [];
  const [east, north] = tangentBasis(up);
  const towards = (ground: GardenGround, metres: number): Vec3 => roundAbout(east, north)
    .filter((step) => groundAt(add(up, scale(step, metres / PLANET.radius))) === ground)
    .reduce<Vec3>(add, [0, 0, 0]);
  const ground = groundAt(up);
  if ((ground !== 'lawn' && ground !== 'bed') || isKeptForGate(site, cell) || isLeaning(towards('pond', GARDEN_OBJECTS.fenceFromBankMetres))) return [];
  const toPath = towards('path', GARDEN_OBJECTS.besidePathMetres);
  const radius = surfaceRadius(planet, up);
  if (!isLeaning(toPath) || radius < seaRadiusOf(planet) + GARDEN_OBJECTS.aboveSea) return [];
  const ahead = normalize(toPath);
  return [{ cell, turn: Math.atan2(dot(ahead, north), dot(ahead, east)), foot: scale(up, radius), up, ahead, aside: cross(up, ahead) }];
}

const inOrder = ({ cell: one }: LaidBench, { cell: other }: LaidBench): number => one[0] - other[0] || one[1] - other[1] || one[2] - other[2];

export const BENCH_FLOATS = 8;

export function benchRows(benches: readonly LaidBench[]): Float32Array<ArrayBuffer> {
  const rows = benches.length ? benches.map(({ cell, turn, foot }) => [...cell, turn, ...foot, 0]) : [[-1, 0, 0, 0, 0, 0, 0, 0]];
  return new Float32Array(rows.flat());
}

function layBenches(planet: Planet): GardenBenches {
  const sites = planet.recipe.hasGardens ? gardenSites(planet.seed) : [];
  const gardens = new Map(sites.map((site): readonly [number, Garden] => {
    const benches = cellsRound(site, planet.seed).flatMap((cell) => benchIn(planet, site, cell));
    return [site.id, { benches, rests: benches.flatMap((bench) => restsIn(bench, SITS)) }];
  }));
  const gardenNear = (position: Vec3): Garden => {
    const site = gardens.size ? gardenSiteNear(onFlat(position), planet.seed) : null;
    return (site && distanceBetween(onFlat(position), site.centre) < GARDENS.radius + SEAT.half && gardens.get(site.id)) || NO_GARDEN;
  };
  return {
    all: [...gardens.values()].flatMap(({ benches }) => benches).toSorted(inOrder),
    near: (position) => gardenNear(position).benches,
    rests: (position) => gardenNear(position).rests,
    topAt: (direction) => {
      for (const { foot, up, ahead, aside } of gardenNear(direction).benches) {
        const radius = Math.hypot(...foot);
        const away = scale(sub(normalize(direction), up), radius);
        if (Math.abs(dot(away, ahead)) < SEAT.deep && Math.abs(dot(away, aside)) < SEAT.half) return radius + SEAT.tall;
      }
      return -Infinity;
    },
  };
}

export const gardenBenchesOn = madeOnce(layBenches);
