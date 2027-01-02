/** @central One fire for everything that burns, soft and see-through as the flame of spirit: thin veils that fold into each other, blue and violet at the foot and the edges, with an orange tongue inside that reddens and fades at its tip. Flames that stand close are one body of fire. `fireSeen` walks a ray through such a body and adds up the light of every fold it crosses. A fold is the place where a slow noise passes through nought, so its light between two steps is known exactly and a few steps are enough; where the ray runs along a fold it gathers more, and that is the pale crease. One swirl carries the whole flame and decides which parts of it climb. The flow stretches with height as the gas speeds up (`edgeAge`, fire-laws.ts), and each puff swells and necks it. A fire near the eye burns in real air instead: whoever draws it says through `carriedShare`, `carriedFire` and `carriedSpan` how much of it the fluid holds, and the two are blended; `NOT_CARRIED_WGSL` is for whoever has no fluid. `flameBehindGlass` is the same fire for a lamp that paints its own glass, asked for upright in the room of the lamp. Large fires may be walked in a smaller picture, which `fireBetween` enlarges without crossing the edge of a thing. Whoever takes this brings `flameNoise4(at, smooth)`, which gives a slope in xyz and a height in w, the smoother the less fine grain it keeps, and says where its flames are kept. */
import { FIRE_COLOURS, FIRE_LAYERS, FLAME, VEIL_LIGHT as V } from './fire-grammar.ts';
import { FIRE_LAWS as LAW } from './fire-laws.ts';

const f = (value: number): string => value.toFixed(5);
const vec3 = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;
const pair = ([from, to]: readonly [number, number]): string => `${f(from)}, ${f(to)}`;
const { swirl, folds } = FIRE_LAYERS;

const FLAME_STRUCT_WGSL = `
struct Flame {
  root: vec4f,
  tip: vec4f,
  lean: vec4f,
  traits: vec4f,
}
`;

const flameWgsl = (flameNth: string): string => `
struct InFire {
  full: f32,
  high: f32,
  apart: f32,
  fold: f32,
}

struct FireBody {
  middle: vec4f,
  half: vec4f,
  made: vec4f,
  stands: vec4f,
  grown: vec4f,
}

var<private> fireGrown: vec2f = vec2f(1.0);
var<private> fireWay: vec3f;
var<private> fireMet: u32 = 0xffffffffu;

struct FireSpan {
  near: f32,
  far: f32,
}

fn fireAlong(rises: vec3f) -> vec3f {
  return normalize(cross(rises, select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.0, 1.0), abs(rises.x) > 0.7)));
}

fn fireSpan(body: FireBody, rises: vec3f, eye: vec3f, way: vec3f) -> FireSpan {
  let along = fireAlong(rises);
  let aside = cross(along, rises);
  let off = eye - body.middle.xyz;
  let stands = vec3f(dot(off, along), dot(off, rises), dot(off, aside));
  let raw = vec3f(dot(way, along), dot(way, rises), dot(way, aside));
  let slope = select(vec3f(-1.0), vec3f(1.0), raw >= vec3f(0.0)) * max(abs(raw), vec3f(1e-6));
  let one = (-body.half.xyz - stands) / slope;
  let other = (body.half.xyz - stands) / slope;
  let near = min(one, other);
  let far = max(one, other);
  return FireSpan(max(max(near.x, near.y), max(near.z, 0.0)), min(far.x, min(far.y, far.z)));
}

fn fireBit(nth: u32) -> u32 {
  return 1u << min(nth, 31u);
}

fn fireMeets(body: FireBody, rises: vec3f, eye: vec3f, way: vec3f, through: FireSpan) -> FireSpan {
  var met = FireSpan(through.far, through.near);
  fireMet = 0u;
  let first = u32(body.made.x);
  for (var nth = first; nth < first + u32(body.made.y); nth++) {
    let flame = ${flameNth};
    let line = flame.tip.xyz - flame.root.xyz;
    let climbs = dot(line, rises);
    let tall = flame.tip.w * fireGrown.y;
    let bends = (flame.lean.xyz + flame.traits.yzw) * 0.5 * tall;
    let wide = flame.root.w * fireGrown.x * ${f(FLAME.meets.wide)} + length(line - climbs * rises) * 0.5 + tall * (${f(FLAME.meets.sways)} + ${f(FLAME.meets.bends)} * length(flame.lean.xyz - flame.traits.yzw));
    let stem = rises * (abs(climbs) + tall) + bends;
    let middle = (flame.root.xyz + flame.tip.xyz) * 0.5 + (rises * tall + bends) * 0.5 - eye;
    let along = dot(middle, way);
    let aside = middle - way * along;
    let leans = stem - way * dot(stem, way);
    let on = clamp(dot(aside, leans) / max(dot(leans, leans), 1e-9), -0.5, 0.5);
    let reach = length(stem) * 0.5 + wide;
    if (length(aside - leans * on) < wide) {
      fireMet |= fireBit(nth - first);
      met = FireSpan(min(met.near, along - reach), max(met.far, along + reach));
    }
  }
  return FireSpan(max(met.near, through.near), min(met.far, through.far));
}

fn edgeAge(body: FireBody, height: f32) -> f32 {
  let steady = min(height, body.grown.y);
  return (2.0 * sqrt(steady) + (height - steady) / sqrt(body.grown.y)) / ${f(LAW.climbs * LAW.edge)};
}

fn puffsSince(body: FireBody, seconds: f32) -> f32 {
  return seconds * body.stands.w;
}

fn gasOf(flame: Flame, rises: vec3f, at: vec3f, carried: vec3f) -> InFire {
  let line = flame.tip.xyz - flame.root.xyz;
  let off = at - flame.root.xyz;
  let climbs = dot(line, rises);
  let square = dot(line, line);
  let flat = square - climbs * climbs;
  let level = (dot(off, line) - climbs * dot(off, rises)) / max(flat, 1e-7);
  let beside = dot(off, line) / max(square, 1e-7);
  let left = off - line * clamp(select(level, beside, flat < square * 0.06 + 1e-7), 0.0, 1.0);
  let tall = flame.tip.w * fireGrown.y;
  let wide = flame.root.w * fireGrown.x;
  let high = clamp(dot(left, rises) / tall, 0.0, 1.0);
  let bent = (mix(flame.lean.xyz, flame.traits.yzw, high) + carried) * high * tall;
  let away = length(left - rises * high * tall - bent + rises * dot(bent, rises));
  let round = wide * (${f(FLAME.foot)} + ${f(FLAME.swells)} * high) * (1.0 - high * high);
  return InFire((1.0 - away / max(round, wide * 0.1)) * flame.lean.w, high, away - round - wide * ${f(FLAME.strays)}, 1.0);
}

fn flowingFire(body: FireBody, rises: vec3f, at: vec3f, seconds: f32) -> InFire {
  let tall = body.made.z;
  let wild = smoothstep(${pair(FLAME.wildFrom)}, tall * fireGrown.y);
  let puffed = puffsSince(body, seconds);
  let off = (at - body.stands.xyz) / body.grown.x;
  let along = dot(off, rises);
  let left = puffed - edgeAge(body, max(along * body.grown.x, 0.0) + ${f(FLAME.footBelow)}) * body.stands.w;
  let flows = off - rises * (along + left * ${f(FLAME.cellsInPuff / swirl.cells)});
  let first = body.middle.w * vec3f(7.3, 3.1, 5.7);
  let swirl = flameNoise4(flows * ${f(swirl.cells)} + first, ${f(swirl.smooth)});
  let level = swirl.xyz - rises * dot(swirl.xyz, rises);
  let carried = (level * ${f(swirl.strength)} + cross(rises, level) * ${f(swirl.curls)}) * wild;
  var fire = InFire(-9.0, 0.0, 9.0, 1.0);
  for (var nth = u32(body.made.x); nth < u32(body.made.x + body.made.y); nth++) {
    if ((fireMet & fireBit(nth - u32(body.made.x))) == 0u) {
      continue;
    }
    let gas = gasOf(${flameNth}, rises, at, carried);
    let joins = clamp(0.5 + 0.5 * (gas.full - fire.full) / ${f(FLAME.joins)}, 0.0, 1.0);
    fire = InFire(mix(fire.full, gas.full, joins) + ${f(FLAME.joins)} * joins * (1.0 - joins), mix(fire.high, gas.high, joins), min(fire.apart, gas.apart), 1.0);
  }
  if (wild <= 0.0 || fire.full < ${f(FLAME.coldBelow)}) {
    return fire;
  }
  let drift = flows + carried * ${f(folds.follows)} * fire.high;
  fire.fold = mix(1.0, flameNoise4(drift * ${f(folds.cells)} + first.zxy, ${f(folds.smooth)}).w, wild);
  let ring = sin(left * ${f(2 * Math.PI)} + body.middle.w * 6.0);
  fire.full += wild * ring * ${f(LAW.swings)} * smoothstep(0.1, 0.7, fire.high);
  fire.full += wild * fire.high * (swirl.w * ${f(FLAME.climbs)} - ${f(FLAME.thins)} * fire.high) - wild * ${f(FLAME.ends.by)} * smoothstep(${pair(FLAME.ends.over)}, fire.high);
  return fire;
}

fn fireAt(body: FireBody, rises: vec3f, at: vec3f, seconds: f32) -> InFire {
  let share = carriedShare();
  if (share <= 0.0) {
    return flowingFire(body, rises, at, seconds);
  }
  let carried = carriedFire(at);
  if (share >= 1.0) {
    return carried;
  }
  let flowing = flowingFire(body, rises, at, seconds);
  return InFire(mix(flowing.full, carried.full, share), mix(flowing.high, carried.high, share), min(flowing.apart, carried.apart), mix(flowing.fold, carried.fold, share));
}

fn fireWithin(body: FireBody, rises: vec3f, eye: vec3f, way: vec3f, through: FireSpan) -> FireSpan {
  let share = carriedShare();
  if (share <= 0.0) {
    return fireMeets(body, rises, eye, way, through);
  }
  let carried = carriedSpan(eye, way);
  let within = FireSpan(max(carried.near, through.near), min(carried.far, through.far));
  if (share >= 1.0) {
    return within;
  }
  let flowing = fireMeets(body, rises, eye, way, through);
  return FireSpan(min(within.near, flowing.near), max(within.far, flowing.far));
}

fn crossed(one: f32, other: f32, thin: f32) -> f32 {
  let over = other - one;
  let middle = (one + other) * 0.5 / thin;
  let along = thin * (atan(other / thin) - atan(one / thin)) / select(over, 1.0, over == 0.0);
  return select(1.0 / (1.0 + middle * middle), along, abs(over) > thin * 0.02);
}

fn veilLight(before: InFire, now: InFire, wild: f32) -> vec3f {
  let full = (before.full + now.full) * 0.5;
  let high = (before.high + now.high) * 0.5;
  let inside = smoothstep(${pair(V.inside)}, full);
  let fold = crossed(before.fold, now.fold, ${f(V.fold)}) * inside * wild;
  let skin = crossed(before.full - ${f(V.skinAt)}, now.full - ${f(V.skinAt)}, ${f(V.skin)}) * (1.0 - high * 0.6);
  let foot = 1.0 - smoothstep(${pair(V.foot)}, high);
  let warm = smoothstep(${pair(V.warmFrom)}, high) * smoothstep(${pair(V.warmInside)}, full) * (1.0 - smoothstep(${pair(V.fades)}, high) * 0.7);
  let cool = mix(${vec3(FIRE_COLOURS.edge)}, ${vec3(FIRE_COLOURS.root)}, foot);
  let tongue = mix(${vec3(FIRE_COLOURS.body)}, ${vec3(FIRE_COLOURS.tip)}, smoothstep(${pair(V.reddens)}, high));
  let crease = fold * fold * (foot * ${f(V.crease.foot)} + warm * ${f(V.crease.warm)});
  return cool * (fold * ${f(V.gains.fold)} + skin * ${f(V.gains.skin)}) * (1.0 - warm * ${f(V.warmHidesBlue)})
    + tongue * warm * (${f(V.gains.tongue)} + fold * ${f(V.gains.warmFold)})
    + mix(${vec3(FIRE_COLOURS.core)}, ${vec3(FIRE_COLOURS.pale)}, foot) * crease;
}

fn fireBefore(body: FireBody, rises: vec3f, eye: vec3f, way: vec3f, on: f32, solid: f32, seconds: f32) -> InFire {
  var fire = fireAt(body, rises, eye + way * on, seconds);
  let wide = body.half.w * fireGrown.x;
  fire.full -= max(on - solid, 0.0) / wide * ${f(FLAME.wraps.thins)};
  fire.full -= (1.0 - smoothstep(0.0, wide * ${f(FLAME.veils.within)}, solid - on)) * ${f(FLAME.veils.thins)} * body.made.w;
  return fire;
}

fn fireGathered(body: FireBody, rises: vec3f, eye: vec3f, way: vec3f, through: FireSpan, solid: f32, pixel: f32, seconds: f32) -> vec3f {
  let wide = body.half.w * fireGrown.x;
  let tall = body.made.z * fireGrown.y;
  let wild = smoothstep(${pair(FLAME.wildFrom)}, tall);
  let met = fireWithin(body, rises, eye, way, through);
  if (min(met.far, solid) <= met.near) {
    return vec3f(0.0);
  }
  var wraps = 0.0;
  if (solid < met.far && body.made.w < 0.5) {
    wraps = wide * ${f(FLAME.wraps.within)} * smoothstep(${pair(FLAME.wraps.from)}, fireAt(body, rises, eye + way * solid, seconds).full);
  }
  let span = FireSpan(met.near, min(met.far, solid + wraps));
  fireWay = way;
  let carried = carriedShare() > 0.0;
  let most = i32(select(1.0, ${f(FLAME.stepsInTank)}, carried) * mix(${f(FLAME.steps[0])}, ${f(FLAME.steps[1])}, clamp(tall / (pixel * 60.0), 0.0, 1.0)));
  let least = max(wide * ${f(FLAME.stride)}, select((span.far - span.near) / f32(most), 0.0, carried));
  var light = vec3f(0.0);
  var on = span.near;
  var before = fireBefore(body, rises, eye, way, on, solid, seconds);
  for (var step = 1; step < most; step++) {
    let stride = min(max(least, before.apart * ${f(FLAME.trusts)}), span.far - on);
    if (stride <= 0.0) {
      break;
    }
    on += stride;
    let now = fireBefore(body, rises, eye, way, on, solid, seconds);
    if (max(before.full, now.full) > ${f(FLAME.coldBelow)}) {
      light += veilLight(before, now, wild) * stride;
    }
    before = now;
  }
  return light / wide * mix(${f(V.calm)}, ${f(V.wild)}, wild);
}

fn fireOver(light: vec3f) -> vec4f {
  return vec4f(light, 1.0 - exp(-max(light.r, max(light.g, light.b)) * ${f(V.hides)}));
}

fn fireSeen(body: FireBody, rises: vec3f, eye: vec3f, way: vec3f, through: FireSpan, solid: f32, pixel: f32, seconds: f32) -> vec4f {
  return fireOver(fireGathered(body, rises, eye, way, through, solid, pixel, seconds));
}
`;

export const NOT_CARRIED_WGSL = `
fn carriedShare() -> f32 {
  return 0.0;
}

fn carriedFire(at: vec3f) -> InFire {
  return InFire(-9.0, 1.0, 0.0, 1.0);
}

fn carriedSpan(eye: vec3f, way: vec3f) -> FireSpan {
  return FireSpan(0.0, 0.0);
}
`;

export const FLAME_WGSL = `${FLAME_STRUCT_WGSL}${flameWgsl('flames[nth]')}`;

export const SMALL_FIRE_WGSL = `
fn fireBetween(near: array<vec4f, 4>, on: vec2f, solid: f32) -> vec4f {
  var light = vec3f(0.0);
  var weighed = 1e-9;
  for (var nth = 0; nth < 4; nth++) {
    let one = near[nth];
    let share = select(1.0 - on, on, vec2<bool>((nth & 1) == 1, (nth & 2) == 2));
    let apart = abs(one.w - solid) / max(min(one.w, solid), 1e-3);
    let weight = (share.x * share.y + 1e-4) / (${f(FLAME.sameSurface)} + apart) * step(1e-6, one.w);
    light += one.rgb * weight;
    weighed += weight;
  }
  return fireOver(light / weighed);
}
`;

export const GLASS_FLAME_WGSL = `${FLAME_STRUCT_WGSL}
var<private> glassFlame: Flame;
${flameWgsl('glassFlame')}${NOT_CARRIED_WGSL}
fn flameBehindGlass(foot: vec3f, size: vec2f, eye: vec3f, way: vec3f, pixel: f32, seconds: f32, own: f32) -> vec3f {
  let rises = vec3f(0.0, 1.0, 0.0);
  let room = size.x * ${f(FLAME.foot + FLAME.swells)};
  glassFlame = Flame(vec4f(foot, size.x), vec4f(foot + rises * size.x * 0.5, size.y), vec4f(0.0, 0.0, 0.0, 1.0), vec4f(0.0));
  let body = FireBody(vec4f(foot + rises * (size.y - room) * 0.5, own), vec4f(room, (size.y + room) * 0.5, room, size.x), vec4f(0.0, 1.0, size.y, 0.0), vec4f(foot, 0.0), vec4f(size.y, 1.0, 0.0, 0.0));
  let span = fireSpan(body, rises, eye, way);
  if (span.far <= span.near) {
    return vec3f(0.0);
  }
  return fireSeen(body, rises, eye, way, span, 1e4, pixel, seconds).rgb;
}
`;
