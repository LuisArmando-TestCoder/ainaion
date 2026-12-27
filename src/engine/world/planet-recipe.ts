/** @central What a planet is made of, for an engine that knows no planet by name. A recipe is code, not data: tables of numbers beside lists of functions, so a planet can bring forms of land that no other has. Every such function is a twin, once for the CPU (`measure`) and once for the graphics card (`wgsl` declares it under the name in `called`), because walking and drawing must agree. A `Reshape` changes a value that is already there, a `Reading` gives one of its own; each list runs in the order in which it is written. `openings` lists where the ground is not drawn, because something else is shown through it. `sky` holds what hangs over the planet, `sunlight` the colour of its sun above the air, and `places` names the spots where a menu may set one down: on the ground, or `above` metres over the height that counts as zero when there are storeys to choose from. The recipes themselves stand in planets/, one file to a planet. */
import { normalize, type Vec3 } from '../math/vec3.ts';
import type { Cloudscape } from './cloudscape.ts';
import type { GroundTone, MeadowPaint } from './meadow-paint.ts';
import type { PlanetSky, Tint } from './planet-sky.ts';
import type { VegetationLayers } from './vegetation-layers.ts';
import type { BiomeRules } from './placement-rules.ts';
import type { BiomeTable, PlanetShape, TerrainTable } from './terrain-params.ts';
import { type Field, terrainOf } from './terrain.ts';

export const OPEN_FROM = 0.5;

interface Twin<Measure> {
  readonly measure: Measure;
  readonly called: string;
  readonly wgsl: (seed: number) => string;
}

export type Reshape = Twin<(value: number, up: Vec3, seed: number) => number>;
export type Reading = Twin<(up: Vec3, seed: number) => number>;

export const twin = <Measure>(called: string, measure: Measure, wgsl: (seed: number) => string): Twin<Measure> => ({ called, measure, wgsl });

export interface Closing {
  readonly from: number;
  readonly shut: number;
  readonly called: string;
}

export interface GroundCover {
  readonly bare: readonly Reading[];
  readonly dryness: readonly Reshape[];
  readonly cold: readonly Reshape[];
  readonly salt: readonly Reading[];
}

export interface Stripes {
  readonly share: string;
  readonly slants: string;
  readonly wgsl: string;
}

export interface Mechanics {
  readonly gravity: number;
}

export interface NamedPlace {
  readonly up: Vec3;
  readonly toward: Vec3;
  readonly pitch: number;
  readonly above?: number;
}

export type NamedPlaces = Readonly<Record<string, NamedPlace>>;

export interface PlanetRecipe {
  readonly name: string;
  readonly shape: PlanetShape;
  readonly terrain: TerrainTable;
  readonly biome: BiomeTable;
  readonly landforms: readonly Reshape[];
  readonly cover: GroundCover;
  readonly meadow: MeadowPaint;
  readonly grounds?: readonly GroundTone[];
  readonly growsOverSea: number;
  readonly mechanics: Mechanics;
  readonly hasGardens: boolean;
  readonly isUninhabited?: boolean;
  readonly stripes?: Stripes;
  readonly openings?: readonly Reading[];
  readonly closing?: Closing;
  readonly clouds?: Cloudscape;
  readonly sky?: PlanetSky;
  readonly sunlight: Tint;
  readonly places: (seed: number) => NamedPlaces;
  readonly woodsOpen?: Reading;
  readonly layers?: VegetationLayers;
  readonly biomes?: Readonly<Record<string, BiomeRules>>;
}

export interface PlanetPlan {
  readonly recipe: PlanetRecipe;
  readonly seed: number;
}

export const reshaped = (steps: readonly Reshape[], value: number, up: Vec3, seed: number): number => steps.reduce((sofar, { measure }) => measure(sofar, up, seed), value);

export const mostOf = (readings: readonly Reading[], up: Vec3, seed: number): number => readings.reduce((most, { measure }) => Math.max(most, measure(up, seed)), 0);

export const reshapedWgsl = (steps: readonly Reshape[], value: string, up: string): string => steps.reduce((sofar, { called }) => `${called}(${sofar}, ${up})`, value);

export const mostOfWgsl = (readings: readonly Reading[], up: string): string => readings.reduce((most, { called }) => (most === '0.0' ? `${called}(${up})` : `max(${most}, ${called}(${up}))`), '0.0');

export const declaredWgsl = (twins: readonly Twin<unknown>[], seed: number): string => [...new Set(twins.map(({ wgsl }) => wgsl(seed)))].join('\n');

export function heightOf({ terrain, landforms }: Pick<PlanetRecipe, 'terrain' | 'landforms'>): Field {
  const { wildHeight } = terrainOf(terrain);
  return (x, y, z, seed) => reshaped(landforms, wildHeight(x, y, z, seed), normalize([x, y, z]), seed);
}

export const heightWgsl = ({ recipe: { landforms }, seed }: PlanetPlan): string => `
${declaredWgsl(landforms, seed)}
fn surfaceHeight(p: vec3f) -> f32 {
  let direction = normalize(p);
  return ${reshapedWgsl(landforms, `wildHeight(p, ${seed >>> 0}u)`, 'direction')};
}
`;

export const isOpenWgsl = ({ recipe: { openings = [] } }: PlanetPlan, up: string): string => (openings.length > 0 ? ` || ${mostOfWgsl(openings, up)} > ${OPEN_FROM}` : '');

export const isStillOpenWgsl = (plan: PlanetPlan, up: string, eye: string, dither: string): string => {
  const { closing } = plan.recipe;
  return closing ? ` || (length(${eye}) < ${closing.shut.toFixed(1)}${isOpenWgsl(plan, up).replace('||', '&&')} && !${closing.called}(${up}, length(${eye}), ${dither}))` : isOpenWgsl(plan, up);
};

export const isClosingFrom = ({ recipe: { closing } }: PlanetPlan, eye: Vec3): boolean => closing !== undefined && Math.hypot(...eye) > closing.from;

export const isOpenAt = ({ recipe: { openings = [] }, seed }: PlanetPlan, up: Vec3): boolean => mostOf(openings, up, seed) > OPEN_FROM;
