/** @central How the small lights of the far caves are seen: a glowworm as a still, soft dot of teal that is never smaller than a point of the picture, an ember as a warm grain that drifts up and dies, the lamp as a steady flame, the light over a tuft of white flowers as a pale breath that is stronger by night, and a butterfly as two beating blue wings in a faint light of its own. The mist takes them as it takes the stone, and whatever stands before them hides them. */
import { ANIMAL_MOTIONS } from '../../mesh/motions/animals.ts';
import { bakedMotionWgsl, FLAME_LIGHT_WGSL, FLOATING_LIGHT_WGSL, motionWgsl } from '../../techniques/index.ts';
import { SPARK_KINDS } from '../../world/roots/far-sparks.ts';
import { LIGHT_FLOWERS } from '../../world/roots/light-flowers.ts';
import { GREAT_CAVE_LOOK } from './great-cave.wgsl.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';
import { WING_CORNERS_WGSL, WING_FLIGHT_WGSL, WING_SHAPE_WGSL } from './wing-shape.wgsl.ts';

export const FAR_SPARKS_LOOK = {
  worm: { colour: [0.12, 0.95, 0.85], gain: 2.6, halo: 2.4, leastPixels: 0.9, breathes: 0.18 },
  ember: { colour: [1, 0.42, 0.1], gain: 5, rises: 2.6, seconds: 9 },
  lamp: { colour: [1, 0.55, 0.2], gain: 6, halo: 2.4 },
  bloom: { gain: 1.5, halo: 2.4, breathes: 0.22 },
  butterfly: { deep: [0.03, 0.2, 1], bright: [0.25, 0.75, 1.2], gain: 2.4, halo: 0.16, haloWide: 6, strays: 3.4, high: [0.7, 2.6], bobs: 0.35, flaps: 7, turns: 0.13, seen: [130, 170] },
} as const;

const L = FAR_SPARKS_LOOK;
export const SPARK_CORNERS = 6;
export const BUTTERFLY_CORNERS = 18;

export const FAR_SPARKS_WGSL = `
${ROOTS_COMMON_WGSL}
@group(1) @binding(1) var sceneDepth: texture_depth_2d;
${SCREEN_WGSL}
${WING_SHAPE_WGSL}
${WING_CORNERS_WGSL}
${WING_FLIGHT_WGSL}
${bakedMotionWgsl(2)}
${motionWgsl('CAVE_BUTTERFLY', ANIMAL_MOTIONS.shown.caveButterfly)}
struct SparkOut {
  @builtin(position) clip: vec4f,
  @location(0) spot: vec2f,
  @location(1) @interpolate(flat) light: vec3f,
  @location(2) @interpolate(flat) isWing: f32,
}

${FLOATING_LIGHT_WGSL}
${FLAME_LIGHT_WGSL}
fn throughMist(away: f32) -> f32 {
  return exp(-away * ${f(GREAT_CAVE_LOOK.mist.thick * 0.8)});
}

fn towardEye(world: vec3f, corner: vec2f, size: f32) -> vec3f {
  return world + facingEye(normalize(frame.camera.xyz - world), roots.up.xyz, corner) * size;
}

@vertex
fn dotVertex(@builtin(vertex_index) vertex: u32, @location(0) at: vec4f, @location(1) own: vec4f) -> SparkOut {
  let seconds = frame.camera.w;
  let kind = u32(own.x + 0.5);
  var local = at.xyz;
  var light = ${vec3([...L.worm.colour])} * ${f(L.worm.gain)} * own.z * (1.0 - ${f(L.worm.breathes)} * (0.5 + 0.5 * sin(seconds * (0.3 + own.w * 0.5) + own.y * 40.0)));
  var wide = ${f(L.worm.halo)};
  if (kind == ${SPARK_KINDS.ember}u) {
    let life = fract(seconds / ${f(L.ember.seconds)} * (0.6 + 0.8 * own.w) + own.y);
    local += vec3f(sin(seconds * 0.5 + own.y * 30.0) * 0.5 * life, life * ${f(L.ember.rises)}, cos(seconds * 0.43 + own.z * 30.0) * 0.5 * life);
    light = ${vec3([...L.ember.colour])} * ${f(L.ember.gain)} * smoothstep(0.0, 0.1, life) * (1.0 - life) * (0.7 + 0.3 * sin(seconds * 5.0 + own.y * 50.0));
  } else if (kind == ${SPARK_KINDS.lamp}u) {
    light = ${vec3([...L.lamp.colour])} * ${f(L.lamp.gain)} * 0.92 * flameWavers(${f(0.08 / 0.92)}, seconds * 3.1, seconds * 7.7);
    wide = ${f(L.lamp.halo)};
  } else if (kind == ${SPARK_KINDS.bloom}u) {
    light = ${vec3([...LIGHT_FLOWERS.colour])} * ${f(L.bloom.gain)} * (1.0 - ${f(L.bloom.breathes)} * (0.5 + 0.5 * sin(seconds * 0.9 + own.y * 40.0))) * mix(1.0, ${f(LIGHT_FLOWERS.byDay)}, roots.across.w) * smoothstep(${LIGHT_FLOWERS.afar.from.map(f).join(', ')}, distance(local, roots.eye.xyz));
    wide = ${f(L.bloom.halo)};
  }
  let world = rootsWorld(local);
  let away = distance(world, frame.camera.xyz);
  let size = at.w * wide;
  let least = away / frame.screen.y * ${f(L.worm.leastPixels)} * wide;
  let drawn = max(size, least);
  let clip = frame.viewProjection * vec4f(towardEye(world, FACING_CORNERS[vertex], drawn), 1.0);
  return SparkOut(clip, FACING_CORNERS[vertex] * wide, light * throughMist(away) * min(1.0, sqrt(size / drawn) * 1.2) * select(1.0, 0.0, cutAway(world)), 0.0);
}

fn flownTo(at: vec3f, own: vec4f, seconds: f32) -> vec3f {
  let turn = seconds * ${f(L.butterfly.turns)} * (0.7 + 0.6 * own.y) + own.z * 6.2831853;
  let stray = vec2f(cos(turn) + 0.45 * sin(turn * 2.7 + own.w * 9.0), sin(turn * 1.3 + own.y * 5.0)) * ${f(L.butterfly.strays)};
  let high = mix(${L.butterfly.high.map(f).join(', ')}, own.w) + ${f(L.butterfly.bobs)} * (sin(seconds * (1.7 + own.y) + own.z * 30.0) + 0.5 * sin(seconds * 4.3 + own.w * 30.0));
  return at + vec3f(stray.x, high + 0.3 * abs(stray.x) * own.y, stray.y);
}

@vertex
fn butterflyVertex(@builtin(vertex_index) vertex: u32, @location(0) at: vec4f, @location(1) own: vec4f) -> SparkOut {
  let seconds = frame.camera.w;
  let local = flownTo(at.xyz, own, seconds);
  let world = rootsWorld(local);
  let away = distance(world, frame.camera.xyz);
  let shown = throughMist(away) * (1.0 - smoothstep(${L.butterfly.seen.map(f).join(', ')}, away)) * select(1.0, 0.0, cutAway(world));
  let corner = FACING_CORNERS[vertex % 6u];
  let size = max(at.w, away / frame.screen.y * 0.9);
  if (vertex >= 12u) {
    let halo = size * ${f(L.butterfly.haloWide)};
    return SparkOut(frame.viewProjection * vec4f(towardEye(world, corner, halo), 1.0), corner * 2.4, ${vec3([...L.butterfly.deep])} * ${f(L.butterfly.gain * L.butterfly.halo)} * shown, 0.0);
  }
  let motion = flownTo(at.xyz, own, seconds + 0.1) - local;
  let wings = wingsToward(vec3f(motion.x, motion.y * 0.4, motion.z) + vec3f(1e-5, 0.0, 0.0), vec3f(0.0, 1.0, 0.0));
  let beat = wingBeat(seconds, ${f(L.butterfly.flaps)}, own.y, 0.0) + own.z * ${f(50 / (2 * Math.PI))};
  let placed = local + onWings(wings, movedPlace(CAVE_BUTTERFLY, vertex, beat, 0.0)) * size;
  return SparkOut(frame.viewProjection * vec4f(rootsWorld(placed), 1.0), CORNERS[vertex % 6u], mix(${vec3([...L.butterfly.deep])}, ${vec3([...L.butterfly.bright])}, own.y) * ${f(L.butterfly.gain)} * shown, 1.0);
}

@fragment
fn sparkFragment(in: SparkOut) -> @location(0) vec4f {
  let before = textureLoad(sceneDepth, vec2i(in.clip.xy), 0) < in.clip.z;
  if (!before) {
    discard;
    return vec4f(0.0);
  }
  if (in.isWing > 0.5) {
    let inside = insideWing(in.spot);
    return vec4f(in.light * step(0.0, inside) * (0.35 + 1.1 * inside), 0.0);
  }
  let far = length(in.spot);
  let rim = 1.0 - smoothstep(1.6, 2.4, far);
  return vec4f(in.light * (exp(-far * far * 1.6) + 0.05 * exp(-far * 1.1)) * rim, 0.0);
}
`;
