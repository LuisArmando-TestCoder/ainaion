/** @central The look of the great cave. Nothing is lit but by its two holes: each is a disc of sky that shines on what it can see, less the farther and the more aslant, and the mist under it stands as a pillar of light. So rock near the eye is black before pale blue mist, and every farther arch is paler. The rock lies in beds, wet and pale where the day reaches and dark elsewhere, algae green it on the side that faces a hole, and a warm light walks along with the being. It needs the uniforms, the grain and the mist of the roots around it. */
import { GREAT_CAVE } from '../../world/roots/great-cave.ts';
import { f, vec3 } from './wgsl-values.ts';

export const GREAT_CAVE_LOOK = {
  shows: [-157, -178],
  sky: [0.38, 0.78, 1.14],
  gain: 14,
  wraps: 0.16,
  bounce: 0.2,
  hides: 120,
  rock: { dark: [0.05, 0.052, 0.055], pale: [0.33, 0.31, 0.27], rust: [0.27, 0.17, 0.09] },
  algae: [0.05, 0.17, 0.045],
  fern: [0.035, 0.12, 0.028],
  bark: [0.085, 0.062, 0.042],
  barkWithin: [8, 17],
  beds: 0.62,
  wet: 0.34,
  lamp: { colour: [1, 0.6, 0.28], gain: 4, softens: 8, until: 30 },
  mist: { steps: 14, reach: 250, thick: 0.0068, wisps: 1.6, wispMetres: 38, beam: 5, glow: 2.6, dark: [0.004, 0.009, 0.013], leans: [0.16, 0.24], clouds: { at: -200, tall: 11, thick: 0.9 }, clearNear: 30, hides: 62, mouth: { light: 1.25, share: 0.8, covers: 0.6 } },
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

fn greatLit(local: vec3f, n: vec3f, open: f32) -> vec3f {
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
  return greatDay() * ${f(L.gain)} * (straight * mix(0.45, 1.0, open) + thrown * ${f(L.bounce)} * open * open * (0.7 + 0.3 * n.y));
}

fn greatLamp(local: vec3f, n: vec3f) -> vec3f {
  let toLamp = roots.being.xyz + vec3f(0.0, 1.8, 0.0) - local;
  let square = dot(toLamp, toLamp);
  let metres = sqrt(max(square, 0.01));
  return ${vec3([...L.lamp.colour])} * ${f(L.lamp.gain)} * max(dot(n, toLamp / metres) * 0.8 + 0.2, 0.0) / (1.0 + square / ${f(L.lamp.softens)}) * (1.0 - smoothstep(${f(L.lamp.until * 0.4)}, ${f(L.lamp.until)}, metres));
}

fn greatStone(local: vec3f, smoothed: vec3f, bent: vec3f, relief: f32, open: f32, toEye: vec3f, close: f32) -> vec3f {
  let wave = grainAt(local * 0.017) * 5.0;
  let bed = 0.5 + 0.5 * sin((local.y + wave) * ${f(L.beds * 2 * Math.PI / 2)});
  let fine = grainAt(vec3f(local.x * 0.05, (local.y + wave) * 0.31, local.z * 0.05));
  let grit = mix(0.5, grainAt(local * 0.83) * 0.6 + grainAt(local.zxy * 2.3 + 0.2) * 0.4, close);
  let runs = grainAt(vec3f(local.x * 0.21, local.y * 0.018, local.z * 0.21) + 0.6);
  let limestone = mix(mix(${vec3([...L.rock.dark])}, ${vec3([...L.rock.pale])}, clamp(0.18 + 0.5 * bed * fine + 0.75 * runs * runs, 0.0, 1.0)), ${vec3([...L.rock.rust])}, smoothstep(0.52, 0.78, grainAt(local * 0.026 + 0.3)) * 0.5) * (0.6 + 0.8 * grit);
  var toHole = 1e4;
  for (var which = 0; which < ${holes.length}; which++) {
    toHole = min(toHole, length(local.xz - HOLES[which].xy) - HOLES[which].z);
  }
  let isBark = (1.0 - smoothstep(${f(L.barkWithin[0])}, ${f(L.barkWithin[1])}, toHole)) * smoothstep(-251.0, -243.0, local.y);
  let fibrous = ${vec3([...L.bark])} * (0.45 + 0.7 * relief) * (0.65 + 0.7 * grit);
  let bare = mix(limestone, fibrous, isBark);
  let day = greatLit(local, bent, open);
  let reached = dot(day, vec3f(0.3, 0.5, 0.2));
  let grows = smoothstep(0.018, 0.16, reached) * smoothstep(0.3, 0.62, grainAt(local * 0.045 + 0.1) + 0.42 * smoothed.y + (relief - 1.1) * 0.22);
  let greens = mix(${vec3([...L.algae])}, ${vec3([...L.fern])}, grainAt(local * 0.35)) * (0.5 + 1.1 * grit);
  let paint = mix(bare, greens, grows * (0.45 + 0.55 * smoothstep(-0.1, 0.6, smoothed.y)));
  let light = day + greatLamp(local, bent);
  let mirrored = reflect(-toEye, bent);
  let glossy = pow(max(mirrored.y, 0.0), 6.0) * reached * ${f(L.wet)} * (1.0 - grows) * (0.4 + 0.6 * runs) * close;
  return paint * light + ${vec3([...L.sky])} * glossy * 0.35;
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
    let wisp = grainAt((p + drift) / ${f(L.mist.wispMetres * 2.6)} * vec3f(1.0, 1.9, 1.0));
    let cloud = exp(-(p.y - ${f(L.mist.clouds.at)}) * (p.y - ${f(L.mist.clouds.at)}) / ${f(L.mist.clouds.tall ** 2)}) * smoothstep(0.42, 0.72, grainAt((p + drift * 1.7) * vec3f(0.008, 0.021, 0.008))) * ${f(L.mist.clouds.thick)};
    let thick = ${f(L.mist.thick)} * (max(1.0 + (wisp - 0.5) * ${f(2 * L.mist.wisps)}, 0.15) + cloud) * smoothstep(0.0, ${f(L.mist.clearNear)}, there);
    var shines = 0.0;
    for (var which = 0; which < ${holes.length}; which++) {
      let hole = HOLES[which];
      let down = max(${f(L.shows[0] - 6)} - p.y, 0.0);
      let aside = length(p.xz - hole.xy - vec2f(${f(L.mist.leans[0])}, ${f(L.mist.leans[1])}) * down) / (hole.z * (1.0 + down * 0.004));
      let toHole = vec3f(hole.x, ${f(L.shows[0] - 6)}, hole.y) - p;
      let square = dot(toHole, toHole);
      shines += ${f(L.mist.beam)} * (1.0 - smoothstep(0.55, 1.15, aside + (wisp - 0.5) * 0.5)) * exp(-down / 150.0) + ${f(L.mist.glow)} * hole.z * hole.z * 2.0 / (square + hole.z * hole.z * 2.0) * exp(-length(toHole.xz) / ${f(L.mist.hides)});
    }
    let taken = 1.0 - exp(-thick * stride);
    light += passes * taken * (day * shines * 0.42 + ${vec3([...L.mist.dark])});
    passes *= 1.0 - taken;
  }
  return vec4f(light / max(1.0 - passes, 1e-4), 1.0 - passes);
}
`;
