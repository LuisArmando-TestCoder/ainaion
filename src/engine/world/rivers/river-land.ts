/** @central How rivers lie in the land. `riversIn` finds them on the ground the other landforms leave, once for each seed, and gives a recipe what it needs: `level` digs the bed, lays a low bank beside the water and lets it rise gently until it is the land again, the farther the higher that land stands, but quickly beside a fall and in a carved channel, so their walls are cliffs, and beside the water every stretch nearby has a say in how high the bank lies, so the ground never jumps where one stretch hands over to the next; `cover` bares the bed and a frayed edge of it, `shore` tells how far the water is, for the sand beside it, and `dry` is 0 in and close to the water, for whatever must not grow there. `riverAt` answers for one place: how far the water is, how far the rim of its channel, how deep it is, and where it runs. A country that asks for `lakes` has them in the same index, so every answer holds for them too; only `netOf`, which tells of what runs, leaves them out. */
import { add, cross, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { hurried, type Patient } from '../../math/patience.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3 } from '../noise.ts';
import { heightOf, type PlanetRecipe, type Reading, type Reshape, twin } from '../planet-recipe.ts';
import type { Flat } from '../woodland/stream.ts';
import { type Country, countryWgsl, directionIn, flatIn } from './country.ts';
import { type LineIndex, lineIndexOf, type NearLine } from './line-index.ts';
import { blendsOver, FIELD, linePointsOf, type RiverBanks, shapedBy } from './river-bed.ts';
import { fallsIn, type RiverFalling, type RunningWater } from './falling.ts';
import { findLakesPatiently, type Lake } from './lakes.ts';
import { RIVER_SHORE } from './shore-look.ts';
import { growRiversPatiently, type RiverNet } from './river-net.ts';

export const RIVER_LAND = { reach: 46, bank: { rises: 0.35, over: 2.4, sharesOver: 0.6 }, blends: { from: 6, perMetre: 3.2, most: 44, byWalls: 0.5, fallsWithin: 26 }, round: 1.35, bare: { from: -1.6, to: 3.2, frays: 0.8, frayMetres: 7 }, mossed: { from: 3, to: 18 }, fallSteps: 5, keepsOff: [0.6, 1.8], rim: { share: 0.75, deep: [1.5, 3.5] }, shelf: 0, spare: 0 } as const satisfies RiverBanks & Record<string, unknown>;

export interface AtRiver {
  readonly toBank: number;
  readonly toRim: number;
  readonly half: number;
  readonly deep: number;
  readonly level: number;
  readonly speed: number;
  readonly toward: Vec3;
}

export interface RiverLand {
  readonly country: Country;
  readonly level: Reshape;
  readonly cover: Reading;
  readonly mossed: Reading;
  readonly shore: Reading;
  readonly dry: Reading;
  readonly rowsOf: (seed: number) => Float32Array<ArrayBuffer>;
  readonly layPatiently: (seed: number) => Patient<unknown>;
  readonly netOf: (seed: number) => RiverNet;
  readonly lakesOf: (seed: number) => readonly Lake[];
  readonly riverAt: (up: Vec3, seed: number) => AtRiver | undefined;
  readonly running: (seed: number) => RunningWater;
  readonly fallsOf: (seed: number) => readonly RiverFalling[];
}

export interface RiverCountry {
  readonly country: Country;
  readonly isOpen: (up: Vec3) => boolean;
}

export interface LakeCountry extends Pick<RiverCountry, 'isOpen'> {
  readonly most: number;
  readonly waysPatiently: (seed: number) => Patient<readonly Flat[]>;
}

type Before = Pick<PlanetRecipe, 'terrain' | 'landforms'>;
type Waters = Pick<Laid, 'net' | 'lakes'>;

interface Laid {
  readonly net: RiverNet;
  readonly lakes: readonly Lake[];
  readonly index: LineIndex;
}

const L = RIVER_LAND;
const f = (value: number): string => value.toFixed(7);

const groundOver = (country: Country, isOpen: RiverCountry['isOpen'], before: Before, seed: number) => {
  const wild = heightOf(before);
  return { country, seed, isOpen: (at: Flat) => isOpen(directionIn(country, at)), heightAt: (at: Flat) => wild(...scale(directionIn(country, at), country.radius), seed) };
};

export function riversIn({ country, isOpen }: RiverCountry, before: Before): RiverLand {
  const { seaLevel } = before.terrain;
  return watersIn(country, before, function* (seed) {
    return { net: yield* growRiversPatiently({ ...groundOver(country, isOpen, before, seed), restsAt: (_, height) => (height <= seaLevel ? seaLevel : undefined) }), lakes: [] };
  });
}

export function withLakes({ country, layPatiently, netOf }: RiverLand, { isOpen, most, waysPatiently }: LakeCountry, before: Before): RiverLand {
  return watersIn(country, before, function* (seed) {
    yield* layPatiently(seed);
    const net = netOf(seed);
    return { net, lakes: yield* findLakesPatiently({ ...groundOver(country, isOpen, before, seed), seaLevel: before.terrain.seaLevel, rivers: net, ways: yield* waysPatiently(seed), most }) };
  });
}

function watersIn(country: Country, before: Before, findPatiently: (seed: number) => Patient<Waters>): RiverLand {
  const wild = heightOf(before);
  const { radius } = country;
  const kept = new Map<number, Laid>();
  function* layPatiently(seed: number): Patient<Laid> {
    const known = kept.get(seed);
    if (known) return known;
    const { net, lakes } = yield* findPatiently(seed);
    const made = { net, lakes, index: lineIndexOf('River', [...net.lines, ...lakes.map(({ line }) => line)].map((line) => linePointsOf(line, L)), L.reach, (point) => point[FIELD.half], { takenOff: FIELD.half, means: [FIELD.level, FIELD.walled] }) };
    kept.set(seed, made);
    return made;
  }
  const foundFor = (seed: number): Laid => kept.get(seed) ?? hurried(layPatiently(seed));
  const nearTo = (up: Vec3, seed: number): NearLine | undefined => {
    const flat = flatIn(country, up);
    return flat && Math.max(Math.abs(flat[0]), Math.abs(flat[1])) < country.half + L.reach ? foundFor(seed).index.near(...flat) : undefined;
  };
  const wayOf = (up: Vec3, [x, z]: readonly [number, number]): Vec3 => normalize(cross(cross(up, add(scale(country.ahead, x), scale(country.aside, z))), up));
  const running = (seed: number): RunningWater => ({ net: () => foundFor(seed).net, placeOf: ({ at, level }) => scale(directionIn(country, at), radius + level) });
  const bareAt = (up: Vec3, seed: number): number => {
    const near = nearTo(up, seed);
    if (!near || near.metres > L.bare.to + L.bare.frays) return 0;
    const [x, y, z] = scale(up, radius / L.bare.frayMetres);
    return 1 - smoothstep(L.bare.from, L.bare.to, near.metres + L.bare.frays * gradientNoise3(x, y, z, seed + 540));
  };
  const wgsl = (seed: number): string => `
${countryWgsl(country)}
${foundFor(seed).index.wgsl}
fn isPastRivers(place: vec2f) -> bool {
  return max(abs(place.x), abs(place.y)) >= ${f(country.half + L.reach)};
}

fn riverNear(up: vec3f) -> NearRiver {
  let place = flatInCountry(up);
  if (isPastRivers(place)) {
    return NearRiver(1e6, vec4f(0.0), vec4f(0.0));
  }
  return nearRiver(place);
}

fn metresToRiver(up: vec3f) -> f32 {
  let place = flatInCountry(up);
  if (isPastRivers(place)) {
    return 1e6;
  }
  return metresFromRiver(place);
}

fn alongRivers(height: f32, up: vec3f) -> f32 {
  let near = riverNear(up);
  if (near.metres >= ${f(L.reach)}) {
    return height;
  }
  let level = near.first.z;
  if (near.metres < 0.0) {
    let across = (near.metres + near.first.w) / near.first.w;
    return level - near.second.x * pow(max(1.0 - across * across, 0.0), ${f(L.round)});
  }
  let means = meansRiver(flatInCountry(up));
  let bank = mix(level, means.x, smoothstep(0.0, ${f(L.bank.sharesOver)}, near.metres)) + ${f(L.bank.rises)} * smoothstep(0.0, ${f(L.bank.over)}, near.metres);
  let over = min(${f(L.blends.most)}, ${f(L.blends.from)} + ${f(L.blends.perMetre)} * abs(height - means.x)) * (1.0 - ${f(1 - L.blends.byWalls)} * means.y);
  return mix(bank, height, smoothstep(0.0, over, near.metres));
}

fn baredByRivers(up: vec3f) -> f32 {
  let metres = metresToRiver(up);
  if (metres > ${f(L.bare.to + L.bare.frays)}) {
    return 0.0;
  }
  return 1.0 - smoothstep(${f(L.bare.from)}, ${f(L.bare.to)}, metres + ${f(L.bare.frays)} * gradientNoise3(up * ${f(radius / L.bare.frayMetres)}, ${(seed + 540) >>> 0}u));
}

fn mossedByWater(up: vec3f) -> f32 {
  let near = riverNear(up);
  if (near.metres >= ${f(L.mossed.to)}) {
    return 0.0;
  }
  return near.second.w * (1.0 - smoothstep(${f(L.mossed.from)}, ${f(L.mossed.to)}, near.metres));
}

fn metresToWater(up: vec3f) -> f32 {
  return min(metresToRiver(up), ${f(RIVER_SHORE.reach)});
}

fn offRivers(up: vec3f) -> f32 {
  return smoothstep(${L.keepsOff.map(f).join(', ')}, metresToRiver(up));
}
`;
  return {
    country,
    rowsOf: (seed) => foundFor(seed).index.rows,
    layPatiently,
    netOf: (seed) => foundFor(seed).net,
    lakesOf: (seed) => foundFor(seed).lakes,
    level: twin('alongRivers', (height, up, seed) => {
      const near = nearTo(up, seed);
      return near ? shapedBy(L, height, near) : height;
    }, wgsl),
    cover: twin('baredByRivers', bareAt, wgsl),
    mossed: twin('mossedByWater', (up, seed) => {
      const near = nearTo(up, seed);
      return near ? near.at[FIELD.walled] * (1 - smoothstep(L.mossed.from, L.mossed.to, near.metres)) : 0;
    }, wgsl),
    shore: twin('metresToWater', (up, seed) => Math.min(nearTo(up, seed)?.metres ?? RIVER_SHORE.reach, RIVER_SHORE.reach), wgsl),
    dry: twin('offRivers', (up, seed) => {
      const near = nearTo(up, seed);
      return near ? smoothstep(...L.keepsOff, near.metres) : 1;
    }, wgsl),
    riverAt: (up, seed) => {
      const near = nearTo(up, seed);
      if (!near) return undefined;
      const height = wild(...scale(up, radius), seed);
      const rim = L.rim.share * blendsOver(L, height, near) * smoothstep(...L.rim.deep, height - near.means[0]);
      return { toBank: near.metres, toRim: near.metres - rim, half: near.at[FIELD.half], deep: near.at[FIELD.deep], level: near.at[FIELD.level], speed: near.at[FIELD.speed], toward: wayOf(up, near.along) };
    },
    running,
    fallsOf: (seed) => fallsIn(running(seed)),
  };
}
