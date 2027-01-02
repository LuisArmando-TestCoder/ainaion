/** @central The colour of the light that comes from the sky and the ground rather than straight from the sun. The air is summed toward the sun, once for each height of the sun, so shade turns warm on the side of a low sun; the side away from it cools as much as the other warms; at noon it is what it always was. SKY_LIGHT holds how strongly it colours. */
import { add, dot, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { ATMOSPHERE, longAir } from './atmosphere.ts';
import { biomeAt } from './biome.ts';
import { brightnessOf, type Colour } from './colour.ts';
import { TO_SATURN } from './saturn.ts';
import { PLANET } from './terrain-params.ts';

export const SKY_LIGHT = {
  looksUp: 0.12,
  viewSteps: 12,
  sunSteps: 24,
  heights: 65,
  colours: 1,
  awayFromLowSun: [0.8, 0.96, 1.42],
  warmest: 0.6,
  strongest: 2,
  dayFrom: -0.14,
  dayBy: -0.02,
  saturnShine: [0.0036, 0.0034, 0.0032],
  saturnRises: [-0.05, 0.2],
  sandBounce: [0.24, 0.19, 0.12],
  meadowBounce: [0.09, 0.14, 0.05],
  snowBounce: [0.3, 0.33, 0.38],
  rockBounce: [0.12, 0.115, 0.11],
} as const;

export interface SkyLight {
  readonly toward: Colour;
  readonly away: Colour;
  readonly across: Vec3;
  readonly saturn: number;
  readonly bounce: Colour;
}

interface SkyColours {
  readonly toward: Colour;
  readonly away: Colour;
}

const GROUND = PLANET.radius;
const TOP = PLANET.radius + PLANET.atmosphereHeight;
const NEVER = Number.POSITIVE_INFINITY;
const WHITE: Colour = [1, 1, 1];

const mapped = (value: (channel: number) => number): Colour => [value(0), value(1), value(2)];

function exitOf(origin: Vec3, direction: Vec3): number {
  const along = dot(origin, direction);
  return -along + Math.sqrt(along * along - dot(origin, origin) + TOP * TOP);
}

const strikesGround = (origin: Vec3, direction: Vec3): boolean => {
  const along = dot(origin, direction);
  return along < 0 && dot(origin, origin) - along * along < GROUND * GROUND;
};

interface Air {
  readonly rayleigh: number;
  readonly mie: number;
  readonly ozone: number;
}

function airAt(height: number): Air {
  return {
    rayleigh: Math.exp(-height / ATMOSPHERE.rayleighHeight),
    mie: Math.exp(-height / ATMOSPHERE.mieHeight),
    ozone: Math.max(0, 1 - Math.abs(height - ATMOSPHERE.ozoneCenter) / (ATMOSPHERE.ozoneWidth / 2)),
  };
}

const heightOf = (point: Vec3): number => Math.max(Math.hypot(...point) - GROUND, 0);

const thicknessOf = (air: Air, channel: number): number => air.rayleigh * ATMOSPHERE.rayleighScattering[channel]! + air.mie * (ATMOSPHERE.mieScattering + ATMOSPHERE.mieAbsorption) + air.ozone * ATMOSPHERE.ozoneAbsorption[channel]!;

function thicknessToward(origin: Vec3, sun: Vec3): Colour {
  if (strikesGround(origin, sun)) return [NEVER, NEVER, NEVER];
  const ray = longAir(heightOf(origin), dot(origin, sun) / Math.hypot(...origin));
  const stride = ray.length / SKY_LIGHT.sunSteps;
  const airs = Array.from({ length: SKY_LIGHT.sunSteps }, (_, step) => airAt(ray.heightAt((step + 0.5) * stride)));
  return mapped((channel) => stride * airs.reduce((sum, air) => sum + thicknessOf(air, channel), 0));
}

export function sunThroughAir(height: number): Colour {
  const thickness = thicknessToward([0, GROUND + 2, 0], [Math.sqrt(Math.max(0, 1 - height * height)), height, 0]);
  return mapped((channel) => Math.exp(-thickness[channel]!));
}

function skyToward(direction: Vec3, sun: Vec3): Colour {
  const eye: Vec3 = [0, GROUND + 1, 0];
  const stride = exitOf(eye, direction) / SKY_LIGHT.viewSteps;
  const light = [0, 0, 0];
  const passed = [0, 0, 0];
  for (let step = 0; step < SKY_LIGHT.viewSteps; step++) {
    const point = add(eye, scale(direction, (step + 0.5) * stride));
    const air = airAt(heightOf(point));
    const fromSun = thicknessToward(point, sun);
    for (let channel = 0; channel < 3; channel++) {
      const crossed = thicknessOf(air, channel) * stride;
      const scattered = air.rayleigh * ATMOSPHERE.rayleighScattering[channel]! + air.mie * ATMOSPHERE.mieScattering;
      light[channel]! += scattered * stride * Math.exp(-(passed[channel]! + crossed / 2) - fromSun[channel]!);
      passed[channel]! += crossed;
    }
  }
  return light as unknown as Colour;
}

const hueOf = (light: Colour): Colour => {
  const brightness = brightnessOf(light);
  return brightness > 0 ? scale(light, 1 / brightness) : WHITE;
};

function sunwardHue(height: number): Colour {
  const level = Math.sqrt(1 - SKY_LIGHT.looksUp ** 2);
  return hueOf(skyToward([level, SKY_LIGHT.looksUp, 0], [Math.sqrt(1 - height * height), height, 0]));
}

const NOON = sunwardHue(1);
const day = (height: number): number => smoothstep(SKY_LIGHT.dayFrom, SKY_LIGHT.dayBy, height);

function sunwardBesideNoon(height: number): Colour {
  if (day(height) <= 0) return WHITE;
  const hue = sunwardHue(height);
  const even = hueOf(mapped((channel) => Math.min(hue[channel]! / NOON[channel]!, SKY_LIGHT.strongest)));
  return mapped((channel) => 1 + SKY_LIGHT.colours * day(height) * (even[channel]! - 1));
}

const TABLE: readonly SkyColours[] = Array.from({ length: SKY_LIGHT.heights }, (_, index) => {
  const toward = sunwardBesideNoon((2 * index) / (SKY_LIGHT.heights - 1) - 1);
  const warmth = Math.min((toward[0] - toward[2]) / SKY_LIGHT.warmest, 1);
  const cool = hueOf(SKY_LIGHT.awayFromLowSun);
  return { toward, away: mapped((channel) => 1 + warmth * (cool[channel]! - 1)) };
});

function skyColours(height: number): SkyColours {
  const place = Math.min(Math.max((height + 1) / 2, 0), 1) * (SKY_LIGHT.heights - 1);
  const below = Math.min(Math.floor(place), SKY_LIGHT.heights - 2);
  const between = (side: keyof SkyColours): Colour => mapped((channel) => TABLE[below]![side][channel]! + (place - below) * (TABLE[below + 1]![side][channel]! - TABLE[below]![side][channel]!));
  return { toward: between('toward'), away: between('away') };
}

export function bounceOver(up: Vec3, seed: number): Colour {
  const { snow, meadow, rock } = biomeAt(scale(up, PLANET.radius), up, seed);
  const { sandBounce, meadowBounce, snowBounce, rockBounce } = SKY_LIGHT;
  const over = (from: Colour, to: Colour, share: number): Colour => mapped((channel) => from[channel]! + (to[channel]! - from[channel]!) * share);
  return over(over(over(sandBounce, meadowBounce, meadow), rockBounce, rock), snowBounce, snow);
}

export function skyLightOver(eye: Vec3, sun: Vec3, seed: number): SkyLight {
  const up = normalize(eye);
  const height = dot(up, sun);
  const level = add(sun, scale(up, -height));
  const isOverhead = Math.hypot(...level) < 1e-4;
  const [from, by] = SKY_LIGHT.saturnRises;
  return {
    ...skyColours(height),
    across: isOverhead ? [0, 0, 0] : normalize(level),
    saturn: smoothstep(from, by, dot(up, TO_SATURN)) * (0.5 - 0.5 * dot(TO_SATURN, sun)),
    bounce: bounceOver(up, seed),
  };
}
