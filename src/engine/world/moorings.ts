/** @central Where the rowing boats wait. A boat lies only on open water: every point of two rings around the middle of its water is deep, and its berth keeps well clear of each sanctuary. From the middle the search goes outward to the nearest shore a person can wade from, and the boat lies there with its bow to the open water. The same seed always gives the same boats. */
import { hurried, type Patient } from '../math/patience.ts';
import { add, distanceBetween, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { ringAround, waterDepthAt } from './places.ts';
import type { Planet } from './planet.ts';
import { outermostOf, sanctuariesOf } from './sanctuary-site.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const MOORINGS = {
  tried: 7000,
  triedAtOnce: 32,
  open: [{ metres: 9, bearings: 8 }, { metres: 17, bearings: 12 }],
  openDepth: 0.5,
  berthDepth: 0.62,
  shoreLooked: 8,
  stepMetres: 1.5,
  farthestShore: 60,
  bearings: 20,
  apart: 60,
  offSanctuary: 14,
  openOffSanctuary: 10,
  roomForHull: 3.2,
  hullDepth: 0.34,
  hullAlong: [-2, 0, 2.3],
  besideMetres: 2.4,
} as const;

export interface Mooring {
  readonly up: Vec3;
  readonly bow: Vec3;
  readonly radius?: number;
}

export interface KeptClear {
  readonly up: Vec3;
  readonly metres: number;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const metresApart = (a: Vec3, b: Vec3): number => distanceBetween(a, b) * PLANET.radius;

function spreadOverTheSphere(index: number, count: number): Vec3 {
  const height = 1 - (2 * (index + 0.5)) / count;
  const across = Math.sqrt(1 - height * height);
  return [across * Math.cos(index * GOLDEN_ANGLE), height, across * Math.sin(index * GOLDEN_ANGLE)];
}

export function sanctuaryWaters(seed: number, margin: number): readonly KeptClear[] {
  return sanctuariesOf(seed).map((sanctuary) => ({ up: sanctuary.up, metres: outermostOf(sanctuary) + margin }));
}

const isClearOf = (kept: readonly KeptClear[], direction: Vec3): boolean => kept.every(({ up, metres }) => dot(up, direction) < Math.cos(metres / (PLANET.radius + TERRAIN.seaLevel)));

export function isOpenWater(planet: Planet, middle: Vec3): boolean {
  const isDeep = (direction: Vec3): boolean => waterDepthAt(planet, direction) >= MOORINGS.openDepth;
  return isDeep(middle) && MOORINGS.open.every(({ metres, bearings }) => ringAround(middle, metres, bearings).every(isDeep));
}

function berthFrom(planet: Planet, middle: Vec3, suits: (berth: Mooring) => boolean): Mooring | null {
  const depthAt = (direction: Vec3): number => waterDepthAt(planet, direction);
  for (let metres = MOORINGS.open[1].metres; metres <= MOORINGS.farthestShore; metres += MOORINGS.stepMetres) {
    const shores = ringAround(middle, metres + MOORINGS.shoreLooked, MOORINGS.bearings);
    const berths = ringAround(middle, metres, MOORINGS.bearings)
      .map((up, bearing) => ({ up, bow: normalize(tangentPart(sub(middle, up), up)), shore: shores[bearing]! }))
      .filter((berth) => depthAt(berth.up) <= MOORINGS.berthDepth && isAfloat(planet, berth) && suits(berth))
      .map(({ up, bow, shore }) => ({ up, bow, shoreDepth: depthAt(shore) }))
      .sort((a, b) => a.shoreDepth - b.shoreDepth);
    if (berths[0]) return { up: berths[0].up, bow: berths[0].bow };
  }
  return null;
}

function isAfloat(planet: Planet, { up, bow }: Mooring): boolean {
  return MOORINGS.hullAlong.every((along) => waterDepthAt(planet, normalize(add(up, scale(bow, along / PLANET.radius)))) >= MOORINGS.hullDepth);
}

type Clearance = (direction: Vec3, metres: number) => boolean;

export const mooringsOf = (planet: Planet, isClear: Clearance = () => true): readonly Mooring[] => hurried(mooringsPatiently(planet, isClear));

export function* mooringsPatiently(planet: Planet, isClear: Clearance): Patient<readonly Mooring[]> {
  const sanctuaries = sanctuaryWaters(planet.seed, MOORINGS.offSanctuary);
  const openOff = sanctuaryWaters(planet.seed, MOORINGS.openOffSanctuary);
  const moored: Mooring[] = [];
  const isApart = (direction: Vec3): boolean => moored.every(({ up }) => metresApart(up, direction) > MOORINGS.apart);
  for (let index = 0; index < MOORINGS.tried; index++) {
    if (index % MOORINGS.triedAtOnce === 0) yield;
    const middle = spreadOverTheSphere(index, MOORINGS.tried);
    if (!isClearOf(openOff, middle) || !isApart(middle) || !isOpenWater(planet, middle)) continue;
    const found = berthFrom(planet, middle, ({ up }) => isClearOf(sanctuaries, up) && isApart(up) && isClear(up, MOORINGS.roomForHull));
    if (found) moored.push(found);
    yield;
  }
  return moored;
}

export function shoreSideOf(planet: Planet, { up }: Pick<Mooring, 'up'>): Vec3 {
  const beside = ringAround(up, MOORINGS.besideMetres, 16);
  return beside.reduce((best, direction) => (waterDepthAt(planet, direction) < waterDepthAt(planet, best) ? direction : best));
}
