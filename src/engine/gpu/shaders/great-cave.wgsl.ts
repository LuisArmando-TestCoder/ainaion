/** @central The light of the great cave. Nothing is lit but by its two holes and by the moss. How a hole shines on stone and in mist is said once for all caves in skylight.wgsl.ts; here lies how much day there is, where the great cave begins, and the mist of the deep, so every farther arch is paler. It needs the uniforms, the grain and the mist of the roots around it. */
import { marchStepsWgsl } from '../../math/march-steps.ts';
import { GREAT_CAVE } from '../../world/roots/great-cave.ts';
import { GREAT_SKYLIGHTS } from '../../world/roots/skylights.ts';
import { SKYLIGHT_AIR_WGSL, SKYLIGHT_WGSL } from './skylight.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const GREAT_CAVE_LOOK = {
  shows: [-157, -178],
  sky: [0.38, 0.78, 1.14],
  mist: { march: { whole: 250, least: 2, most: 14 }, thick: 0.0068, wisps: 1.6, wispMetres: 38, dark: [0.0008, 0.0018, 0.0026], clouds: { at: -200, tall: 11, thick: 0.9 }, clearNear: 30, mouth: { light: 1.5, share: 0.8, covers: 0.6, soft: 22 } },
} as const;

const L = GREAT_CAVE_LOOK;
const summed = (what: (hole: string) => string): string => GREAT_SKYLIGHTS.map((_, which) => what(`SKYLIGHTS[${which}]`)).join(' + ');

export const GREAT_CAVE_WGSL = `
fn greatShare(local: vec3f) -> f32 {
  let isUnder = step(${f(GREAT_CAVE.box.min[0])}, local.x) * step(local.x, ${f(GREAT_CAVE.box.max[0])}) * step(${f(GREAT_CAVE.box.min[2])}, local.z) * step(local.z, ${f(GREAT_CAVE.box.max[2])});
  return isUnder * smoothstep(${f(L.shows[0])}, ${f(L.shows[1])}, local.y);
}

fn greatDay() -> vec3f {
  return ${vec3([...L.sky])} * roots.across.w * mix(vec3f(0.42, 0.85, 1.15), vec3f(1.0), smoothstep(0.1, 0.4, roots.across.w)) + roots.sunlight.rgb * max(roots.sunWay.y, 0.0) * 0.12;
}

${SKYLIGHT_WGSL}
fn greatLit(local: vec3f, n: vec3f, open: f32, skySeen: f32) -> vec3f {
  return ${summed((hole) => `skylit(${hole}, local, n, open, skySeen)`)};
}
`;

export const GREAT_MIST_WGSL = `
${SKYLIGHT_AIR_WGSL}
fn greatMist(eye: vec3f, way: vec3f, near: f32, far: f32, jitter: f32) -> vec4f {
  let reach = min(far - near, ${f(L.mist.march.whole)});
  if (reach <= 0.0) {
    return vec4f(0.0);
  }
  let steps = ${marchStepsWgsl('reach', L.mist.march)};
  let stride = reach / f32(steps);
  let day = greatDay();
  let drift = vec3f(frame.camera.w * 0.35, frame.camera.w * 0.1, frame.camera.w * 0.22);
  var passes = 1.0;
  var light = vec3f(0.0);
  for (var step = 0; step < steps; step++) {
    let there = near + (f32(step) + jitter) * stride;
    let p = eye + way * there;
    let inFar = farShare(p);
    let wisp = grainAt((p + drift) / ${f(L.mist.wispMetres * 2.6)} * vec3f(1.0, 1.9, 1.0));
    let cloud = exp(-(p.y - ${f(L.mist.clouds.at)}) * (p.y - ${f(L.mist.clouds.at)}) / ${f(L.mist.clouds.tall ** 2)}) * smoothstep(0.42, 0.72, grainAt((p + drift * 1.7) * vec3f(0.008, 0.021, 0.008))) * ${f(L.mist.clouds.thick)};
    let thick = ${f(L.mist.thick)} * mix(1.0, farThick(p), inFar) * (max(1.0 + (wisp - 0.5) * ${f(2 * L.mist.wisps)}, 0.15) + cloud) * smoothstep(0.0, ${f(L.mist.clearNear)}, there);
    let shines = ${summed((hole) => `skylightHaze(${hole}, p)`)};
    let taken = 1.0 - exp(-thick * stride);
    light += passes * taken * (mix(day * shines * 0.42, farShine(p, wisp), inFar) + ${vec3([...L.mist.dark])});
    passes *= 1.0 - taken;
  }
  let holes = skylightAir(eye, way, near, far, jitter, ${f(L.mist.thick)});
  light = holes.rgb + light * (1.0 - holes.a);
  passes *= 1.0 - holes.a;
  return vec4f(light / max(1.0 - passes, 1e-4), 1.0 - passes);
}
`;
