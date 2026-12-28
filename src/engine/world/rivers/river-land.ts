/** @central How rivers lie in the land. `riversIn` finds them on the ground the other landforms leave, once for each seed, and gives a recipe what it needs: `level` digs the bed, lays a low bank beside the water and lets it rise gently until it is the land again, the farther the higher that land stands, but quickly beside a fall and in a carved channel, so their walls are cliffs, and beside the water every stretch nearby has a say in how high the bank lies, so the ground never jumps where one stretch hands over to the next; `cover` bares the bed and a frayed edge of it, `shore` tells how far the water is, for the sand beside it, and `dry` is 0 in and close to the water, for whatever must not grow there. `riverAt` answers for one place: how far the water is, how far the rim of its channel, how deep it is, and where it runs. */
import { add, cross, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { hurried, type Patient } from '../../math/patience.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3 } from '../noise.ts';
import { heightOf, type PlanetRecipe, type Reading, type Reshape, twin } from '../planet-recipe.ts';
import { type Country, countryWgsl, directionIn, flatIn } from './country.ts';
import { type LineIndex, lineIndexOf, type LinePoint, type NearLine } from './line-index.ts';
import { RIVER_SHORE } from './shore-look.ts';
import { growRiversPatiently, type RiverNet } from './river-net.ts';

export const RIVER_LAND = { reach: 46, bank: { rises: 0.35, over: 2.4, sharesOver: 0.6 }, blends: { from: 6, perMetre: 3.2, most: 44, byWalls: 0.5, fallsWithin: 26 }, round: 1.35, bare: { from: -1.6, to: 3.2, frays: 0.8, frayMetres: 7 }, mossed: { from: 3, to: 18 }, fallSteps: 5, keepsOff: [0.6, 1.8], rim: { share: 0.75, deep: [1.5, 3.5] } } as const;

export interface AtRiver {
  readonly toBank: number;
  readonly toRim: number;
  readonly half: number;
  readonly deep: number;
  readonly level: number;
  readonly speed: number;
  readonly toward: Vec3;
}

export interface RiverFalling {
  readonly lip: Vec3;
  readonly foot: Vec3;
  readonly toward: Vec3;
  readonly half: number;
  readonly drop: number;
  readonly speed: number;
  readonly deep: number;
  readonly pool: { readonly level: number; readonly half: number; readonly deep: number };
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
  readonly riverAt: (up: Vec3, seed: number) => AtRiver | undefined;
  readonly fallsOf: (seed: number) => readonly RiverFalling[];
}

export interface RiverCountry {
  readonly country: Country;
  readonly isOpen: (up: Vec3) => boolean;
}

interface Laid {
  readonly net: RiverNet;
  readonly index: LineIndex;
}

type Line = RiverNet['lines'][number];

const L = RIVER_LAND;
const f = (value: number): string => value.toFixed(7);
const FIELD = { level: 2, half: 3, deep: 4, speed: 5, walled: 7 } as const;

function overFalls(line: Line): Line {
  return line.flatMap((point, index) => {
    const next = line[index + 1];
    if (!next || point.level - next.level <= 1) return [point];
    const between = Array.from({ length: L.fallSteps - 1 }, (_, step): Line[number] => {
      const share = (step + 1) / L.fallSteps;
      return { ...point, at: [point.at[0] + (next.at[0] - point.at[0]) * share, point.at[1] + (next.at[1] - point.at[1]) * share], level: point.level + (next.level - point.level) * smoothstep(0, 1, share) };
    });
    return [point, ...between];
  });
}

function pointsOf(line: Line): readonly LinePoint[] {
  const falls = line.filter(({ level }, index) => Math.max(level - (line[index + 1]?.level ?? level), (line[index - 1]?.level ?? level) - level) > 1);
  return overFalls(line).map(({ at: [x, z], level, half, deep, speed, white, carved }): LinePoint => {
    const toFall = falls.reduce((nearest, { at }) => Math.min(nearest, Math.hypot(at[0] - x, at[1] - z)), Infinity);
    return [x, z, level, half, deep, speed, white, Math.max(carved, 1 - smoothstep(0, L.blends.fallsWithin, toFall))];
  });
}

const blendsOver = (height: number, { means: [around, walled] }: NearLine): number =>
  Math.min(L.blends.most, L.blends.from + L.blends.perMetre * Math.abs(height - around)) * (1 - (1 - L.blends.byWalls) * walled);

function shaped(height: number, near: NearLine): number {
  const { metres, at, means: [around] } = near;
  const [level, half, deep] = [at[FIELD.level], at[FIELD.half], at[FIELD.deep]];
  if (metres < 0) return level - deep * Math.max(0, 1 - ((metres + half) / half) ** 2) ** L.round;
  const bank = level + (around - level) * smoothstep(0, L.bank.sharesOver, metres) + L.bank.rises * smoothstep(0, L.bank.over, metres);
  return bank + (height - bank) * smoothstep(0, blendsOver(height, near), metres);
}

export function riversIn({ country, isOpen }: RiverCountry, before: Pick<PlanetRecipe, 'terrain' | 'landforms'>): RiverLand {
  const wild = heightOf(before);
  const { radius } = country;
  const kept = new Map<number, Laid>();
  function* layPatiently(seed: number): Patient<Laid> {
    const known = kept.get(seed);
    if (known) return known;
    const net = yield* growRiversPatiently({ country, seed, seaLevel: before.terrain.seaLevel, isOpen: (at) => isOpen(directionIn(country, at)), heightAt: (at) => wild(...scale(directionIn(country, at), radius), seed) });
    const made = { net, index: lineIndexOf('River', net.lines.map((line) => pointsOf(line)), L.reach, (point) => point[FIELD.half], { takenOff: FIELD.half, means: [FIELD.level, FIELD.walled] }) };
    kept.set(seed, made);
    return made;
  }
  const foundFor = (seed: number): Laid => kept.get(seed) ?? hurried(layPatiently(seed));
  const nearTo = (up: Vec3, seed: number): NearLine | undefined => {
    const flat = flatIn(country, up);
    return flat && Math.max(Math.abs(flat[0]), Math.abs(flat[1])) < country.half + L.reach ? foundFor(seed).index.near(...flat) : undefined;
  };
  const wayOf = (up: Vec3, [x, z]: readonly [number, number]): Vec3 => normalize(cross(cross(up, add(scale(country.ahead, x), scale(country.aside, z))), up));
  const bareAt = (up: Vec3, seed: number): number => {
    const near = nearTo(up, seed);
    if (!near || near.metres > L.bare.to + L.bare.frays) return 0;
    const [x, y, z] = scale(up, radius / L.bare.frayMetres);
    return 1 - smoothstep(L.bare.from, L.bare.to, near.metres + L.bare.frays * gradientNoise3(x, y, z, seed + 540));
  };
  const wgsl = (seed: number): string => `
${countryWgsl(country)}
${foundFor(seed).index.wgsl}
fn riverNear(up: vec3f) -> NearRiver {
  let place = flatInCountry(up);
  if (max(abs(place.x), abs(place.y)) >= ${f(country.half + L.reach)}) {
    return NearRiver(1e6, vec4f(0.0), vec4f(0.0), vec2f(0.0));
  }
  return nearRiver(place);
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
  let bank = mix(level, near.means.x, smoothstep(0.0, ${f(L.bank.sharesOver)}, near.metres)) + ${f(L.bank.rises)} * smoothstep(0.0, ${f(L.bank.over)}, near.metres);
  let over = min(${f(L.blends.most)}, ${f(L.blends.from)} + ${f(L.blends.perMetre)} * abs(height - near.means.x)) * (1.0 - ${f(1 - L.blends.byWalls)} * near.means.y);
  return mix(bank, height, smoothstep(0.0, over, near.metres));
}

fn baredByRivers(up: vec3f) -> f32 {
  let near = riverNear(up);
  if (near.metres > ${f(L.bare.to + L.bare.frays)}) {
    return 0.0;
  }
  return 1.0 - smoothstep(${f(L.bare.from)}, ${f(L.bare.to)}, near.metres + ${f(L.bare.frays)} * gradientNoise3(up * ${f(radius / L.bare.frayMetres)}, ${(seed + 540) >>> 0}u));
}

fn mossedByWater(up: vec3f) -> f32 {
  let near = riverNear(up);
  if (near.metres >= ${f(L.mossed.to)}) {
    return 0.0;
  }
  return near.second.w * (1.0 - smoothstep(${f(L.mossed.from)}, ${f(L.mossed.to)}, near.metres));
}

fn metresToWater(up: vec3f) -> f32 {
  return min(riverNear(up).metres, ${f(RIVER_SHORE.reach)});
}

fn offRivers(up: vec3f) -> f32 {
  return smoothstep(${L.keepsOff.map(f).join(', ')}, riverNear(up).metres);
}
`;
  return {
    country,
    rowsOf: (seed) => foundFor(seed).index.rows,
    layPatiently,
    netOf: (seed) => foundFor(seed).net,
    level: twin('alongRivers', (height, up, seed) => {
      const near = nearTo(up, seed);
      return near ? shaped(height, near) : height;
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
      const rim = L.rim.share * blendsOver(height, near) * smoothstep(...L.rim.deep, height - near.means[0]);
      return { toBank: near.metres, toRim: near.metres - rim, half: near.at[FIELD.half], deep: near.at[FIELD.deep], level: near.at[FIELD.level], speed: near.at[FIELD.speed], toward: wayOf(up, near.along) };
    },
    fallsOf: (seed) => {
      const { lines, falls } = foundFor(seed).net;
      return falls.map(({ river, lip, drop }) => {
        const [top, foot] = [lines[river]![lip]!, lines[river]![lip + 1]!];
        const pool = lines[river]!.slice(lip + 1, lip + 7).reduce((widest, point) => (point.half > widest.half ? point : widest));
        const up = directionIn(country, top.at);
        return { lip: scale(up, radius + top.level), foot: scale(directionIn(country, foot.at), radius + foot.level), toward: wayOf(up, [foot.at[0] - top.at[0], foot.at[1] - top.at[1]]), half: top.half, drop, speed: top.speed, deep: top.deep, pool: { level: foot.level, half: pool.half, deep: pool.deep } };
      });
    },
  };
}
