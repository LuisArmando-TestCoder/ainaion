/** @central The look of the land of stone roots. All light comes from the mist, brightest below and far ahead, so stone stands dark before it and every farther arch is paler than the one in front. Moss and lawns take the faces that look up. Close up the stone has grain; far off the mist has already taken it. */
import { FRAME } from '../frame-layout.ts';
import { defineStruct } from '../struct-layout.ts';
import { planRoots } from '../../world/roots/root-plan.ts';
import { CUT_WGSL } from './cut.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const ROOTS_FRAME = defineStruct('RootsFrame', [
  { name: 'up', type: 'vec4f' },
  { name: 'across', type: 'vec4f' },
  { name: 'inward', type: 'vec4f' },
  { name: 'eye', type: 'vec4f' },
  { name: 'being', type: 'vec4f' },
]);

export const ROOTS_LOOK = {
  stone: [0.052, 0.094, 0.118],
  seam: [0.1, 0.15, 0.165],
  moss: [0.036, 0.074, 0.03],
  lawn: [0.066, 0.138, 0.034],
  tips: [0.17, 0.27, 0.075],
  mossFrom: 0.38,
  mossTo: 0.72,
  mist: { deep: [1.0, 1.42, 1.66], high: [0.3, 0.64, 0.98], night: 0.1, metres: 78, thickens: 90, clearNear: 18, wisps: 0.75, wispMetres: 46 },
  light: [0.12, -0.62, 0.77],
  caveGlow: { colour: [0.42, 1.25, 0.82], softens: 7, until: 19 },
  underground: { dim: 0.32, lit: 3.4, day: 1.5 },
  grass: { tall: 0.25, wide: 0.0062, widens: 0.13, apart: 0.17, blades: 7, seen: 80, whole: 9 },
} as const;

const { mist, grass } = ROOTS_LOOK;
const PASS = planRoots().pass;
const PASS_AHEAD = PASS[2];

export const LAMP_COLOUR = [1, 0.56, 0.2] as const;

export const ROOTS_COMMON_WGSL = `
${FRAME.wgsl}
${ROOTS_FRAME.wgsl}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<uniform> roots: RootsFrame;
@group(0) @binding(2) var grain: texture_3d<f32>;
@group(0) @binding(3) var grainSampler: sampler;
${CUT_WGSL}
fn rootsWorld(local: vec3f) -> vec3f {
  return normalize(roots.up.xyz * roots.up.w + roots.across.xyz * local.x + roots.inward.xyz * local.z) * (roots.up.w + local.y);
}

fn rootsTurned(way: vec3f) -> vec3f {
  return roots.across.xyz * way.x + roots.up.xyz * way.y + roots.inward.xyz * way.z;
}

fn rootsWay(way: vec3f) -> vec3f {
  return vec3f(dot(way, roots.across.xyz), dot(way, roots.up.xyz), dot(way, roots.inward.xyz));
}

fn grainAt(p: vec3f) -> f32 {
  return textureSampleLevel(grain, grainSampler, p, 0.0).r;
}

fn mistToward(way: vec3f) -> vec3f {
  let low = (1.0 - smoothstep(-0.55, 0.75, way.y));
  let ahead = 0.5 + 0.5 * dot(way, ${vec3([...ROOTS_LOOK.light])});
  return mix(${vec3([...mist.high])}, ${vec3([...mist.deep])}, low) * (0.72 + 0.42 * ahead) * roots.across.w;
}

fn litByMist(n: vec3f, open: f32) -> vec3f {
  let behind = max(0.25 + 0.75 * dot(n, ${vec3([...ROOTS_LOOK.light])}), 0.0);
  return (mistToward(n) * 0.62 + ${vec3([...mist.deep])} * behind * 0.55 * roots.across.w) * mix(0.22, 1.0, open * open);
}

fn caveGlow(local: vec3f) -> vec3f {
  let apart = local - ${vec3([PASS[0], PASS[1] + 1.3, PASS[2] + 1.5])};
  let square = dot(apart, apart);
  return ${vec3([...ROOTS_LOOK.caveGlow.colour])} / (1.0 + square / ${f(ROOTS_LOOK.caveGlow.softens)}) * (1.0 - smoothstep(${f(ROOTS_LOOK.caveGlow.until * 0.4)}, ${f(ROOTS_LOOK.caveGlow.until)}, sqrt(square)));
}

fn underBeing(local: vec3f) -> f32 {
  let apart = local - roots.being.xyz;
  return 1.0 - 0.55 * exp(-dot(apart.xz, apart.xz) * 7.0) * (1.0 - smoothstep(0.0, 1.4, abs(apart.y)));
}
`;

export const rootsStoneWgsl = (rooms: string): string => `
${ROOTS_COMMON_WGSL}
${rooms}
struct StoneOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) normal: vec3f,
  @location(3) open: f32,
}

@vertex
fn stoneVertex(@location(0) at: vec3f, @location(1) normal: vec4f) -> StoneOut {
  let world = rootsWorld(at);
  return StoneOut(frame.viewProjection * vec4f(world, 1.0), world, at, normal.xyz, normal.w * 0.5 + 0.5);
}

fn reliefAt(p: vec3f, close: f32) -> f32 {
  let bent = p + (grainAt(p * 0.013) - 0.5) * vec3f(5.0, 2.0, 5.0);
  let beds = grainAt(bent * vec3f(0.018, 0.075, 0.018));
  let bowed = p.zxy + (grainAt(p * 0.05) - 0.5) * vec3f(3.0, 4.0, 2.0);
  let runs = grainAt(bowed * vec3f(0.12, 0.09, 0.016));
  return beds * 1.4 + grainAt(p * 0.031 + 0.4) * 0.6 + (runs * 0.34 + grainAt(bowed * vec3f(0.23, 0.31, 0.17)) * 0.16) * close;
}

@fragment
fn stoneFragment(in: StoneOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let away = distance(frame.camera.xyz, in.world);
  let close = 1.0 - smoothstep(12.0, 55.0, away);
  let smoothed = normalize(in.normal);
  var n = smoothed;
  let relief = reliefAt(in.local, close);
  if (close > 0.0) {
    let e = 0.09 + away * 0.006;
    let slope = vec3f(reliefAt(in.local + vec3f(e, 0.0, 0.0), close), reliefAt(in.local + vec3f(0.0, e, 0.0), close), reliefAt(in.local + vec3f(0.0, 0.0, e), close)) - relief;
    n = normalize(smoothed - (slope - smoothed * dot(slope, smoothed)) / e * 0.42 * close * (1.0 - 0.8 * smoothstep(0.5, 0.85, smoothed.y)));
  }
  let ragged = (relief - 1.1) * 0.34;
  let green = smoothstep(${f(ROOTS_LOOK.mossFrom)}, ${f(ROOTS_LOOK.mossTo)}, smoothed.y + ragged);
  let level = smoothstep(0.8, 0.93, smoothed.y + ragged * 0.3);
  let speckle = (grainAt(in.local * 0.9) * 0.5 + grainAt(in.local.zxy * 2.7 + 0.2) * 0.5) * close + 0.5 * (1.0 - close);
  let stone = mix(${vec3([...ROOTS_LOOK.stone])}, ${vec3([...ROOTS_LOOK.seam])}, smoothstep(0.9, 1.5, relief));
  let plants = mix(${vec3([...ROOTS_LOOK.moss])}, ${vec3([...ROOTS_LOOK.lawn])}, level) * (0.45 + 1.1 * speckle) * (0.6 + 0.8 * grainAt(in.local * 0.03 + 0.3));
  let paint = mix(stone * (0.75 + 0.5 * speckle), plants, green);
  let lit = litByMist(mix(n, smoothed, green * 0.6), in.open) + vec3f(0.3, 0.36, 0.38) * max(n.y, 0.0) * in.open * roots.across.w;
  let outside = paint * (lit + caveGlow(in.local) * (0.4 + 0.6 * in.open)) * underBeing(in.local) * 1.15;
  let flame = ${vec3([...LAMP_COLOUR])};
  let room = roomAt(in.local);
  if (room.which < 0) {
    return vec4f(outside + paint * flame * lampOn(in.local, n), 1.0);
  }
  let own = roomPainted(room, in.local, smoothed);
  let kept = own.color * (flame * lampOn(in.local, own.normal) + litByMist(own.normal, in.open) * 0.12 + 0.02) * underBeing(in.local) + own.glow;
  return vec4f(mix(outside + paint * flame * lampOn(in.local, n), kept, room.share), 1.0);
}
`;

export const ROOTS_GRASS_WGSL = `
${ROOTS_COMMON_WGSL}
struct Tuft {
  at: vec4f,
  own: vec4f,
}
@group(1) @binding(0) var<storage, read> tufts: array<Tuft>;

fn dayUnderground(packed: f32) -> f32 {
  return min(sqrt(fract(packed)) * ${f(ROOTS_LOOK.underground.day)}, 1.0);
}

fn grassKept(away: f32) -> f32 {
  return clamp(${f(grass.whole)} / max(away, 0.1) + 0.06, 0.0, 1.0) * 1.35;
}

struct BladeOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) tone: vec2f,
  @location(2) glow: vec3f,
  @location(3) @interpolate(flat) day: f32,
}

@vertex
fn grassVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> BladeOut {
  let tuft = tufts[index];
  let blade = vertex / 6u;
  let corner = array<vec2f, 6>(vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(-0.7, 0.55), vec2f(-0.7, 0.55), vec2f(1.0, 0.0), vec2f(0.0, 1.0))[vertex % 6u];
  let turn = tuft.at.w + f32(blade) * 2.4;
  let way = vec3f(cos(turn), 0.0, sin(turn));
  let side = vec3f(-way.z, 0.0, way.x);
  let own = fract(tuft.own.y + f32(blade) * 0.618);
  let away = distance(tuft.at.xyz, roots.eye.xyz);
  let kept = grassKept(away);
  let shown = (1.0 - smoothstep(kept * 0.75, kept, tuft.own.w)) * (1.0 - smoothstep(${f(grass.seen * 0.7)}, ${f(grass.seen)}, away));
  let trodden = smoothstep(0.0, 1.0, length((tuft.at.xyz - ${vec3([PASS[0], PASS[1], PASS[2]])}) * vec3f(1.4, 0.6, 1.0)) / 7.0);
  let tall = mix(0.18, 1.0, trodden) * ${f(grass.tall)} * tuft.own.x * (0.6 + 0.7 * own) * shown;
  let sway = sin(frame.camera.w * 0.8 + tuft.at.x * 0.35 + tuft.at.z * 0.3) * 0.1 + 0.05 * sin(frame.camera.w * 2.1 + own * 30.0);
  let apart = tuft.at.xz - roots.being.xz;
  let pressed = (1.0 - smoothstep(0.1, 0.5, length(apart))) * (1.0 - smoothstep(0.1, 0.6, abs(tuft.at.y - roots.being.y)));
  let lean = (0.25 + 0.5 * own + sway) * corner.y * corner.y;
  let wide = ${f(grass.wide)} * (1.0 + away * ${f(grass.widens)}) * (0.8 + 0.5 * own);
  let bent = vec3f(apart.x, 0.0, apart.y) * pressed * corner.y;
  let local = tuft.at.xyz + way * (${f(grass.apart)} * sqrt(own) + lean * tall) + side * corner.x * wide + bent + vec3f(0.0, corner.y * tall * (1.0 - 0.75 * pressed) - 0.02, 0.0);
  let world = rootsWorld(local);
  return BladeOut(frame.viewProjection * vec4f(world, 1.0), world, vec2f(corner.y, own), select(caveGlow(tuft.at.xyz), ${vec3([...ROOTS_LOOK.caveGlow.colour])} * (${f(ROOTS_LOOK.underground.dim)} + ${f(ROOTS_LOOK.underground.lit)} * floor(tuft.own.z) / max(roots.inward.w, 1.0)), roots.inward.w > 0.0), select(1.0, dayUnderground(tuft.own.z), roots.inward.w > 0.0));
}

@fragment
fn grassFragment(in: BladeOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let paint = mix(${vec3([...ROOTS_LOOK.lawn])} * 0.7, ${vec3([...ROOTS_LOOK.tips])}, in.tone.x * in.tone.x) * (0.7 + 0.6 * in.tone.y);
  return vec4f(paint * (mistToward(normalize(vec3f(0.1, 0.35, 0.9))) * 1.15 * in.day + in.glow), 1.0);
}
`;

export const ROOTS_AIR_WGSL = `
${ROOTS_COMMON_WGSL}
@group(1) @binding(0) var sceneColor: texture_2d<f32>;
@group(1) @binding(1) var sceneDepth: texture_depth_2d;
${SCREEN_WGSL}
fn directionAt(ndc: vec2f) -> vec3f {
  return normalize(unproject(ndc, 0.5) - frame.camera.xyz);
}

fn ndcAt(at: vec4f) -> vec2f {
  let uv = at.xy / frame.screen.xy;
  return vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
}

fn mistOver(direction: vec3f, metres: f32) -> vec4f {
  let way = rootsWay(direction);
  let start = entryMetres(frame.camera.xyz, direction);
  let gone = max(metres - start, 0.0);
  let eye = roots.eye.xyz + way * start;
  let rise = way.y / ${f(mist.thickens)};
  let over = select((1.0 - exp(-clamp(rise * gone, -8.0, 40.0))) / rise, gone, abs(rise) < 1e-5);
  let thick = exp(clamp(-(eye.y + 40.0) / ${f(mist.thickens)}, -0.9, 0.5));
  var wisps = 0.0;
  for (var step = 0; step < 4; step++) {
    let share = (f32(step) + 0.6) / 4.0;
    let there = min(gone, 110.0) * share;
    let drift = vec3f(frame.camera.w * 0.5, frame.camera.w * -0.12, frame.camera.w * 0.32);
    wisps += grainAt((eye + way * there + drift) / ${f(mist.wispMetres * 2.6)} * vec3f(1.0, 2.1, 1.0)) - 0.5;
  }
  let veil = max(1.0 + wisps * ${f(mist.wisps)} * smoothstep(6.0, 50.0, gone), 0.2);
  let past = max(over, 0.0);
  let share = 1.0 - exp(-past * past / (past + ${f(mist.clearNear)}) * thick * veil / ${f(mist.metres)});
  let light = mistToward(way) * (1.0 + wisps * 0.12);
  return vec4f(light, share);
}

@fragment
fn airFragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let ndc = ndcAt(at);
  let direction = directionAt(ndc);
  let scene = textureLoad(sceneColor, vec2i(at.xy), 0);
  let depth = textureLoad(sceneDepth, vec2i(at.xy), 0);
  var metres = 900.0;
  if (depth > 0.0) {
    metres = dot(unproject(ndc, depth) - frame.camera.xyz, direction);
  }
  let mist = mistOver(direction, metres);
  return vec4f(mix(scene.rgb, mist.rgb, mist.a), scene.a);
}

@fragment
fn openingFragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let direction = directionAt(ndcAt(at));
  let way = rootsWay(direction);
  let metres = (select(0.0, ${f(PASS_AHEAD)}, way.z > 0.0) - roots.eye.z) / way.z;
  if (textureLoad(sceneColor, vec2i(at.xy), 0).r >= 0.0 || metres <= 0.0) {
    discard;
    return vec4f(0.0);
  }
  return mistOver(direction, metres);
}
`;
