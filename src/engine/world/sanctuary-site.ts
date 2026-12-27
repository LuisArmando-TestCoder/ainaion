/** @central Where sanctuaries stand and how they meet the world. Every garden whose centre lies under the sea has one around it, as wide as ground.ts found room for. A sanctuary's own frame bends with the planet: x and z run along the sea from its centre and y is height above the sea, so its floor is level underfoot everywhere. It sinks and rises by one number, `lift`, and the ground, the line of sight and the picture all read that number. */
import { add, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import type { GardenSite } from './garden-sites.ts';
import { sanctuaryRooms } from './sanctuary-ground.ts';
import type { FloraBiome } from './palettes.ts';
import { FAMILIES, floorAt, SANCTUARY, sanctuaryPlan, stoneFills, topOfStone, type SanctuaryPlan } from './sanctuary-plan.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';
import type { Sight } from './voxel-sight.ts';

export const SEA_RADIUS = PLANET.radius + TERRAIN.seaLevel;
export const outermostOf = ({ plan }: { readonly plan: Pick<SanctuaryPlan, 'floorRadius'> }): number => plan.floorRadius + SANCTUARY.stairs * SANCTUARY.stairWide;
const HIGHEST = SANCTUARY.hoopHeight + 1;
const SIGHT_STEP = 0.2;
const PETALS_RISE_TO = 60;

export interface Sanctuary {
  readonly site: GardenSite;
  readonly up: Vec3;
  readonly plan: SanctuaryPlan;
  readonly biome: FloraBiome;
}

function floraBiomeAt(up: Vec3, seed: number): FloraBiome {
  const { meadow, sand, snow, rock } = biomeAt(scale(up, SEA_RADIUS), up, seed);
  const shares: Readonly<Record<FloraBiome, number>> = { meadow, sand, snow, rock };
  return (Object.keys(shares) as FloraBiome[]).reduce((best, next) => (shares[next] > shares[best] ? next : best));
}

export function sanctuariesOf(seed: number): readonly Sanctuary[] {
  return sanctuaryRooms(seed).map(({ site, up, floorRadius }, index) => ({ site, up, plan: sanctuaryPlan(FAMILIES[index % FAMILIES.length]!, site.id, floorRadius), biome: floraBiomeAt(up, seed) }));
}

type Frame = Pick<Sanctuary, 'site' | 'up'>;

export function toSanctuary({ site, up }: Frame, world: Vec3): Vec3 {
  const ahead = dot(world, up);
  const spread = SEA_RADIUS / ahead;
  return [dot(world, site.east) * spread, length(world) - SEA_RADIUS, dot(world, site.north) * spread];
}

export function fromSanctuary({ site, up }: Frame, [x, y, z]: Vec3): Vec3 {
  return scale(normalize(add(scale(up, SEA_RADIUS), add(scale(site.east, x), scale(site.north, z)))), SEA_RADIUS + y);
}

export function isNear(sanctuary: Pick<Sanctuary, 'up' | 'plan'>, direction: Vec3): boolean {
  return dot(sanctuary.up, direction) > Math.cos((outermostOf(sanctuary) + 1) / SEA_RADIUS);
}

export function isBelowHorizon(sanctuary: Pick<Sanctuary, 'up' | 'plan'>, eye: Vec3): boolean {
  const eyeRadius = Math.max(length(eye), PLANET.radius);
  const seenOver = Math.acos(PLANET.radius / eyeRadius) + Math.acos(PLANET.radius / (SEA_RADIUS + PETALS_RISE_TO));
  return Math.acos(Math.min(1, Math.max(-1, dot(sanctuary.up, normalize(eye))))) > seenOver + outermostOf(sanctuary) / PLANET.radius;
}

export function thresholdHeight(sanctuary: Sanctuary): number {
  return floorAt(sanctuary.plan, 0);
}

export interface Standing {
  readonly sanctuary: Sanctuary;
  readonly lift: number;
  readonly trunk: number;
}

function trunkTop(radius: number, trunk: number): number {
  return radius < SANCTUARY.trunkRadius * trunk ? HIGHEST : -Infinity;
}

export function radiusOnSanctuary({ sanctuary, lift, trunk }: Standing, direction: Vec3, groundRadius: number): number {
  if (lift <= -SANCTUARY.sunk || !isNear(sanctuary, direction)) return groundRadius;
  const [x, , z] = toSanctuary(sanctuary, direction);
  const radius = Math.sqrt(x * x + z * z);
  if (radius >= outermostOf(sanctuary)) return groundRadius;
  const top = Math.max(topOfStone(sanctuary.plan, radius, Math.atan2(z, x)), trunkTop(radius, trunk));
  return Math.max(groundRadius, SEA_RADIUS + top + lift);
}

export function lidOver(standing: readonly Standing[], direction: Vec3): number {
  const under = standing.filter(({ sanctuary, lift }) => lift > -SANCTUARY.sunk && isNear(sanctuary, direction));
  return under.reduce((top, { lift }) => Math.max(top, SEA_RADIUS + HIGHEST + lift), 0);
}

function clearShareAmong({ sanctuary, lift }: Standing, from: Vec3, to: Vec3): number {
  const [a, b] = [toSanctuary(sanctuary, from), toSanctuary(sanctuary, to)];
  const span = Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2);
  const steps = Math.ceil(span / SIGHT_STEP);
  const outermost = outermostOf(sanctuary);
  for (let step = 0; step <= steps; step++) {
    const share = step / Math.max(1, steps);
    const x = a[0] + (b[0] - a[0]) * share;
    const y = a[1] + (b[1] - a[1]) * share - lift;
    const z = a[2] + (b[2] - a[2]) * share;
    const radius = Math.sqrt(x * x + z * z);
    if (y > HIGHEST || radius >= outermost) continue;
    if (stoneFills(sanctuary.plan, radius, Math.atan2(z, x), y)) return share;
  }
  return 1;
}

const LONGEST_CLOSE_LOOK = 60;

export function sightAmong(open: Sight, standing: () => readonly Standing[]): Sight {
  const isBeside = ({ sanctuary, lift }: Standing, from: Vec3, to: Vec3): boolean => {
    if (lift <= -SANCTUARY.sunk) return false;
    const nearby = Math.cos((outermostOf(sanctuary) + LONGEST_CLOSE_LOOK) / SEA_RADIUS);
    return dot(sanctuary.up, normalize(from)) > nearby && dot(sanctuary.up, normalize(to)) > nearby;
  };
  const clearShare = (from: Vec3, to: Vec3): number => standing().filter((each) => isBeside(each, from, to)).reduce((share, each) => Math.min(share, clearShareAmong(each, from, to)), open.clearShare(from, to));
  return { clearShare, clear: (from, to) => clearShare(from, to) === 1 };
}
