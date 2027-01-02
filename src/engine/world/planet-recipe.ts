/** @central What a planet is made of, for an engine that knows no planet by name. A recipe is code, not data: tables of numbers beside lists of functions, so a planet can bring forms of land that no other has. Every such function is a twin, once for the CPU (`measure`) and once for the graphics card (`wgsl` declares it under the name in `called`), because walking and drawing must agree. A `Reshape` changes a value that is already there, a `Reading` gives one of its own; each list runs in the order in which it is written, and a twin that calls others on the card names them in `uses`, so each is declared once. `openings` lists where the ground is not drawn, because something else is shown through it. `sky` holds what hangs over the planet, `sunlight` the colour of its sun above the air, `night` what an eye sees there in the dark, `distance` the tones of its far ridges, and `places` names the spots where a menu may set one down: on the ground, or `above` metres over the height that counts as zero when there are storeys to choose from; a place that `isAloft` stands on a floor over the land, and nobody is set down on the ground beneath it. The recipes themselves stand in planets/, one file to a planet. */
import type { Patient } from '../math/patience.ts';
import { normalize, type Vec3 } from '../math/vec3.ts';
import type { BorderedMaterial, MaterialBorder } from './material-borders.ts';
import type { CliffRock } from './cliff-rock.ts';
import type { AirshipOf } from './airship/index.ts';
import type { ChaletOf } from './chalet/index.ts';
import type { Film } from '../techniques/film.ts';
import type { Cloudscape } from './cloudscape.ts';
import type { GroundTone, MeadowPaint, Paint } from './meadow-paint.ts';
import type { DistanceAir } from './distance-air.ts';
import type { NightAir } from './night-sight.ts';
import type { PlanetSky, Tint } from './planet-sky.ts';
import type { VegetationLayers } from './vegetation-layers.ts';
import type { RiverLand } from './rivers/river-land.ts';
import type { TrailLand } from './trails/trail-land.ts';
import type { BiomeRules } from './placement-rules.ts';
import type { BiomeTable, PlanetShape, TerrainTable } from './terrain-params.ts';
import { type Field, terrainOf } from './terrain.ts';

export const OPEN_FROM = 0.5;

interface Twin<Measure> {
  readonly measure: Measure;
  readonly called: string;
  readonly wgsl: (seed: number) => string;
  readonly uses: readonly Twin<unknown>[];
}

export type Reshape = Twin<(value: number, up: Vec3, seed: number) => number>;
export type Reading = Twin<(up: Vec3, seed: number) => number>;

export interface Shaft {
  readonly mouth: Reading;
  readonly hollow: Twin<(world: Vec3) => number>;
}

export const twin = <Measure>(called: string, measure: Measure, wgsl: (seed: number) => string, uses: readonly Twin<unknown>[] = []): Twin<Measure> => ({ called, measure, wgsl, uses });

export const shareOfBoth = (called: string, one: Reading, other: Reading): Reading => twin(called, (up, seed) => one.measure(up, seed) * other.measure(up, seed), () => `
fn ${called}(up: vec3f) -> f32 {
  return ${one.called}(up) * ${other.called}(up);
}
`, [one, other]);

export const mostOfBoth = (called: string, one: Reading, other: Reading): Reading => twin(called, (up, seed) => Math.max(one.measure(up, seed), other.measure(up, seed)), () => `
fn ${called}(up: vec3f) -> f32 {
  return max(${one.called}(up), ${other.called}(up));
}
`, [one, other]);

export interface Closing {
  readonly from: number;
  readonly shut: number;
  readonly called: string;
}

export interface GroundCover {
  readonly bare: readonly Reading[];
  readonly mossed?: readonly Reading[];
  readonly shore?: Reading | undefined;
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
  readonly isAloft?: boolean;
}

export type NamedPlaces = Readonly<Record<string, NamedPlace>>;

export interface LeafFall {
  readonly shelteredWgsl?: (seed: number) => string;
  readonly where: Reading;
  readonly paints: readonly (readonly [number, number, number])[];
}

export interface PlanetRecipe {
  readonly name: string;
  readonly shape: PlanetShape;
  readonly terrain: TerrainTable;
  readonly biome: BiomeTable;
  readonly landforms: readonly Reshape[];
  readonly cover: GroundCover;
  readonly meadow: MeadowPaint;
  readonly driesToStraw?: boolean;
  readonly keepsPaths?: readonly [number, number];
  readonly pathEarth?: Paint;
  readonly grounds?: readonly GroundTone[];
  readonly borders?: Partial<Readonly<Record<BorderedMaterial, MaterialBorder>>>;
  readonly cliffs?: CliffRock;
  readonly growsOverSea: number;
  readonly mechanics: Mechanics;
  readonly hasGardens: boolean;
  readonly isUninhabited?: boolean;
  readonly stripes?: Stripes;
  readonly openings?: readonly Reading[];
  readonly shafts?: readonly Shaft[];
  readonly closing?: Closing;
  readonly clouds?: Cloudscape;
  readonly sky?: PlanetSky;
  readonly night?: NightAir;
  readonly distance?: DistanceAir;
  readonly sunlight: Tint;
  readonly places: (seed: number) => NamedPlaces;
  readonly landmarks?: (seed: number) => Patient<Readonly<Record<string, readonly NamedPlace[]>>>;
  readonly woodsOpen?: Reading;
  readonly skyUnderCrowns?: number;
  readonly leafFall?: LeafFall;
  readonly goldenMist?: true;
  readonly film?: Partial<Film>;
  readonly materials?: true;
  readonly speedBlur?: true;
  readonly wingVapour?: true;
  readonly layers?: VegetationLayers;
  readonly clearings?: Reading;
  readonly tallGroves?: Reading;
  readonly grasslands?: Reading;
  readonly rivers?: RiverLand;
  readonly trails?: TrailLand;
  readonly chalet?: ChaletOf;
  readonly airship?: AirshipOf;
  readonly biomes?: Readonly<Record<string, BiomeRules>>;
}

export const hasSand = ({ driesToStraw }: Pick<PlanetRecipe, 'driesToStraw'>): boolean => !driesToStraw;

export interface PlanetPlan {
  readonly recipe: PlanetRecipe;
  readonly seed: number;
}

export const reshaped = (steps: readonly Reshape[], value: number, up: Vec3, seed: number): number => steps.reduce((sofar, { measure }) => measure(sofar, up, seed), value);

export const mostOf = (readings: readonly Reading[], up: Vec3, seed: number): number => readings.reduce((most, { measure }) => Math.max(most, measure(up, seed)), 0);

export const reshapedWgsl = (steps: readonly Reshape[], value: string, up: string): string => steps.reduce((sofar, { called }) => `${called}(${sofar}, ${up})`, value);

export const mostOfWgsl = (readings: readonly Pick<Reading, 'called'>[], up: string): string => readings.reduce((most, { called }) => (most === '0.0' ? `${called}(${up})` : `max(${most}, ${called}(${up}))`), '0.0');

const everyTwin = (twins: readonly Twin<unknown>[]): readonly Twin<unknown>[] => twins.flatMap((one) => [...everyTwin(one.uses), one]);

export function declaredWgsl(twins: readonly Twin<unknown>[], seed: number, already: readonly Twin<unknown>[] = []): string {
  const known = new Set(everyTwin(already).map(({ wgsl }) => wgsl(seed)));
  return [...new Set(everyTwin(twins).map(({ wgsl }) => wgsl(seed)))].filter((written) => !known.has(written)).join('\n');
}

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

const holesOf = ({ openings = [], shafts = [] }: Pick<PlanetRecipe, 'openings' | 'shafts'>): readonly Reading[] => [...openings, ...shafts.map(({ mouth }) => mouth)];

const isAnyOpenWgsl = (holes: readonly Pick<Reading, 'called'>[], up: string): string => (holes.length > 0 ? ` || ${mostOfWgsl(holes, up)} > ${OPEN_FROM}` : '');

export const isOpenWgsl = ({ recipe }: PlanetPlan, up: string): string => isAnyOpenWgsl(holesOf(recipe), up);

export const isStillOpenWgsl = ({ recipe: { closing, openings = [], shafts = [] } }: PlanetPlan, world: string, eye: string): string => {
  const up = `normalize(${world})`;
  const inShaft = isAnyOpenWgsl(shafts.map(({ hollow }) => hollow), world);
  return closing ? ` || (length(${eye}) < ${closing.shut.toFixed(1)}${isAnyOpenWgsl(openings, up).replace('||', '&&')} && !${closing.called}(${up}, ${eye}))${inShaft}` : `${isAnyOpenWgsl(openings, up)}${inShaft}`;
};

export const isClosingFrom = ({ recipe: { closing } }: PlanetPlan, eye: Vec3): boolean => closing !== undefined && Math.hypot(...eye) > closing.from;

export const isOpenAt = ({ recipe, seed }: PlanetPlan, up: Vec3): boolean => mostOf(holesOf(recipe), up, seed) > OPEN_FROM;
