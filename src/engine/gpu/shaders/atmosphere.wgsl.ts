import { ATMOSPHERE, LONG_AIR, MOONLIGHT, type Rgb } from '../../world/atmosphere.ts';
import { SUN_LEFT_ALOFT } from '../../world/night-light.ts';

export const TRANSMITTANCE_SIZE = [256, 64] as const;
export const MULTI_SCATTERING_SIZE = 32;

const f32 = (value: number): string => value.toExponential(6);
const vec3 = (rgb: Rgb): string => `vec3f(${rgb.map(f32).join(', ')})`;

export const ATMOSPHERE_MEDIA_WGSL = `
const RAYLEIGH_SCATTERING = ${vec3(ATMOSPHERE.rayleighScattering)};
const RAYLEIGH_HEIGHT = ${f32(ATMOSPHERE.rayleighHeight)};
const MIE_SCATTERING = ${f32(ATMOSPHERE.mieScattering)};
const MIE_EXTINCTION = ${f32(ATMOSPHERE.mieScattering + ATMOSPHERE.mieAbsorption)};
const MIE_HEIGHT = ${f32(ATMOSPHERE.mieHeight)};
const MIE_G = ${f32(ATMOSPHERE.mieG)};
const OZONE_ABSORPTION = ${vec3(ATMOSPHERE.ozoneAbsorption)};
const OZONE_CENTER = ${f32(ATMOSPHERE.ozoneCenter)};
const OZONE_HALF_WIDTH = ${f32(ATMOSPHERE.ozoneWidth / 2)};
const GROUND_ALBEDO = ${f32(ATMOSPHERE.groundAlbedo)};
const MOONLIGHT_FRACTION = ${f32(MOONLIGHT.fullMoonFraction)};
const MOONLIGHT_TINT = ${vec3(MOONLIGHT.tint)};
const LONG_AIR_RADIUS = ${f32(LONG_AIR.planetRadius)};
const TRANSMITTANCE_SIZE = vec2f(${TRANSMITTANCE_SIZE[0]}.0, ${TRANSMITTANCE_SIZE[1]}.0);
const MULTI_SCATTERING_SIZE = ${MULTI_SCATTERING_SIZE}.0;

struct Medium {
  rayleigh: vec3f,
  mie: f32,
  extinction: vec3f,
}

fn mediumAt(p: vec3f) -> Medium {
  return mediumOver(max(length(p) - PLANET_RADIUS, 0.0));
}

fn mediumOver(h: f32) -> Medium {
  let rayleigh = RAYLEIGH_SCATTERING * exp(-h / RAYLEIGH_HEIGHT);
  let mieDensity = exp(-h / MIE_HEIGHT);
  let ozone = OZONE_ABSORPTION * max(0.0, 1.0 - abs(h - OZONE_CENTER) / OZONE_HALF_WIDTH);
  return Medium(rayleigh, MIE_SCATTERING * mieDensity, rayleigh + MIE_EXTINCTION * mieDensity + ozone);
}

fn rayleighPhase(cosine: f32) -> f32 {
  return 3.0 / (16.0 * PI) * (1.0 + cosine * cosine);
}

fn cornetteShanksPhase(cosine: f32, g: f32) -> f32 {
  let g2 = g * g;
  let k = 3.0 / (8.0 * PI) * (1.0 - g2) / (2.0 + g2);
  return k * (1.0 + cosine * cosine) / pow(max(1.0 + g2 - 2.0 * g * cosine, 0.0), 1.5);
}

fn transmittanceUv(r: f32, mu: f32) -> vec2f {
  return transmittanceUvOn(PLANET_RADIUS, r, mu);
}

fn transmittanceUvOn(ground: f32, r: f32, mu: f32) -> vec2f {
  let top = ground + ATMOSPHERE_RADIUS - PLANET_RADIUS;
  let horizon = sqrt(top * top - ground * ground);
  let rho = sqrt(max(r * r - ground * ground, 0.0));
  let discriminant = r * r * (mu * mu - 1.0) + top * top;
  let d = max(0.0, -r * mu + sqrt(max(discriminant, 0.0)));
  let dMin = top - r;
  let dMax = rho + horizon;
  return vec2f((d - dMin) / (dMax - dMin), rho / horizon);
}

fn transmittanceRMu(uv: vec2f) -> vec2f {
  let horizon = sqrt(ATMOSPHERE_RADIUS * ATMOSPHERE_RADIUS - PLANET_RADIUS * PLANET_RADIUS);
  let rho = horizon * uv.y;
  let r = sqrt(rho * rho + PLANET_RADIUS * PLANET_RADIUS);
  let dMin = ATMOSPHERE_RADIUS - r;
  let dMax = rho + horizon;
  let d = dMin + uv.x * (dMax - dMin);
  var mu = 1.0;
  if (d > 0.0) {
    mu = clamp((horizon * horizon - rho * rho - d * d) / (2.0 * r * d), -1.0, 1.0);
  }
  return vec2f(r, mu);
}

fn horizonOver(radius: f32, height: f32) -> f32 {
  let share = radius / (radius + height);
  return -sqrt(max(1.0 - share * share, 0.0));
}

struct AirRay {
  start: f32,
  along: f32,
  length: f32,
}

fn longAir(r: f32, mu: f32) -> AirRay {
  let height = max(r - PLANET_RADIUS, 0.0);
  let near = horizonOver(PLANET_RADIUS, height);
  let far = horizonOver(LONG_AIR_RADIUS, height);
  let along = far + (max(mu, near) - near) / (1.0 - near) * (1.0 - far);
  let start = LONG_AIR_RADIUS + height;
  let top = LONG_AIR_RADIUS + ATMOSPHERE_RADIUS - PLANET_RADIUS;
  return AirRay(start, along, -start * along + sqrt(max(start * start * (along * along - 1.0) + top * top, 0.0)));
}

fn heightAlong(ray: AirRay, metres: f32) -> f32 {
  return max(sqrt(ray.start * ray.start + 2.0 * ray.start * ray.along * metres + metres * metres) - LONG_AIR_RADIUS, 0.0);
}

fn multiScatteringUv(r: f32, cosSun: f32) -> vec2f {
  let altitude = clamp((r - PLANET_RADIUS) / (ATMOSPHERE_RADIUS - PLANET_RADIUS), 0.0, 1.0);
  return vec2f(0.5 + 0.5 * cosSun, altitude);
}

fn planetShade(p: vec3f, toLight: vec3f) -> f32 {
  let along = max(-dot(p, toLight), 0.0);
  let closest = length(p + toLight * along);
  return smoothstep(SUN_GONE_RADIUS, SUN_WHOLE_RADIUS, closest);
}
`;

const TO_SPACE_WGSL = `
fn transmittanceToSpace(p: vec3f, direction: vec3f) -> vec3f {
  let r = max(length(p), PLANET_RADIUS);
  let mu = dot(p, direction) / r;
  return textureSampleLevel(transmittanceLut, lutSampler, transmittanceUv(r, mu), 0.0).rgb;
}

fn lightAt(p: vec3f, toLight: vec3f) -> vec3f {
  return transmittanceToSpace(p, toLight) * planetShade(p, toLight);
}

`;

const SUN_LIGHT_WGSL = `fn lowSunAt(p: vec3f, sun: vec3f) -> vec3f {
  let r = max(length(p), PLANET_RADIUS);
  let elevation = dot(p, sun) / r;
  let near = transmittanceUvOn(PLANET_RADIUS * BALL_AIR_SHARE, r * BALL_AIR_SHARE, elevation);
  let uv = mix(saturate(transmittanceUv(r, elevation)), saturate(near), thickAir(elevation));
  return textureSampleLevel(transmittanceLut, lutSampler, uv, 0.0).rgb * planetShade(p, sun) * lastLight(elevation, r - PLANET_RADIUS);
}

fn sunLightAt(p: vec3f, sun: vec3f, intensity: f32) -> vec3f {
  return SUN_COLOR * intensity * lowSunAt(p, sun) * airshipLeaves(p, sun) * ${SUN_LEFT_ALOFT};
}

`;

export const SUN_LOOKUP_WGSL = `${TO_SPACE_WGSL}${SUN_LIGHT_WGSL}`;

export const ATMOSPHERE_LOOKUP_WGSL = `${TO_SPACE_WGSL}fn multiScattering(p: vec3f, toLight: vec3f) -> vec3f {
  let r = length(p);
  let uv = multiScatteringUv(r, dot(p, toLight) / r);
  return textureSampleLevel(multiScatteringLut, lutSampler, uv, 0.0).rgb;
}

${SUN_LIGHT_WGSL}fn moonIllumination(sun: vec3f) -> vec3f {
  let moonDirection = normalize(frame.moon.xyz);
  let lit = 0.5 - 0.5 * dot(moonDirection, sun);
  return MOONLIGHT_TINT * MOONLIGHT_FRACTION * lit;
}
`;
