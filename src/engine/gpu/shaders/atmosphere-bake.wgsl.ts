import { FRAME } from '../frame-layout.ts';
import { WORLD_WGSL } from '../../world/world.wgsl.ts';
import { ATMOSPHERE_MEDIA_WGSL } from './atmosphere.wgsl.ts';
import { SKY_WGSL } from './common.wgsl.ts';

const TRANSMITTANCE_STEPS = 40;
const MULTI_SCATTERING_STEPS = 20;
const SQRT_DIRECTIONS = 8;

const PRELUDE = `
${FRAME.wgsl}
${WORLD_WGSL}
${SKY_WGSL}
${ATMOSPHERE_MEDIA_WGSL}
`;

export function transmittanceBakeWgsl(): string {
  return `${PRELUDE}
@group(0) @binding(0) var transmittanceOut: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8)
fn bake(@builtin(global_invocation_id) id: vec3u) {
  if (f32(id.x) >= TRANSMITTANCE_SIZE.x || f32(id.y) >= TRANSMITTANCE_SIZE.y) {
    return;
  }
  let rMu = transmittanceRMu((vec2f(id.xy) + 0.5) / TRANSMITTANCE_SIZE);
  let origin = vec3f(0.0, rMu.x, 0.0);
  let direction = vec3f(sqrt(max(1.0 - rMu.y * rMu.y, 0.0)), rMu.y, 0.0);
  let span = max(raySphere(origin, direction, ATMOSPHERE_RADIUS).y, 0.0);
  let stepLength = span / ${TRANSMITTANCE_STEPS}.0;
  var depth = vec3f(0.0);
  for (var i = 0; i < ${TRANSMITTANCE_STEPS}; i++) {
    depth += mediumAt(origin + direction * (f32(i) + 0.5) * stepLength).extinction * stepLength;
  }
  textureStore(transmittanceOut, id.xy, vec4f(exp(-depth), 1.0));
}
`;
}

export function multiScatteringBakeWgsl(): string {
  return `${PRELUDE}
@group(0) @binding(0) var transmittanceLut: texture_2d<f32>;
@group(0) @binding(1) var lutSampler: sampler;
@group(0) @binding(2) var multiScatteringOut: texture_storage_2d<rgba16float, write>;

fn transmittanceToSpace(p: vec3f, direction: vec3f) -> vec3f {
  let r = max(length(p), PLANET_RADIUS);
  return textureSampleLevel(transmittanceLut, lutSampler, transmittanceUv(r, dot(p, direction) / r), 0.0).rgb;
}

fn sphereDirection(index: u32) -> vec3f {
  let i = f32(index % ${SQRT_DIRECTIONS}u);
  let j = f32(index / ${SQRT_DIRECTIONS}u);
  let cosTheta = 1.0 - 2.0 * (j + 0.5) / ${SQRT_DIRECTIONS}.0;
  let sinTheta = sqrt(max(1.0 - cosTheta * cosTheta, 0.0));
  let phi = 2.0 * PI * (i + 0.5) / ${SQRT_DIRECTIONS}.0;
  return vec3f(sinTheta * cos(phi), cosTheta, sinTheta * sin(phi));
}

@compute @workgroup_size(8, 8)
fn bake(@builtin(global_invocation_id) id: vec3u) {
  if (f32(id.x) >= MULTI_SCATTERING_SIZE || f32(id.y) >= MULTI_SCATTERING_SIZE) {
    return;
  }
  let uv = (vec2f(id.xy) + 0.5) / MULTI_SCATTERING_SIZE;
  let cosSun = uv.x * 2.0 - 1.0;
  let r = mix(PLANET_RADIUS + 0.05, ATMOSPHERE_RADIUS - 0.05, uv.y);
  let origin = vec3f(0.0, r, 0.0);
  let sun = vec3f(sqrt(max(1.0 - cosSun * cosSun, 0.0)), cosSun, 0.0);
  let isotropic = 1.0 / (4.0 * PI);
  var secondOrder = vec3f(0.0);
  var transfer = vec3f(0.0);
  let directionCount = ${SQRT_DIRECTIONS * SQRT_DIRECTIONS}u;
  for (var k = 0u; k < directionCount; k++) {
    let direction = sphereDirection(k);
    let ground = raySphere(origin, direction, PLANET_RADIUS);
    let hitsGround = ground.x > 0.0 && ground.x < 1e8;
    let far = select(raySphere(origin, direction, ATMOSPHERE_RADIUS).y, ground.x, hitsGround);
    let stepLength = max(far, 0.0) / ${MULTI_SCATTERING_STEPS}.0;
    var throughput = vec3f(1.0);
    var luminance = vec3f(0.0);
    var scatteredFraction = vec3f(0.0);
    for (var i = 0; i < ${MULTI_SCATTERING_STEPS}; i++) {
      let p = origin + direction * (f32(i) + 0.5) * stepLength;
      let medium = mediumAt(p);
      let scattering = medium.rayleigh + vec3f(medium.mie);
      let stepTransmittance = exp(-medium.extinction * stepLength);
      let integral = (vec3f(1.0) - stepTransmittance) / max(medium.extinction, vec3f(1e-7));
      let sunlight = transmittanceToSpace(p, sun) * planetShade(p, sun);
      luminance += throughput * scattering * isotropic * sunlight * integral;
      scatteredFraction += throughput * scattering * integral;
      throughput *= stepTransmittance;
    }
    if (hitsGround) {
      let p = origin + direction * ground.x;
      let normal = normalize(p);
      let sunlight = transmittanceToSpace(p, sun) * max(dot(normal, sun), 0.0);
      luminance += throughput * sunlight * GROUND_ALBEDO / PI;
    }
    secondOrder += luminance / f32(directionCount);
    transfer += scatteredFraction * isotropic * 4.0 * PI / f32(directionCount);
  }
  let psi = secondOrder / (vec3f(1.0) - min(transfer, vec3f(0.99)));
  textureStore(multiScatteringOut, id.xy, vec4f(psi, 1.0));
}
`;
}
