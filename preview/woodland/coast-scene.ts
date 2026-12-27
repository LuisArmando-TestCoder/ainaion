/** @central The picture of the misty coast at night, in a warm low sun, and from above the mist, and the same land on a clear evening. The light and the bank come from the engine's mist.ts; this file only lays the land and sets the pines on it. */
import { smoothstep } from '../../src/engine/math/smoothstep.ts';
import { add, mix, normalize, type Vec3 } from '../../src/engine/math/vec3.ts';
import { fbm3, gradientNoise3 } from '../../src/engine/world/noise.ts';
import { MEADOW_GRASS_LOOK } from '../../src/engine/gpu/shaders/grass.wgsl.ts';
import { type Dice, diceOf } from '../../src/engine/world/sanctuary-plan.ts';
import { airLight, type AtFrontier, bankOf, clumpsOf, type Flat, FOREST_DRESS, frontierAt, MIST_BANK } from '../../src/engine/world/woodland/index.ts';
import { BEACH_STAND, COAST, COAST_FRONTIER, coastHeight, HEADLAND, inlandFrom, insideForest, isAutumnPatch, MEADOW_STAND, patchAt, planCoast, RIDGE_STAND, SNOW_FROM, VOLCANOES } from './coast-land.ts';
import type { Eye, Look, Wood } from './drawing.ts';
import { createParts, type Paint, type Parts } from '../../src/engine/mesh/woodland/parts.ts';
import { farCrown, farPine, GROWN, picked, TINTS, toned } from '../../src/engine/mesh/woodland/valley-plants.ts';
import { PAINTS } from '../../src/engine/mesh/woodland/plants.ts';
import { layStone } from '../../src/engine/mesh/woodland/trees.ts';
import type { Grounds } from './walking.ts';

const LAVA: Paint = [3.4, 0.5, 0.045];
const BLOOMS: readonly Paint[] = [[0.72, 0.2, 0.36], [0.6, 0.1, 0.26], [0.74, 0.42, 0.5], [0.7, 0.62, 0.55], [0.42, 0.2, 0.5]];
const SOFT = { ground: 0.6, light: 0.85 } as const;
const WEIGHTS = { close: 30, crown: 34, near: 130 } as const;

const lookAtHour = (sunWay: Vec3, mist: number, own: Partial<Look>): Partial<Look> => {
  const way = normalize(sunWay);
  return { sunWay: way, ...airLight(way[1], mist), bank: bankOf(mist), ...own };
};

const EVENING = { exposure: 0.4, hours: [0, 0.5, 0.5, 0] } as const;
const NIGHT = lookAtHour([0.5, -0.4, 0.75], 1, { sunShows: 0, sunInAir: 0.4, exposure: 0.95, rich: 0.95, clouds: 0, hours: [0, 0, 0, 1], tones: { shade: [0.9, 1, 1.1], middle: [0.95, 1, 1.04], light: [1, 1, 1] } });
const CLEAR_AIR = { thick: 0.0005, tall: 90, reach: 2800, aloft: 0.12, grain: 0.012 } as const;
const DUSK = lookAtHour([0.8, 0.13, -0.3], 1, EVENING);
const HALF_MISTED = lookAtHour([0.8, 0.17, -0.3], 0.4, { ...EVENING, mist: CLEAR_AIR });
const CLEAR = lookAtHour([-0.8, 0.24, 0.42], 0, { ...EVENING, mist: CLEAR_AIR });
const FRONTIER_SUN = lookAtHour([0.42, 0.15, 0.85], 0.12, { ...EVENING, mist: CLEAR_AIR });
const SEA_DUSK = lookAtHour([-0.72, 0.13, -0.6], 1, EVENING);
const SEA_CLEAR = lookAtHour([-0.15, 0.22, -0.9], 0, { ...EVENING, mist: { ...CLEAR_AIR, thick: 0.0003 } });

export const COAST_LOOK: Look = {
  sunWay: [0, 1, 0], sun: [1, 1, 1], sunInAir: 0.16, sunShows: 1, skyHigh: [0, 0, 0], skyLow: [0, 0, 0], skyShows: 1, clouds: 1,
  mist: { thick: 0.0016, tall: 30, reach: 1500, aloft: 0.1, grain: 0.012 },
  lamp: LAVA, lampInAir: 0, hours: [0, 0, 1, 0],
  tones: { shade: [1.02, 0.97, 1.06], middle: [1.04, 0.98, 0.98], light: [1.04, 0.99, 0.92] },
  exposure: 0.4, glow: 0.06, rich: 0.9, vignette: 0.35, wind: 0.6, shadeHalf: 330, shadeMiddle: [-30, 20, 270],
};

const over = ([x, z]: Flat, lift: number): Vec3 => [x, coastHeight(x, z) + lift, z];
const ridge = over(RIDGE_STAND, 17);
const beach = over(BEACH_STAND, 1.7);
const meadow = over(MEADOW_STAND, 5);
const headland = over(HEADLAND, 2.2);
const aloft: Vec3 = [-60, MIST_BANK.top + MIST_BANK.rolls + 16, 20];

const WADES = 1.1;

const VIEWS: Readonly<Record<string, Eye>> = {
  night: { from: ridge, to: add(ridge, [100, -17, 12]), wide: 0.62, focus: 90, blur: 0, look: NIGHT },
  dusk: { from: ridge, to: add(ridge, [100, -17, 12]), wide: 0.62, focus: 90, blur: 0, look: DUSK },
  half: { from: ridge, to: add(ridge, [100, -17, 12]), wide: 0.66, focus: 90, blur: 0, look: HALF_MISTED },
  beach: { from: beach, to: add(beach, [90, 12, 62]), wide: 0.75, focus: 50, blur: 0, look: NIGHT },
  above: { from: aloft, to: add(aloft, [-100, -3, 6]), wide: 0.75, focus: 200, blur: 0, look: SEA_DUSK },
  clear: { from: [-40, 150, 60], to: [-150, 122, 300], wide: 0.72, focus: 200, blur: 0, look: CLEAR },
  lava: { from: [-420, 210, 1050], to: [-600, 300, 2050], wide: 0.62, focus: 900, blur: 0, look: { ...CLEAR, exposure: 0.34 } },
  frontier: { from: meadow, to: add(meadow, [-8, -13, 100]), wide: 0.72, focus: 30, blur: 0.2, look: FRONTIER_SUN },
  sea: { from: headland, to: add(headland, [-100, -15, -50]), wide: 0.75, focus: 60, blur: 0.12, look: SEA_CLEAR },
  gorge: { from: [70, 235, 250], to: [72, 0, 262], up: [0, 0, 1], wide: 0.8, focus: 200, blur: 0, look: { ...CLEAR, sunWay: normalize([-0.7, 0.6, 0.2]) } },
};

const frontier = (x: number, z: number): AtFrontier => frontierAt(insideForest(x, z), x, z, COAST_FRONTIER.seed);

function groundPaint([x, , z]: Vec3): Paint {
  const inland = inlandFrom(x, z) + 5 * gradientNoise3(x / 9, 0.5, z / 9, 53);
  if (inland < COAST.beach + 4) return inland < 7 ? [0.1, 0.085, 0.066] : [0.25, 0.21, 0.16];
  const steep = Math.hypot(coastHeight(x + 1, z) - coastHeight(x - 1, z), coastHeight(x, z + 1) - coastHeight(x, z - 1)) / 2;
  const rock = smoothstep(0.85, 1.3, steep + 0.4 * gradientNoise3(x / 5, 0.5, z / 5, 55));
  const shaded: Vec3 = mix([0.03, 0.036, 0.015], [0.058, 0.04, 0.016], smoothstep(0.1, 0.3, patchAt(x, z)));
  const open = Math.max(insideForest(x, z) < 90 ? frontier(x, z).neighbour : 0, 1 - smoothstep(22, 40, Math.hypot(x - HEADLAND[0], z - HEADLAND[1])));
  return mix(mix(shaded, [0.085, 0.1, 0.034], open), [0.12, 0.112, 0.098], rock);
}

function pourLava(parts: Parts): void {
  const [{ at: [vx, vz], wide }] = VOLCANOES as unknown as readonly [(typeof VOLCANOES)[number]];
  [[-1.75, 300, 11], [-1.3, 190, 8], [-2.15, 150, 6], [-1.55, 90, 14]].forEach(([way, long, girth]) => {
    const points = Array.from({ length: 40 }, (_, step): Vec3 => {
      const share = step / 39;
      const [away, bends] = [wide! * 0.06 + long! * share, way! + 0.3 * gradientNoise3(share * 4, way! * 9, 0.5, 57)];
      return over([vx + Math.cos(bends) * away, vz + Math.sin(bends) * away], 1);
    });
    parts.tube(points, (share) => girth! * (1 - 0.75 * share) * (0.75 + 0.5 * gradientNoise3(share * 14, 0.5, way!, 58)), 6, [0.05, 0.02, 0.015], 'board');
  });
}

const LAWNS: readonly { readonly at: Flat; readonly reach: number; readonly count: number; readonly tall: number }[] = [{ at: HEADLAND, reach: 30, count: 90000, tall: 0.4 }, { at: MEADOW_STAND, reach: 85, count: 330000, tall: 0.44 }];

function growSoftGrass(parts: Parts, dice: Dice): void {
  const { blades } = FOREST_DRESS.layers;
  const clumpAt = clumpsOf(MEADOW_GRASS_LOOK.clumpMetres, COAST.seed + 40);
  LAWNS.forEach(({ at: [cx, cz], reach, count, tall }) => Array.from({ length: count }, () => 0).forEach(() => {
    const [far, turn] = [0.5 + reach * dice() ** 0.85, dice() * 6.283];
    const [x, z] = [cx + Math.cos(turn) * far, cz + Math.sin(turn) * far];
    if (inlandFrom(x, z) < COAST.beach || (cx === MEADOW_STAND[0] && dice() > 0.12 + frontier(x, z).neighbour)) return;
    const { turn: own, tone } = clumpAt([x, z]);
    const [angle, lean] = [own + (dice() - 0.5) * 3, 0.15 + 0.5 * dice() ** 2];
    const up = normalize([coastHeight(x - 0.5, z) - coastHeight(x + 0.5, z), 1, coastHeight(x, z - 0.5) - coastHeight(x, z + 0.5)]);
    const facing: Vec3 = [Math.cos(angle), 0, Math.sin(angle)];
    const paint = mix(toned(PAINTS.grass, 0.8 + 0.5 * tone), toned(groundPaint([x, 0, z]), 1.4), SOFT.ground);
    parts.leaf({ at: over([x, z], -0.02), along: normalize([facing[0] * lean, 1, facing[2] * lean]), normal: normalize(mix(facing, up, SOFT.light)), long: tall * (0.45 + 0.9 * dice() * (0.5 + tone)), wide: blades.width * (0.8 + far / 13), paint, shape: 'blade', open: 0.8, sways: 0.6 });
  }));
}

function growBloom(parts: Parts, at: Vec3, size: number, away: number, dice: Dice): void {
  const paint = toned(picked(BLOOMS, 0.5 + 0.9 * gradientNoise3(at[0] / 9, 0.5, at[2] / 9, 61) + 0.4 * (dice() - 0.5)), 0.8 + 0.4 * dice());
  const [tall, petals, wide] = [0.55 * size, away < 22 ? 8 : 4, away < 22 ? 0.055 : 0.1];
  const head = add(at, [0.08 * (dice() - 0.5), tall, 0.08 * (dice() - 0.5)]);
  if (away < 22) parts.leaf({ at, along: normalize(add(head, toned(at, -1))), normal: [1, 0, 0], long: tall, wide: 0.012, paint: PAINTS.grass, shape: 'blade', sways: 0.5 });
  const turn = dice() * 6.283;
  Array.from({ length: petals }, (_, petal) => {
    const angle = turn + (petal / petals) * 6.283;
    parts.leaf({ at: head, along: normalize([Math.cos(angle), 0.35, Math.sin(angle)]), normal: normalize([-0.35 * Math.cos(angle), 1, -0.35 * Math.sin(angle)]), long: 0.15 * size, wide: wide * 1.7, paint, shape: 'petal', sways: 0.5 });
  });
}

const seaSpot = (column: number, row: number): Flat => [((column / 150 - 1) + 3 * (column / 150 - 1) ** 3) * 650, 60 - 130 * (row / 260) - 2600 * (row / 260) ** 4];

function layCoast(parts: Parts): void {
  parts.sheet(210, 170, (column, row) => {
    const [x, z] = [(column / 105 - 1) * COAST.half, (row / 170) * (COAST.inland + 80) - 80];
    return [x, coastHeight(x, z), z];
  }, groundPaint);
  parts.sheet(200, 190, (column, row) => {
    const [x, z] = [(column / 100 - 1) * 2800, (row / 190) * 3300 - 40];
    return [x, coastHeight(x, z) - (Math.abs(x) < COAST.half + 20 && z < COAST.inland + 30 ? 16 : 0), z];
  }, ([x, y, z]) => mix(isAutumnPatch(x / 3, z / 3) ? [0.1, 0.06, 0.024] : [0.035, 0.042, 0.022], [0.62, 0.62, 0.66], smoothstep(SNOW_FROM - 60, SNOW_FROM + 60, y + 90 * gradientNoise3(x / 60, 0.5, z / 60, 56))));
  parts.sheet(4, 160, (column, row) => [(column / 2 - 1) * COAST.half, COAST.tide - 0.02, 50 + (row / 160) * COAST.inland], () => [0.014, 0.03, 0.036], { foamAt: () => 0.04 });
  parts.sheet(300, 260, (column, row) => {
    const [x, z] = seaSpot(column, row);
    return [x, COAST.tide + 0.12 * Math.sin(inlandFrom(x, z) * 0.5 + 2 * gradientNoise3(x / 40, 0.5, z / 40, 54)), z];
  }, () => [0.02, 0.035, 0.045], { foamAt: (column, row) => {
    const [x, z] = seaSpot(column, row);
    const shore = inlandFrom(x, z) + 5 * gradientNoise3(x / 24, 0.5, z / 24, 59);
    return Math.max(...[9, -3, -17, -34].map((line, wave) => (0.95 - 0.17 * wave) * (1 - smoothstep(0.8, 3.4, Math.abs(shore - line)))));
  } });
}

export function growCoast(): { readonly wood: Wood; readonly views: Readonly<Record<string, Eye>>; readonly counted: Readonly<Record<string, number>>; readonly grounds: Grounds } {
  const [parts, dice, placed] = [createParts(), diceOf(COAST.seed, 4), planCoast()];
  layCoast(parts);
  pourLava(parts);
  growSoftGrass(parts, dice);
  placed.forEach(({ kind, spot: [x, , z], size }) => {
    const at: Vec3 = [x, coastHeight(x, z) - 0.15, z];
    const away = Math.min(...[ridge, beach, meadow, headland].map((from) => Math.hypot(x - from[0], z - from[2])));
    if (kind === 'stack') parts.stone([x, -1, z], [9 * size, 24 * size * (0.7 + 0.5 * dice()), 9 * size], dice() * 6, [0.1, 0.085, 0.065], (way) => 0.8 + 0.32 * fbm3(way[0] * 2.6 + x, way[1] * 1.6, way[2] * 2.6, 60, 3));
    else if (kind === 'bloom') growBloom(parts, add(at, [0, 0.15, 0]), size, away, dice);
    else if (kind === 'stone' || kind === 'boulder') layStone(parts, at, size, dice() * 6, dice());
    else if (kind === 'autumn' && away > WEIGHTS.near) farCrown(parts, at, size, dice);
    else if (away > WEIGHTS.near) farPine(parts, at, size, dice);
    else GROWN[kind]!(parts, at, size, away < WEIGHTS[kind === 'autumn' ? 'crown' : 'close'], dice);
  });
  Array.from({ length: 30000 }, () => 0).forEach(() => {
    const [x, z] = [(dice() * 2 - 1) * 1300, dice() * 1700];
    if ((Math.abs(x) < COAST.half && z < COAST.inland) || inlandFrom(x, z) < COAST.beach + 8 || coastHeight(x, z) > SNOW_FROM - 40) return;
    const paint = toned(picked(isAutumnPatch(x / 3, z / 3) ? TINTS.autumn : TINTS.conifer, dice()), 0.8);
    [0, 1].forEach((side) => parts.leaf({ at: [x, coastHeight(x, z) - 1, z], along: [0, 1, 0], normal: [side, 0, 1 - side], long: 13, wide: 4, paint, shape: 'blade', open: 0.5, sways: 0 }));
  });
  return { wood: { parts, look: COAST_LOOK, lamps: [] }, grounds: { heightAt: coastHeight, isOpen: (x, z) => coastHeight(x, z) > COAST.tide - WADES }, views: VIEWS, counted: placed.reduce<Record<string, number>>((counts, { kind }) => ({ ...counts, [kind]: (counts[kind] ?? 0) + 1 }), {}) };
}
