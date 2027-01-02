/** @central The ember dusk of the meadows. Once the sun has set over grass, so that nothing veils what crosses it, murky fog closes in, the ground falls dark, warm petals keep glowing and clouds of embers hang burning in the air, thickest towards the sunset. It is over by the time the midnight look rules, so the two never paint the same grass. The clouds have fixed places on the planet, so the being can walk among them. EMBER_DUSK holds every knob; the WGSL twin regrades the picture and shaders/ember.wgsl.ts draws the embers. */
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import { dayStateShares, sunOver } from './day-state.ts';
import { surfaceHeight } from './ground.ts';
import { hash3, smoothstep } from './noise.ts';
import { nightStrength } from './night-light.ts';
import { FIRST_NIGHT } from './planets/first-planet.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const EMBER_DUSK = {
  comesBelowSun: -0.02,
  fullBelowSun: -0.1,
  fadesBelowSun: -0.22,
  goneBelowSun: -0.45,
  meadowFrom: 0.35,
  meadowFull: 0.8,
  leavesFromMetres: 45,
  goneByMetres: 110,
  sites: 9000,
  shownSites: 64,
  seenWithin: 75,
  lowestMetres: 4,
  highestMetres: 20,
  halfLength: [4, 10],
  awayFromSunset: 0.3,
  embersEach: 1700,
  fogMetres: 34,
  fogTop: [0.085, 0.125, 0.1],
  fogLow: [0.15, 0.14, 0.09],
  fogFalls: 2.6,
  greenInk: [0.22, 0.36, 0.06],
  warmInk: [5, 1.25, 0.08],
  redInk: [2.8, 0.16, 0.05],
  inkKnee: 0.16,
  darkWithin: [3, 13],
  nearLight: 0.22,
  nearPetalLight: 0.6,
  ownLightFrom: 2,
  ownLightFull: 6,
  mirror: 0.6,
  flowersGrow: 0.4,
} as const;

export interface EmberCloud {
  readonly centre: Vec3;
  readonly along: Vec3;
  readonly halfLength: number;
  readonly light: number;
  readonly seed: number;
}

export interface EmberDusk {
  readonly strength: number;
  readonly toward: Vec3;
  readonly clouds: readonly EmberCloud[];
}

export interface EmberDusks {
  readonly strengthOver: (eye: Vec3, standing: Vec3, sun: Vec3) => number;
  readonly over: (eye: Vec3, standing: Vec3, sun: Vec3) => EmberDusk;
}

interface EmberSite {
  readonly up: Vec3;
  readonly chance: readonly [number, number, number, number];
}

const SITE_SALT = 180;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const between = ([low, high]: readonly [number, number], share: number): number => low + (high - low) * share;

export function emberHour(elevation: number, rising: number): number {
  const [, , dusk] = dayStateShares(0, rising);
  const came = 1 - smoothstep(EMBER_DUSK.fullBelowSun, EMBER_DUSK.comesBelowSun, elevation);
  const stays = smoothstep(EMBER_DUSK.goneBelowSun, EMBER_DUSK.fadesBelowSun, elevation);
  return came * stays * dusk;
}

export function emberSites(seed: number): readonly EmberSite[] {
  return Array.from({ length: EMBER_DUSK.sites }, (_, index) => {
    const chance = (which: number): number => (hash3(index, which, 0, seed + SITE_SALT) & 0xffff) / 0x10000;
    const y = 1 - (2 * (index + chance(0))) / EMBER_DUSK.sites;
    const around = index * GOLDEN_ANGLE + chance(1) * 1.5;
    const level = Math.sqrt(Math.max(0, 1 - y * y));
    return { up: [Math.cos(around) * level, y, Math.sin(around) * level], chance: [chance(2), chance(3), chance(4), chance(5)] };
  });
}

export function createEmberDusk(seed: number): EmberDusks {
  const sites = emberSites(seed);
  const placed = new Map<number, Omit<EmberCloud, 'light'>>();
  const grassAt = (up: Vec3, height: number): number => smoothstep(EMBER_DUSK.meadowFrom, EMBER_DUSK.meadowFull, biomeAt(scale(up, PLANET.radius + height), up, seed).meadow);
  const heightAt = (up: Vec3): number => surfaceHeight(up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius, seed);

  const place = (index: number): Omit<EmberCloud, 'light'> => {
    const { up, chance } = sites[index]!;
    const aside = normalize(cross(Math.abs(up[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], up));
    const heading = add(scale(aside, Math.cos(chance[1] * 2 * Math.PI)), scale(cross(up, aside), Math.sin(chance[1] * 2 * Math.PI)));
    return {
      centre: scale(up, PLANET.radius + Math.max(heightAt(up), TERRAIN.seaLevel) + between([EMBER_DUSK.lowestMetres, EMBER_DUSK.highestMetres], chance[0])),
      along: normalize(add(heading, scale(up, 0.3 + chance[2]))),
      halfLength: between(EMBER_DUSK.halfLength, chance[3]),
      seed: chance[2],
    };
  };
  const placedAt = (index: number): ReturnType<typeof place> => {
    const kept = placed.get(index) ?? place(index);
    placed.set(index, kept);
    return kept;
  };

  const cloudsAround = (standing: Vec3, toward: Vec3): readonly EmberCloud[] => {
    const up = normalize(standing);
    const nearest = Math.cos(EMBER_DUSK.seenWithin / PLANET.radius);
    const near = sites.flatMap((site, index) => (dot(site.up, up) > nearest ? [placedAt(index)] : []));
    return near
      .map((cloud) => {
        const offset = sub(cloud.centre, standing);
        const away = length(offset);
        const facing = 0.5 + 0.5 * dot(normalize(tangentPart(offset, up)), toward);
        const inReach = 1 - smoothstep(EMBER_DUSK.seenWithin * 0.7, EMBER_DUSK.seenWithin, away);
        return { away, cloud: { ...cloud, light: inReach * (EMBER_DUSK.awayFromSunset + (1 - EMBER_DUSK.awayFromSunset) * facing) } };
      })
      .filter(({ cloud }) => cloud.light > 0.01)
      .sort((a, b) => a.away - b.away)
      .slice(0, EMBER_DUSK.shownSites)
      .map(({ cloud }) => cloud);
  };

  const strengthOver: EmberDusks['strengthOver'] = (eye, standing, sun) => {
    const up = normalize(standing);
    const { elevation, rising } = sunOver(sun, up);
    const metresUp = length(eye) - PLANET.radius - TERRAIN.seaLevel;
    const hour = emberHour(elevation, rising) * (1 - nightStrength(FIRST_NIGHT, up, sun, { metresUp, radius: PLANET.radius })) * smoothstep(0, 0.3, metresUp) * (1 - smoothstep(EMBER_DUSK.leavesFromMetres, EMBER_DUSK.goneByMetres, metresUp));
    return hour > 0 ? hour * grassAt(up, heightAt(up)) : 0;
  };
  return {
    strengthOver,
    over: (eye, standing, sun) => {
      const strength = strengthOver(eye, standing, sun);
      const toward = normalize(tangentPart(sun, normalize(standing)));
      return { strength, toward, clouds: strength > 0 ? cloudsAround(standing, toward) : [] };
    },
  };
}

const f = (value: number): string => value.toFixed(4);
const rgb = (colour: readonly number[]): string => `vec3f(${colour.map(f).join(', ')})`;

export const EMBER_DUSK_WGSL = `
fn emberFog(direction: vec3f, up: vec3f) -> vec3f {
  let rise = dot(direction, up);
  let facing = 0.5 + 0.5 * dot(direction, frame.ember.xyz);
  let low = exp(-max(rise, 0.0) * ${f(EMBER_DUSK.fogFalls)}) * (0.3 + 0.7 * facing * facing);
  return mix(${rgb(EMBER_DUSK.fogTop)}, ${rgb(EMBER_DUSK.fogLow)}, low);
}

fn atEmberDusk(color: vec3f, surface: vec3f, direction: vec3f, metres: f32, isSky: bool, isWater: bool) -> vec3f {
  let strength = frame.ember.w;
  if (strength <= 0.0) {
    return color;
  }
  let up = normalize(frame.camera.xyz);
  let fog = emberFog(direction, up);
  let level = dot(color, vec3f(0.2126, 0.7152, 0.0722));
  let ownLight = smoothstep(${f(EMBER_DUSK.ownLightFrom)}, ${f(EMBER_DUSK.ownLightFull)}, level);
  if (isSky) {
    return mix(color, fog, strength);
  }
  let sunlight = sunLightAt(frame.camera.xyz + direction * metres, frame.sun.xyz, frame.sun.w) * 0.5 + skyAmbient(up, frame.sun.xyz);
  let paint = surface / max(sunlight, vec3f(1e-3));
  let peak = max(paint.r, max(paint.g, max(paint.b, 1e-5)));
  let isPetal = smoothstep(-0.22, -0.06, (max(paint.r, paint.b) - paint.g) / peak);
  let shown = dot(paint, vec3f(0.3, 0.4, 0.3));
  let tone = shown / (shown + ${f(EMBER_DUSK.inkKnee)});
  let backlit = 0.55 + 0.9 * pow(max(0.5 + 0.5 * dot(direction, frame.ember.xyz), 0.0), 2.0);
  let lit = mix(mix(${f(EMBER_DUSK.nearLight)}, ${f(EMBER_DUSK.nearPetalLight)}, isPetal), 1.0, smoothstep(${EMBER_DUSK.darkWithin.map(f).join(', ')}, metres));
  let petal = mix(${rgb(EMBER_DUSK.warmInk)}, ${rgb(EMBER_DUSK.redInk)}, smoothstep(0.9, 1.4, paint.b / max(paint.r, 1e-5)));
  let own = mix(${rgb(EMBER_DUSK.greenInk)}, petal, isPetal) * tone * tone * backlit * lit;
  let haze = 1.0 - exp(-metres / ${f(EMBER_DUSK.fogMetres)});
  let mirrored = select(haze, max(haze, ${f(EMBER_DUSK.mirror)}), isWater);
  return mix(color, mix(own, fog, mirrored), strength * (1.0 - ownLight));
}
`;
