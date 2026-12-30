/** @central What the deep space between the planets adds to the heavens of the first planet, while a ship is adrift there: the black hole from the ship's true place, turned and shrunk as it falls behind, and Jupiter and Voluna as balls that grow. On the planet itself `frame.adrift` is nought and the heavens are as they always were. The balls are plain, because they are seen for a moment only; from Voluna on, giant-sky.wgsl.ts paints them. */
import { BLACK_HOLE } from '../../world/black-hole.ts';
import { VOLUNA_SKY } from '../../world/planets/voluna.ts';
import { SATURN } from '../../world/saturn.ts';
import { giantBandsWgsl } from './giant-sky.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const DEEP_LOOK = { bands: 4.2, forest: [0.05, 0.1, 0.035], salt: [0.34, 0.36, 0.36], cloud: [0.62, 0.64, 0.66], rim: [0.2, 0.42, 0.75], night: 0.012 } as const;

const HOLE_METRES = BLACK_HOLE.distance * VOLUNA_SKY.hole.horizonKilometres * SATURN.metresPerKilometre;

export const DEEP_SPACE_WGSL = `
${giantBandsWgsl(VOLUNA_SKY)}
fn holeFrom(place: vec3f, direction: vec3f, seconds: f32) -> HoleSky {
  if (frame.adrift.w == 0.0) {
    return holeSky(direction, seconds);
  }
  let apart = TO_BLACK_HOLE - place / ${f(HOLE_METRES)};
  let far = max(length(apart), 1e-3);
  let middle = apart / far;
  let ahead = dot(direction, middle);
  if (ahead < 0.05) {
    return HoleSky(vec3f(0.0), 1.0, direction);
  }
  let aside = (direction / ahead - middle) * far;
  let turned = aside - (TO_BLACK_HOLE + middle) * dot(aside, TO_BLACK_HOLE) / max(1.0 + dot(middle, TO_BLACK_HOLE), 1e-3);
  let seen = holeSky(normalize(TO_BLACK_HOLE + turned), seconds);
  return HoleSky(seen.light, seen.passes, direction);
}

fn ballFacing(ball: vec4f, direction: vec3f) -> vec4f {
  let middle = ball.xyz / max(ball.w, 1.0);
  let along = dot(middle, direction);
  let nearest = direction * along - middle;
  let inside = 1.0 - dot(nearest, nearest);
  if (ball.w <= 0.0 || along <= 0.0 || inside <= 0.0) {
    return vec4f(0.0);
  }
  return vec4f(nearest - direction * sqrt(inside), inside);
}

fn ballsAhead(direction: vec3f, sun: vec3f, sunLight: vec3f, pixel: f32) -> vec4f {
  if (frame.adrift.w == 0.0) {
    return vec4f(0.0);
  }
  let voluna = ballFacing(frame.volunaBall, direction);
  if (voluna.w > 0.0) {
    let country = smoothstep(-0.05, 0.12, gradientNoise3(voluna.xyz * 2.3, 241u));
    let clouds = smoothstep(0.08, 0.4, fbm3(voluna.xyz * 5.0, 242u, 4u));
    let land = mix(mix(${vec3(DEEP_LOOK.salt)}, ${vec3(DEEP_LOOK.forest)}, country), ${vec3(DEEP_LOOK.cloud)}, clouds);
    let lit = smoothstep(-0.08, 0.6, dot(voluna.xyz, sun)) + ${f(DEEP_LOOK.night)};
    let rim = ${vec3(DEEP_LOOK.rim)} * pow(max(1.0 - voluna.w, 0.0), 3.0);
    return vec4f((land + rim) * sunLight * lit * 0.5, 1.0);
  }
  let jupiter = ballFacing(frame.jupiterBall, direction);
  if (jupiter.w > 0.0) {
    let latitude = dot(jupiter.xyz, RING_NORMAL);
    let swirl = 0.03 * gradientNoise3(jupiter.xyz * vec3f(6.0, 18.0, 6.0), 243u);
    let lit = smoothstep(-0.08, 0.75, dot(jupiter.xyz, sun)) + ${f(DEEP_LOOK.night)};
    let edge = pow(max(jupiter.w, 0.0), 0.22) * smoothstep(0.0, max(pixel * 8.0, 0.002), jupiter.w);
    return vec4f(max(bandAt((latitude + swirl) * ${f(DEEP_LOOK.bands)}), vec3f(0.0)) * sunLight * lit * edge * 0.25, 1.0);
  }
  return vec4f(0.0);
}
`;
