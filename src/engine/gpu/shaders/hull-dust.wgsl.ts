/** @central Light dust round a hull that flies: the air it presses down is the box fluid of the engine in the hull's own frame, pushed by the hull, its lift and the blades of its oars (`hullAirWgsl`). Every speck is carried by that air, sinks slowly, slides off the hull and spreads on the ground or water below (`hullDustWgsl`). `pickColours` takes the lightest colour of each part of the finished picture, and every speck wears one of them. The Doppler effect is worked out, not painted: waves of light leave the hull at a fixed speed and are met where the hull was when they left, so they crowd ahead of it and stretch behind it, and a speck that comes toward the eye turns bluer, one that leaves it redder. */
import { FLOATING_LIGHT_WGSL, TURNED_BY_WGSL } from '../../techniques/index.ts';
import { HULL_DUST } from '../../world/hull-thrust.ts';
import { FRAME } from '../frame-layout.ts';
import { defineStruct } from '../struct-layout.ts';
import { boxFluidWgsl } from './box-fluid.wgsl.ts';
import { CUT_WGSL } from './cut.wgsl.ts';
import { PIXEL_ANGLE_WGSL } from './pixel-angle.wgsl.ts';
import { f, LUMA, vec3 } from './wgsl-values.ts';

const D = HULL_DUST;
export const SPECK_FLOATS = 8;
export const SPECKS_PER_GROUP = 64;
export const PICKED_COLOURS = D.picks.across * D.picks.down;

export const HULL_AIR = defineStruct('HullAir', [
  { name: 'turn', type: 'vec4f' },
  { name: 'at', type: 'vec4f' },
  { name: 'velocity', type: 'vec4f' },
  { name: 'slipstream', type: 'vec4f' },
  { name: 'turning', type: 'vec4f' },
  { name: 'down', type: 'vec4f' },
  { name: 'born', type: 'vec4f' },
  { name: 'pace', type: 'vec4f' },
  { name: 'blades', type: 'array<vec4f, 2>' },
  { name: 'strokes', type: 'array<vec4f, 2>' },
]);

const HULL_FIELD_WGSL = `
fn hullAt(place: vec3f) -> vec4f {
  let share = (place - ${vec3(D.field.least)}) / ${vec3(D.field.most.map((most, axis) => most - D.field.least[axis]!))};
  let outside = length(max(abs(share - 0.5) - 0.5, vec3f(0.0)) * ${vec3(D.field.most.map((most, axis) => most - D.field.least[axis]!))});
  let found = textureSampleLevel(hullField, gridSampler, clamp(share, vec3f(0.0), vec3f(1.0)), 0.0);
  return vec4f(found.xyz / max(length(found.xyz), 1e-3), found.w * ${f(D.field.reach)} + outside);
}
`;

export function hullAirWgsl(): string {
  return `
${HULL_AIR.wgsl}
@group(0) @binding(0) var<storage, read> air: HullAir;
@group(0) @binding(7) var hullField: texture_3d<f32>;

fn slipstreamAt(place: vec3f) -> vec3f {
  return air.slipstream.xyz - cross(air.turning.xyz, place);
}

${boxFluidWgsl(D.fluid)}
${HULL_FIELD_WGSL}
@compute @workgroup_size(4, 4, 4)
fn push(@builtin(global_invocation_id) id: vec3u) {
  let cell = vec3i(id);
  let place = placeOf(cell);
  let hull = hullAt(place);
  let down = air.down.xyz;
  var flow = flowAt(cell) + whirlForce(cell) * SECONDS;
  let underKeel = max(dot(hull.xyz, down), 0.0) * (1.0 - smoothstep(0.05, ${f(D.jet.reach)}, hull.w));
  flow += down * underKeel * air.at.w * ${f(D.jet.pushes)} * SECONDS;
  for (var side = 0; side < 2; side++) {
    let blade = air.blades[side];
    let share = 1.0 - smoothstep(0.4, 1.0, distance(place, blade.xyz) / ${f(D.stroke.reach)});
    flow = mix(flow, air.strokes[side].xyz, share * blade.w);
  }
  flow = mix(flow, -slipstreamAt(place), 1.0 - smoothstep(0.0, CELL.x, hull.w));
  let over = air.down.w - dot(place, down);
  let sinks = max(dot(flow, down), 0.0);
  flow -= down * sinks * (1.0 - smoothstep(0.0, 2.0 * CELL.y, over));
  textureStore(flowOut, cell, vec4f(heldBack(flow), 0.0));
}
`;
}

export function hullDustWgsl(shellPoints: number): string {
  return `
${HULL_AIR.wgsl}
struct Speck {
  at: vec4f,
  speed: vec4f,
}

@group(0) @binding(0) var<storage, read> air: HullAir;
@group(0) @binding(1) var<storage, read_write> specks: array<Speck>;
@group(0) @binding(2) var flowNow: texture_3d<f32>;
@group(0) @binding(3) var hullField: texture_3d<f32>;
@group(0) @binding(4) var gridSampler: sampler;
@group(0) @binding(5) var<storage, read> shell: array<vec4f>;

${TURNED_BY_WGSL}
${HULL_FIELD_WGSL}
fn stirred(value: u32) -> u32 {
  let state = value * 747796405u + 2891336453u;
  let word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}

fn chance(speck: u32, salt: u32) -> f32 {
  return f32(stirred(speck ^ stirred(salt ^ stirred(u32(air.born.z)))) >> 8u) / 16777216.0;
}

fn chances3(speck: u32, salt: u32) -> vec3f {
  return vec3f(chance(speck, salt), chance(speck, salt + 1u), chance(speck, salt + 2u));
}

fn intoHull(way: vec3f) -> vec3f {
  return turnedBy(vec4f(-air.turn.xyz, air.turn.w), way);
}

fn airAt(place: vec3f) -> vec3f {
  let share = (place - ${vec3(D.fluid.least)}) / ${vec3(D.fluid.most.map((most, axis) => most - D.fluid.least[axis]!))};
  let inside = smoothstep(vec3f(0.0), vec3f(0.08), share) * smoothstep(vec3f(0.0), vec3f(0.08), 1.0 - share);
  return turnedBy(air.turn, textureSampleLevel(flowNow, gridSampler, share, 0.0).xyz) * inside.x * inside.y * inside.z;
}

fn bornSpeck(speck: u32, seconds: f32) -> Speck {
  let own = chances3(speck, 1u);
  let loose = chances3(speck, 4u) - 0.5;
  let life = mix(${f(D.lives[0])}, ${f(D.lives[1])}, own.x);
  let side = select(0u, 1u, own.z > 0.5);
  if (own.y < air.born.w && air.blades[side].w > 0.0) {
    let place = air.blades[side].xyz + loose * 0.24;
    let speed = turnedBy(air.turn, air.strokes[side].xyz * 0.6 + loose * 0.7);
    return Speck(vec4f(air.at.xyz + turnedBy(air.turn, place), 0.0), vec4f(speed, life));
  }
  let skin = shell[min(u32(chance(speck, 7u) * ${f(shellPoints)}), ${shellPoints - 1}u)].xyz;
  let near = skin + vec3f(0.0, 0.0, loose.x * 0.12);
  let hull = hullAt(near);
  let place = near + hull.xyz * (${f(D.room)} + 0.05 * own.z);
  let thrown = hull.xyz * 0.35 + air.down.xyz * ${f(D.thrown)} * air.at.w * (0.5 + own.z) + loose * 0.4;
  let speed = air.velocity.xyz + turnedBy(air.turn, thrown);
  return Speck(vec4f(air.at.xyz + turnedBy(air.turn, place) + speed * seconds * chance(speck, 8u), 0.0), vec4f(speed, life));
}

fn offTheHull(speck: Speck) -> Speck {
  let place = intoHull(speck.at.xyz - air.at.xyz);
  let hull = hullAt(place);
  if (hull.w >= ${f(D.room)}) {
    return speck;
  }
  let away = turnedBy(air.turn, hull.xyz);
  let moves = air.velocity.xyz + turnedBy(air.turn, cross(air.turning.xyz, place));
  let into = min(dot(speck.speed.xyz - moves, away), 0.0);
  let pushedOut = min(${f(D.room)} - hull.w, 0.12);
  return Speck(vec4f(speck.at.xyz + away * pushedOut, speck.at.w), vec4f(speck.speed.xyz - away * into * ${f(1 + D.bounces)}, speck.speed.w));
}

fn overTheGround(speck: Speck) -> Speck {
  let away = length(speck.at.xyz);
  let up = speck.at.xyz / max(away, 1.0);
  let least = air.velocity.w + ${f(D.room)};
  if (away >= least) {
    return speck;
  }
  let into = min(dot(speck.speed.xyz, up), 0.0);
  return Speck(vec4f(up * min(least, away + 0.12), speck.at.w), vec4f(speck.speed.xyz - up * into * ${f(1 + D.bounces)}, speck.speed.w));
}

@compute @workgroup_size(${SPECKS_PER_GROUP})
fn drift(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x;
  if (index >= ${D.most}u) {
    return;
  }
  let seconds = air.turning.w;
  if ((index + ${D.most}u - u32(air.born.x)) % ${D.most}u < u32(air.born.y)) {
    specks[index] = bornSpeck(index, seconds);
    return;
  }
  var speck = specks[index];
  if (speck.at.w >= speck.speed.w) {
    return;
  }
  let up = normalize(speck.at.xyz);
  let around = airAt(intoHull(speck.at.xyz - air.at.xyz));
  let wander = (chances3(index, 9u) - 0.5) * ${f(D.wanders)};
  let speed = mix(speck.speed.xyz, around + wander - up * ${f(D.sinks)}, air.pace.x);
  speck = Speck(vec4f(speck.at.xyz + speed * seconds, speck.at.w + seconds), vec4f(speed, speck.speed.w));
  specks[index] = overTheGround(offTheHull(speck));
}
`;
}

export function pickedColoursWgsl(): string {
  const { across, down, taps, lightest } = D.picks;
  return `
${HULL_AIR.wgsl}
@group(0) @binding(0) var<storage, read> air: HullAir;
@group(0) @binding(1) var picture: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> picked: array<vec4f, ${PICKED_COLOURS}>;

@compute @workgroup_size(${PICKED_COLOURS})
fn pickColours(@builtin(global_invocation_id) id: vec3u) {
  let part = vec2f(f32(id.x % ${across}u), f32(id.x / ${across}u));
  let size = vec2f(textureDimensions(picture));
  let shifted = fract(air.born.z * vec2f(0.7548777, 0.5698403));
  var total = vec4f(0.0);
  var light = 0.0;
  for (var tap = 0u; tap < ${taps * taps}u; tap++) {
    let within = (vec2f(f32(tap % ${taps}u), f32(tap / ${taps}u)) + shifted) / ${f(taps)};
    let seen = clamp(textureLoad(picture, vec2i((part + within) / vec2f(${f(across)}, ${f(down)}) * size), 0).rgb, vec3f(0.0), vec3f(12.0));
    let bright = dot(seen, ${LUMA});
    let weight = pow(bright, ${f(lightest)}) + 1e-9;
    total += vec4f(seen * weight, weight);
    light += bright;
  }
  let found = vec4f(total.rgb / total.w, light / ${f(taps * taps)});
  picked[id.x] = mix(picked[id.x], found, air.pace.y);
}
`;
}

export function hullDustLookWgsl(): string {
  const { waves, shift, light } = D;
  return `
${FRAME.wgsl}
${HULL_AIR.wgsl}
struct Speck {
  at: vec4f,
  speed: vec4f,
}

@group(0) @binding(0) var<uniform> frame: Frame;
@group(1) @binding(0) var<storage, read> air: HullAir;
@group(1) @binding(1) var<storage, read> specks: array<Speck>;
@group(1) @binding(2) var<storage, read> picked: array<vec4f, ${PICKED_COLOURS}>;

struct SpeckOut {
  @builtin(position) clip: vec4f,
  @location(0) at: vec2f,
  @location(1) @interpolate(flat) light: vec3f,
}

const HIDDEN = vec4f(0.0, 0.0, -1.0, 1.0);

${CUT_WGSL}
${PIXEL_ANGLE_WGSL}
${FLOATING_LIGHT_WGSL}
fn waveAt(place: vec3f) -> f32 {
  let outward = place - air.at.xyz;
  let pace = length(air.velocity.xyz);
  let moves = air.velocity.xyz * min(1.0, ${f(waves.speed * waves.mostShare)} / max(pace, 1e-4));
  let room = ${f(waves.speed ** 2)} - dot(moves, moves);
  let along = dot(outward, moves);
  let since = (along + sqrt(along * along + room * dot(outward, outward))) / room;
  let crest = 0.5 + 0.5 * cos((air.pace.z - since) * ${f(waves.perSecond * 2 * Math.PI)});
  return pow(crest, ${f(waves.sharp)});
}

fn ownColour(index: u32) -> vec4f {
  let found = picked[(index * 5u + index / 7u) % ${PICKED_COLOURS}u];
  let most = max(found.r, max(found.g, found.b));
  let tint = select(vec3f(0.72, 0.86, 1.0), found.rgb / max(most, 1e-4), most > 2e-3);
  return vec4f(mix(vec3f(1.0), tint, ${f(light.keepsTint)}), found.w);
}

@vertex
fn speckVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> SpeckOut {
  let speck = specks[index];
  let centre = speck.at.xyz;
  let age = speck.at.w;
  let life = speck.speed.w;
  var out: SpeckOut;
  out.clip = HIDDEN;
  if (age >= life || cutAway(centre)) {
    return out;
  }
  let own = fract(f32(index) * 0.6180340);
  let toEye = frame.camera.xyz - centre;
  let far = max(length(toEye), 1e-3);
  let real = mix(${f(D.size[0])}, ${f(D.size[1])}, own * own) * ${f(D.halo)};
  let wide = max(real, far * pixelAngle() * ${f(D.leastPixels)});
  let thinned = real / wide;
  let nears = dot(speck.speed.xyz, toEye) / (far * ${f(shift.speed)});
  let shifted = clamp(nears, -1.0, 1.0) * ${f(shift.reddens)};
  let colour = ownColour(index);
  let twinkle = 1.0 - ${f(light.twinkles)} * (0.5 + 0.5 * sin(air.pace.z * mix(5.0, 13.0, own) + own * 97.0));
  let shown = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.45 * life, life, age)) * smoothstep(0.12, 0.5, far);
  let glow = (${f(light.own)} + ${f(light.ofAround)} * colour.w) * (1.0 - ${f(waves.strength)} * 0.5 + ${f(waves.strength * 1.5)} * waveAt(centre));
  let corner = FACING_CORNERS[vertex];
  out.clip = frame.viewProjection * vec4f(centre + facingEye(toEye / far, normalize(centre), corner) * wide, 1.0);
  out.at = corner;
  out.light = colour.rgb * vec3f(1.0 - shifted, 1.0, 1.0 + shifted) * glow * twinkle * shown * thinned;
  return out;
}

@fragment
fn speckFragment(in: SpeckOut) -> @location(0) vec4f {
  let out = 1.0 - min(dot(in.at, in.at), 1.0);
  let halo = out * out * out;
  let heart = pow(out, 24.0);
  return vec4f(in.light * (0.22 * halo + 1.6 * heart), 0.0);
}
`;
}
