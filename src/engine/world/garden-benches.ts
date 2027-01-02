/** @central Where the benches of the gardens stand, for whoever sits on one or walks into one. The card scatters them by itself; this asks the same lattice with the same chances, one garden at a time, and keeps the last few gardens anybody came near. A bench stands beside a path and looks at it. */
import { type Accepting, takesSitter } from '../mappings/levels/index.ts';
import { keptForFew } from '../math/last-few.ts';
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { BuiltFrame } from './bridges/bridge-ground.ts';
import { dominantFace } from './cube-sphere.ts';
import { GARDEN_BENCH, GARDEN_OBJECT_LAYER, GARDEN_OBJECTS, metresFromPillar } from './garden-objects.ts';
import { GARDENS, type GardenSite, gardenSiteNear, tangentBasis } from './garden-sites.ts';
import { type GardenGround, gardenAt, gardenRings, sectorAt } from './garden.ts';
import { bladeDirection, cellOf, layoutOf, projectOntoFace } from './grass-field.ts';
import { hash3 } from './noise.ts';
import { type RestingPlace, restsIn } from './resting-places.ts';
import { PLANET } from './terrain-params.ts';
import { TORII } from './torii.ts';

export const GARDEN_BENCHES = { gardensKept: 4, around: 8 } as const;

export interface GardenBenches {
  readonly near: (position: Vec3) => readonly BuiltFrame[];
  readonly rests: (position: Vec3) => readonly RestingPlace[];
  readonly topAt: (direction: Vec3) => number;
}

interface Garden {
  readonly benches: readonly BuiltFrame[];
  readonly rests: readonly RestingPlace[];
}

type Cell = readonly [face: number, x: number, y: number];

const FULL_TURN = 2 * Math.PI;
const layout = layoutOf(GARDEN_OBJECT_LAYER, PLANET.radius);
const chanceOf = ([face, x, y]: Cell, seed: number): number => (hash3(x, y, face, seed + 100 + GARDEN_OBJECT_LAYER.salt) & 0xffff) / 65535;
const middleOf = ([face, x, y]: Cell): Vec3 => bladeDirection(face, x, y, 0.5, 0.5, layout) as Vec3;
const onFlat = (direction: Vec3): Vec3 => scale(normalize(direction), PLANET.radius);

const { top, thick, half, planks, wide } = GARDEN_BENCH;
const SEAT = { deep: planks.at(-1)! + wide / 2, half, tall: top + thick / 2 };
const SITS: readonly Accepting[] = [takesSitter({ front: SEAT.deep, back: -SEAT.deep, tall: SEAT.tall, half: SEAT.half })];
const NO_GARDEN: Garden = { benches: [], rests: [] };

function cellOn(face: number, direction: Vec3): Cell | undefined {
  const place = projectOntoFace(face, direction);
  return place && [face, cellOf(place.s, layout), cellOf(place.t, layout)];
}

function cellsRound({ centre, east, north }: GardenSite): readonly Cell[] {
  const rim = Array.from({ length: GARDEN_BENCHES.around }, (_, nth): Vec3 => {
    const turn = (nth / GARDEN_BENCHES.around) * FULL_TURN;
    return normalize(add(centre, scale(add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn))), GARDENS.radius)));
  });
  const reach = Math.ceil(GARDENS.radius / GARDEN_OBJECT_LAYER.spacing) + 2;
  const span = Array.from({ length: 2 * reach + 1 }, (_, nth) => nth - reach);
  return [...new Set(rim.map(dominantFace))].flatMap((face) => {
    const middle = cellOn(face, normalize(centre));
    if (!middle) return [];
    return span.flatMap((x) => span.map((y): Cell => [face, middle[1] + x, middle[2] + y])).filter((cell) => dominantFace(middleOf(cell)) === face);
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
  const holdsGate = cellOn(cell[0], gate)?.every((value, axis) => value === cell[axis]) ?? false;
  return holdsGate || Math.min(distanceBetween(away, aside), distanceBetween(away, scale(aside, -1))) < metresFromPillar('bench');
}

export function createGardenBenches(radiusAt: (direction: Vec3) => number, seed: number, seaRadius: number): GardenBenches {
  const groundAt = (direction: Vec3): GardenGround => gardenAt(onFlat(direction), seed).ground;
  const towards = (direction: Vec3, ground: GardenGround, metres: number): Vec3 => {
    const [east, north] = tangentBasis(direction);
    return Array.from({ length: GARDEN_BENCHES.around }, (_, nth): Vec3 => {
      const turn = (nth / GARDEN_BENCHES.around) * FULL_TURN;
      return add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn)));
    }).filter((step) => groundAt(add(direction, scale(step, metres / PLANET.radius))) === ground).reduce(add, [0, 0, 0]);
  };
  const isAny = (way: Vec3): boolean => dot(way, way) > GARDEN_OBJECTS.leansNowhere;
  const benchIn = (site: GardenSite, cell: Cell): readonly BuiltFrame[] => {
    const chance = chanceOf(cell, seed);
    const { lampShare, benchShare, fenceFromBankMetres, besidePathMetres, aboveSea } = GARDEN_OBJECTS;
    if (chance < lampShare || chance > lampShare + benchShare) return [];
    const up = middleOf(cell);
    const ground = groundAt(up);
    if ((ground !== 'lawn' && ground !== 'bed') || isKeptForGate(site, cell) || isAny(towards(up, 'pond', fenceFromBankMetres))) return [];
    const toPath = towards(up, 'path', besidePathMetres);
    const radius = radiusAt(up);
    if (!isAny(toPath) || radius < seaRadius + aboveSea) return [];
    const ahead = normalize(toPath);
    return [{ foot: scale(up, radius), up, ahead, aside: cross(up, ahead) }];
  };
  const gardenOf = keptForFew((before: GardenSite, now: GardenSite) => before.id === now.id, (site): Garden => {
    const benches = cellsRound(site).flatMap((cell) => benchIn(site, cell));
    return { benches, rests: benches.flatMap((bench) => restsIn(bench, SITS)) };
  }, GARDEN_BENCHES.gardensKept);
  const gardenNear = (position: Vec3): Garden => {
    const site = gardenSiteNear(onFlat(position), seed);
    return site && distanceBetween(onFlat(position), site.centre) < GARDENS.radius + SEAT.half ? gardenOf(site) : NO_GARDEN;
  };
  return {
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
