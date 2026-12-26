/** @central Draws the red bats of the blue caves. The wings beat from the shoulder, the hand follows a little late and folds on the way up as a bat's does, and both draw in when the bat slips past the being. The skin of the wings is thin: the light of the cave comes through it, darker where a finger or a vein runs. BAT_LOOK holds the colours and the beat. */
import { BAT_WING } from '../../mesh/cave/bat-mesh.ts';
import { linearOf } from '../../world/colour.ts';
import { CAVE_COMMON_WGSL } from './cave-common.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const BAT_LOOK = {
  dark: '#2a0207',
  middle: '#dc101d',
  pale: '#ff8d6a',
  eyes: '#ffd9a0',
  raised: 0.18,
  swings: 0.95,
  handLate: 0.9,
  foldsRising: 0.42,
  tucks: 0.5,
  veins: 0.0028,
  light: 1,
  eyeLight: 3.2,
} as const;

const TAU = 2 * Math.PI;
const point = ([x, z]: readonly [number, number]): string => `vec2f(${f(x)}, ${f(z)})`;
const veinTo = (from: readonly [number, number], to: readonly [number, number]): string => `vein = min(vein, alongVein(laid, ${point(from)}, ${point(to)}));`;
const { shoulder, elbow, wrist, tips } = BAT_WING;

export const BAT_WGSL = `
${CAVE_COMMON_WGSL}
struct BatRow {
  place: vec4f,
  way: vec4f,
  habit: vec4f,
}
@group(1) @binding(0) var<storage, read> bats: array<BatRow>;

struct BatOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
  @location(1) normal: vec3f,
  @location(2) own: vec2f,
  @location(3) laid: vec2f,
}

@vertex
fn batVertex(@location(0) at: vec3f, @location(1) normal: vec3f, @location(2) own: vec2f, @builtin(instance_index) index: u32) -> BatOut {
  let row = bats[index];
  let phase = row.way.w * ${f(TAU)};
  let tuck = row.habit.y;
  let hand = sign(at.x);
  let reach = abs(at.x);
  let beat = ${f(BAT_LOOK.raised)} + ${f(BAT_LOOK.swings)} * sin(phase) * (1.0 - 0.6 * tuck) + 0.5 * tuck;
  let late = ${f(BAT_LOOK.raised)} + ${f(BAT_LOOK.swings)} * sin(phase - ${f(BAT_LOOK.handLate)}) * (1.0 - 0.6 * tuck) - 0.4 * tuck;
  let folds = 1.0 - ${f(BAT_LOOK.foldsRising)} * max(cos(phase), 0.0) * (1.0 - tuck) - ${f(BAT_LOOK.tucks)} * tuck;
  let inner = min(reach, ${f(wrist[0])});
  let outer = max(reach - ${f(wrist[0])}, 0.0) * folds;
  let isWing = own.y > 0.5;
  var body = at;
  var facing = normal;
  if (isWing) {
    body = vec3f(hand * (inner * cos(beat) + outer * cos(late)), inner * sin(beat) + outer * sin(late), at.z - outer * (1.0 - folds) * 0.9);
    let slope = select(beat, late, reach > ${f(wrist[0])});
    facing = vec3f(-hand * sin(slope), cos(slope), 0.0);
  }
  body.y -= 0.014 * sin(phase);
  let ahead = normalize(row.way.xyz);
  let level = normalize(cross(vec3f(0.0, 1.0, 0.0), ahead));
  let above = cross(ahead, level);
  let right = level * cos(row.habit.x) - above * sin(row.habit.x);
  let over = cross(ahead, right);
  let stands = mat3x3f(right, over, ahead);
  let local = row.place.xyz + stands * body * row.place.w;
  return BatOut(frame.viewProjection * vec4f(caveWorld(local), 1.0), local, stands * facing, own, vec2f(reach, at.z));
}

fn alongVein(laid: vec2f, start: vec2f, end: vec2f) -> f32 {
  let line = end - start;
  let share = clamp(dot(laid - start, line) / dot(line, line), 0.0, 1.0);
  return distance(laid, start + line * share) / (1.0 - 0.6 * share);
}

fn batInk(tone: f32) -> vec3f {
  let t = clamp(tone, 0.0, 1.0);
  return mix(mix(${vec3(linearOf(BAT_LOOK.dark))}, ${vec3(linearOf(BAT_LOOK.middle))}, smoothstep(0.0, 0.6, t)), ${vec3(linearOf(BAT_LOOK.pale))}, smoothstep(0.62, 1.0, t));
}

@fragment
fn batFragment(in: BatOut) -> @location(0) vec4f {
  var vein = 1.0;
  let laid = in.laid;
  ${veinTo(shoulder, elbow)}
  ${veinTo(elbow, wrist)}
  ${tips.map((tip) => veinTo(wrist, tip)).join('\n  ')}
  let width = max(${f(BAT_LOOK.veins)}, fwidth(vein));
  if (cutAway(caveWorld(in.local))) {
    discard;
    return vec4f(0.0);
  }
  let away = cave.eye.xyz - in.local;
  let view = normalize(away);
  var n = normalize(in.normal);
  n = select(n, -n, dot(n, view) < 0.0);
  let edge = pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 2.0);
  let fur = 0.3 + 0.28 * max(n.y, 0.0) + 0.45 * edge;
  let skin = (0.62 + 0.3 * abs(n.y) * edge + 0.1 * sin(laid.x * 90.0 + laid.y * 60.0)) * mix(0.42, 1.0, smoothstep(width * 0.6, width * 1.6, vein));
  let color = batInk(select(fur, skin, in.own.y > 0.5)) * ${f(BAT_LOOK.light)};
  return vec4f(mix(color, ${vec3(linearOf(BAT_LOOK.eyes))} * ${f(BAT_LOOK.eyeLight)}, in.own.x), 1.0);
}
`;
