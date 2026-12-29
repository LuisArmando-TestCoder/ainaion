/** @central Works out on the processor what garden-object.wgsl.ts sets into a garden, cell by cell in the same way, so that a test can hold it to GARDEN_GROUND: each gate once, by the cell it stands in, and the furniture round it clear of its pillars. */
import { add, cross, distanceBetween, dot, normalize, scale, type Vec3 } from '../../src/engine/math/vec3.ts';
import { dominantFace, FACES } from '../../src/engine/world/cube-sphere.ts';
import { GARDEN_OBJECT_LAYER, GARDEN_OBJECTS, type GardenFurnishing, metresFromPillar } from '../../src/engine/world/garden-objects.ts';
import { GARDENS, gardenSiteNear, type GardenSite } from '../../src/engine/world/garden-sites.ts';
import { gardenAt, gardenFolds, type GardenGround, gardenIsAligned, gardenRings } from '../../src/engine/world/garden.ts';
import { bladeDirection, cellOf, layoutOf, ownsBlade, projectOntoFace } from '../../src/engine/world/grass-field.ts';
import { hash3 } from '../../src/engine/world/noise.ts';
import type { Placed } from '../../src/engine/world/placement-rules.ts';
import { PLANET } from '../../src/engine/world/terrain-params.ts';
import { TORII } from '../../src/engine/world/torii.ts';
import { FULL_TURN } from '../../src/engine/world/turns.ts';

const LAYOUT = layoutOf(GARDEN_OBJECT_LAYER, PLANET.radius);
const ACROSS = Math.ceil((GARDENS.radius * 1.6) / GARDEN_OBJECT_LAYER.spacing);
const AROUND = Array.from({ length: 8 }, (_, step) => (step / 8) * FULL_TURN);
const TRAITS_SALT = 100;
const GROUND = { slope: 0, wet: 0, light: 1 } as const;

const unitOf = (hash: number): number => (hash & 0xffff) / 65535;
const fract = (value: number): number => value - Math.floor(value);
const flatOf = (direction: Vec3): Vec3 => scale(direction, PLANET.radius);
const placed = (kind: string, spot: Vec3): Placed => ({ kind, spot, ground: GROUND, size: 1 });

interface Gate {
  readonly at: Vec3;
  readonly pillars: readonly Vec3[];
  readonly toSpoke: number;
}

function gateNear(site: GardenSite, flat: Vec3): Gate | undefined {
  const from = add(flat, scale(site.centre, -1));
  const [x, y] = [dot(from, site.east), dot(from, site.north)];
  const far = Math.hypot(x, y);
  if (Math.abs(far - GARDENS.radius) > GARDEN_OBJECTS.gateSearchMetres) return undefined;
  const ring = gardenRings(site.id) - 1;
  const isAligned = gardenIsAligned(site.id);
  const sectors = isAligned ? gardenFolds(site.id) * (ring + 1) : GARDENS.sectorsFewest + ring * GARDENS.sectorsPerRing + (hash3(ring, 1, 0, site.id) % 3);
  const within = fract(fract(Math.atan2(y, x) / FULL_TURN - (isAligned ? 0 : unitOf(hash3(ring, 2, 0, site.id)))) * sectors);
  const toSpoke = (Math.min(within, 1 - within) * FULL_TURN * far) / sectors;
  const bearing = Math.atan2(y, x) + ((within < 0.5 ? -1 : 1) * toSpoke) / far;
  const radial = add(scale(site.east, Math.cos(bearing)), scale(site.north, Math.sin(bearing)));
  const at = normalize(add(site.centre, scale(radial, GARDENS.radius - GARDEN_OBJECTS.gateFromRimMetres)));
  const aside = scale(cross(at, radial), TORII.footApart);
  return { at, pillars: [add(flatOf(at), aside), add(flatOf(at), scale(aside, -1))], toSpoke };
}

function touches(ground: GardenGround, direction: Vec3, metres: number, seed: number): boolean {
  const east = normalize(cross(Math.abs(direction[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], direction));
  const north = cross(direction, east);
  const met = AROUND.filter((turn) => gardenAt(flatOf(normalize(add(direction, scale(add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn))), metres / PLANET.radius)))), seed).ground === ground);
  const pull = Math.hypot(met.reduce((sum, turn) => sum + Math.cos(turn), 0), met.reduce((sum, turn) => sum + Math.sin(turn), 0));
  return pull > 1e-6;
}

function furnishingAt(direction: Vec3, chance: number, seed: number): GardenFurnishing | undefined {
  const { ground } = gardenAt(flatOf(direction), seed);
  const { benchShare, besidePathMetres, fenceFromBankMetres, lampShare, lanternShare } = GARDEN_OBJECTS;
  if (ground === 'pond') return chance < lanternShare ? 'pond lantern' : undefined;
  if (ground !== 'lawn' && ground !== 'bed') return undefined;
  if (touches('pond', direction, fenceFromBankMetres, seed)) return 'fence';
  if (chance > lampShare + benchShare || !touches('path', direction, besidePathMetres, seed)) return undefined;
  return chance < lampShare ? 'lamp post' : 'bench';
}

function furnitureOnFace(site: GardenSite, face: number, seed: number): readonly Placed[] {
  const middle = projectOntoFace(face, normalize(site.centre));
  if (!middle) return [];
  const cells = Array.from({ length: 2 * ACROSS + 1 }, (_, index) => index - ACROSS);
  return cells.flatMap((over) => cells.flatMap((down): readonly Placed[] => {
    const [x, y] = [cellOf(middle.s, LAYOUT) + over, cellOf(middle.t, LAYOUT) + down];
    const direction = bladeDirection(face, x, y, 0.5, 0.5, LAYOUT) as Vec3;
    const flat = flatOf(direction);
    if (!ownsBlade(face, direction) || gardenSiteNear(flat, seed)?.id !== site.id) return [];
    const gate = gateNear(site, flat);
    const place = gate && projectOntoFace(face, gate.at);
    if (gate && place && dominantFace(gate.at) === face && cellOf(place.s, LAYOUT) === x && cellOf(place.t, LAYOUT) === y) return gate.pillars.map((pillar) => placed('gate pillar', pillar));
    if (gate && gate.toSpoke <= GARDENS.gateHalfWidth) return [];
    const kind = furnishingAt(direction, unitOf(hash3(x, y, face, seed + TRAITS_SALT + GARDEN_OBJECT_LAYER.salt)), seed);
    if (kind === undefined || gate?.pillars.some((pillar) => distanceBetween(pillar, flat) < metresFromPillar(kind))) return [];
    return [placed(kind, flat)];
  }));
}

export function furnitureOf(site: GardenSite, seed: number): readonly Placed[] {
  return FACES.flatMap((_, face) => furnitureOnFace(site, face, seed));
}
