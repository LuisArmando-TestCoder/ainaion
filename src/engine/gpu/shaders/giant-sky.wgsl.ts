/** @central The sky of a planet that circles a giant, painted from its recipe: the giant with its bands and its storm, and the black hole at its true size from there. Directions are taken in the frame the sky is written in, so the land of stone roots paints it in its own plan and a whole planet paints it in the world, with one brush. Whoever uses it brings `grainAt`, a cloud noise that repeats, and the black hole itself. */
import { BLACK_HOLE } from '../../world/black-hole.ts';
import type { PlanetSky } from '../../world/planet-sky.ts';
import { f, vec3 } from './wgsl-values.ts';

export const holeSeenFrom = ({ hole }: PlanetSky): number => (BLACK_HOLE.distance * hole.horizonKilometres) / hole.awayKilometres;

export const giantSkyWgsl = (sky: PlanetSky): string => `
fn billows(p: vec3f) -> f32 {
  let warp = vec3f(grainAt(p * 0.31), grainAt(p.zxy * 0.31 + 0.4), grainAt(p.yzx * 0.31 + 0.7)) - 0.5;
  let q = p + warp * 0.9;
  return grainAt(q) * 0.55 + grainAt(q * 2.3 + 0.2) * 0.28 + grainAt(q * 5.1 + 0.6) * 0.17;
}

fn bandAt(across: f32) -> vec3f {
  let wide = 0.5 + 0.5 * sin(across * 6.283);
  let thin = 0.5 + 0.5 * sin(across * 17.9 + 1.3);
  let warm = mix(${vec3(sky.ochre)}, ${vec3(sky.salmon)}, thin);
  return mix(mix(warm, ${vec3(sky.cream)}, smoothstep(0.32, 0.68, wide)), ${vec3(sky.umber)}, 0.55 * smoothstep(0.75, 0.98, 1.0 - wide) * thin);
}

fn giantGlobe(way: vec3f, seconds: f32, sunWay: vec3f) -> vec4f {
  let middle = normalize(${vec3(sky.globe.toward)});
  let ahead = dot(way, middle);
  let aside = way - middle * ahead;
  let out = length(aside) / ${f(sky.globe.reach)};
  if (ahead <= 0.0 || out >= 1.0) {
    return vec4f(0.0);
  }
  let normal = aside / ${f(sky.globe.reach)} - middle * sqrt(1.0 - out * out);
  let axis = normalize(${vec3(sky.globe.axis)});
  let east = normalize(cross(axis, middle));
  let up = dot(normal, axis);
  let around = atan2(dot(normal, east), -dot(normal, cross(east, axis)));
  let turned = around + seconds * ${f(sky.globe.turns)};
  let swirl = billows(vec3f(turned * 1.6, up * 7.0, 0.3)) - 0.5;
  let fine = billows(vec3f(turned * 5.0 + swirl * 2.0, up * 24.0, 0.8)) - 0.5;
  let off = vec2f(around - ${f(sky.spot.across)}, up - ${f(sky.spot.up)}) / vec2f(${f(sky.spot.wide)}, ${f(sky.spot.tall)});
  let eye = length(off) + fine * 0.35;
  let bends = 0.05 * exp(-dot(off, off) * 0.35) * sign(off.y);
  let belt = up + swirl * 0.075 + fine * 0.03 + bends;
  let bands = bandAt(belt * 2.7 + 0.12) * (0.82 + 0.75 * fine + 0.3 * swirl);
  let poles = mix(bands, ${vec3(sky.umber)} * 1.3, smoothstep(0.62, 0.95, abs(up)));
  let ringed = mix(poles, ${vec3(sky.cream)}, 0.7 * smoothstep(1.45, 1.1, eye));
  let spotted = mix(ringed, vec3f(0.72, 0.22, 0.1) * (1.0 + fine), smoothstep(1.02, 0.8, eye));
  let sun = dot(normal, normalize(sunWay + 0.9 * normalize(${vec3(sky.globe.sun)})));
  let lit = smoothstep(-0.08, 0.75, sun) + 0.012;
  let limb = pow(max(1.0 - out * out, 0.0), 0.22);
  return vec4f(max(spotted, vec3f(0.0)) * lit * limb * ${f(sky.globe.gain)}, smoothstep(1.0, 0.992, out));
}

fn holeToward(way: vec3f, seconds: f32) -> HoleSky {
  let middle = normalize(${vec3(sky.hole.toward)});
  let ahead = dot(way, middle);
  if (ahead < 0.3) {
    return HoleSky(vec3f(0.0), 1.0, way);
  }
  let aside = normalize(cross(${vec3(sky.upright)}, middle));
  let over = cross(middle, aside);
  let off = vec2f(dot(way, aside), dot(way, over)) / ahead;
  let spread = off / ${holeSeenFrom(sky).toFixed(7)};
  let across = normalize(cross(DISK_NORMAL, TO_BLACK_HOLE));
  let rising = cross(TO_BLACK_HOLE, across);
  let seen = holeSky(normalize(TO_BLACK_HOLE + across * spread.x + rising * spread.y), seconds);
  let glint = ${vec3(sky.hole.glint.tint)} * ${f(sky.hole.glint.gain)} * exp(-dot(off, off) / ${(sky.hole.glint.wide ** 2).toFixed(9)});
  return HoleSky(seen.light + glint, seen.passes, seen.direction);
}
`;
