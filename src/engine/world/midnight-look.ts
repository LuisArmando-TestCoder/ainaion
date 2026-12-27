/** @central The look of midnight. Deep in the night a picture keeps one family of hue, from near black in front to near white far away: amber over sand, blue over water, white over snow, moonlit silver-green over meadows and cool silver over bare rock. The light comes from low behind the scene, where Saturn stands, and distance fills with it, so near things turn to silhouettes and far ones fade into the glow; only the meadow keeps a soft light and some of its own paint close by, so it stays lush. Red flowers of the meadow keep their red and flare. It comes in as local midnight nears, goes before dawn, melts across the borders of biomes in OKLab, and is left behind on the way up to space. The WGSL twin draws it; MIDNIGHT_LOOK holds every knob and MIDNIGHT_INKS the colours. */
import { add, cross, dot, length, normalize, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import { fromOklab, linearOf, toOklab, type Colour } from './colour.ts';
import { smoothstep } from './noise.ts';
import { TO_SATURN } from './saturn.ts';
import { SKY_FRAME } from './sky.ts';
import { surfaceHeight } from './ground.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const MIDNIGHT_LOOK = {
  strength: 0.92,
  nearsMidnight: 0.5,
  isMidnight: 0.88,
  sunIsDown: 0.05,
  sunIsDeep: 0.2,
  leavesFromMetres: 45,
  goneByMetres: 130,
  waterAround: 14,
  waterFullMetres: 1.2,
  leaning: 3.4,
  landWeight: { sand: 1, water: 2.2, snow: 1.6, meadow: 1.25, rock: 0.45 },
  hazeMetres: 62,
  nearTone: { land: 0.5, meadow: 0.83 },
  nearKnee: { land: 0.07, meadow: 0.045 },
  meadowKeepsPaint: 0.4,
  glowFalls: 2.2,
  glowAround: 0.46,
  glowNarrow: 2.5,
  glowTone: 0.94,
  skyDetail: 0.34,
  skyKnee: 0.35,
  mirror: 0.75,
  paleGain: 3,
  gain: 1.5,
  redFrom: 0.3,
  redFull: 0.62,
  redLight: [7, 0.5, 0.32],
} as const;

export const MIDNIGHT_INKS = {
  sand: ['#120402', '#c4661a', '#ffe7a0'],
  water: ['#020716', '#1e5ca6', '#cdeaff'],
  snow: ['#0c121c', '#8ea2b8', '#ffffff'],
  meadow: ['#04140f', '#2f6b55', '#e2fbea'],
  rock: ['#0b0f16', '#66768c', '#eef4fb'],
} as const;

export type MidnightLand = keyof typeof MIDNIGHT_INKS;
export type LandShares = Readonly<Record<MidnightLand, number>>;

export interface MidnightLight {
  readonly strength: number;
  readonly dark: Colour;
  readonly middle: Colour;
  readonly pale: Colour;
  readonly flare: number;
  readonly toward: Vec3;
}

const LANDS = Object.keys(MIDNIGHT_INKS) as readonly MidnightLand[];
const LAB_INKS = LANDS.map((land) => MIDNIGHT_INKS[land].map((hex) => toOklab(linearOf(hex))));

export function nearnessToMidnight(up: Vec3, sun: Vec3): number {
  const [here, there] = [tangentPart(up, SKY_FRAME.axis), tangentPart(sun, SKY_FRAME.axis)];
  return -dot(here, there) / Math.max(1e-6, length(here) * length(there));
}

export function midnightReign(up: Vec3, sun: Vec3): number {
  return smoothstep(MIDNIGHT_LOOK.nearsMidnight, MIDNIGHT_LOOK.isMidnight, nearnessToMidnight(up, sun)) * smoothstep(MIDNIGHT_LOOK.sunIsDown, MIDNIGHT_LOOK.sunIsDeep, -dot(sun, up));
}

export function midnightStrength(up: Vec3, sun: Vec3, metresUp: number): number {
  return MIDNIGHT_LOOK.strength * midnightReign(up, sun) * (1 - smoothstep(MIDNIGHT_LOOK.leavesFromMetres, MIDNIGHT_LOOK.goneByMetres, metresUp));
}

export function landsAround(standing: Vec3, seed: number): LandShares {
  const up = normalize(standing);
  const heightAt = (direction: Vec3): number => surfaceHeight(direction[0] * PLANET.radius, direction[1] * PLANET.radius, direction[2] * PLANET.radius, seed);
  const east = normalize(cross(Math.abs(up[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], up));
  const north = cross(up, east);
  const reach = MIDNIGHT_LOOK.waterAround / PLANET.radius;
  const spots = [up, ...[east, north, scale(east, -1), scale(north, -1)].map((aside) => normalize(add(up, scale(aside, reach))))];
  const heights = spots.map(heightAt);
  const water = heights.reduce((sum, height) => sum + smoothstep(0, MIDNIGHT_LOOK.waterFullMetres, TERRAIN.seaLevel - height), 0) / heights.length;
  const { sand, snow, meadow, rock } = biomeAt(scale(up, PLANET.radius + heights[0]!), up, seed);
  const land = (1 - water) / (sand + snow + meadow + rock || 1);
  return { water, sand: sand * land, snow: snow * land, meadow: meadow * land, rock: rock * land };
}

export function leadingLands(shares: LandShares): LandShares {
  const leaned = LANDS.map((land) => [land, (shares[land] * MIDNIGHT_LOOK.landWeight[land]) ** MIDNIGHT_LOOK.leaning] as const);
  const whole = leaned.reduce((sum, [, share]) => sum + share, 0) || 1;
  return Object.fromEntries(leaned.map(([land, share]) => [land, share / whole])) as unknown as LandShares;
}

export function inksOf(shares: LandShares): readonly [dark: Colour, middle: Colour, pale: Colour] {
  const melted = (step: number): Colour => {
    const lab = LANDS.reduce<Vec3>((sum, land, index) => add(sum, scale(LAB_INKS[index]![step]!, shares[land])), [0, 0, 0]);
    return fromOklab(lab).map((channel) => Math.max(0, channel)) as unknown as Colour;
  };
  return [melted(0), melted(1), melted(2)];
}

const BLACK: Colour = [0, 0, 0];
const NO_MIDNIGHT: MidnightLight = { strength: 0, dark: BLACK, middle: BLACK, pale: BLACK, flare: 0, toward: [0, 1, 0] };

export function midnightOver(eye: Vec3, standing: Vec3, sun: Vec3, seed: number): MidnightLight {
  const up = normalize(eye);
  const strength = midnightStrength(up, sun, length(eye) - PLANET.radius - TERRAIN.seaLevel);
  if (strength <= 0) return NO_MIDNIGHT;
  return midnightIn(landsAround(standing, seed), strength, normalize(tangentPart(TO_SATURN, up)));
}

export function midnightIn(lands: LandShares, strength: number, toward: Vec3): MidnightLight {
  if (strength <= 0) return NO_MIDNIGHT;
  const shares = leadingLands(lands);
  const [dark, middle, pale] = inksOf(shares);
  return { strength, dark, middle, pale, flare: shares.meadow, toward };
}

const f = (value: number): string => value.toFixed(4);

export const MIDNIGHT_WGSL = `
fn midnightInk(tone: f32) -> vec3f {
  let t = clamp(tone, 0.0, 1.0);
  let lower = mix(frame.midnightDark.rgb, frame.midnightMiddle.rgb, smoothstep(0.0, 0.55, t));
  return mix(lower, frame.midnightPale.rgb * ${f(MIDNIGHT_LOOK.paleGain)}, pow(smoothstep(0.42, 1.0, t), 1.5)) * ${f(MIDNIGHT_LOOK.gain)};
}

fn midnightGlow(direction: vec3f, up: vec3f) -> f32 {
  let rise = dot(direction, up);
  let level = direction - up * rise;
  let facing = 0.5 + 0.5 * dot(level, frame.midnightToward.xyz) / max(length(level), 1e-3);
  let around = ${f(MIDNIGHT_LOOK.glowAround)} + ${f(1 - MIDNIGHT_LOOK.glowAround)} * pow(max(facing, 0.0), ${f(MIDNIGHT_LOOK.glowNarrow)});
  return ${f(MIDNIGHT_LOOK.glowTone)} * exp(-abs(rise) * ${f(MIDNIGHT_LOOK.glowFalls)}) * around;
}

fn atMidnight(color: vec3f, direction: vec3f, metres: f32, isSky: bool, isWater: bool) -> vec3f {
  let strength = frame.midnightDark.w;
  if (strength <= 0.0) {
    return color;
  }
  let up = normalize(frame.camera.xyz);
  let level = dot(color, vec3f(0.2126, 0.7152, 0.0722));
  let glow = midnightGlow(direction, up);
  var keptPaint = 0.0;
  var tone = glow + ${f(MIDNIGHT_LOOK.skyDetail)} * level / (level + ${f(MIDNIGHT_LOOK.skyKnee)});
  if (!isSky) {
    let haze = 1.0 - exp(-metres / ${f(MIDNIGHT_LOOK.hazeMetres)});
    let grassy = frame.midnightMiddle.w;
    var near = mix(${f(MIDNIGHT_LOOK.nearTone.land)}, ${f(MIDNIGHT_LOOK.nearTone.meadow)}, grassy) * level / (level + mix(${f(MIDNIGHT_LOOK.nearKnee.land)}, ${f(MIDNIGHT_LOOK.nearKnee.meadow)}, grassy));
    if (isWater) {
      near = max(near, glow * ${f(MIDNIGHT_LOOK.mirror)} * pow(max(1.0 - abs(dot(direction, up)), 0.0), 4.0));
    }
    tone = mix(near, glow, haze);
    keptPaint = ${f(MIDNIGHT_LOOK.meadowKeepsPaint)} * grassy * (1.0 - haze);
  }
  let peak = max(color.r, 1e-5);
  let redness = smoothstep(${f(MIDNIGHT_LOOK.redFrom)}, ${f(MIDNIGHT_LOOK.redFull)}, (color.r - max(color.g, color.b)) / peak) * frame.midnightMiddle.w * select(1.0, 0.0, isSky || isWater);
  let red = vec3f(${MIDNIGHT_LOOK.redLight.map(f).join(', ')}) * (0.25 + level / (level + 0.05)) * exp(-metres / 160.0);
  let ink = midnightInk(tone);
  let paint = color * dot(ink, vec3f(0.2126, 0.7152, 0.0722)) / max(level, 1e-4);
  return mix(color, mix(mix(ink, paint, keptPaint), red, redness), strength);
}
`;
