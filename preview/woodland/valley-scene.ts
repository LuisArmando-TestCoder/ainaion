/** @central The picture of the lived valley: ground, water and hills are laid, the planned plants are given their bodies, and the meadow near each place to look from is grown in the forest's dress. */
import { mix, normalize, type Vec3 } from '../../src/engine/math/vec3.ts';
import { smoothstep } from '../../src/engine/math/smoothstep.ts';
import { fbm3, gradientNoise3 } from '../../src/engine/world/noise.ts';
import { MEADOW_GRASS_LOOK } from '../../src/engine/gpu/shaders/grass.wgsl.ts';
import { GRASS } from '../../src/engine/world/grass-field.ts';
import { type Dice, diceOf } from '../../src/engine/world/sanctuary-plan.ts';
import { clumpsOf, crownsThatKeepApart, type Flat, FOREST_DENSITY, FOREST_DRESS, landingOf, perSquareMetre, toSegment, tubePoint } from '../../src/engine/world/woodland/index.ts';
import type { Eye, Look, Wood } from './drawing.ts';
import { createParts, type Paint, type Parts } from '../../src/engine/mesh/woodland/parts.ts';
import { GROW, PAINTS } from '../../src/engine/mesh/woodland/plants.ts';
import { growCrown, layLog, raiseTrunk, type Trunk } from '../../src/engine/mesh/woodland/trees.ts';
import { cellAt, FALLS, HALF, POOL, riverPoints, toPool, toRiver, VALLEY, valleyHeight, watersideOf, toWater } from './valley-land.ts';
import { GLADE, GOLDEN, LEDGE, LOG, OVERLOOK, planValley, SHORE, type ValleyPlan } from './valley-plan.ts';
import { woodStone } from '../../src/engine/world/woodland/index.ts';
import { GROWN, picked, TINTS, toned } from '../../src/engine/mesh/woodland/valley-plants.ts';
import type { Grounds } from './walking.ts';

const FLORETS = ['rosy', 'trillium', 'lupin', 'trillium', 'rosy', 'susan', 'redbell'] as const;
const FAR_PETALS: Readonly<Record<(typeof FLORETS)[number], Paint>> = { rosy: PAINTS.rose, trillium: PAINTS.white, lupin: PAINTS.lupin, susan: PAINTS.yellow, redbell: PAINTS.red };

export const VALLEY_LOOK: Look = {
  sunWay: normalize([-0.42, 0.27, 0.78]), sun: [8.4, 5.5, 3.3], sunInAir: 0.24, sunShows: 1,
  skyHigh: [0.16, 0.25, 0.46], skyLow: [0.3, 0.22, 0.17], skyShows: 0.85, clouds: 1,
  mist: { thick: 0.0032, tall: 13, reach: 700, aloft: 0.16, grain: 0.035 },
  lamp: [0, 0, 0], lampInAir: 0, hours: [0, 0.3, 0.7, 0],
  tones: { shade: [1.06, 0.97, 0.93], middle: [1.08, 0.98, 0.84], light: [1.06, 0.98, 0.88] },
  exposure: 0.26, glow: 0.05, rich: 0.76, vignette: 0.36, wind: 1, shadeHalf: 150, shadeMiddle: [10, 15, 10],
};

export const DAY_LOOK: Partial<Look> = {
  sunWay: normalize([0.62, 0.5, 0.62]), sun: [9, 6.7, 3.9], sunInAir: 0.075, hours: [0, 1, 0, 0],
  skyHigh: [0.2, 0.36, 0.72], skyLow: [0.33, 0.36, 0.38], skyShows: 1.7,
  mist: { thick: 0.0016, tall: 14, reach: 700, aloft: 0.16, grain: 0.03 },
  tones: { shade: [1, 1, 0.96], middle: [1.03, 1, 0.88], light: [1.02, 1, 0.94] }, exposure: 0.17, rich: 0.95,
};

export const CLIFF_LOOK: Partial<Look> = {
  sunWay: normalize([-0.8, 0.34, 0.1]), sun: [7.4, 4.8, 2.8], sunInAir: 0.05, hours: [0, 0.7, 0.3, 0],
  skyHigh: [0.3, 0.34, 0.32], skyLow: [0.17, 0.16, 0.13], mist: { thick: 0.0012, tall: 14, reach: 700, aloft: 0.1, grain: 0.03 },
  exposure: 0.26, rich: 0.8, vignette: 0.55,
};

function lay(parts: Parts, points: readonly Flat[], half: number, lift: number, paint: Paint, foam?: (point: Flat) => number, columns = 5): void {
  parts.sheet(columns, points.length - 1, (column, row) => {
    const [here, next] = [points[Math.max(0, Math.min(points.length - 2, row))]!, points[Math.max(1, Math.min(points.length - 1, row + 1))]!];
    const long = Math.hypot(next[0] - here[0], next[1] - here[1]);
    const aside = (column / columns - 0.5) * 2 * half;
    const [x, z] = [here[0] + ((next[1] - here[1]) / long) * aside, here[1] - ((next[0] - here[0]) / long) * aside];
    return [x, (foam === undefined || columns === 4 ? valleyHeight(x, z) : VALLEY.level) + lift, z];
  }, () => paint, foam && { foamAt: (_, row) => foam(points[Math.max(0, Math.min(points.length - 1, row))]!) });
}

const above = ([x, z]: Flat, metres: number): Vec3 => [x, valleyHeight(x, z) + metres, z];
const stand = above(OVERLOOK, 11);
const glade = above(GLADE, 1.7);
const shore = above(SHORE, 4.2);
const [bx, bz] = VALLEY.bluff;

function layGround(parts: Parts, { lived, fields, toFalls }: ValleyPlan): void {
  const groundPaint = ([x, , z]: Vec3): Paint => {
    const probe = 0.5;
    const slope = Math.max(lived.slope[cellAt(x, z)]! * 0.7, toFalls(x, z) < 38 ? Math.hypot(valleyHeight(x + probe, z) - valleyHeight(x - probe, z), valleyHeight(x, z + probe) - valleyHeight(x, z - probe)) / (2 * probe) : 0);
    const rock = smoothstep(0.75, 1.25, slope + 0.3 * gradientNoise3(x / 6, 0.5, z / 6, 51));
    const bank = 1 - smoothstep(VALLEY.river + 0.5, VALLEY.river + 4, toRiver(x, z) + 1.5 * gradientNoise3(x / 3, 0.5, z / 3, 52));
    const lush = Math.min(1, fields.grass[cellAt(x, z)]! / 1.6);
    const soil: Paint = [0.085 + 0.045 * lush, 0.058 + 0.085 * lush, 0.022];
    const { stones, moss, ferns } = watersideOf(x, z);
    const dry = mix(mix(soil, [0.115, 0.105, 0.088], rock), [0.2, 0.165, 0.12], bank * 0.6);
    const wet = mix(dry, [0.05, 0.047, 0.042], 0.8 * Math.max(stones, rock * moss));
    return mix(wet, [0.055, 0.085, 0.018], Math.min(1, moss * 0.85 + ferns * 0.4) * smoothstep(-0.25, 0.25, gradientNoise3(x / 1.8, 0.5, z / 1.8, 63) + 0.12));
  };
  parts.sheet(230, 230, (column, row) => {
    const [x, z] = [(column / 115 - 1) * HALF, (row / 115 - 1) * HALF];
    return [x, valleyHeight(x, z) - (toFalls(x, z) < 35 ? 3 : 0), z];
  }, groundPaint);
  parts.sheet(190, 190, (column, row) => {
    const [x, z] = [VALLEY.bluff[0] + (column / 95 - 1) * 38, VALLEY.bluff[1] + (row / 95 - 1) * 38];
    return [x, valleyHeight(x, z), z];
  }, groundPaint);
}

function layHills(parts: Parts, dice: Dice): void {
  const farHeight = (x: number, z: number): number => {
    const beyond = Math.max(Math.abs(x), Math.abs(z)) - HALF;
    const ridge = 1 - Math.abs(2 * (0.5 + fbm3(x / 420, 0.5, z / 420, 61, 4) * 0.8) - 1);
    return beyond < 0 ? -14 : valleyHeight(x, z) * (1 - smoothstep(0, 220, beyond)) + smoothstep(20, 420, beyond) * (190 * ridge * smoothstep(12, 160, Math.abs(x - z * 0.12)) - 6);
  };
  parts.sheet(150, 150, (column, row) => {
    const [x, z] = [(column / 75 - 1) * 1300, (row / 75 - 1) * 1300];
    return [x, farHeight(x, z), z];
  }, ([x, , z]) => (gradientNoise3(x / 50, 0.5, z / 50, 62) > 0.05 ? [0.19, 0.095, 0.028] : [0.065, 0.075, 0.03]));
  Array.from({ length: 34000 }, () => 0).forEach(() => {
    const [x, z] = [(dice() * 2 - 1) * 620, 130 + dice() * 620];
    const isAutumn = gradientNoise3(x / 50, 0.5, z / 50, 62) > 0.05;
    if (Math.abs(x) < HALF && z < HALF + 6) return;
    [0, 1].forEach((side) => parts.leaf({ at: [x, farHeight(x, z) - 1, z], along: [0, 1, 0], normal: [side, 0, 1 - side], long: isAutumn ? 8 : 12, wide: isAutumn ? 6 : 4.4, paint: toned(picked(isAutumn ? TINTS.autumn : TINTS.conifer, dice()), 0.8), open: 0.8, sways: 0 }));
  });
}

function layWaters(parts: Parts, { trail }: ValleyPlan, dice: Dice): void {
  lay(parts, riverPoints.filter(([, z]) => Math.abs(z) < 260), VALLEY.river + 2.5, 0, [0.05, 0.06, 0.045], () => 0.06, 12);
  lay(parts, trail.points, 0.95, 0.09, [0.27, 0.19, 0.11]);
  FALLS.forEach((fall) => {
    parts.sheet(40, 70, (column, row) => tubePoint(fall, row / 70, column / 40), () => [1, 1, 1], { matter: 'fall', foamAt: (column) => fall.half * Math.cos((column / 40) * 2 * Math.PI) + 100 + 1000 * Math.round(fall.half * 10), farAt: (_, row) => fall.drop * (row / 70) ** 2 });
  });
  const landing = landingOf(FALLS[0]!);
  const spot = (column: number, row: number): Flat => [bx + POOL.sheer - 1 + (row / 70) * 28, bz + (column / 45 - 1) * 20];
  parts.sheet(90, 70, (column, row) => {
    const [x, z] = spot(column, row);
    return [x, VALLEY.level + 0.03 - 0.1 * (row / 70) ** 4 - 0.6 * smoothstep(0.6, 2.4, toPool(x, z)), z];
  }, () => [1, 1, 1], { matter: 'pool', foamAt: (column, row) => toSegment(landing, ...spot(column, row)), farAt: (column, row) => Math.max(0, -toPool(...spot(column, row))) });
  const [logFrom, logTo] = LOG;
  layLog(parts, [logFrom[0], valleyHeight(...logFrom) + 0.65, logFrom[1]], [logTo[0], valleyHeight(...logTo) + 0.75, logTo[1]], 0.85, dice);
}

function standTrees(parts: Parts, { placed }: ValleyPlan, dice: Dice): void {
  const nearness = (x: number, z: number): number => Math.min(Math.hypot(x - stand[0], z - stand[2]), Math.hypot(x - glade[0], z - glade[2]), Math.hypot(x - shore[0], z - shore[2]), Math.hypot(x - LEDGE[0] + 8, z - LEDGE[1] - 12));
  const golden: Trunk = { foot: [GOLDEN[0], valleyHeight(...GOLDEN), GOLDEN[1]], tall: 17, girth: 1.15, lean: 0.05, leanWay: 2, bends: 0.8, own: 0.4 };
  raiseTrunk(parts, golden);
  growCrown(parts, golden, crownsThatKeepApart([{ at: GOLDEN, tall: 17, core: 2, reach: (angle) => 8.4 + 0.9 * Math.sin(angle * 5) }])[0]!, 26000, [0.6, 0.31, 0.03], dice);
  placed.forEach(({ kind, spot: [x, , z], size }) => {
    if (kind === 'fern') GROW.fern(parts, [x, valleyHeight(x, z) - 0.05, z], size, dice() * 6.283, dice);
    else if (kind === 'stone' || kind === 'wetStone') parts.stone(woodStone(kind, Math.floor(dice() * 4)), [0.15, 0.155, 0.165], { at: [x, valleyHeight(x, z), z], size, turn: dice() * 6 });
    else GROWN[kind]?.(parts, [x, valleyHeight(x, z) - 0.1, z], size, nearness(x, z) < 19, dice);
  });
}

function growMeadow(parts: Parts, { fields, isOpen }: ValleyPlan, dice: Dice): void {
  const clumpAt = clumpsOf(MEADOW_GRASS_LOOK.clumpMetres, VALLEY.seed + 40);
  const { blades, flowers } = FOREST_DRESS.layers;
  ([[stand, 10, 24, 0.25], [glade, 0.6, 22, 0.8], [shore, 0.6, 20, 0.6]] as const).forEach(([[cx, , cz], from, until, thick]) => Array.from({ length: 52000 * thick * FOREST_DENSITY.blades }, () => 0).forEach(() => {
    const [far, turn] = [from + (until - from) * dice() ** 0.62, dice() * 6.283];
    const [x, z] = [cx + Math.cos(turn) * far, cz + Math.sin(turn) * far];
    if (!isOpen(x, z, -0.1) || dice() > fields.grass[cellAt(x, z)]! / 0.8) return;
    const { turn: own, tone } = clumpAt([x, z]);
    const wide = blades.width * (1 + far / 14);
    Array.from({ length: 4 }, (_, blade) => {
      const angle = own + (dice() - 0.5) * 6.283 * (1 - MEADOW_GRASS_LOOK.clumpRules) * 2;
      const [least, most] = MEADOW_GRASS_LOOK.leans;
      const lean = least + (most - least) * dice() ** 2;
      parts.leaf({ at: [x + (dice() - 0.5) * 0.2, valleyHeight(x, z) - 0.02, z + (dice() - 0.5) * 0.2], along: normalize([Math.cos(angle) * lean, 1, Math.sin(angle) * lean]), normal: normalize([Math.cos(angle), 0.5 * lean, Math.sin(angle)]), long: GRASS.bladeMin + (GRASS.bladeMax - GRASS.bladeMin) * (0.55 * dice() + 0.45 * tone) ** 1.6, wide, paint: toned(PAINTS.stalk, 0.72 + 0.5 * tone + 0.06 * blade), shape: 'blade', open: 0.8, sways: 0.6 });
    });
  }));
  const petals = 38 * 38 * perSquareMetre(flowers);
  [glade, shore].forEach((from) => Array.from({ length: petals }, () => 0).forEach(() => {
    const [x, z] = [from[0] + (dice() * 2 - 1) * 19, from[2] + (dice() * 2 - 1) * 19];
    const drift = smoothstep(FOREST_DRESS.line.drifts.driftFrom, FOREST_DRESS.line.drifts.driftFull, gradientNoise3(x / FOREST_DRESS.line.drifts.metres, 0.5, z / FOREST_DRESS.line.drifts.metres, 91) - 0.12);
    if (!isOpen(x, z, 0) || dice() > drift * 0.62) return;
    const kind = picked(FLORETS, 0.5 + 0.9 * gradientNoise3(x / 5, 0.5, z / 5, 92) + 0.3 * (dice() - 0.5));
    const far = Math.hypot(x - from[0], z - from[2]);
    if (far > 6) {
      const tall = 0.24 + 0.2 * dice();
      Array.from({ length: 4 }, (_, petal) => parts.leaf({ at: [x, valleyHeight(x, z) + tall * (0.7 + 0.1 * petal), z], along: normalize([Math.cos(petal * 2.4), 0.7, Math.sin(petal * 2.4)]), normal: normalize([-Math.cos(petal * 2.4), 1, -Math.sin(petal * 2.4)]), long: 0.09, wide: 0.075, paint: FAR_PETALS[kind], shape: 'petal', sways: 0.5 }));
      return;
    }
    GROW[kind](parts, [x, valleyHeight(x, z), z], 0.34 + 0.2 * dice() + (kind === 'lupin' ? 0.35 : 0), dice() * 6, dice);
  }));
}

const SPRAY = { at: [bx + 19, 1, bz] as Vec3, reach: 9, thick: 0.45, bow: 0.12, drop: FALLS[0]!.drop, landing: landingOf(FALLS[0]!) };

const FALL_LOOK: Partial<Look> = { ...DAY_LOOK, sunWay: normalize([0.34, 0.3, -0.9]), sun: [9.4, 5.7, 3], hours: [0, 0.6, 0.4, 0], skyHigh: [0.2, 0.23, 0.42], skyLow: [0.36, 0.29, 0.28], exposure: 0.24, tones: { shade: [1, 0.98, 0.98], middle: [1.04, 0.99, 0.93], light: [1.02, 0.99, 0.95] }, spray: SPRAY };

const STROLL = { fromEdge: 40, fromWater: 0.4 } as const;

const VIEWS: Readonly<Record<string, Eye>> = {
  valley: { from: stand, to: [-6, 6, 10], wide: 0.8, focus: 60, blur: 0.25 },
  meadow: { from: glade, to: [bx + 10, valleyHeight(bx, bz) * 0.42, bz], wide: 0.78, focus: 26, blur: 0.3, look: { ...DAY_LOOK, spray: SPRAY } },
  fall: { from: shore, to: [bx + 6, 9.5, bz + 1], wide: 0.76, focus: 34, blur: 0.15, look: FALL_LOOK },
  cliff: { from: [LEDGE[0], valleyHeight(...LEDGE) + 11, LEDGE[1]], to: [bx - 26, 5, bz + 14], wide: 0.85, focus: 60, blur: 0.12, look: CLIFF_LOOK },
  air: { from: [2, 150, -34], to: [4, 0, 2], up: [0, 0, 1], wide: 0.7, focus: 140, blur: 0, look: { ...DAY_LOOK, clouds: 0, sunWay: normalize([0.55, 0.9, 0.4]), exposure: 0.22 } },
};

export function growValley(): { readonly wood: Wood; readonly views: Readonly<Record<string, Eye>>; readonly counted: Readonly<Record<string, number>>; readonly grounds: Grounds } {
  const plan = planValley();
  const [parts, dice] = [createParts(), diceOf(VALLEY.seed, 4)];
  layGround(parts, plan);
  layHills(parts, dice);
  layWaters(parts, plan, dice);
  standTrees(parts, plan, dice);
  growMeadow(parts, plan, dice);
  return {
    wood: { parts, look: VALLEY_LOOK, lamps: [] },
    grounds: { heightAt: valleyHeight, isOpen: (x, z) => Math.max(Math.abs(x), Math.abs(z)) < HALF - STROLL.fromEdge && toWater(x, z) > STROLL.fromWater },
    views: VIEWS,
    counted: plan.placed.reduce<Record<string, number>>((counts, { kind }) => ({ ...counts, [kind]: (counts[kind] ?? 0) + 1 }), {}),
  };
}
