/** @central What the one grass shader asks of whatever it grows on. A `Soil` says how a blade finds its place (`sowing`) and what light and air it stands in (`weather`); everything else, from the silk of the tresses to the way a blade leans, is the same on every soil. OPEN_LAND is the ground of a planet, TEMPLE_FLOORS the beds of the temple, and `sodsIn` any other surface at all, cut into sods (mesh/strewn/sods.ts) and lit by the weather it is given: `known` is what a weather notes of a spot when its blade is sown, the sun that reaches it under the open sky, or the light that its sod holds. New ground for grass is a new weather here, never a new shader. */
import { sownCellWgsl } from '../../techniques/index.ts';
import { GRASS, type GrassLayer, type GrassLayout } from '../../world/grass-field.ts';
import { TURF } from '../../world/meadow-paint.ts';
import { isOpenWgsl, type PlanetPlan } from '../../world/planet-recipe.ts';
import { turfNightWgsl } from '../../world/silk.ts';
import { TEMPLE_MEADOW } from '../../world/temple-meadow.ts';
import { HALL_PLANT_LIGHT_WGSL } from './hall-plant-light.wgsl.ts';
import { SOD_WGSL, sodSide, SOWN_RUNS } from './sods.wgsl.ts';
import { TEMPLE_BED_WGSL } from './temple-bed.wgsl.ts';
import { f } from './wgsl-values.ts';

export interface Sowing {
  readonly rounds: number;
  readonly params: string;
  readonly holds: string;
  readonly finds: string;
  readonly root: string;
  readonly under: string;
  readonly ground: string;
  readonly grows: string;
  readonly lush: string;
  readonly lives: string;
}

export interface Weather {
  readonly known: string;
  readonly light: string;
  readonly air: string;
  readonly sunned: string;
  readonly sky: string;
  readonly moonUp: string;
  readonly more: { readonly carried: string; readonly worked: string; readonly seen: string };
}

export interface Soil {
  readonly sowing: (plan: PlanetPlan, layout: GrassLayout) => Sowing;
  readonly weather: Weather;
}

const NOTHING_MORE = { carried: '', worked: '', seen: '' } as const;
const PATCH_PARAMS = `
struct GrassParams {
  patches: array<vec4i, ${GRASS.maxPatches * GRASS.beds}>,
  reference: vec4f,
  lens: vec4f,
}
`;

const strayedWgsl = ({ strays = 1 }: GrassLayer, chance: string): string => (strays === 1 ? chance : `0.5 + (${chance} - 0.5) * ${f(strays)}`);

export const CHESSBOARD_STRAYS = 1.7;
const inCellWgsl = (layer: GrassLayer): string => `  let site = sownCell(id.x);
  if (!site.isSown || isSownBefore(site.at, id.x)) {
    return;
  }
  let cell = site.at;
  let h = hash3(cell, SEED + 40u + SALT);
  let direction = placeIn(cell, vec2f(${strayedWgsl(layer, 'unitOf(h)')}, ${strayedWgsl(layer, 'unitOf(h >> 16u)')}));
  if (isOffFace(cell, direction)) {
    return;
  }
`;

const SUN_KNOWN = `  var known = 0.0;
  if (dot(broad, frame.sun.xyz) > -0.1) {
    known = standingVisibility(root + direction * 0.3, frame.sun.xyz, SHADOW_STEPS_NEAR);
  }
`;

export const SOD_KNOWN = '  let known = sod.light;\n';

export const OPEN_LAND: Soil = {
  sowing: (plan, layout) => ({
    rounds: 1,
    params: PATCH_PARAMS,
    holds: sownCellWgsl(layout),
    finds: `${inCellWgsl(layout.layer)}  let tended = gardenAt(direction * PLANET_RADIUS).x;
  if (tended != GARDEN_OUTSIDE && tended != GARDEN_LAWN) {
    return;
  }`,
    root: 'groundPoint(direction)',
    under: ` || length(root) - PLANET_RADIUS < SEA_LEVEL + ${f(plan.recipe.growsOverSea)}${isOpenWgsl(plan, 'direction')}`,
    ground: `  let broad = broadNormal(root);
  let biome = biomeAt(root, broad);
  let wild = wildTurfOn(direction, biome.rock - biome.kept, biome.snow, biome.sand, 1.0 - dot(broad, direction), length(root) - PLANET_RADIUS) * smoothstep(0.05, 0.5, groundMapAt(direction).y);
  let turf = biome.meadow + wildShare(wild);`,
    grows: `smoothstep(${TURF.rootsIn[0]}, ${TURF.rootsIn[1]}, ${layout.layer.isSpared ? 'biome.meadow' : 'turf'}) * bladesOn(untrodden(direction, pathMetresAt(direction, away)))`,
    lush: '',
    lives: 'livesOn(landPlace(root, broad, biome))',
  }),
  weather: {
    known: SUN_KNOWN,
    light: '',
    air: 'windOver(root)',
    sunned: 'sunLightAt(root, frame.sun.xyz, frame.sun.w) * standsInSun(blade) * passingShade(world, frame.sun.xyz)',
    sky: 'skyOver(root, blade.ground.xyz)',
    moonUp: turfNightWgsl('in.ground'),
    more: NOTHING_MORE,
  },
};

const ALL_MEADOW = `
  let biome = Biome(0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0);
  let wild = vec3f(0.0);
  let turf = 1.0;`;

export const TEMPLE_FLOORS: Soil = {
  sowing: (_, layout) => ({
    rounds: TEMPLE_MEADOW.storeys,
    params: PATCH_PARAMS,
    holds: `${sownCellWgsl(layout)}${TEMPLE_BED_WGSL}`,
    finds: `${inCellWgsl(layout.layer)}  let bed = bedAt(direction, nth, ${f(layout.layer.width * 0.4)});
  if (bed.x <= 0.0) {
    return;
  }`,
    root: 'direction * bed.x',
    under: '',
    ground: `  let broad = direction;${ALL_MEADOW}`,
    grows: '1.0',
    lush: ' * bed.y',
    lives: 'TENDED',
  }),
  weather: {
    known: SUN_KNOWN,
    light: `${HALL_PLANT_LIGHT_WGSL}
fn sunOnBlade(root: vec3f, world: vec3f, standing: f32) -> vec3f {
  let p = hallPointOf(world);
  if (isIndoors(p)) {
    return shaftInRoom(p, world);
  }
  return sunLightAt(root, frame.sun.xyz, frame.sun.w) * standing * passingShade(world, frame.sun.xyz);
}

fn skyOnBlade(root: vec3f, ground: vec3f) -> vec3f {
  let p = hallPointOf(root);
  if (isIndoors(p)) {
    return roomLight(p);
  }
  return skyOver(root, ground);
}
`,
    air: 'windOver(root) * breezeAt(root)',
    sunned: 'sunOnBlade(root, world, standsInSun(blade))',
    sky: 'skyOnBlade(root, blade.ground.xyz)',
    moonUp: turfNightWgsl('in.ground'),
    more: { carried: '\n  @location(11) haze: vec3f,', worked: '\n  out.haze = hazeBefore(world, fract(blade.ground.w * 3.7));', seen: ' + in.haze' },
  },
};

export const sodsIn = (weather: Weather): Soil => ({
  sowing: (_, { layer }) => {
    const side = sodSide(layer);
    const scattered = side === 1 ? { ...layer, strays: CHESSBOARD_STRAYS } : layer;
    return {
      rounds: 2 * side * side,
      params: SOWN_RUNS.wgsl,
      holds: SOD_WGSL,
      finds: `  let sod = sownSod(id.x);
  if (sod.grows <= 0.0${side === 1 ? ' || (sod.seed & 1u) == 1u' : ''}) {
    return;
  }
  let cell = vec3i(bitcast<i32>(sod.seed >> 1u), i32(nth), 3);
  let h = hash3(cell, SEED + 40u + SALT);
  let lean = leanOf(sod);
  if (nth >= ${side * side}u && unitOf(h >> 8u) * lean.y > 1.0 - lean.y) {
    return;
  }
  let square = vec2f(f32(nth % ${side}u), f32((nth / ${side}u) % ${side}u));
  let foot = footOn(sod, lean, (square + vec2f(${strayedWgsl(scattered, 'unitOf(h)')}, ${strayedWgsl(scattered, 'unitOf(h >> 16u)')})) / ${f(side)} - 0.5);
  let direction = normalize(foot);`,
      root: 'foot',
      under: '',
      ground: `  let broad = turnedOut(foot, lean);${ALL_MEADOW}`,
      grows: 'sod.grows',
      lush: ' * sod.tall',
      lives: 'TENDED',
    };
  },
  weather,
});
