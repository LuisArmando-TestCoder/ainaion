/** @central Draws the medusas. The bell is two thin shells, clear jelly outside and a coloured veil inside, both lit where the eye looks along them. The arms are wings whose edge is longer than their spine, so they fold, with small folds on the big ones. The threads are strips that face the eye. Light is given in rgb and cover in alpha, already multiplied. */
import { MEDUSA } from '../../world/medusa.ts';
import { FRAME } from '../frame-layout.ts';
import { CUT_WGSL } from './cut.wgsl.ts';
import { MEDUSA_BODY_WGSL } from './medusa-body.wgsl.ts';
import { SHAFT_LOOK_WGSL } from './temple-light.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const BELL_GRID = { along: 48, across: 288 } as const;
export const WING_GRID = { along: 448, across: 8 } as const;
export const THREAD_GRID = { along: 72, across: 1 } as const;
export const BELL_LAYERS = 2;
export const QUAD_VERTICES = 4;

export const MEDUSA_LOOK = {
  folds: 10,
  twist: 5,
  threadWidth: 0.0065,
  threadLeastPixels: 0.8,
  moteSize: 0.014,
  moteLeastPixels: 0.9,
  moteLight: 5,
  moteOnFrills: 0.45,
  haloReach: 3.1,
  halo: 0.02,
  heartHeight: 0.2,
  heartTight: 6.5,
  moonlight: [0.36, 0.62, 0.7],
  shine: [0.75, 0.95, 1.25],
  tints: 0.55,
  tintsAtRim: 0.5,
  jellyInShaft: 0.1,
  veilInShaft: 0.16,
  armsInShaft: 0.12,
  againstSun: 0.5,
} as const;

const L = MEDUSA_LOOK;

export function medusaWgsl(): string {
  return `
${FRAME.wgsl}
@group(0) @binding(0) var<uniform> frame: Frame;
${CUT_WGSL}
${MEDUSA_BODY_WGSL}
@group(0) @binding(2) var<storage, read> knots: array<Knot>;
@group(0) @binding(3) var cells: texture_3d<f32>;
@group(0) @binding(4) var cellSampler: sampler;
@group(1) @binding(2) var clean: sampler;
${SHAFT_LOOK_WGSL}
struct HallPlace {
  floor: vec4f,
  front: vec4f,
  up: vec4f,
  side: vec4f,
}
@group(1) @binding(0) var<uniform> hallPlace: HallPlace;


const HIDDEN = vec4f(0.0, 0.0, -1.0, 1.0);
const WINGS = ${MEDUSA.wings}u;
const MOTES = ${MEDUSA.motes}u;

fn axesOf(i: u32) -> mat3x3f {
  return mat3x3f(medusas[i].side.xyz, medusas[i].axis.xyz, cross(medusas[i].side.xyz, medusas[i].axis.xyz));
}

fn metresPerPixel(at: vec3f) -> f32 {
  let clip = frame.viewProjection * vec4f(at, 1.0);
  let tall = length(vec3f(frame.viewProjection[0].y, frame.viewProjection[1].y, frame.viewProjection[2].y));
  return 2.0 * max(clip.w, 0.01) / (tall * frame.screen.y);
}

fn heartOf(i: u32) -> vec3f {
  return medusas[i].place.xyz + medusas[i].axis.xyz * medusas[i].place.w * ${f(L.heartHeight)} * medusas[i].shape.x;
}

fn shaftOn(world: vec3f) -> vec3f {
  let offset = world - hallPlace.floor.xyz;
  let p = vec3f(dot(offset, hallPlace.front.xyz), dot(offset, hallPlace.up.xyz), dot(offset, hallPlace.side.xyz));
  if (any(abs(p.xz) >= HALL_HALF.xz) || p.y <= 0.0 || p.y >= WELL_HALF.y) {
    return vec3f(0.0);
  }
  return hallDay.open.rgb * shaftAt(p);
}

fn scattered(view: vec3f) -> f32 {
  return 1.0 + ${f(L.againstSun)} * pow(max(-dot(view, frame.sun.xyz), 0.0), 4.0) * 6.0;
}

struct BellOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) local: vec3f,
  @location(3) spot: vec2f,
  @location(4) @interpolate(flat) which: vec2u,
}

@vertex
fn bellVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> BellOut {
  let i = instance / ${BELL_LAYERS}u;
  let layer = instance % ${BELL_LAYERS}u;
  let within = f32(layer);
  let v = max(f32(vertex / ${BELL_GRID.across + 1}u) / ${f(BELL_GRID.along)}, 0.002);
  let turn = f32(vertex % ${BELL_GRID.across + 1}u) / ${f(BELL_GRID.across)} * TAU;
  let beat = medusas[i].axis.w;
  let at = bellAt(i, v, turn, beat, within);
  let down = bellAt(i, v + 0.004, turn, beat, within) - at;
  let around = bellAt(i, v, turn + 0.01, beat, within) - at;
  let axes = axesOf(i);
  var out: BellOut;
  out.world = medusas[i].place.xyz + axes * at * medusas[i].place.w;
  out.clip = frame.viewProjection * vec4f(out.world, 1.0);
  out.normal = axes * normalize(cross(around, down));
  out.local = at;
  out.spot = vec2f(v, turn);
  out.which = vec2u(i, layer);
  return out;
}

fn lineAt(wave: f32, wide: f32) -> f32 {
  let soft = fwidth(wave) + 1e-4;
  return (1.0 - smoothstep(wide, wide + soft + 0.12, abs(wave))) * min(1.0, 0.25 / soft);
}

fn shineOn(n: vec3f, view: vec3f, up: vec3f) -> f32 {
  let lamp = normalize(up * 0.8 + cross(up, view) * 0.75 + view * 0.5);
  let half_way = normalize(lamp + view);
  let facing = max(dot(n, half_way), 0.0);
  return pow(max(facing, 0.0), 420.0) * 1.6 + pow(max(facing, 0.0), 40.0) * 0.07;
}

@fragment
fn bellFragment(in: BellOut, @builtin(front_facing) isFront: bool) -> @location(0) vec4f {
  let i = in.which.x;
  let view = normalize(frame.camera.xyz - in.world);
  var n = normalize(in.normal);
  let outside = sign(dot(n, view) + 1e-5);
  n *= outside;
  let facing = clamp(dot(n, view), 0.0, 1.0);
  let along = pow(1.0 - clamp(facing, 0.0, 1.0), 2.4);
  let v = in.spot.x;
  let turn = in.spot.y;
  let body = medusas[i];
  let shown = body.look.y;
  let cellsNear = textureSampleLevel(cells, cellSampler, in.local * vec3f(0.62, 0.42, 0.62) + body.side.w, 0.0);
  let hem = smoothstep(0.93, 0.985, v);
  let seam = lineAt((v - 0.98) * 95.0, 0.5);
  let lobes = body.shape.y;
  let wander = (cellsNear.g - 0.5) * 0.9;
  let ribs = lineAt(sin(turn * lobes * 0.5), 0.05) * smoothstep(0.25, 0.7, v) * 0.1;
  let canal = lineAt(sin(turn * lobes * 0.5 + wander), 0.035) * smoothstep(0.12, 0.4, v);
  let fine = lineAt(sin(turn * lobes * 2.0 + wander * 5.0 + sin(v * 24.0 + turn * lobes) * 0.6), 0.07) * smoothstep(0.5, 0.95, v);
  var light = vec3f(0.0);
  var cover = 0.0;
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let shaft = shaftOn(in.world) * scattered(view);
  if (in.which.y == 0u) {
    let deep = min(1.0 / max(facing, 0.16), 6.0) - 1.0;
    let tint = mix(body.crown.rgb, mix(body.crown.rgb, body.veil.rgb, 0.7), smoothstep(0.25, 0.95, v));
    let edge = along * along * along * 1.7 + along * 0.12;
    light = tint * (0.03 + 0.05 * deep) + body.rim.rgb * (edge + ribs) + ${vec3(L.shine)} * shineOn(n, view, body.axis.xyz) * step(0.0, outside);
    light += shaft * mix(jellyTint(body, v), vec3f(1.0), 0.35 * along) * ${f(L.jellyInShaft)} * (0.35 + 1.4 * along);
    light += (body.rim.rgb * 0.5 + body.veil.rgb * 0.8) * seam * 0.3;
    cover = clamp(0.02 + 0.04 * deep + 0.25 * along, 0.0, 0.8) * (1.0 - 0.4 * body.look.x);
  } else {
    let blotch = smoothstep(0.42, 0.7, cellsNear.r + 0.35 * cellsNear.g - 0.12) * smoothstep(0.35, 0.8, v);
    let spotted = smoothstep(0.62, 0.86, cellsNear.a) * body.limbs.w;
    let low = smoothstep(0.1, 0.92, v);
    let tint = mix(body.crown.rgb, body.veil.rgb, low);
    let glowing = 0.025 + 0.06 * low * low + 0.34 * blotch * low;
    light = tint * (glowing + 0.4 * along * low) + (body.veil.rgb + body.rim.rgb * 0.5) * (canal * 0.16 + fine * 0.22) * body.limbs.z;
    light += (body.heart.rgb * 0.2 + body.veil.rgb * 0.3) * spotted * (0.1 + 0.75 * low);
    light += (body.veil.rgb + vec3f(0.5)) * seam * 0.45;
    light += shaft * jellyTint(body, v) * ${f(L.veilInShaft)} * (0.3 + 0.7 * low + canal + fine);
    let toHeart = heartOf(i) - frame.camera.xyz;
    let missed = length(cross(toHeart, view)) / body.place.w;
    let beating = 0.75 + 0.5 * squeezeAt(body.axis.w - 0.05);
    let glow = exp(-missed * missed * ${f(L.heartTight)}) * beating;
    light += body.heart.rgb * glow * 0.3 * smoothstep(1.05, 0.55, v);
    cover = clamp((0.05 + 0.16 * low + 0.2 * blotch + 0.3 * along * low) * (1.0 - 0.6 * body.look.x) + 0.1 * glow, 0.0, 0.9);
  }
  light += tintOfNight(n, body.axis.xyz) * (0.015 + 0.05 * along);
  let fringe = 1.0 - 0.5 * hem;
  return vec4f(light * shown, cover * fringe * shown);
}

fn jellyTint(body: Medusa, v: f32) -> vec3f {
  let jelly = mix(body.crown.rgb, body.veil.rgb, smoothstep(0.1, 0.8, v)) + body.rim.rgb * 0.15;
  return jelly / max(max(jelly.r, jelly.g), jelly.b);
}

@fragment
fn tintFragment(in: BellOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(1.0);
  }
  let body = medusas[in.which.x];
  let facing = abs(dot(normalize(in.normal), normalize(frame.camera.xyz - in.world)));
  let thick = ${f(L.tints)} + ${f(L.tintsAtRim)} * (min(1.0 / max(facing, 0.2), 5.0) - 1.0);
  let through = pow(max(jellyTint(body, in.spot.x), vec3f(0.04)), vec3f(thick));
  return vec4f(mix(vec3f(1.0), through, body.look.y), 1.0);
}

fn tintOfNight(n: vec3f, up: vec3f) -> vec3f {
  return ${vec3(L.moonlight)} * (0.5 + 0.5 * dot(n, up));
}

struct Bend {
  at: vec3f,
  along: vec3f,
  side: vec3f,
}

fn bendAt(first: u32, s: f32) -> Bend {
  let place = clamp(s, 0.0, 1.0) * f32(KNOTS - 1u);
  let k = min(u32(place), KNOTS - 2u);
  let t = place - f32(k);
  let b = knots[first + k].at.xyz;
  let c = knots[first + k + 1u].at.xyz;
  let a = select(knots[first + max(k, 1u) - 1u].at.xyz, 2.0 * b - c, k == 0u);
  let d = select(knots[first + min(k + 2u, KNOTS - 1u)].at.xyz, 2.0 * c - b, k + 2u >= KNOTS);
  let at = 0.5 * (2.0 * b + t * (c - a + t * (2.0 * a - 5.0 * b + 4.0 * c - d + t * (3.0 * (b - c) + d - a))));
  let slope = 0.5 * (c - a + t * (2.0 * (2.0 * a - 5.0 * b + 4.0 * c - d) + 3.0 * t * (3.0 * (b - c) + d - a)));
  let along = normalize(slope);
  let side = mix(knots[first + k].side.xyz, knots[first + k + 1u].side.xyz, t);
  return Bend(at, along, normalize(side - along * dot(side, along)));
}

fn wingWidth(i: u32, s: f32, own: f32) -> f32 {
  let swells = 0.42 + 0.58 * smoothstep(0.02, 0.2, s);
  let thins = mix(1.0, 0.13, smoothstep(0.12, 0.95, s));
  let uneven = 0.86 + 0.24 * sin(s * 19.0 + own * 40.0) * sin(s * 7.0 + own * 17.0);
  return medusas[i].shape.w * swells * thins * uneven * (1.0 - smoothstep(0.96, 1.0, s));
}

fn wingAt(i: u32, strand: u32, wing: u32, s: f32, u: f32) -> vec3f {
  let bend = bendAt((i * STRANDS + strand) * KNOTS, s);
  let own = chance(strand * WINGS + wing, 7.0 + medusas[i].side.w);
  let time = medusas[i].look.z;
  let turn = (f32(wing) + 0.3 * own) * TAU / f32(WINGS) + ${f(L.twist)} * s * (0.6 + own) + 0.5 * sin(s * 6.0 + own * 9.0 + time * 0.25);
  let over = cross(bend.along, bend.side);
  let away = bend.side * cos(turn) + over * sin(turn);
  let aside = cross(bend.along, away);
  let width = wingWidth(i, s, own) * medusas[i].place.w;
  let fold = (s + 0.05 * sin(s * 23.0 + own * 30.0)) * TAU * ${f(L.folds)} + own * TAU - time * 0.7;
  let loose = u * u * width * medusas[i].limbs.x;
  let wave = 0.5 * sin(fold) + 0.36 * sin(fold * 2.7 + own * 5.0) * u + 0.2 * sin(fold * 5.3 + own * 11.0 + time * 0.5) * u * u;
  let slide = 0.5 * cos(fold) + 0.3 * cos(fold * 2.7 + own * 5.0) * u + 0.16 * cos(fold * 5.3 + own * 11.0 + time * 0.5) * u * u;
  let reach = u * width * (1.0 + 0.2 * cos(fold * 2.0) * u + 0.1 * sin(fold * 5.3) * u);
  return bend.at + away * reach + aside * loose * wave + bend.along * loose * slide;
}

struct WingOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) spot: vec2f,
  @location(3) @interpolate(flat) which: vec2u,
  @location(4) shaft: vec3f,
}

@vertex
fn wingVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> WingOut {
  let i = instance / (ARMS * WINGS);
  let limb = instance % (ARMS * WINGS);
  let strand = limb / WINGS;
  let wing = limb % WINGS;
  let s = f32(vertex / ${WING_GRID.across + 1}u) / ${f(WING_GRID.along)};
  let u = pow(max(f32(vertex % ${WING_GRID.across + 1}u) / ${f(WING_GRID.across)}, 0.0), 0.8);
  let at = wingAt(i, strand, wing, s, u);
  let down = wingAt(i, strand, wing, s + 0.0008, u) - at;
  let across = wingAt(i, strand, wing, s, u + 0.04) - at;
  var out: WingOut;
  out.world = at;
  out.clip = frame.viewProjection * vec4f(at, 1.0);
  out.normal = normalize(cross(down, across) + vec3f(1e-9));
  out.spot = vec2f(s, u);
  out.which = vec2u(i, limb);
  out.shaft = shaftOn(at);
  return out;
}

@fragment
fn wingFragment(in: WingOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let body = medusas[in.which.x];
  let view = normalize(frame.camera.xyz - in.world);
  var n = normalize(in.normal);
  n *= sign(dot(n, view) + 1e-5);
  let facing = clamp(dot(n, view), 0.0, 1.0);
  let s = in.spot.x;
  let u = in.spot.y;
  let grain = textureSampleLevel(cells, cellSampler, vec3f(s * body.shape.z * 1.9, u * 0.5, f32(in.which.y) * 0.17), 0.0);
  let lace = smoothstep(0.0, 0.16, 1.0 - u + 0.12 * (grain.b - 0.45));
  let tint = mix(mix(body.armRoot.rgb, body.armMiddle.rgb, smoothstep(0.04, 0.34, s)), body.armTip.rgb, smoothstep(0.3, 0.78, s));
  let away = distance(in.world, heartOf(in.which.x)) / body.place.w;
  let warmth = body.heart.rgb * exp(-away * away * 1.5);
  let through = 1.0 - facing;
  let veins = smoothstep(0.35, 0.75, grain.g) * (1.0 - u);
  let edge = smoothstep(0.72, 1.0, u);
  let above = 0.5 + 0.5 * dot(n, body.axis.xyz);
  let shaded = mix(0.4, 1.0, smoothstep(0.0, 0.9, u));
  let fades = shaded * (1.0 - 0.45 * smoothstep(0.35, 1.0, s));
  var light = tint * (0.05 + 0.1 * above + 0.3 * through * through + 0.12 * veins) + warmth * (0.08 + 0.12 * above);
  light += (tint * 1.6 + body.rim.rgb * 0.16) * edge * (0.15 + 0.9 * grain.b);
  light += ${vec3(L.moonlight)} * 0.05 * above;
  light += in.shaft * scattered(view) * tint / max(max(tint.r, tint.g), tint.b) * ${f(L.armsInShaft)} * (0.4 + 0.8 * through + edge);
  let cover = clamp(0.12 + 0.22 * (1.0 - u) + 0.42 * through, 0.0, 0.92) * lace * (1.0 - 0.45 * smoothstep(0.5, 1.0, s));
  return vec4f(light * fades * lace * body.look.y, cover * body.look.y);
}

struct ThreadOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) spot: vec3f,
  @location(2) @interpolate(flat) which: vec2u,
}

@vertex
fn threadVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> ThreadOut {
  let i = instance / THREADS;
  let strand = ARMS + instance % THREADS;
  let s = f32(vertex >> 1u) / ${f(THREAD_GRID.along)};
  let aside = f32(vertex & 1u) * 2.0 - 1.0;
  let bend = bendAt((i * STRANDS + strand) * KNOTS, s);
  let toEye = normalize(frame.camera.xyz - bend.at);
  let own = medusas[i].place.w * ${f(L.threadWidth)} * (0.55 + 0.9 * chance(strand, 5.0)) * (1.0 - 0.72 * s);
  let wide = max(own, metresPerPixel(bend.at) * ${f(L.threadLeastPixels)});
  var out: ThreadOut;
  out.world = bend.at + normalize(cross(bend.along, toEye)) * aside * wide;
  out.clip = frame.viewProjection * vec4f(out.world, 1.0);
  out.spot = vec3f(aside, s, min(own / wide, 1.0));
  out.which = vec2u(i, strand);
  return out;
}

@fragment
fn threadFragment(in: ThreadOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let body = medusas[in.which.x];
  let s = in.spot.y;
  let full = 1.0 - in.spot.x * in.spot.x;
  let beads = pow(max(0.5 + 0.5 * sin(s * (170.0 + 60.0 * chance(in.which.y, 9.0))), 0.0), 6.0);
  let tint = mix(body.thread.rgb + body.veil.rgb * 0.35, body.thread.rgb * 0.7 + body.rim.rgb * 0.3, smoothstep(0.0, 0.5, s));
  let fades = (1.0 - smoothstep(0.55, 1.0, s)) * (0.45 + 0.75 * chance(in.which.y, 11.0));
  let light = tint * (0.55 + 0.75 * beads) * full * fades * in.spot.z;
  return vec4f(light * body.look.y, 0.4 * full * fades * in.spot.z * body.look.y);
}

struct GlowOut {
  @builtin(position) clip: vec4f,
  @location(0) spot: vec2f,
  @location(1) @interpolate(flat) light: vec3f,
}

fn cornerOf(vertex: u32) -> vec2f {
  return vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0;
}

fn facingEye(centre: vec3f, corner: vec2f, reach: f32, up: vec3f) -> vec3f {
  let toEye = normalize(frame.camera.xyz - centre);
  let across = normalize(cross(up, toEye) + vec3f(1e-6));
  return centre + (across * corner.x + cross(toEye, across) * corner.y) * reach;
}

@vertex
fn moteVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> GlowOut {
  let i = instance / MOTES;
  let mote = instance % MOTES;
  let body = medusas[i];
  let time = body.look.z;
  let a = chance(mote, 1.0);
  let b = chance(mote, 2.0);
  let c = chance(mote, 4.0);
  let turn = a * TAU + time * 0.05 * (0.4 + b);
  let far = 0.35 + 2.0 * sqrt(c);
  var centre = body.place.xyz + axesOf(i) * vec3f(far * cos(turn), 1.5 - 6.4 * b + 0.2 * sin(time * 0.3 + a * 40.0), far * sin(turn)) * body.place.w;
  let isOnFrill = f32(mote) < ${f(L.moteOnFrills)} * f32(MOTES);
  if (isOnFrill) {
    centre = wingAt(i, mote % ARMS, (mote / ARMS) % WINGS, 0.04 + 0.9 * b, 0.9);
  }
  let bright = c * c * c;
  let own = body.place.w * ${f(L.moteSize)} * (0.35 + bright);
  let wide = max(own, metresPerPixel(centre) * ${f(L.moteLeastPixels)});
  let twinkle = 0.55 + 0.45 * sin(time * (0.8 + 2.0 * a) + b * 50.0);
  let tint = mix(body.rim.rgb, body.veil.rgb + body.rim.rgb * 0.4, step(0.72, a)) + vec3f(0.12);
  var out: GlowOut;
  out.clip = frame.viewProjection * vec4f(facingEye(centre, cornerOf(vertex), wide * 2.0, body.axis.xyz), 1.0);
  if (cutAway(centre)) {
    out.clip = HIDDEN;
  }
  out.spot = cornerOf(vertex);
  out.light = tint * (0.12 + bright) * twinkle * ${f(L.moteLight)} * (own / wide) * (own / wide) * body.look.y;
  return out;
}

@fragment
fn moteFragment(in: GlowOut) -> @location(0) vec4f {
  let away = length(in.spot);
  let core = 1.0 - smoothstep(0.0, 0.5, away);
  let around = max(1.0 - away, 0.0);
  return vec4f(in.light * (core + 0.18 * around * around), 0.0);
}

@vertex
fn haloVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) i: u32) -> GlowOut {
  let body = medusas[i];
  let centre = body.place.xyz - body.axis.xyz * body.place.w * 0.15;
  var out: GlowOut;
  out.clip = frame.viewProjection * vec4f(facingEye(centre, cornerOf(vertex), body.place.w * ${f(L.haloReach)}, body.axis.xyz), 1.0);
  if (cutAway(centre)) {
    out.clip = HIDDEN;
  }
  out.spot = cornerOf(vertex);
  out.light = (body.veil.rgb * 0.7 + body.rim.rgb * 0.45) * ${f(L.halo)} * (0.8 + 0.4 * squeezeAt(body.axis.w - 0.08)) * body.look.y;
  return out;
}

@fragment
fn haloFragment(in: GlowOut) -> @location(0) vec4f {
  let inside = max(1.0 - dot(in.spot, in.spot), 0.0);
  return vec4f(in.light * inside * inside * inside, 0.0);
}
`;
}
