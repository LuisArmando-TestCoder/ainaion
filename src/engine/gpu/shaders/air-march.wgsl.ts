/** @central The walk of a view ray through the air, which gives the sky its colour. The sky over the land and the sky over the planetoid both take it from here. The air scatters plain daylight whatever colour the sun of a planet lends its land, so the sky stays blue under a warm sun. */
import { DAYLIGHT } from '../../world/atmosphere.ts';
import { SKY } from './sea-surface.wgsl.ts';
import { vec3 } from './wgsl-values.ts';

export const AIR_MARCH_WGSL = `
const SKY_GAIN = 3.2;

struct Air {
  light: vec3f,
  transmittance: vec3f,
}

fn scatteredToward(p: vec3f, medium: Medium, direction: vec3f, toLight: vec3f) -> vec3f {
  let cosine = dot(direction, toLight);
  let single = (medium.rayleigh * rayleighPhase(cosine) + vec3f(medium.mie * cornetteShanksPhase(cosine, MIE_G))) * lightAt(p, toLight);
  let multiple = (medium.rayleigh + vec3f(medium.mie)) * multiScattering(p, toLight);
  return single + multiple;
}

fn marchAtmosphere(origin: vec3f, direction: vec3f, limit: f32, sun: vec3f, jitter: f32) -> Air {
  let shell = raySphere(origin, direction, ATMOSPHERE_RADIUS);
  let start = max(shell.x, 0.0);
  let end = min(shell.y, limit);
  var air = Air(vec3f(0.0), vec3f(1.0));
  if (end <= start) {
    return air;
  }
  let sunLight = ${vec3(DAYLIGHT)} * frame.sun.w;
  let moon = normalize(frame.moon.xyz);
  let moonLight = sunLight * moonIllumination(sun);
  let steps = select(${SKY.atmosphereSteps}, ${SKY.nearAtmosphereSteps}, end - start < ${SKY.nearAtmosphereReach.toFixed(1)});
  let stepLength = (end - start) / f32(steps);
  var light = vec3f(0.0);
  for (var i = 0; i < min(steps, ${Math.max(SKY.atmosphereSteps, SKY.nearAtmosphereSteps)}); i++) {
    let p = origin + direction * (start + (f32(i) + jitter) * stepLength);
    let medium = mediumAt(p);
    let source = scatteredToward(p, medium, direction, sun) * sunLight + scatteredToward(p, medium, direction, moon) * moonLight;
    let stepTransmittance = exp(-medium.extinction * stepLength);
    light += air.transmittance * (source - source * stepTransmittance) / max(medium.extinction, vec3f(1e-7));
    air.transmittance *= stepTransmittance;
  }
  air.light = light * SKY_GAIN;
  return air;
}
`;
