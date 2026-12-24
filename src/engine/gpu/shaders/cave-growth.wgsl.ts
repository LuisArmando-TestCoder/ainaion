/** @central The plants and creatures of the caves. A plant grows along its own axis, out of the floor, the roof or a wall, strays from its kind as far as CAVE_WILD lets it, leans in slow air and away from the being, and its glowing parts carry the neon of its chamber. A creature follows a path worked out from the time alone, so thousands could live here without the processor ever moving one: newts wander in rings, jellies pulse and drift, moths flutter, and all of them make room for the being. */
import { CAVE_WILD, CREATURE_KINDS, PLANT_KINDS, type CreatureKind, type PlantKind } from '../../world/cave/cave-life.ts';
import { CAVE_COMMON_WGSL, CAVE_LIGHT } from './cave-common.wgsl.ts';
import { f } from './wgsl-values.ts';

export const GROWTH_LOOK = { sway: 0.09, gives: 0.35, givesWithin: 1.1, keepsAway: 1.5, glow: 1.5, warm: [1, 0.46, 0.13], creatureGlow: 1.5 } as const;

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

fn creaturePath(row: CreatureRow, seconds: f32) -> vec3f {
  let phase = row.habit.z * 6.2832;
  let roams = row.habit.x;
  let pace = row.habit.y;
  let kind = row.kind.x;
  if (kind == ${creature('newt')}) {
    let turn = phase + (seconds * 0.22 * pace + 0.55 * sin(seconds * 0.31 * pace + phase)) / roams;
    return row.home.xyz + vec3f(cos(turn), 0.0, sin(turn)) * roams;
  }
  let t = seconds * pace * select(0.42, 0.11, kind == ${creature('jelly')}) + phase * 3.0;
  let bob = select(0.5 * sin(t * 2.3), 0.55 * sin(t * 1.3), kind == ${creature('jelly')});
  return row.home.xyz + vec3f(sin(t) + 0.35 * sin(t * 2.7 + phase), bob, cos(t * 0.83 + phase) + 0.3 * cos(t * 2.1)) * vec3f(roams * 0.7, 1.0, roams * 0.7);
}

fn creatureAt(row: CreatureRow, seconds: f32) -> vec3f {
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
struct PlantRow {
  at: vec4f,
  look: vec4f,
  light: vec4f,
  along: vec4f,
}
${CREATURE_PATH_WGSL}
@group(1) @binding(0) var<storage, read> plants: array<PlantRow>;
@group(1) @binding(1) var<storage, read> creatures: array<CreatureRow>;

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
  let astray = select(${f(CAVE_WILD.amount)}, 0.0, isWarm);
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
  let still = 1.0 - smoothstep(0.3, 1.2, cave.being.w);
  let near = 1.0 - smoothstep(3.0, 6.0, distance(row.at.xyz, cave.being.xyz));
  let breath = 1.0 + 0.12 * sin(wave * 1.4) + select(0.0, 0.45 * near * still * (0.5 + 0.5 * sin(seconds * 1.05)), isWarm);
  let world = caveWorld(local);
  let neon = select(caveNeon(row.look.y), ${`vec3f(${GROWTH_LOOK.warm.map(f).join(', ')})`}, isWarm) * breath;
  return GrowthOut(frame.viewProjection * vec4f(world, 1.0), local, normal, vec4f(in.own.x, row.look.y, kind, in.at.y), row.light.rgb, neon, world);
}

@vertex
fn creatureVertex(in: GrowthIn, @builtin(instance_index) index: u32) -> GrowthOut {
  let row = creatures[index];
  let seconds = frame.camera.w;
  let kind = row.kind.x;
  let size = row.home.w;
  let at = creatureAt(row, seconds);
  let next = creaturePath(row, seconds + 0.25);
  let heading = next - creaturePath(row, seconds - 0.05);
  let turn = atan2(heading.x, heading.z);
  let wave = seconds * row.habit.y + row.habit.z * 6.2832;
  var body = in.at;
  var glow = in.own.x;
  if (kind == ${creature('newt')}) {
    body.x += sin(wave * 5.0 - in.own.y * 5.5) * 0.11 * in.own.y * in.own.y + sin(wave * 5.0) * 0.012;
    glow *= 0.8 + 0.5 * sin(wave * 2.0 - in.own.y * 6.0);
  } else if (kind == ${creature('jelly')}) {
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
  let local = at + turnedBy(body, turn) * size;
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
  let paint = select(mix(paintOf(depth, 1u), vec3f(0.28), 0.35), vec3f(0.3), isStone);
  var color = inkedLight(paint * in.light * above * ${f(2.2 * CAVE_LIGHT.gain)} + paintOf(depth, 1u) * ${f(CAVE_LIGHT.ambient * 0.5)}, depth);
  let own = pow(max(glow, 0.0), 1.7) * ${f(GROWTH_LOOK.glow)} * select(1.0, ${f(GROWTH_LOOK.creatureGlow)}, isCreature);
  let hot = mix(in.neon, vec3f(1.0), 0.28 * smoothstep(0.7, 1.0, glow));
  color += hot * own * ${f(CAVE_LIGHT.neonGain * 0.62)} * select(1.0, 0.0, isStone);
  color += in.neon * edge * select(0.05, select(0.35, 0.8, isCrystal), isCreature || isCrystal) * select(1.0, 0.12, isStone);
  if (isCrystal) {
    let facet = pow(max(dot(reflect(-view, n), normalize(vec3f(0.3, 0.9, 0.2))), 0.0), 9.0);
    color += (in.neon * 0.5 + vec3f(0.25)) * facet * (0.25 + brightnessOf(in.light) * 2.0);
  }
  return vec4f(color, 1.0);
}
`;
