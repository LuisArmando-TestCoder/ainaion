/** @central The mesa under every garden on dry land. A garden lies on level ground, with a rim of level ground outside its hedge, and past the rim the land is given back to its own shape: near the rim it may differ from the garden's level only a little, and farther out by more and more, so what was already close to that level stays exactly as it was. On a slope or at the foot of one the level is taken from the higher part of the ground, so the land is raised under the falling side. On top of a hill it is the hill's own height, so the hill keeps its shape and only its crown is evened. The mesa never reaches onto another garden or onto the shore of a sanctuary, and gardens that stand close to each other settle on levels that a walk between them can climb. planMesasPatiently decides all of this once per seed, a garden at a time; ground.ts joins the result into the height that everything reads. */
import type { Patient } from '../math/patience.ts';
import { dot, normalize, type Vec3 } from '../math/vec3.ts';
import { GARDENS, type GardenSite } from './garden-sites.ts';
import { smoothstep } from './noise.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const MESA = {
  rim: 2.5,
  run: 40,
  slope: 0.62,
  eases: 3,
  aboveSea: 1.3,
  besideShoreAboveSea: 0.4,
  narrowestRim: 0.3,
  rimShare: 0.15,
  raisedTo: 0.75,
  hillTo: 0.5,
  hillLooksOut: 14,
  hillFallsOver: [0.65, 0.95],
  apartSlope: 0.45,
  settles: 40,
  rings: 4,
  bearings: 12,
} as const;

export interface Mesa {
  readonly site: GardenSite;
  readonly up: Vec3;
  readonly level: number;
  readonly flat: number;
}

export interface Mesas {
  readonly each: readonly Mesa[];
  readonly kept: readonly KeptShape[];
}

export interface KeptShape {
  readonly up: Vec3;
  readonly radius: number;
  readonly height: number;
}

const SEA_RADIUS = PLANET.radius + TERRAIN.seaLevel;
const HEDGE = GARDENS.radius * (SEA_RADIUS / PLANET.radius);
const FLAT = HEDGE + MESA.rim;
const LOWEST = TERRAIN.seaLevel + MESA.aboveSea;
const FARTHEST = 1000;
const REACHES = Math.cos((FLAT + MESA.run) / SEA_RADIUS);
const NARROWEST = 1e-3;
const SHARPEST = 1e4;

export const metresOverSea = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, dot(a, b))) * SEA_RADIUS;

type HeightAt = (direction: Vec3) => number;

function ringOf({ east, north }: GardenSite, up: Vec3, metres: number): readonly Vec3[] {
  const away = metres / SEA_RADIUS;
  return Array.from({ length: MESA.bearings }, (_, bearing) => {
    const turn = (bearing / MESA.bearings) * Math.PI * 2;
    const [x, y] = [Math.cos(turn) * away, Math.sin(turn) * away];
    return normalize([up[0] + east[0] * x + north[0] * y, up[1] + east[1] * x + north[1] * y, up[2] + east[2] * x + north[2] * y]);
  });
}

function levelFor(site: GardenSite, up: Vec3, heightAt: HeightAt): number {
  const within = Array.from({ length: MESA.rings }, (_, ring) => ringOf(site, up, FLAT * Math.sqrt((ring + 0.5) / MESA.rings)).map(heightAt)).flat().sort((a, b) => a - b);
  const share = (part: number): number => within[Math.round(part * (within.length - 1))]!;
  const around = ringOf(site, up, FLAT + MESA.hillLooksOut).map(heightAt);
  const falling = around.filter((height) => height < share(MESA.hillTo)).length / around.length;
  const hill = smoothstep(MESA.hillFallsOver[0], MESA.hillFallsOver[1], falling);
  return Math.max(LOWEST, share(MESA.raisedTo + (MESA.hillTo - MESA.raisedTo) * hill));
}

export function* planMesasPatiently(sites: readonly GardenSite[], kept: readonly KeptShape[], heightAt: HeightAt): Patient<Mesas> {
  const stands = sites.map((site) => ({ site, up: normalize(site.centre) }));
  const shores = stands.map(({ up }) => kept.map((shape) => ({ gap: metresOverSea(up, shape.up) - shape.radius - FLAT, height: shape.height })).filter(({ gap }) => gap < MESA.run));
  const besides = stands.flatMap(({ up }, a) => stands.slice(a + 1).map((other, index) => ({ a, b: a + 1 + index, gap: metresOverSea(up, other.up) - 2 * FLAT })).filter(({ gap }) => gap < MESA.run));
  const levels: number[] = [];
  for (const [index, { site, up }] of stands.entries()) {
    const overShore = shores[index]!.map(({ gap, height }) => height + MESA.apartSlope * Math.max(0, gap + MESA.rim));
    levels.push(Math.max(TERRAIN.seaLevel + MESA.besideShoreAboveSea, Math.min(levelFor(site, up, heightAt), ...overShore)));
    yield;
  }
  for (let pass = 0; pass < MESA.settles; pass++) {
    for (const { a, b, gap } of besides) {
      const [low, high] = levels[a]! < levels[b]! ? [a, b] : [b, a];
      const over = levels[high]! - levels[low]! - MESA.apartSlope * gap;
      if (over <= 0) continue;
      const canRise = shores[low]!.length === 0;
      levels[high] = levels[high]! - (canRise ? over / 2 : over);
      if (canRise) levels[low] = levels[low]! + over / 2;
    }
  }
  const each = stands.map(({ site, up }, index) => {
    const free = Math.min(MESA.rim, ...shores[index]!.map(({ gap }) => (gap + MESA.rim) * MESA.rimShare));
    return { site, up, level: levels[index]!, flat: HEDGE + Math.max(MESA.narrowestRim, free) };
  });
  return { each, kept };
}

export function levelledBy({ each, kept }: Mesas, wild: number, direction: Vec3): number {
  const near = each.filter(({ up }) => dot(up, direction) > REACHES);
  if (near.length === 0) return wild;
  const past = near.map(({ up, flat }) => metresOverSea(direction, up) - flat);
  const offShore = kept.reduce((least, { up, radius }) => Math.min(least, metresOverSea(direction, up) - radius), Infinity);
  return near.reduce((height, { level }, index) => {
    const here = past[index]!;
    const beyond = past.reduce((least, other, at) => (at === index ? least : Math.min(least, other)), offShore);
    if (here <= 0) return level;
    if (here >= MESA.run || beyond <= 0) return height;
    const share = Math.max(here / MESA.run, here / (here + beyond));
    const eases = MESA.eases * Math.min(1, (here + beyond) / MESA.run);
    const mayDiffer = Math.max(NARROWEST, (MESA.slope * here * here) / (here + eases) / Math.max(NARROWEST, 1 - share * share));
    const differs = height - level;
    const over = Math.min(SHARPEST, Math.abs(differs) / mayDiffer) ** 2;
    return level + differs / Math.sqrt(Math.sqrt(1 + over * over));
  }, wild);
}

const f = (value: number): string => value.toFixed(6);
const listed = (name: string, places: readonly (readonly [Vec3, number])[]): string => `const ${name} = array<vec4f, ${places.length}>(${places.map(([up, metres]) => `vec4f(${[...up, metres].map(f).join(', ')})`).join(', ')});`;

export function mesasWgsl({ each, kept }: Mesas): string {
  if (each.length === 0) return 'fn levelledByMesas(wild: f32, direction: vec3f) -> f32 {\n  return wild;\n}';
  const offShore = kept.length === 0 ? '' : `
  for (var index = 0; index < ${kept.length}; index++) {
    offShore = min(offShore, metresPast(direction, MESA_SHORES[index]));
  }`;
  return `
${listed('MESA_PLACES', each.map(({ up, flat }) => [up, flat]))}
const MESA_LEVELS = array<f32, ${each.length}>(${each.map(({ level }) => f(level)).join(', ')});
${kept.length === 0 ? '' : listed('MESA_SHORES', kept.map(({ up, radius }) => [up, radius]))}

fn metresPast(direction: vec3f, place: vec4f) -> f32 {
  return 2.0 * asin(min(1.0, 0.5 * distance(direction, place.xyz))) * SEA_RADIUS - place.w;
}

fn levelledByMesas(wild: f32, direction: vec3f) -> f32 {
  var closest = ${f(FARTHEST)};
  var second = ${f(FARTHEST)};
  var closestIndex = -1;
  for (var index = 0; index < ${each.length}; index++) {
    let place = MESA_PLACES[index];
    if (dot(direction, place.xyz) <= ${f(REACHES)}) {
      continue;
    }
    let past = metresPast(direction, place);
    if (past < closest) {
      second = closest;
      closest = past;
      closestIndex = index;
    } else {
      second = min(second, past);
    }
  }
  if (closestIndex < 0) {
    return wild;
  }
  var offShore = ${f(FARTHEST)};${offShore}
  var height = wild;
  for (var index = 0; index < ${each.length}; index++) {
    let place = MESA_PLACES[index];
    if (dot(direction, place.xyz) <= ${f(REACHES)}) {
      continue;
    }
    let level = MESA_LEVELS[index];
    let here = metresPast(direction, place);
    let beyond = min(offShore, select(closest, second, index == closestIndex));
    if (here <= 0.0) {
      height = level;
      continue;
    }
    if (here >= ${f(MESA.run)} || beyond <= 0.0) {
      continue;
    }
    let share = max(here / ${f(MESA.run)}, here / (here + beyond));
    let eases = ${f(MESA.eases)} * min(1.0, (here + beyond) / ${f(MESA.run)});
    let mayDiffer = max(${f(NARROWEST)}, ${f(MESA.slope)} * here * here / (here + eases) / max(${f(NARROWEST)}, 1.0 - share * share));
    let differs = height - level;
    let over = min(${f(SHARPEST)}, abs(differs) / mayDiffer);
    height = level + differs / sqrt(sqrt(1.0 + over * over * over * over));
  }
  return height;
}
`;
}
