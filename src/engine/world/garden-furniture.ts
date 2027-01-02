/** @central Where the lamp posts, lanterns on ponds, fences, gates and benches of the gardens stand, laid once for a planet: the card draws this list (`furnitureRows`), and hands and feet meet the same one. A lawn or a bed beside a path may hold a lamp post or a bench, near the bank of a pond it holds a length of fence, a pond may hold a lantern, and every cell that holds a gate sets it, facing out. Nothing stands in the way through a gate or in its pillars, and two things never share a cell. A thing beside a path looks at it. */
import { madeOnce } from '../math/made-once.ts';
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { dominantFace } from './cube-sphere.ts';
import { furnitureNumber, GARDEN_BENCH, GARDEN_OBJECT_LAYER, GARDEN_OBJECTS, type GardenFurnishing, metresFromPillar } from './garden-objects.ts';
import { GARDENS, type GardenSite, gardenSiteNear, gardenSites, tangentBasis } from './garden-sites.ts';
import { type GardenGround, gardenAt, gardenRings, sectorAt } from './garden.ts';
import { bladeDirection, cellOf, layoutOf, ownsBlade, projectOntoFace } from './grass-field.ts';
import { type LatticeCell, type LaidList, laidRows, nearOf, type Outline, type StandingSolid, type StandingSolids, topAmong } from './laid-list.ts';
import { hash3 } from './noise.ts';
import { type Planet, seaRadiusOf, surfaceRadius } from './planet.ts';
import { STREET_LAMP } from './street-lamp.ts';
import { PLANET } from './terrain-params.ts';
import { TORII } from './torii.ts';
import { FULL_TURN } from './turns.ts';

type LaidKind = GardenFurnishing | 'garden gate';

export interface LaidFurniture extends StandingSolid<LaidKind> {
  readonly cell: LatticeCell;
  readonly turn: number;
  readonly site: GardenSite['id'];
}

export interface GardenFurniture extends StandingSolids {
  readonly all: readonly LaidFurniture[];
  readonly near: (position: Vec3) => readonly LaidFurniture[];
}

interface Gate {
  readonly up: Vec3;
  readonly radial: Vec3;
  readonly toSpoke: number;
}

interface Chosen {
  readonly kind: LaidKind;
  readonly up: Vec3;
  readonly faces: Vec3;
}

const AROUND = 8;
const TRAITS_SALT = 100;
const MOST = 0xffff;
const layout = layoutOf(GARDEN_OBJECT_LAYER, PLANET.radius);

const { top, thick, half, planks, wide } = GARDEN_BENCH;
export const BENCH_SEAT = { deep: planks.at(-1)! + wide / 2, half, tall: top + thick / 2 } as const;

const round = (reach: number, tall: number, aside = 0): Outline => ({ at: [0, aside], half: [reach, reach], isRound: true, tall });
const box = (ahead: number, aside: number, tall: number): Outline => ({ at: [0, 0], half: [ahead, aside], isRound: false, tall });
export const LAMP_POST_OUTLINE: readonly Outline[] = [round(STREET_LAMP.standsWide, STREET_LAMP.lanternFoot)];
export const FURNITURE_OUTLINES: Readonly<Record<LaidKind, readonly Outline[]>> = {
  'lamp post': LAMP_POST_OUTLINE,
  'pond lantern': [],
  fence: [box(0.06, 1.12, 0.75)],
  'garden gate': [-1, 1].map((side) => round(0.24, TORII.pillarHeight, side * (TORII.footApart - 0.03))),
  bench: [box(BENCH_SEAT.deep, BENCH_SEAT.half, BENCH_SEAT.tall)],
};
const STANDS_WITHIN = TORII.roofHalf;

const onFlat = (direction: Vec3): Vec3 => scale(normalize(direction), PLANET.radius);
const middleOf = ([x, y, face]: LatticeCell): Vec3 => bladeDirection(face, x, y, 0.5, 0.5, layout) as Vec3;
const chanceOf = ([x, y, face]: LatticeCell, seed: number): number => (hash3(x, y, face, seed + TRAITS_SALT + GARDEN_OBJECT_LAYER.salt) & MOST) / MOST;
const isLeaning = (way: Vec3): boolean => dot(way, way) > GARDEN_OBJECTS.leansNowhere;

function cellOn(face: number, direction: Vec3): LatticeCell | undefined {
  const place = projectOntoFace(face, direction);
  return place && [cellOf(place.s, layout), cellOf(place.t, layout), face];
}

const roundAbout = (east: Vec3, north: Vec3): readonly Vec3[] => Array.from({ length: AROUND }, (_, nth): Vec3 => {
  const turn = (nth / AROUND) * FULL_TURN;
  return add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn)));
});

function cellsRound({ centre, east, north }: GardenSite): readonly LatticeCell[] {
  const rim = roundAbout(east, north).map((way) => normalize(add(centre, scale(way, GARDENS.radius))));
  const reach = Math.ceil(GARDENS.radius / GARDEN_OBJECT_LAYER.spacing) + 2;
  const span = Array.from({ length: 2 * reach + 1 }, (_, nth) => nth - reach);
  return [...new Set(rim.map(dominantFace))].flatMap((face) => {
    const middle = cellOn(face, normalize(centre));
    if (!middle) return [];
    return span.flatMap((x) => span.map((y): LatticeCell => [middle[0] + x, middle[1] + y, face])).filter((cell) => ownsBlade(face, middleOf(cell)) && distanceBetween(onFlat(middleOf(cell)), centre) < GARDENS.radius + GARDEN_OBJECTS.gateSearchMetres);
  });
}

function gateNear({ centre, east, north, id }: GardenSite, direction: Vec3): Gate | undefined {
  const offset = sub(onFlat(direction), centre);
  const [x, y] = [dot(offset, east), dot(offset, north)];
  const far = Math.hypot(x, y);
  if (Math.abs(far - GARDENS.radius) > GARDEN_OBJECTS.gateSearchMetres) return undefined;
  const sector = sectorAt(Math.atan2(y, x) / FULL_TURN, far, gardenRings(id) - 1, id);
  const swing = ((sector.along < 0 ? -1 : 1) * sector.toSpoke) / far;
  const [cos, sin] = [Math.cos(swing), Math.sin(swing)];
  const radial = add(scale(east, (x * cos - y * sin) / far), scale(north, (y * cos + x * sin) / far));
  return { up: normalize(add(centre, scale(radial, GARDENS.radius - GARDEN_OBJECTS.gateFromRimMetres))), radial, toSpoke: sector.toSpoke };
}

function metresToPillars({ up, radial }: Gate, direction: Vec3): number {
  const away = scale(sub(direction, up), PLANET.radius);
  const aside = scale(cross(up, radial), TORII.footApart);
  return Math.min(distanceBetween(away, aside), distanceBetween(away, scale(aside, -1)));
}

function furnishingAt(up: Vec3, chance: number, seed: number): Omit<Chosen, 'up'> | undefined {
  const { lampShare, benchShare, lanternShare, fenceFromBankMetres, besidePathMetres } = GARDEN_OBJECTS;
  const groundAt = (direction: Vec3): GardenGround => gardenAt(onFlat(direction), seed).ground;
  const [east, north] = tangentBasis(up);
  const towards = (ground: GardenGround, metres: number): Vec3 => roundAbout(east, north)
    .filter((step) => groundAt(add(up, scale(step, metres / PLANET.radius))) === ground)
    .reduce<Vec3>(add, [0, 0, 0]);
  const ground = groundAt(up);
  if (ground === 'pond') return chance < lanternShare ? { kind: 'pond lantern', faces: east } : undefined;
  if (ground !== 'lawn' && ground !== 'bed') return undefined;
  const toBank = towards('pond', fenceFromBankMetres);
  if (isLeaning(toBank)) return { kind: 'fence', faces: normalize(toBank) };
  if (chance > lampShare + benchShare) return undefined;
  const toPath = towards('path', besidePathMetres);
  return isLeaning(toPath) ? { kind: chance < lampShare ? 'lamp post' : 'bench', faces: normalize(toPath) } : undefined;
}

function chosenFor(site: GardenSite, cell: LatticeCell, seed: number): Chosen | undefined {
  const up = middleOf(cell);
  if (gardenSiteNear(onFlat(up), seed)?.id !== site.id) return undefined;
  const gate = gateNear(site, up);
  const holdsGate = gate && cellOn(cell[2], gate.up)?.every((value, axis) => value === cell[axis]);
  if (holdsGate && ownsBlade(cell[2], gate.up)) return { kind: 'garden gate', up: gate.up, faces: gate.radial };
  if (gate && gate.toSpoke <= GARDENS.gateHalfWidth) return undefined;
  const chosen = furnishingAt(up, chanceOf(cell, seed), seed);
  if (!chosen || (gate && metresToPillars(gate, up) < metresFromPillar(chosen.kind as GardenFurnishing))) return undefined;
  return { ...chosen, up };
}

function furnitureIn(planet: Planet, site: GardenSite, cell: LatticeCell): readonly LaidFurniture[] {
  const chosen = chosenFor(site, cell, planet.seed);
  if (!chosen) return [];
  const { kind, up, faces } = chosen;
  const radius = surfaceRadius(planet, up);
  if (radius < seaRadiusOf(planet) + GARDEN_OBJECTS.aboveSea) return [];
  const aside = normalize(cross(up, faces));
  const [east, north] = tangentBasis(up);
  const ahead = cross(aside, up);
  return [{ kind, cell, site: site.id, long: 1, turn: Math.atan2(dot(ahead, north), dot(ahead, east)), foot: scale(up, radius), up, ahead, aside }];
}

function partOf([x, y, face]: LatticeCell, up: Vec3): readonly [number, number] {
  const { s, t } = projectOntoFace(face, up)!;
  return [(s + 1) / layout.cellUv - x, (t + 1) / layout.cellUv - y];
}

export const furnitureRows = ({ all }: Pick<GardenFurniture, 'all'>): LaidList => laidRows(all.map(({ cell, kind, turn, up }) => ({ cell, kind: furnitureNumber(kind), part: partOf(cell, up), measure: turn })));

function layFurniture(planet: Planet): GardenFurniture {
  const sites = planet.recipe.hasGardens ? gardenSites(planet.seed) : [];
  const all = sites.flatMap((site) => cellsRound(site).flatMap((cell) => furnitureIn(planet, site, cell)));
  const near = nearOf(all, () => STANDS_WITHIN);
  return { all, near, topAt: topAmong(near, ({ kind }) => FURNITURE_OUTLINES[kind]) };
}

export const gardenFurnitureOn = madeOnce(layFurniture);
