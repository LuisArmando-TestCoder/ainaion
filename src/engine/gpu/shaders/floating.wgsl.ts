/** @central How what floats toward Jupiter moves and shines. A place on its round is reckoned from the clock; long bodies follow the very path their head took, wings beat, ribbons sway and hearts pulse. The light they make themselves outshines the haze, and it keeps its colours at midnight, for which the picture carries BEING_MARK. */
import { FLOATING_MATTER, FLOATING_MATTER_STEP } from '../../mesh/roots/floating-bodies.ts';
import { SALAR } from '../../world/roots/gorge.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { BEING_MARK } from './being-mark.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const FLOATERS_LOOK = { gain: 7.5, byDay: 0.62, hues: 0.16, crystal: [[0.06, 0.7, 1], [0.6, 0.12, 1]], rim: 1.1, glassKeeps: 0.42, climbTurns: 2, wanders: 0.24, banks: 0.55 } as const;

const ROUND_WGSL = `
fn onRound(place: vec4f, round: vec4f, seconds: f32) -> vec3f {
  let a = place.w + round.w * seconds;
  return place.xyz + vec3f(round.x * (cos(a) + ${f(FLOATERS_LOOK.wanders)} * cos(2.0 * a + place.w)), round.y * (sin(${f(FLOATERS_LOOK.climbTurns)} * a + place.w * 3.0) + 0.3 * sin(5.0 * a)), round.z * (sin(a) + ${f(FLOATERS_LOOK.wanders)} * sin(2.0 * a + place.w * 1.7)));
}
`;

export const FLOATING_WGSL = `
${ROOTS_COMMON_WGSL}
${ROUND_WGSL}
struct FloaterIn {
  @location(0) at: vec3f,
  @location(1) normal: vec4f,
  @location(2) paint: vec4f,
  @location(3) rig: vec4f,
  @location(4) place: vec4f,
  @location(5) round: vec4f,
  @location(6) own: vec4f,
  @location(7) sways: vec4f,
}

struct FloaterOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) normal: vec3f,
  @location(3) paint: vec3f,
  @location(4) glow: f32,
  @location(5) @interpolate(flat) matter: u32,
  @location(6) body: vec3f,
}

fn turnedHue(paint: vec3f, by: f32) -> vec3f {
  let axis = vec3f(0.57735);
  let turn = by * 6.2831853;
  return max(paint * cos(turn) + cross(axis, paint) * sin(turn) + axis * dot(axis, paint) * (1.0 - cos(turn)), vec3f(0.0));
}

struct Bearing {
  side: vec3f,
  over: vec3f,
  ahead: vec3f,
  speed: f32,
}

fn bearingAt(place: vec4f, round: vec4f, seconds: f32) -> Bearing {
  let e = 0.05 / max(abs(round.w), 0.004);
  let before = onRound(place, round, seconds - e);
  let here = onRound(place, round, seconds);
  let after = onRound(place, round, seconds + e);
  let ahead = normalize(after - before);
  let turning = (after + before - 2.0 * here) / (e * e);
  let level = normalize(cross(vec3f(0.0, 1.0, 0.0), ahead));
  let bank = clamp(dot(turning, level) * ${f(FLOATERS_LOOK.banks)}, -0.8, 0.8);
  let straight = cross(ahead, level);
  return Bearing(normalize(level * cos(bank) - straight * sin(bank)), normalize(straight * cos(bank) + level * sin(bank)), ahead, length(after - before) / (2.0 * e));
}

@vertex
fn floaterVertex(in: FloaterIn) -> FloaterOut {
  let seconds = frame.camera.w;
  let matter = u32(round(in.paint.w * 255.0)) / ${FLOATING_MATTER_STEP}u;
  let size = in.own.x;
  let phase = in.sways.z * 6.2831853;
  var body = in.at;
  var normal = in.normal.xyz;
  let beat = seconds * in.own.w + phase;
  let hearts = 1.0 + 0.32 * in.normal.w * pow(max(sin(seconds * 3.4 + phase), 0.0), 6.0);
  let lift = in.own.z * sin(beat - in.rig.y * 1.1) + 0.12 * in.own.z;
  let wing = in.rig.y * lift;
  let folded = vec3f(body.x * cos(wing), body.y + abs(body.x) * sin(wing), body.z);
  normal = normalize(vec3f(normal.x - sign(body.x) * normal.y * sin(wing), normal.y, normal.z));
  body = select(folded, folded * hearts, in.normal.w > 0.5);
  let wave = seconds * 2.1 + phase + body.z * 1.25;
  body += vec3f(sin(wave), 0.55 * sin(wave * 0.8 + 1.0), 0.0) * in.sways.x * in.rig.z;
  var local = vec3f(0.0);
  var turned = normal;
  if (matter == ${FLOATING_MATTER.stone}u || in.own.w == 0.0) {
    let turn = phase + seconds * 0.02 * (in.own.y - 0.5);
    let c = vec2f(cos(turn), sin(turn));
    turned = vec3f(normal.x * c.x - normal.z * c.y, normal.y, normal.x * c.y + normal.z * c.x);
    local = onRound(in.place, in.round, seconds) + vec3f(body.x * c.x - body.z * c.y, body.y, body.x * c.y + body.z * c.x) * size;
  } else {
    let heading = bearingAt(in.place, in.round, seconds);
    let later = body.z * size / max(heading.speed, 0.1);
    let follows = in.sways.y > 0.5;
    let when = select(seconds, seconds + later, follows);
    var bearing = heading;
    if (follows) {
      bearing = bearingAt(in.place, in.round, when);
    }
    local = onRound(in.place, in.round, when) + (bearing.side * body.x + bearing.over * body.y + bearing.ahead * select(body.z, 0.0, follows)) * size;
    turned = bearing.side * normal.x + bearing.over * normal.y + bearing.ahead * normal.z;
  }
  let world = rootsWorld(local);
  let paint = in.paint.rgb * in.paint.rgb;
  let hue = select((in.own.y - 0.5) * ${f(FLOATERS_LOOK.hues)}, 0.0, matter == ${FLOATING_MATTER.stone}u);
  return FloaterOut(frame.viewProjection * vec4f(world, 1.0), world, local, turned, turnedHue(paint, hue), in.rig.x, matter, in.at * size);
}

@fragment
fn floaterFragment(in: FloaterOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let toEye = normalize(frame.camera.xyz - in.world);
  let straight = normalize(in.normal);
  let world = rootsTurned(straight);
  let facing = abs(dot(world, toEye));
  let n = straight * select(-1.0, 1.0, dot(world, toEye) >= 0.0);
  let rim = pow(max(1.0 - facing, 0.0), 2.5);
  let day = roots.across.w;
  if (in.matter == ${FLOATING_MATTER.glass}u) {
    let speck = fract(52.9829189 * fract(dot(in.clip.xy + 5.588238 * (frame.screen.z % 64.0), vec2f(0.06711056, 0.00583715))));
    if (speck > ${f(FLOATERS_LOOK.glassKeeps)} + 0.5 * rim + in.glow * 0.7) {
      discard;
      return vec4f(0.0);
    }
  }
  var paint = in.paint * mix(0.75, 0.3, in.glow);
  var glow = in.glow * in.glow;
  var vivid = in.paint;
  if (in.matter == ${FLOATING_MATTER.stone}u) {
    let grit = grainAt(in.body * 0.13) * 0.7 + grainAt(in.body.zxy * 0.61) * 0.6;
    let vein = 1.0 - smoothstep(0.0, 0.035, abs(grainAt(in.body * 0.045 + 0.2) + 0.25 * grainAt(in.body * 0.21) - 0.62));
    let crystal = vein * smoothstep(0.35, 0.6, grainAt(in.body.yzx * 0.03 + 0.7)) * (1.0 - in.glow);
    paint *= 0.35 + grit;
    vivid = mix(vivid, mix(${vec3([...FLOATERS_LOOK.crystal[0]])}, ${vec3([...FLOATERS_LOOK.crystal[1]])}, grainAt(in.body * 0.02)), crystal);
    glow = max(glow, crystal * 0.55);
  }
  let sun = roots.sunlight.rgb * (max(dot(n, roots.sunWay.xyz), 0.0) + 0.12);
  let sky = roots.skyFill.rgb * (0.55 + 0.45 * n.y);
  let shines = vivid * glow * ${f(FLOATERS_LOOK.gain)} * mix(1.0, ${f(FLOATERS_LOOK.byDay)}, day);
  let edge = in.paint * rim * ${f(FLOATERS_LOOK.rim)} * select(0.25 + in.glow, 0.0, in.matter == ${FLOATING_MATTER.stone}u);
  let color = paint * (sun + sky) * 0.8 + shines + edge;
  let kept = select(1.0, min(glow * 3.0, 1.0), in.matter == ${FLOATING_MATTER.stone}u);
  return vec4f(color, 1.0 + max(${f(BEING_MARK.afloat)}, ${f(BEING_MARK.above)} * kept));
}
`;

export const HALOS = { quetzal: [0.05, 1, 0.45], glassFrog: [0.4, 1, 0.2], morpho: [0.06, 0.4, 1], manta: [0.1, 0.55, 1], hammerhead: [0.55, 0.15, 1], viper: [1, 0.35, 0.3], beetle: [0.55, 1, 0.12] } as const;
export const HALO_LOOK = { wide: { quetzal: 3, glassFrog: 2.6, morpho: 2.8, manta: 1.7, hammerhead: 1.7, viper: 4.5, beetle: 5.5 }, gain: { night: 0.42, day: 0.1 }, hides: 6, mirrored: 0.75 } as const;

export const HALO_WGSL = `
${ROOTS_COMMON_WGSL}
${ROUND_WGSL}
@group(1) @binding(1) var sceneDepth: texture_depth_2d;
const HALO_TINTS = array<vec3f, ${Object.keys(HALOS).length}>(${Object.values(HALOS).map((tint) => vec3([...tint])).join(', ')});
const HALO_WIDTHS = array<f32, ${Object.keys(HALOS).length}>(${Object.values(HALO_LOOK.wide).map(f).join(', ')});

struct HaloOut {
  @builtin(position) clip: vec4f,
  @location(0) corner: vec2f,
  @location(1) @interpolate(flat) tint: vec3f,
  @location(2) @interpolate(flat) metres: f32,
  @location(3) @interpolate(flat) isMirrored: u32,
  @location(4) world: vec3f,
}

@vertex
fn haloVertex(@builtin(vertex_index) vertex: u32, @location(4) place: vec4f, @location(5) round: vec4f, @location(6) own: vec4f, @location(7) sways: vec4f) -> HaloOut {
  let kind = i32(sways.w);
  let corner = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0))[vertex % 6u];
  let flown = onRound(place, round, frame.camera.w);
  let isMirrored = vertex >= 6u;
  let world = rootsWorld(vec3f(flown.x, select(flown.y, ${f(2 * SALAR.level)} - flown.y, isMirrored), flown.z));
  let toEye = frame.camera.xyz - world;
  let side = normalize(cross(roots.up.xyz, toEye));
  let over = normalize(cross(toEye, side));
  let breath = 0.85 + 0.15 * sin(frame.camera.w * 1.7 + sways.z * 6.28);
  let gain = mix(${f(HALO_LOOK.gain.night)}, ${f(HALO_LOOK.gain.day)}, roots.across.w);
  let edge = world + (side * corner.x + over * corner.y) * own.x * HALO_WIDTHS[kind];
  return HaloOut(frame.viewProjection * vec4f(edge, 1.0), corner, HALO_TINTS[kind] * gain * breath, length(toEye), select(0u, 1u, isMirrored), edge);
}

@fragment
fn haloFragment(in: HaloOut) -> @location(0) vec4f {
  let away = dot(in.corner, in.corner);
  if (away >= 1.0 || cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let depth = textureLoad(sceneDepth, vec2i(in.clip.xy), 0);
  let ndc = vec2f(in.clip.x / frame.screen.x * 2.0 - 1.0, 1.0 - in.clip.y / frame.screen.y * 2.0);
  let met = frame.inverseViewProjection * vec4f(ndc, max(depth, 1e-6), 1.0);
  let behind = select(distance(met.xyz / met.w, frame.camera.xyz) - in.metres, 1e4, depth <= 0.0);
  var soft = smoothstep(-${f(HALO_LOOK.hides)}, ${f(HALO_LOOK.hides * 0.3)}, behind);
  if (in.isMirrored == 1u) {
    let there = rootsLocal(met.xyz / met.w);
    let margin = 0.2 + 0.0015 * distance(met.xyz / met.w, frame.camera.xyz);
    soft = select(0.0, ${f(HALO_LOOK.mirrored)} * smoothstep(0.62, 0.95, saltAt(there.xz)), depth > 0.0 && abs(there.y - ${f(SALAR.level)}) < margin);
  }
  let glow = (1.0 - away) * (1.0 - away) * (0.35 + 0.65 * exp(-away * 7.0));
  return vec4f(in.tint * glow * soft, 0.0);
}
`;
