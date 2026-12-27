/** @central The plants and creatures of the caves. A plant grows along its own axis, out of the floor, the roof or a wall, strays from its kind as far as CAVE_WILD lets it, leans in slow air and away from the being, and its glowing parts carry the neon of its chamber. Jellies and moths follow a path worked out from the time alone, and make room for the being. A newt stands on its own feet: life/newts.ts says where its spine and the joints of its legs are, and the skin is laid along them here. */
import { NEWT, NEWT_ROW_VECTORS } from '../../life/newts.ts';
import { NEWT_JOINTS } from '../../mesh/cave/cave-growth.ts';
import { CAVE_WILD, CREATURE_KINDS, PLANT_KINDS, type CreatureKind, type PlantKind } from '../../world/cave/cave-life.ts';
import { MEDUSA_SWIRL } from '../../world/cave/medusa-tower.ts';
import { CAVE_COMMON_WGSL } from './cave-common.wgsl.ts';
import { CAVE_LIGHT } from './cave-light.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { f } from './wgsl-values.ts';

export const GROWTH_LOOK = { sway: 0.09, gives: 0.35, givesWithin: 1.1, keepsAway: 1.5, glow: 1.5, warm: [1, 0.46, 0.13], creatureGlow: 1.5, jellyRim: 0.9, lianaStrays: 0.1, lianaVeil: { gone: 1.2, whole: 4 }, sinks: 0.38 } as const;

const plant = (kind: PlantKind): string => f(PLANT_KINDS.indexOf(kind));
const creature = (kind: CreatureKind): string => f(CREATURE_KINDS.indexOf(kind));

export const PLANT_ROW_FLOATS = 16;
export const CREATURE_ROW_FLOATS = 12;

export const CREATURE_PATH_WGSL = `
struct CreatureRow {
  home: vec4f,
  habit: vec4f,
  kind: vec4f,
}

struct Swirl {
  turned: f32,
  share: f32,
}

fn swirlOf(row: CreatureRow) -> Swirl {
  let since = max(cave.swirl.w - max(row.home.y - cave.swirl.y, 0.0) / ${f(MEDUSA_SWIRL.spreads)}, 0.0);
  let begun = min(since / ${f(MEDUSA_SWIRL.gathers)}, 1.0);
  let turned = ${f(MEDUSA_SWIRL.gathers)} * begun * begun * begun * (1.0 - 0.5 * begun) + max(since - ${f(MEDUSA_SWIRL.gathers)}, 0.0);
  return Swirl(turned * ${f(MEDUSA_SWIRL.perSecond)} * row.kind.z, begun * begun * (3.0 - 2.0 * begun));
}

fn swirled(row: CreatureRow, at: vec3f) -> vec3f {
  if (row.kind.z == 0.0 || cave.swirl.w <= 0.0) {
    return at;
  }
  let swirl = swirlOf(row);
  let c = cos(swirl.turned);
  let s = sin(swirl.turned);
  let start = at.xz - cave.swirl.xz;
  let round = vec2f(start.x * c - start.y * s, start.x * s + start.y * c);
  let wave = sin(2.0 * atan2(round.y, round.x)) * ${f(MEDUSA_SWIRL.wave)} * swirl.share;
  return vec3f(cave.swirl.x + round.x, at.y + wave, cave.swirl.z + round.y);
}

fn creaturePath(row: CreatureRow, seconds: f32) -> vec3f {
  let phase = row.habit.z * 6.2832;
  let roams = row.habit.x;
  let pace = row.habit.y;
  let kind = row.kind.x;
  let t = seconds * pace * select(0.42, 0.11, kind == ${creature('jelly')}) + phase * 3.0;
  let bob = select(0.5 * sin(t * 2.3), 0.55 * sin(t * 1.3), kind == ${creature('jelly')});
  return swirled(row, row.home.xyz + vec3f(sin(t) + 0.35 * sin(t * 2.7 + phase), bob, cos(t * 0.83 + phase) + 0.3 * cos(t * 2.1)) * vec3f(roams * 0.7, 1.0, roams * 0.7));
}

fn creatureAt(row: CreatureRow, seconds: f32) -> vec3f {
  if (row.kind.x == ${creature('newt')}) {
    return newtJoints[u32(row.kind.y) * ${NEWT_ROW_VECTORS}u + 4u].xyz;
  }
  let at = creaturePath(row, seconds);
  let start = at - (cave.being.xyz + vec3f(0.0, 1.0, 0.0));
  let level = vec3f(start.x, 0.0, start.z);
  let metres = length(level);
  let push = max(1.0 - metres / ${f(GROWTH_LOOK.keepsAway)}, 0.0) * step(abs(start.y), 2.2);
  return at + level / max(metres, 0.05) * push * push * ${f(GROWTH_LOOK.keepsAway)};
}
`;

export const CAVE_GROWTH_WGSL = `
${CAVE_COMMON_WGSL}
@group(0) @binding(3) var grain: texture_3d<f32>;
@group(0) @binding(4) var grainSampler: sampler;
struct PlantRow {
  at: vec4f,
  look: vec4f,
  light: vec4f,
  along: vec4f,
}
${INTERLEAVED_WGSL}
${CREATURE_PATH_WGSL}
@group(1) @binding(0) var<storage, read> plants: array<PlantRow>;
@group(1) @binding(1) var<storage, read> creatures: array<CreatureRow>;
@group(1) @binding(2) var<storage, read> newtJoints: array<vec4f>;

struct GrowthIn {
  @location(0) at: vec3f,
  @location(1) normal: vec3f,
  @location(2) own: vec2f,
}

struct GrowthOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
  @location(1) normal: vec3f,
  @location(2) shade: vec4f,
  @location(3) light: vec3f,
  @location(4) neon: vec3f,
  @location(5) world: vec3f,
}

fn turnedBy(v: vec3f, turn: f32) -> vec3f {
  let c = cos(turn);
  let s = sin(turn);
  return vec3f(v.x * c + v.z * s, v.y, v.z * c - v.x * s);
}

@vertex
fn plantVertex(in: GrowthIn, @builtin(instance_index) index: u32) -> GrowthOut {
  let row = plants[index];
  let seconds = frame.camera.w;
  let kind = row.light.w;
  let size = row.at.w;
  let isWarm = kind >= ${plant('lantern')};
  let astray = select(${f(CAVE_WILD.amount)}, 0.0, isWarm) * select(1.0, ${f(GROWTH_LOOK.lianaStrays)}, kind == ${plant('liana')});
  let own = fract(sin(row.look.z * vec4f(127.1, 311.7, 74.7, 269.5)) * 4375.85) - 0.5;
  let twist = row.look.x + own.x * ${f(CAVE_WILD.twist)} * astray * in.at.y;
  let grown = in.at * (1.0 + own.yzw * ${f(2 * CAVE_WILD.uneven)} * astray);
  let warp = sin(grown.yzx * ${f(CAVE_WILD.waves)} + own.zwx * 12.0) * ${f(CAVE_WILD.warp)} * astray * min(abs(in.at.y) * 2.0, 1.0);
  let leaning = vec3f(own.w, 0.0, own.y) * ${f(2 * CAVE_WILD.lean)} * astray * in.at.y;
  let along = row.along.xyz;
  let aside = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(along.y) > 0.97);
  let forth = normalize(aside - along * dot(aside, along));
  let stands = mat3x3f(cross(along, forth), along, forth);
  var bent = stands * (turnedBy(grown, twist) + warp + leaning) * size;
  let normal = stands * turnedBy(in.normal, twist);
  let wave = seconds * 0.8 + row.look.z * 6.2832;
  bent += vec3f(sin(wave + bent.y), 0.0, cos(wave * 0.83 + bent.y * 1.3)) * in.own.y * in.own.y * ${f(GROWTH_LOOK.sway)} * min(size, 1.6);
  var local = row.at.xyz + bent;
  let start = local.xz - cave.being.xz;
  let metres = length(start);
  let give = max(1.0 - metres / ${f(GROWTH_LOOK.givesWithin)}, 0.0) * in.own.y * step(abs(local.y - cave.being.y - 0.9), 1.4);
  local += vec3f(start.x, 0.0, start.y) / max(metres, 0.05) * give * ${f(GROWTH_LOOK.gives)};
  let press = (1.0 - smoothstep(0.1, 0.5 * size + 0.25, metres)) * step(abs(row.at.y - cave.being.y), 0.8) * select(0.0, ${f(GROWTH_LOOK.sinks)}, kind == ${plant('cushion')});
  local.y -= (local.y - row.at.y) * press;
  let still = 1.0 - smoothstep(0.3, 1.2, cave.being.w);
  let near = 1.0 - smoothstep(3.0, 6.0, distance(row.at.xyz, cave.being.xyz));
  let breath = 1.0 + 0.12 * sin(wave * 1.4) + select(0.0, 0.45 * near * still * (0.5 + 0.5 * sin(seconds * 1.05)), isWarm);
  let world = caveWorld(local);
  let neon = select(caveNeon(row.look.y), ${`vec3f(${GROWTH_LOOK.warm.map(f).join(', ')})`}, isWarm) * breath;
  return GrowthOut(frame.viewProjection * vec4f(world, 1.0), local, normal, vec4f(in.own.x, row.look.y, kind, in.at.y), row.light.rgb, neon, world);
}

struct Laid {
  at: vec3f,
  normal: vec3f,
}

fn newtSpine(first: u32, index: i32) -> vec3f {
  return newtJoints[first + u32(clamp(index, 0, ${NEWT_JOINTS.spine - 1}))].xyz;
}

fn newtAhead(first: u32, index: i32) -> vec3f {
  let own = clamp(index, 0, ${NEWT_JOINTS.spine - 1});
  return normalize(newtSpine(first, own - 1) - newtSpine(first, own + 1));
}

fn newtSkin(first: u32, up: vec3f, at: vec3f, normal: vec3f, joint: f32, size: f32) -> Laid {
  if (joint < ${f(NEWT_JOINTS.from)}) {
    let along = clamp(joint * ${f(NEWT_JOINTS.spine - 1)}, 0.0, ${f(NEWT_JOINTS.spine - 1)});
    let index = i32(floor(along + 0.001));
    let share = max(along - f32(index), 0.0);
    let ahead = normalize(mix(newtAhead(first, index), newtAhead(first, index + 1), share));
    let side = normalize(cross(up, ahead));
    let over = cross(ahead, side);
    let start = at - vec3f(0.0, 0.075 - 0.02 * joint, 0.5 - joint);
    let middle = mix(newtSpine(first, index), newtSpine(first, index + 1), share);
    return Laid(middle + (side * start.x + over * start.y + ahead * start.z) * size, side * normal.x + over * normal.y + ahead * normal.z);
  }
  let code = u32(round(joint - ${f(NEWT_JOINTS.from)}));
  let leg = first + ${NEWT_JOINTS.spine}u + (code / ${NEWT_JOINTS.each}u) * 3u;
  let part = code % ${NEWT_JOINTS.each}u;
  let hip = newtJoints[leg].xyz;
  let knee = newtJoints[leg + 1u].xyz;
  let foot = newtJoints[leg + 2u];
  let ahead = newtAhead(first, select(${NEWT.legs[0].spineIndex}, ${NEWT.legs[1].spineIndex}, code >= ${2 * NEWT_JOINTS.each}u));
  if (part == 3u) {
    let level = ahead - up * dot(ahead, up);
    let forth = normalize(level + up * foot.w * length(level));
    let side = normalize(cross(up, ahead));
    let hand = select(-1.0, 1.0, dot(foot.xyz - hip, side) > 0.0);
    let over = cross(forth, side);
    return Laid(foot.xyz + (side * hand * at.x + over * at.y + forth * at.z) * size, side * hand * normal.x + over * normal.y + forth * normal.z);
  }
  let shin = foot.xyz - knee;
  let thigh = knee - hip;
  let way = normalize(select(select(shin, foot.xyz - hip, part == 1u), thigh, part == 0u));
  let side = normalize(cross(way, ahead));
  let over = cross(side, way);
  let centre = select(select(foot.xyz + up * 0.01 * size, knee, part == 1u), hip, part == 0u);
  return Laid(centre + (side * at.x + over * at.z) * size, side * normal.x + over * normal.z);
}

@vertex
fn creatureVertex(in: GrowthIn, @builtin(instance_index) index: u32) -> GrowthOut {
  let row = creatures[index];
  let seconds = frame.camera.w;
  let kind = row.kind.x;
  let size = row.home.w;
  if (kind == ${creature('newt')}) {
    let laid = newtSkin(u32(row.kind.y) * ${NEWT_ROW_VECTORS}u, row.home.xyz, in.at, in.normal, in.own.y, size);
    let ripple = 0.8 + 0.5 * sin((seconds * row.habit.y + row.habit.z * 6.2832) * 2.0 - min(in.own.y, 1.0) * 6.0);
    let world = caveWorld(laid.at);
    return GrowthOut(frame.viewProjection * vec4f(world, 1.0), laid.at, laid.normal, vec4f(in.own.x * ripple, row.habit.w, 100.0 + kind, in.at.y), vec3f(0.05), caveNeon(row.habit.w), world);
  }
  let at = creatureAt(row, seconds);
  let next = creaturePath(row, seconds + 0.25);
  let heading = next - creaturePath(row, seconds - 0.05);
  let turn = atan2(heading.x, heading.z);
  let wave = seconds * row.habit.y + row.habit.z * 6.2832;
  var body = in.at;
  let glow = in.own.x;
  if (kind == ${creature('jelly')}) {
    let beat = sin(wave * 2.1);
    let squeeze = 1.0 + 0.16 * beat * (1.0 - in.own.y * 0.6);
    body = vec3f(body.x * squeeze, body.y * (1.0 - 0.12 * beat), body.z * squeeze);
    body += vec3f(sin(wave * 1.4 + in.at.y * 5.0), 0.0, cos(wave * 1.1 + in.at.y * 4.0)) * 0.16 * in.own.y * in.own.y;
  } else {
    let flap = sin(wave * 26.0) * 0.9 + 0.25;
    let reach = abs(body.x);
    body.y += reach * sin(flap) * step(0.04, reach);
    body.x *= mix(1.0, cos(flap), step(0.04, reach));
  }
  var local = at + turnedBy(body, turn) * size;
  if (row.kind.z > 0.0) {
    let start = at.xz - cave.swirl.xz;
    let behind = vec3f(start.y, 0.0, -start.x) / max(length(start), 0.1);
    local += behind * swirlOf(row).share * in.own.y * in.own.y * size * ${f(MEDUSA_SWIRL.trails)};
  }
  let world = caveWorld(local);
  return GrowthOut(frame.viewProjection * vec4f(world, 1.0), local, turnedBy(in.normal, turn), vec4f(glow, row.habit.w, 100.0 + kind, in.at.y), vec3f(0.05), caveNeon(row.habit.w), world);
}

@fragment
fn growthFragment(in: GrowthOut, @builtin(front_facing) isFront: bool) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let away = cave.eye.xyz - in.local;
  let metres = length(away);
  if (in.shade.z == ${plant('liana')} && smoothstep(${f(GROWTH_LOOK.lianaVeil.gone)}, ${f(GROWTH_LOOK.lianaVeil.whole)}, metres) < interleaved(in.clip.xy, frame.screen.z % 64.0)) {
    discard;
    return vec4f(0.0);
  }
  let view = away / max(metres, 1e-3);
  var n = normalize(in.normal);
  n = select(n, -n, dot(n, view) < 0.0);
  let kind = in.shade.z;
  let depth = in.shade.y;
  let glow = in.shade.x;
  let isCreature = kind >= 100.0;
  let isCrystal = kind == ${plant('crystal')};
  let isStone = kind == ${plant('spire')} || (kind == ${plant('seat')} && glow < 0.05);
  let above = 0.45 + 0.55 * max(n.y, 0.0) + 0.2 * max(-n.y, 0.0);
  let edge = pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 3.0);
  let side = dot(n, normalize(vec3f(0.55, 0.2, 0.8)));
  let bands = textureSampleLevel(grain, grainSampler, in.local * vec3f(0.5, 0.16, 0.5), 0.0);
  let worn = select(1.0, (0.35 + 1.5 * smoothstep(0.3, 0.75, bands.g * 0.6 + bands.b * 0.4)) * (0.62 + 0.38 * side), kind == ${plant('spire')});
  let paint = worn * select(mix(paintOf(depth, 1u), vec3f(0.28), 0.35), vec3f(0.24), isStone);
  var color = inkedLight(paint * intoDark(in.light * ${f(CAVE_LIGHT.gain)}, 0.0) * above * 2.2 + paintOf(depth, 1u) * ${f(CAVE_LIGHT.ambient * 0.5)}, depth, 0.0);
  let own = pow(max(glow, 0.0), 1.7) * ${f(GROWTH_LOOK.glow)} * select(1.0, ${f(GROWTH_LOOK.creatureGlow)}, isCreature);
  let hot = mix(in.neon, vec3f(1.0), 0.28 * smoothstep(0.7, 1.0, glow));
  color += hot * own * ${f(CAVE_LIGHT.neonGain * 0.62)} * select(1.0, 0.0, isStone);
  color += in.neon * edge * select(select(0.05, select(0.35, 0.8, isCrystal), isCreature || isCrystal), ${f(GROWTH_LOOK.jellyRim)}, kind == 100.0 + ${creature('jelly')}) * select(1.0, 0.12, isStone);
  if (isCrystal) {
    let facet = pow(max(dot(reflect(-view, n), normalize(vec3f(0.3, 0.9, 0.2))), 0.0), 9.0);
    color += (in.neon * 0.5 + vec3f(0.25)) * facet * (0.25 + brightnessOf(in.light) * 2.0);
  }
  return vec4f(color, 1.0);
}
`;
