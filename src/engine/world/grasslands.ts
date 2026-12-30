/** @central The grasslands of a planet: whole countries of grass and a few little flowers, where nothing taller grows, over long swells of land. `share` is 1 inside and 0 outside, with a wide soft edge where the woods thin out. `swells` calms the small wild hills there and lays one broad wave over another, so the relief reads from far away; the swells keep to where `swells` allows, so a planet can leave the land of its rivers as the rivers found it; mountains that a planet raises after them stand in the grass as bare green hills. `tones` paints the grass in patches wider than a hundred metres, each a `GroundTone` with a clean edge, and a later one lies over an earlier one. `offSwells` is 0 where they roll, for whatever would break them, like a cliff. `highlands` is the other end of the same noise, 1 where a country is farthest from being grass, so high mountains that ask for it always have woods between them and the grass. Whoever plants anything treats `share` as open land, like a clearing. `isInGrassland` says whether one stands in such a country, on any planet. */
import type { Vec3 } from '../math/vec3.ts';
import type { GroundTone, Paint, Tone } from './meadow-paint.ts';
import { gradientNoise3, smoothstep } from './noise.ts';
import { type PlanetPlan, type Reading, type Reshape, shareOfBoth, twin } from './planet-recipe.ts';

export interface Swell {
  readonly tall: number;
  readonly metres: number;
  readonly salt: number;
}

export interface GrassPatch {
  readonly metres: number;
  readonly from: readonly [number, number];
  readonly salt: number;
  readonly shade: Paint;
  readonly sunny: Paint;
  readonly afar?: Tone;
}

export interface GrasslandPlan {
  readonly metres: number;
  readonly opens: readonly [number, number];
  readonly highlands: readonly [number, number];
  readonly salt: number;
  readonly calms: { readonly share: number; readonly to: number };
  readonly swells: readonly Swell[];
  readonly everywhere: Tone & { readonly afar?: Tone };
  readonly patches: Readonly<Record<string, GrassPatch>>;
}

export interface Grasslands {
  readonly share: Reading;
  readonly swells: Reshape;
  readonly tones: readonly GroundTone[];
  readonly offSwells: Reading;
  readonly highlands: Reading;
}

const INSIDE_FROM = 0.5;
const ROLLS = [-0.55, 0.55] as const;
const f = (value: number): string => value.toFixed(7);

function layerIn(called: string, { metres, salt }: { readonly metres: number; readonly salt: number }, [from, to]: readonly [number, number], radius: number): Reading {
  const across = radius / metres;
  return twin(called, (up: Vec3, seed: number) => smoothstep(from, to, gradientNoise3(up[0] * across, up[1] * across, up[2] * across, seed + salt)), (seed) => `
fn ${called}(up: vec3f) -> f32 {
  return smoothstep(${f(from)}, ${f(to)}, gradientNoise3(up * ${f(across)}, ${(seed + salt) >>> 0}u));
}
`);
}

export const isInGrassland = ({ recipe, seed }: PlanetPlan, up: Vec3): boolean => (recipe.grasslands?.measure(up, seed) ?? 0) > INSIDE_FROM;

export function grasslandsIn(plan: GrasslandPlan, radius: number, { grows, swells: rolls }: { readonly grows: Reading; readonly swells: Reading }): Grasslands {
  const { calms, swells, everywhere, patches } = plan;
  const share = shareOfBoth('inGrassland', layerIn('grassCountry', plan, plan.opens, radius), grows);
  const rolling = shareOfBoth('rollingGrass', share, rolls);
  const lowlands = layerIn('lowlands', plan, plan.highlands, radius);
  const waves = swells.map((swell, index) => ({ tall: swell.tall, wave: layerIn(`grassSwell${index}`, swell, ROLLS, radius) }));
  const swollen = (height: number, up: Vec3, seed: number): number => {
    const inside = rolling.measure(up, seed);
    if (inside <= 0) return height;
    const calmed = height + (calms.to - height) * calms.share * inside;
    return calmed + inside * waves.reduce((sum, { tall, wave }) => sum + tall * wave.measure(up, seed), 0);
  };
  return {
    share,
    highlands: twin('highlands', (up: Vec3, seed: number) => 1 - lowlands.measure(up, seed), () => `
fn highlands(up: vec3f) -> f32 {
  return 1.0 - lowlands(up);
}
`, [lowlands]),
    offSwells: twin('offSwells', (up: Vec3, seed: number) => 1 - rolling.measure(up, seed), () => `
fn offSwells(up: vec3f) -> f32 {
  return 1.0 - rollingGrass(up);
}
`, [rolling]),
    swells: twin('swollenWithGrass', swollen, () => `
fn swollenWithGrass(height: f32, up: vec3f) -> f32 {
  let inside = rollingGrass(up);
  if (inside <= 0.0) {
    return height;
  }
  let calmed = mix(height, ${f(calms.to)}, ${f(calms.share)} * inside);
  return calmed + inside * (${waves.map(({ tall, wave }) => `${f(tall)} * ${wave.called}(up)`).join(' + ')});
}
`, [rolling, ...waves.map(({ wave }) => wave)]),
    tones: [
      { where: share, ...everywhere },
      ...Object.entries(patches).map(([name, { from, shade, sunny, afar, ...layer }]) => ({ where: shareOfBoth(`${name}InGrassland`, share, layerIn(`${name}Grass`, layer, from, radius)), shade, sunny, ...(afar && { afar }) })),
    ],
  };
}
