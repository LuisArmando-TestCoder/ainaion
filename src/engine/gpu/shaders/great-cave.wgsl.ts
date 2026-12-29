/** @central The light of the great cave. Nothing is lit but by its two holes and by the moss: each hole is a disc of sky that shines on what it can see, less the farther and the more aslant, and the mist under it stands as a pillar of light. So rock near the eye is dark before pale blue mist, and every farther arch is paler. It needs the uniforms, the grain and the mist of the roots around it. */
import { GREAT_CAVE } from '../../world/roots/great-cave.ts';
import { f, vec3 } from './wgsl-values.ts';

export const GREAT_CAVE_LOOK = {
  shows: [-157, -178],
  sky: [0.38, 0.78, 1.14],
  gain: 14,
  wraps: 0.16,
  bounce: 0.13,
  hides: 120,
  mist: { steps: 14, reach: 250, thick: 0.0068, wisps: 1.6, wispMetres: 38, beam: 5, glow: 2.6, dark: [0.0008, 0.0018, 0.0026], leans: [0.16, 0.24], clouds: { at: -200, tall: 11, thick: 0.9 }, clearNear: 30, hides: 62, mouth: { light: 1.25, share: 0.8, covers: 0.6, soft: 22 } },
} as const;

const L = GREAT_CAVE_LOOK;
const holes = GREAT_CAVE.skylights.map(({ at: [x, z], radius }) => `vec3f(${f(x)}, ${f(z)}, ${f(radius)})`);

export const GREAT_CAVE_WGSL = `
const HOLES = array<vec3f, ${holes.length}>(${holes.join(', ')});

fn greatShare(local: vec3f) -> f32 {
  let isUnder = step(${f(GREAT_CAVE.box.min[0])}, local.x) * step(local.x, ${f(GREAT_CAVE.box.max[0])}) * step(${f(GREAT_CAVE.box.min[2])}, local.z) * step(local.z, ${f(GREAT_CAVE.box.max[2])});
  return isUnder * smoothstep(${f(L.shows[0])}, ${f(L.shows[1])}, local.y);
}

fn greatDay() -> vec3f {
  return ${vec3([...L.sky])} * roots.across.w * mix(vec3f(0.42, 0.85, 1.15), vec3f(1.0), smoothstep(0.1, 0.4, roots.across.w)) + roots.sunlight.rgb * max(roots.sunWay.y, 0.0) * 0.12;
}

fn greatPillarHeart(hole: vec3f, down: f32) -> vec2f {
  return hole.xy + vec2f(${f(L.mist.leans[0])}, ${f(L.mist.leans[1])}) * down;
}

fn greatPillarWide(hole: vec3f, down: f32) -> f32 {
  return hole.z * (1.0 + down * 0.004);
}

fn greatPillar(p: vec3f, hole: vec3f, down: f32, ragged: f32) -> f32 {
  let aside = length(p.xz - greatPillarHeart(hole, down)) / greatPillarWide(hole, down);
  return (1.0 - smoothstep(0.55, 1.15, aside + ragged)) * exp(-down / 150.0);
}

fn greatBeam(p: vec3f) -> f32 {
  let down = max(${f(L.shows[0] - 6)} - p.y, 0.0);
  return ${holes.map((_, which) => `greatPillar(p, HOLES[${which}], down, 0.0)`).join(' + ')};
}

fn greatLit(local: vec3f, n: vec3f, open: f32, skySeen: f32) -> vec3f {
  var straight = 0.0;
  var thrown = 0.0;
  for (var which = 0; which < ${holes.length}; which++) {
    let hole = HOLES[which];
    let toHole = vec3f(hole.x, ${f(L.shows[0] - 6)}, hole.y) - local;
    let square = dot(toHole, toHole);
    let way = toHole / sqrt(max(square, 1.0));
    let sees = hole.z * hole.z / (square + hole.z * hole.z) * exp(-length(toHole.xz) / ${f(L.hides)});
    straight += sees * max(way.y, 0.05) * max(dot(n, way) * (1.0 - ${f(L.wraps)}) + ${f(L.wraps)}, 0.0);
    thrown += sees;
  }
  return greatDay() * ${f(L.gain)} * (straight * skySeen * mix(0.45, 1.0, open) + thrown * ${f(L.bounce)} * open * open * (0.7 + 0.3 * n.y));
}
`;

export const GREAT_MIST_WGSL = `
fn greatMist(eye: vec3f, way: vec3f, near: f32, far: f32, jitter: f32) -> vec4f {
  let reach = min(far - near, ${f(L.mist.reach)});
  if (reach <= 0.0) {
    return vec4f(0.0);
  }
  let stride = reach / ${f(L.mist.steps)};
  let day = greatDay();
  let drift = vec3f(frame.camera.w * 0.35, frame.camera.w * 0.1, frame.camera.w * 0.22);
  var passes = 1.0;
  var light = vec3f(0.0);
  for (var step = 0; step < ${L.mist.steps}; step++) {
    let there = near + (f32(step) + jitter) * stride;
    let p = eye + way * there;
    let inFar = farShare(p);
    let wisp = grainAt((p + drift) / ${f(L.mist.wispMetres * 2.6)} * vec3f(1.0, 1.9, 1.0));
    let cloud = exp(-(p.y - ${f(L.mist.clouds.at)}) * (p.y - ${f(L.mist.clouds.at)}) / ${f(L.mist.clouds.tall ** 2)}) * smoothstep(0.42, 0.72, grainAt((p + drift * 1.7) * vec3f(0.008, 0.021, 0.008))) * ${f(L.mist.clouds.thick)};
    let thick = ${f(L.mist.thick)} * mix(1.0, farThick(p), inFar) * (max(1.0 + (wisp - 0.5) * ${f(2 * L.mist.wisps)}, 0.15) + cloud) * smoothstep(0.0, ${f(L.mist.clearNear)}, there);
    var shines = 0.0;
    for (var which = 0; which < ${holes.length}; which++) {
      let hole = HOLES[which];
      let down = max(${f(L.shows[0] - 6)} - p.y, 0.0);
      let toHole = vec3f(hole.x, ${f(L.shows[0] - 6)}, hole.y) - p;
      let square = dot(toHole, toHole);
      shines += ${f(L.mist.beam)} * greatPillar(p, hole, down, (wisp - 0.5) * 0.5) + ${f(L.mist.glow)} * hole.z * hole.z * 2.0 / (square + hole.z * hole.z * 2.0) * exp(-length(toHole.xz) / ${f(L.mist.hides)});
    }
    let taken = 1.0 - exp(-thick * stride);
    light += passes * taken * (mix(day * shines * 0.42, farShine(p, wisp), inFar) + ${vec3([...L.mist.dark])});
    passes *= 1.0 - taken;
  }
  return vec4f(light / max(1.0 - passes, 1e-4), 1.0 - passes);
}
`;
