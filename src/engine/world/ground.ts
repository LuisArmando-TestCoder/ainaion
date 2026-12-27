/** @central The ground as the world has it: the wild terrain, with room made for what is built on it. Around a structure the land is cut under a wide shallow cone that starts just past its last step, a little below the sea, so a hill gives way in a slope with no cliff or seam, and ground that was already lower stays as it was. After that every garden on dry land gets its mesa (mesas.ts), so a garden and the portal in it always stand on level ground. How wide each sanctuary may be is decided here too, from its own dice and from how near its neighbours stand. The great mountain (mount.ts) is laid over the wild ground first; only the giants' road is still planned on the land as it was without it, and led round its foot. The salt flat (salt-flat.ts) is levelled into the same ground, and the giants' road may cross it. Everything that asks how high the ground is, on the CPU or the GPU, asks surfaceHeight. */
import { hurried, type Patient } from '../math/patience.ts';
import { normalize, type Vec3 } from '../math/vec3.ts';
import { GARDENS, gardenSites, liesInWater, type GardenSite } from './garden-sites.ts';
import { levelledBy, type Mesas, mesasWgsl, metresOverSea, planMesasPatiently } from './mesas.ts';
import { hash3, smoothMin } from './noise.ts';
import { mountWgsl, raisedByMount } from './mount.ts';
import { flattenedToSalt, saltFlatWgsl } from './salt-flat.ts';
import { sierraLift, sierraWgsl } from './sierra.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';
import { wildHeight } from './terrain.ts';

export const SANCTUARY_ROOM = {
  narrowest: 54,
  widest: 66,
  stairs: 2,
  shoreBelowSea: 1.1,
  shoreWalk: 1.5,
  slope: 0.42,
  eases: 2.4,
  neighbourGap: 3,
  wades: 6,
} as const;

export interface SanctuaryRoom {
  readonly site: GardenSite;
  readonly up: Vec3;
  readonly floorRadius: number;
}

export interface Clearing {
  readonly up: Vec3;
  readonly radius: number;
}

const WIDTH_SALT = 160;

const perSeed = <T>(make: (seed: number) => T): ((seed: number) => T) => {
  const made = new Map<number, T>();
  return (seed) => {
    const known = made.get(seed);
    if (known !== undefined) return known;
    const fresh = make(seed);
    made.set(seed, fresh);
    return fresh;
  };
};

export const sanctuaryRooms = perSeed((seed): readonly SanctuaryRoom[] => {
  const sites = gardenSites(seed).map((site) => ({ site, up: normalize(site.centre), isWet: liesInWater(site, seed) }));
  return sites
    .filter(({ isWet }) => isWet)
    .sort((a, b) => a.site.id - b.site.id)
    .map(({ site, up }) => {
      const beside = SANCTUARY_ROOM.stairs + SANCTUARY_ROOM.neighbourGap;
      const free = sites.filter((other) => other.site !== site).map((other) => (other.isWet ? metresOverSea(up, other.up) / 2 : metresOverSea(up, other.up) - GARDENS.radius) - beside);
      const wished = SANCTUARY_ROOM.narrowest + (SANCTUARY_ROOM.widest - SANCTUARY_ROOM.narrowest) * ((hash3(site.id, WIDTH_SALT, 0, seed) >>> 8) / 0x1000000);
      return { site, up, floorRadius: Math.min(wished, ...free) };
    });
});

export const clearingsOf = perSeed((seed): readonly Clearing[] => sanctuaryRooms(seed).map(({ up, floorRadius }) => ({ up, radius: floorRadius + SANCTUARY_ROOM.stairs + SANCTUARY_ROOM.shoreWalk })));

const SHORE = TERRAIN.seaLevel - SANCTUARY_ROOM.shoreBelowSea;
const FARTHEST_CUT = PLANET.terrainCeiling / SANCTUARY_ROOM.slope;

function clearedHeight(x: number, y: number, z: number, direction: Vec3, seed: number, hasMount: boolean): number {
  const wild = wildHeight(x, y, z, seed) + sierraLift(direction, seed);
  return clearingsOf(seed).reduce((height, { up, radius }) => {
    const past = metresOverSea(direction, up) - radius;
    return past > FARTHEST_CUT ? height : smoothMin(height, SHORE + SANCTUARY_ROOM.slope * Math.max(0, past), SANCTUARY_ROOM.eases);
  }, hasMount ? flattenedToSalt(raisedByMount(wild, direction, seed), direction, seed) : wild);
}

const settled = new Map<number, Mesas>();

export function* mesasPatiently(seed: number): Patient<Mesas> {
  const dry = gardenSites(seed).filter((site) => !liesInWater(site, seed));
  yield;
  const shores = clearingsOf(seed).map(({ up, radius }) => ({ up, radius: radius - SANCTUARY_ROOM.shoreWalk, height: SHORE }));
  const mesas = yield* planMesasPatiently(dry, shores, (up) => clearedHeight(up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius, up, seed, false));
  settled.set(seed, mesas);
  return mesas;
}

export const mesasOf = (seed: number): Mesas => settled.get(seed) ?? hurried(mesasPatiently(seed));

export function surfaceHeight(x: number, y: number, z: number, seed: number, hasMount = true): number {
  const direction = normalize([x, y, z]);
  return levelledBy(mesasOf(seed), clearedHeight(x, y, z, direction, seed, hasMount), direction);
}

const f = (value: number): string => value.toFixed(6);

export function groundWgsl(seed: number): string {
  const cuts = clearingsOf(seed).map(({ up, radius }) => `  height = clearedFor(height, direction, vec4f(${up.map(f).join(', ')}, ${f(radius)}));`);
  return `
${sierraWgsl(seed)}
${mountWgsl(seed)}
${saltFlatWgsl(seed)}
fn clearedFor(height: f32, direction: vec3f, clearing: vec4f) -> f32 {
  let past = 2.0 * asin(min(1.0, 0.5 * distance(direction, clearing.xyz))) * SEA_RADIUS - clearing.w;
  if (past > ${f(FARTHEST_CUT)}) {
    return height;
  }
  return smoothMin(height, ${f(SHORE)} + ${f(SANCTUARY_ROOM.slope)} * max(0.0, past), ${f(SANCTUARY_ROOM.eases)});
}
${mesasWgsl(mesasOf(seed))}
fn surfaceHeight(p: vec3f) -> f32 {
  let direction = normalize(p);
  var height = flattenedToSalt(raisedByMount(raisedBySierras(wildHeight(p, ${seed >>> 0}u), direction), direction), direction);
${cuts.join('\n')}
  return levelledByMesas(height, direction);
}
`;
}
