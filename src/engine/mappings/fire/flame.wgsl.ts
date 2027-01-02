/** @central One fire for everything that burns, drawn as an animated film draws it: large curling tongues with a clear outline, which split, pinch off and vanish, in a few steps of colour from a pale heart to a deep red rim. Flames that stand close are one body of fire. `fireSeen` walks a ray through such a body and asks at each step how deep inside the fire it is; the deepest place it meets decides the colour, so the edge stays sharp without many steps. What is large moves first and what is small follows: one swirl carries the tongues, the tongues carry the licks, and each layer fades before a pixel can no longer hold it. `flameBehindGlass` is the same fire for a lamp that paints its own glass, asked for upright in the room of the lamp. Whoever takes this brings `flameNoise4(at, smooth)`, which gives a slope in xyz and a height in w, the smoother the less fine grain it keeps, and says where its flames are kept. */
import { FIRE_COLOURS, FIRE_LAYERS, FIRE_STEPS, FLAME } from './fire-grammar.ts';

const f = (value: number): string => value.toFixed(5);
const vec3 = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;
const pair = ([from, to]: readonly [number, number]): string => `${f(from)}, ${f(to)}`;
const { swirl, tongues, licks } = FIRE_LAYERS;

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
}

struct FireBody {
  middle: vec4f,
  half: vec4f,
  made: vec4f,
  flow: vec4f,
}

struct FireFelt {
  full: f32,
  hot: f32,
  high: f32,
  edge: f32,
  wild: f32,
}

var<private> fireGrown: vec2f = vec2f(1.0);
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
  return InFire((1.0 - away / max(round, wide * 0.1)) * flame.lean.w, high, away - round - wide * ${f(FLAME.strays)});
}

fn fireAt(body: FireBody, rises: vec3f, at: vec3f, seconds: f32, pixel: f32) -> InFire {
  let tall = body.made.z * fireGrown.y;
  let wild = smoothstep(${pair(FLAME.wildFrom)}, tall);
  let streams = normalize(rises + body.flow.xyz);
  let speed = ${f(FLAME.risesBy)} * sqrt(max(tall, 0.02));
  let off = at - body.middle.xyz;
  let flows = off - streams * (dot(off, streams) * ${f(1 - FLAME.stretched)});
  let first = body.middle.w * vec3f(7.3, 3.1, 5.7);
  let swirl = flameNoise4((flows * ${f(swirl.cells)} - streams * seconds * speed * ${f(swirl.rises * swirl.cells * FLAME.stretched)}) / tall + first, ${f(swirl.smooth)});
  let level = swirl.xyz - rises * dot(swirl.xyz, rises);
  let carried = (level * ${f(swirl.strength)} + cross(rises, level) * ${f(swirl.curls)}) * wild;
  var fire = InFire(-9.0, 0.0, 9.0);
  for (var nth = u32(body.made.x); nth < u32(body.made.x + body.made.y); nth++) {
    if ((fireMet & fireBit(nth - u32(body.made.x))) == 0u) {
      continue;
    }
    let gas = gasOf(${flameNth}, rises, at, carried);
    let joins = clamp(0.5 + 0.5 * (gas.full - fire.full) / ${f(FLAME.joins)}, 0.0, 1.0);
    fire = InFire(mix(fire.full, gas.full, joins) + ${f(FLAME.joins)} * joins * (1.0 - joins), mix(fire.high, gas.high, joins), min(fire.apart, gas.apart));
  }
  if (wild <= 0.0 || fire.full < ${f(FLAME.coldBelow)}) {
    return fire;
  }
  let drift = flows + carried * tall * 0.35 * fire.high;
  let tongue = flameNoise4((drift * ${f(tongues.cells)} - streams * seconds * speed * ${f(tongues.rises * tongues.cells * FLAME.stretched)}) / tall + first.zxy, ${f(tongues.smooth)});
  let fine = smoothstep(1.0, 2.0, tall / (pixel * ${f(licks.cells * licks.fadesUnder)}));
  var lick = 0.0;
  if (fine > 0.0) {
    lick = flameNoise4((drift * ${f(licks.cells)} - streams * seconds * speed * ${f(licks.rises * licks.cells * FLAME.stretched)}) / tall + first.yzx, ${f(licks.smooth)}).w * fine;
  }
  let cusps = 1.0 - ${f(FLAME.cusps)} * abs(tongue.w);
  let torn = (cusps - ${f(FLAME.gaps)}) * ${f(tongues.strength)} + lick * ${f(licks.strength)};
  fire.full += wild * (torn * (${f(FLAME.tearsFrom)} + fire.high) - ${f(FLAME.thins)} * fire.high * fire.high - ${f(FLAME.hugs)} * (1.0 - smoothstep(0.0, 0.25, fire.high)));
  return fire;
}

fn fireShown(felt: FireFelt) -> vec4f {
  var colour = ${vec3(FIRE_COLOURS.rim)};
${FIRE_STEPS.map(({ colour, from, over, gain }) => `  colour = mix(colour, ${vec3(FIRE_COLOURS[colour].map((channel) => channel * gain))}, smoothstep(${f(from)}, ${f(from + over)}, felt.hot));`).join('\n')}
  let rooted = (1.0 - smoothstep(0.02, 0.3, felt.high)) * (1.0 - felt.wild);
  colour = mix(colour, ${vec3(FIRE_COLOURS.root)} * 0.5, rooted);
  let shown = smoothstep(0.0, felt.edge, felt.full);
  let glow = ${vec3(FIRE_COLOURS.body)} * max(exp(min(felt.full, 0.0) * ${f(FLAME.halo.falls)}) - ${f(Math.exp(FLAME.coldBelow * FLAME.halo.falls))}, 0.0) * ${f(FLAME.halo.gain)} * (1.0 - shown) * (1.0 - 0.7 * felt.high);
  return vec4f(colour * shown + glow, shown * mix(${f(FLAME.hides[0])}, ${f(FLAME.hides[1])}, felt.wild));
}

fn fireBefore(body: FireBody, rises: vec3f, eye: vec3f, way: vec3f, on: f32, solid: f32, seconds: f32, pixel: f32) -> InFire {
  var fire = fireAt(body, rises, eye + way * on, seconds, pixel);
  let wide = body.half.w * fireGrown.x;
  fire.full -= max(on - solid, 0.0) / wide * ${f(FLAME.wraps.thins)};
  fire.full -= (1.0 - smoothstep(0.0, wide * ${f(FLAME.veils.within)}, solid - on)) * ${f(FLAME.veils.thins)} * body.made.w;
  return fire;
}

fn fireFelt(body: FireBody, rises: vec3f, eye: vec3f, way: vec3f, through: FireSpan, solid: f32, pixel: f32, seconds: f32) -> FireFelt {
  let wide = body.half.w * fireGrown.x;
  let tall = body.made.z * fireGrown.y;
  let wild = smoothstep(${pair(FLAME.wildFrom)}, tall);
  let none = FireFelt(-9.0, -9.0, 0.0, 1.0, wild);
  let met = fireMeets(body, rises, eye, way, through);
  if (min(met.far, solid) <= met.near) {
    return none;
  }
  let most = i32(mix(${f(FLAME.steps[0])}, ${f(FLAME.steps[1])}, clamp(tall / (pixel * 60.0), 0.0, 1.0)));
  var wraps = 0.0;
  if (solid < met.far && body.made.w < 0.5) {
    wraps = wide * ${f(FLAME.wraps.within)} * smoothstep(${pair(FLAME.wraps.from)}, fireAt(body, rises, eye + way * solid, seconds, pixel).full);
  }
  let span = FireSpan(met.near, min(met.far, solid + wraps));
  let least = max(wide * ${f(FLAME.stride)}, (span.far - span.near) / f32(most) * 0.5);
  var deepest = InFire(-9.0, 0.0, 9.0);
  var on = span.near + least * 0.5;
  var deepestOn = on;
  for (var step = 0; step < most; step++) {
    if (on > span.far) {
      break;
    }
    let fire = fireBefore(body, rises, eye, way, on, solid, seconds, pixel);
    if (fire.full > deepest.full) {
      deepest = fire;
      deepestOn = on;
    }
    on += max(least * clamp(${f(FLAME.looksNear)} - fire.full, ${f(FLAME.looksNear)}, 1.6), fire.apart * 0.45);
  }
  var reach = least * 0.8;
  for (var look = 0; look < ${2 * FLAME.looksCloser}; look++) {
    let near = clamp(deepestOn + select(-reach, reach, (look & 1) == 1), span.near, span.far);
    let fire = fireBefore(body, rises, eye, way, near, solid, seconds, pixel);
    if (fire.full > deepest.full) {
      deepest = fire;
      deepestOn = near;
    }
    reach *= select(1.0, 0.5, (look & 1) == 1);
  }
  deepest.full *= mix(1.0, ${f(FLAME.haloOnBodies)}, body.made.w * step(solid, through.far) * step(deepest.full, 0.0));
  return FireFelt(deepest.full, deepest.full - deepest.high * ${f(FLAME.cools)} * wild, deepest.high, mix(${f(FLAME.softCalm)}, ${f(FLAME.softWild)}, wild) + pixel / wide * 0.7, wild);
}

fn fireSeen(body: FireBody, rises: vec3f, eye: vec3f, way: vec3f, through: FireSpan, solid: f32, pixel: f32, seconds: f32) -> vec4f {
  return fireShown(fireFelt(body, rises, eye, way, through, solid, pixel, seconds));
}
`;

export const FLAME_WGSL = `${FLAME_STRUCT_WGSL}${flameWgsl('flames[nth]')}`;

export const SMALL_FIRE_WGSL = `
fn packedFire(felt: FireFelt, solid: f32) -> vec4f {
  return vec4f(max(vec2f(felt.full, felt.hot), vec2f(${f(FLAME.coldest)})), felt.edge, solid);
}

fn fireBetween(near: array<vec4f, 4>, on: vec2f, solid: f32) -> vec4f {
  var felt = vec3f(0.0);
  var weighed = 1e-9;
  for (var nth = 0; nth < 4; nth++) {
    let one = near[nth];
    let share = select(1.0 - on, on, vec2<bool>((nth & 1) == 1, (nth & 2) == 2));
    let apart = abs(one.w - solid) / max(min(one.w, solid), 1e-3);
    let weight = (share.x * share.y + 1e-4) / (${f(FLAME.sameSurface)} + apart) * step(1e-6, one.w);
    felt += one.xyz * weight;
    weighed += weight;
  }
  felt /= weighed;
  return fireShown(FireFelt(felt.x, felt.y, 0.5, max(felt.z, 1e-3), 1.0));
}
`;

export const GLASS_FLAME_WGSL = `${FLAME_STRUCT_WGSL}
var<private> glassFlame: Flame;
${flameWgsl('glassFlame')}
fn flameBehindGlass(foot: vec3f, size: vec2f, eye: vec3f, way: vec3f, pixel: f32, seconds: f32, own: f32) -> vec3f {
  let rises = vec3f(0.0, 1.0, 0.0);
  let room = size.x * ${f(FLAME.foot + FLAME.swells)};
  glassFlame = Flame(vec4f(foot, size.x), vec4f(foot + rises * size.x * 0.5, size.y), vec4f(0.0, 0.0, 0.0, 1.0), vec4f(0.0));
  let body = FireBody(vec4f(foot + rises * (size.y - room) * 0.5, own), vec4f(room, (size.y + room) * 0.5, room, size.x), vec4f(0.0, 1.0, size.y, 0.0), vec4f(0.0));
  let span = fireSpan(body, rises, eye, way);
  if (span.far <= span.near) {
    return vec3f(0.0);
  }
  return fireSeen(body, rises, eye, way, span, 1e4, pixel, seconds).rgb;
}
`;
