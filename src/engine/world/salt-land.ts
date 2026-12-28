/** @central Salt under a film of still water, for any planet: after the Salar de Uyuni in the rains. `saltLand` takes where the flat lies, how high its water stands and its measures, and gives the two twins a recipe needs, `level` for the land and `cover` for the salt, and `filmDeep`, the water over the bed. `inland` rises from 0 at the coast to 1 a given way behind it, for mountains that shall sink to the shore and not break off there. `inlandMetres` counts the way from the ragged edge of the salt into the country, up to `fringe` metres, so that ground and plants can change by degrees. `from` holds only the part that reads salt and water from a distance to the shore, for whoever has that distance baked. The bed lies a finger under the water; towards the coast the salt rises out of it as a dry crust, and past that the land is given back to its own shape. The coast wanders by `wanders`, its edge is torn by `frays`, and `bays` move the whole coast in and out, land and all, which a wide flat needs to look like one. Measures are metres along the ground from the middle. */
import { dot, type Vec3 } from '../math/vec3.ts';
import { gradientNoise3, smoothstep } from './noise.ts';
import { declaredWgsl, mostOfWgsl, type PlanetPlan, type PlanetRecipe, type Reading, type Reshape, twin } from './planet-recipe.ts';

export interface SaltSite {
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly aside: Vec3;
}

export interface Bay {
  readonly by: number;
  readonly metres: number;
}

export interface SaltMeasures {
  readonly filmTo: number;
  readonly crustFrom: number;
  readonly saltEnds: number;
  readonly softensOver: number;
  readonly reach: number;
  readonly filmDeep: number;
  readonly crustRises: number;
  readonly wanders: number;
  readonly wanderMetres: number;
  readonly frays: number;
  readonly frayMetres: number;
  readonly bays?: readonly Bay[];
  readonly mouths?: { readonly banksEnd: readonly [number, number]; readonly bedFills: readonly [number, number] };
  readonly fringe?: number;
}

export interface SaltWater {
  readonly radius: number;
  readonly level: number;
}

export interface SaltLand {
  readonly level: Reshape;
  readonly openMouths: Reshape;
  readonly cover: Reading;
  readonly filmDeep: Reading;
  readonly inland: (over: number) => Reading;
  readonly inlandMetres: (direction: Vec3) => number;
  readonly inlandReading: (called: string, shareAt: (metres: number) => number, wgsl: (metres: string) => string) => Reading;
  readonly metresFrom: (direction: Vec3) => number;
  readonly across: number;
  readonly saltEnds: number;
  readonly wgsl: string;
  readonly from: string;
}

const SALT = 330;
const BAY_SALT = SALT + 2;
const f = (value: number): string => value.toFixed(7);
const vector = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

const SALT_ON = 'saltOn';

export const hasSaltLand = ({ cover }: Pick<PlanetRecipe, 'cover'>): boolean => cover.salt.some(({ called }) => called === SALT_ON);

export const saltCoverWgsl = ({ recipe, seed }: PlanetPlan, already: readonly Reading[] = []): string => `${declaredWgsl(recipe.cover.salt, seed, already)}${hasSaltLand(recipe) ? '' : `
fn ${SALT_ON}(direction: vec3f) -> f32 {
  return ${mostOfWgsl(recipe.cover.salt, 'direction')};
}
`}`;

export const metresOver = (radius: number, a: Vec3, b: Vec3): number => 2 * Math.asin(Math.min(1, 0.5 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))) * radius;

export function saltLand({ up, ahead, aside }: SaltSite, S: SaltMeasures, water: SaltWater): SaltLand {
  const { bays = [], fringe = 0 } = S;
  const furthest = Math.max(S.reach, S.saltEnds + fringe);
  const bed = water.level - S.filmDeep;
  const sways = S.wanders + bays.reduce((sum, { by }) => sum + by, 0);
  const reaches = Math.cos((furthest + sways) / water.radius);
  const deepWithin = Math.cos(Math.max(0, S.filmTo - sways - S.frays) / water.radius);
  const isDeep = (direction: Vec3): boolean => dot(direction, up) > deepWithin;
  const isFar = (direction: Vec3): boolean => dot(direction, up) < reaches;
  const placeOf = (direction: Vec3): readonly [number, number] => [dot(direction, ahead) * water.radius, dot(direction, aside) * water.radius];
  const metresFrom = (direction: Vec3): number => metresOver(water.radius, up, direction);
  const inBays = (metres: number, x: number, y: number): number => bays.reduce((sum, { by, metres: wide }, index) => sum + by * gradientNoise3(x / wide, y / wide, 0.5, BAY_SALT + index), metres);
  const shoreAt = (x: number, y: number): number => S.wanders * gradientNoise3(x / S.wanderMetres, y / S.wanderMetres, 0.5, SALT);
  const bedAt = (metres: number, x: number, y: number): number => bed + (S.filmDeep + S.crustRises) * smoothstep(S.filmTo, S.crustFrom, metres + shoreAt(x, y));

  const flattened = (height: number, direction: Vec3): number => {
    if (isFar(direction)) return height;
    if (isDeep(direction)) return bed;
    const [x, y] = placeOf(direction);
    const metres = inBays(metresFrom(direction), x, y);
    const low = bedAt(metres, x, y);
    return low + (height - low) * smoothstep(S.saltEnds, S.reach, metres);
  };
  const { banksEnd, bedFills } = S.mouths ?? { banksEnd: [S.filmTo, S.crustFrom], bedFills: [S.filmTo, S.crustFrom] };
  const mouthOpened = (height: number, direction: Vec3): number => {
    if (isFar(direction)) return height;
    const [x, y] = placeOf(direction);
    const metres = inBays(metresFrom(direction), x, y);
    const low = bedAt(metres, x, y);
    return low + (height - low) * smoothstep(...(height > low ? banksEnd : bedFills), metres + shoreAt(x, y));
  };
  const saltOn = (direction: Vec3): number => {
    if (isFar(direction)) return 0;
    if (isDeep(direction)) return 1;
    const [x, y] = placeOf(direction);
    const frayed = inBays(metresFrom(direction), x, y) + shoreAt(x, y) + S.frays * gradientNoise3(x / S.frayMetres, y / S.frayMetres, 1.5, SALT + 1);
    return 1 - smoothstep(S.saltEnds, S.saltEnds + S.softensOver, frayed);
  };
  const inlandMetres = (direction: Vec3): number => {
    if (isFar(direction)) return fringe;
    const [x, y] = placeOf(direction);
    const frayed = inBays(metresFrom(direction), x, y) + shoreAt(x, y) + S.frays * gradientNoise3(x / S.frayMetres, y / S.frayMetres, 1.5, SALT + 1);
    return Math.min(fringe, frayed - S.saltEnds);
  };
  const deepOn = (direction: Vec3): number => {
    if (isFar(direction)) return 0;
    if (isDeep(direction)) return S.filmDeep;
    const [x, y] = placeOf(direction);
    return Math.max(0, water.level - bedAt(inBays(metresFrom(direction), x, y), x, y));
  };

  const waves = [...bays.map(({ by, metres }, index) => [by, metres, 0.5, BAY_SALT + index]), [S.wanders, S.wanderMetres, 0.5, SALT], [S.frays, S.frayMetres, 1.5, SALT + 1]];
  const from = `
const SALT_FRINGE = ${f(fringe)};
const SALT_UP = ${vector(up)};
const SALT_RADIUS = ${f(water.radius)};
const SALT_AHEAD = ${vector(ahead)};
const SALT_ASIDE = ${vector(aside)};

fn saltPlace(direction: vec3f) -> vec2f {
  return vec2f(dot(direction, ${vector(ahead)}), dot(direction, ${vector(aside)})) * SALT_RADIUS;
}

fn saltDirection(place: vec2f) -> vec3f {
  let across = place / SALT_RADIUS;
  return ${vector(ahead)} * across.x + ${vector(aside)} * across.y + SALT_UP * sqrt(max(1.0 - dot(across, across), 0.0));
}

fn isBySalt(direction: vec3f) -> bool {
  return dot(direction, SALT_UP) >= ${f(reaches)};
}

fn saltBedFrom(shored: f32) -> f32 {
  return ${f(bed)} + ${f(S.filmDeep + S.crustRises)} * smoothstep(${f(S.filmTo)}, ${f(S.crustFrom)}, shored);
}

fn saltWaterFrom(shored: f32) -> f32 {
  return ${f(water.level)} - saltBedFrom(shored);
}

fn saltFilmFrom(shored: f32) -> f32 {
  return max(saltWaterFrom(shored), 0.0);
}

fn saltInlandFrom(frayed: f32) -> f32 {
  return min(frayed - ${f(S.saltEnds)}, SALT_FRINGE);
}

fn saltFrom(frayed: f32) -> f32 {
  return 1.0 - smoothstep(${f(S.saltEnds)}, ${f(S.saltEnds + S.softensOver)}, frayed);
}

fn saltFromInland(inland: f32) -> f32 {
  return 1.0 - smoothstep(0.0, ${f(S.softensOver)}, inland);
}
`;
  const wgsl = `${from}
const SALT_WAVES = array<vec4f, ${waves.length}>(${waves.map((wave) => `vec4f(${wave.map(f).join(', ')})`).join(', ')});

fn saltReaches(direction: vec3f, place: vec2f, upTo: u32) -> vec3f {
  let half = 0.5 * min(distance(direction, SALT_UP), 1.0);
  let square = half * half;
  let arc = 2.0 * half * (1.0 + square * (0.16666667 + square * (0.075 + square * (0.04464286 + square * 0.03038194))));
  var metres = arc * SALT_RADIUS;
  var reaches = vec3f(metres);
  for (var index = 0u; index < ${waves.length}u; index++) {
    if (index >= upTo) {
      break;
    }
    let wave = SALT_WAVES[index];
    metres += wave.x * gradientNoise3(vec3f(place / wave.y, wave.z), u32(wave.w));
    reaches = select(reaches, vec3f(metres), vec3<bool>(index < ${bays.length}u, index < ${bays.length + 1}u, true));
  }
  return reaches;
}

fn saltMetres(direction: vec3f, place: vec2f) -> f32 {
  return saltReaches(direction, place, ${bays.length}u).x;
}

fn saltShored(direction: vec3f, place: vec2f) -> vec2f {
  return saltReaches(direction, place, ${bays.length + 1}u).xy;
}

fn saltFrayed(direction: vec3f, place: vec2f) -> vec2f {
  return saltReaches(direction, place, ${waves.length}u).yz;
}

fn flattenedToSalt(height: f32, direction: vec3f) -> f32 {
  if (!isBySalt(direction)) {
    return height;
  }
  let place = saltPlace(direction);
  let reaches = saltShored(direction, place);
  let bed = saltBedFrom(reaches.y);
  return bed + (height - bed) * smoothstep(${f(S.saltEnds)}, ${f(S.reach)}, reaches.x);
}

fn saltOn(direction: vec3f) -> f32 {
  if (!isBySalt(direction)) {
    return 0.0;
  }
  let place = saltPlace(direction);
  return saltFrom(saltFrayed(direction, place).y);
}

fn saltInland(direction: vec3f) -> f32 {
  if (!isBySalt(direction)) {
    return SALT_FRINGE;
  }
  let place = saltPlace(direction);
  return saltInlandFrom(saltFrayed(direction, place).y);
}

fn saltShoreAt(direction: vec3f) -> vec2f {
  if (!isBySalt(direction)) {
    return vec2f(SALT_FRINGE, -1.0);
  }
  let place = saltPlace(direction);
  let reaches = saltFrayed(direction, place);
  return vec2f(saltInlandFrom(reaches.y), saltWaterFrom(reaches.x));
}

fn saltFilmDeep(direction: vec3f) -> f32 {
  if (!isBySalt(direction)) {
    return 0.0;
  }
  let place = saltPlace(direction);
  return saltFilmFrom(saltShored(direction, place).y);
}
`;
  const level = twin('flattenedToSalt', flattened, () => wgsl);
  const openMouths = twin('openedToSalt', mouthOpened, () => `
fn openedToSalt(height: f32, direction: vec3f) -> f32 {
  if (!isBySalt(direction)) {
    return height;
  }
  let place = saltPlace(direction);
  let shored = saltShored(direction, place).y;
  let low = saltBedFrom(shored);
  let kept = select(smoothstep(${bedFills.map(f).join(', ')}, shored), smoothstep(${banksEnd.map(f).join(', ')}, shored), height > low);
  return low + (height - low) * kept;
}
`);
  const inland = (over: number): Reading => twin('inlandOfSalt', (direction) => smoothstep(S.saltEnds, S.saltEnds + over, inBays(metresFrom(direction), ...placeOf(direction))), () => `
fn inlandOfSalt(direction: vec3f) -> f32 {
  return smoothstep(${f(S.saltEnds)}, ${f(S.saltEnds)} + ${f(over)}, saltMetres(direction, saltPlace(direction)));
}
`, [level]);
  const inlandReading: SaltLand['inlandReading'] = (called, shareAt, written) => twin(called, (direction) => shareAt(inlandMetres(direction)), () => `
fn ${called}(direction: vec3f) -> f32 {
  return ${written('saltInland(direction)')};
}
`, [level]);
  return { level, openMouths, inland, inlandMetres, inlandReading, cover: twin(SALT_ON, saltOn, () => wgsl), filmDeep: twin('saltFilmDeep', deepOn, () => wgsl), metresFrom, across: 2 * (furthest + sways), saltEnds: S.saltEnds, wgsl, from };
}
