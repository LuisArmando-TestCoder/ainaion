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

var<private> fireGrown: vec2f = vec2f(1.0);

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
    let gas = gasOf(${flameNth}, rises, at, carried);
    let joins = clamp(0.5 + 0.5 * (gas.full - fire.full) / ${f(FLAME.joins)}, 0.0, 1.0);
    fire = InFire(mix(fire.full, gas.full, joins) + ${f(FLAME.joins)} * joins * (1.0 - joins), mix(fire.high, gas.high, joins), min(fire.apart, gas.apart));
  }
  if (wild <= 0.0 || fire.full < ${f(FLAME.coldBelow)}) {
    return fire;
  }
  let drift = flows + carried * tall * 0.35 * fire.high;
  let tongue = flameNoise4((drift * ${f(tongues.cells)} - streams * seconds * speed * ${f(tongues.rises * tongues.cells * FLAME.stretched)}) / tall + first.zxy, ${f(tongues.smooth)});
  let lick = flameNoise4((drift * ${f(licks.cells)} - streams * seconds * speed * ${f(licks.rises * licks.cells * FLAME.stretched)}) / tall + first.yzx, ${f(licks.smooth)}).w * smoothstep(1.0, 2.0, tall / (pixel * ${f(licks.cells * licks.fadesUnder)}));
  let cusps = 1.0 - ${f(FLAME.cusps)} * abs(tongue.w);
  let torn = (cusps - ${f(FLAME.gaps)}) * ${f(tongues.strength)} + lick * ${f(licks.strength)};
  fire.full += wild * (torn * (${f(FLAME.tearsFrom)} + fire.high) - ${f(FLAME.thins)} * fire.high * fire.high - ${f(FLAME.hugs)} * (1.0 - smoothstep(0.0, 0.25, fire.high)));
  return fire;
}

fn fireColour(full: f32, high: f32, wild: f32) -> vec3f {
  let hot = full - high * ${f(FLAME.cools)} * wild;
  var colour = ${vec3(FIRE_COLOURS.rim)};
${FIRE_STEPS.map(({ colour, from, over, gain }) => `  colour = mix(colour, ${vec3(FIRE_COLOURS[colour].map((channel) => channel * gain))}, smoothstep(${f(from)}, ${f(from + over)}, hot));`).join('\n')}
  let rooted = (1.0 - smoothstep(0.02, 0.3, high)) * (1.0 - wild);
  return mix(colour, ${vec3(FIRE_COLOURS.root)} * 0.5, rooted);
}

fn fireBefore(body: FireBody, rises: vec3f, eye: vec3f, way: vec3f, on: f32, solid: f32, seconds: f32, pixel: f32) -> InFire {
  var fire = fireAt(body, rises, eye + way * on, seconds, pixel);
  fire.full -= max(on - solid, 0.0) / (body.half.w * fireGrown.x) * ${f(FLAME.wraps.thins)};
  return fire;
}

fn fireSeen(body: FireBody, rises: vec3f, eye: vec3f, way: vec3f, through: FireSpan, solid: f32, pixel: f32, seconds: f32) -> vec4f {
  let wide = body.half.w * fireGrown.x;
  let tall = body.made.z * fireGrown.y;
  let wild = smoothstep(${pair(FLAME.wildFrom)}, tall);
  let most = i32(mix(${f(FLAME.steps[0])}, ${f(FLAME.steps[1])}, clamp(tall / (pixel * 60.0), 0.0, 1.0)));
  var wraps = 0.0;
  if (solid < through.far && body.made.w < 0.5) {
    wraps = wide * ${f(FLAME.wraps.within)} * smoothstep(${pair(FLAME.wraps.from)}, fireAt(body, rises, eye + way * solid, seconds, pixel).full);
  }
  let span = FireSpan(through.near, min(through.far, solid + wraps));
  let least = max(wide * ${f(FLAME.stride)}, (span.far - span.near) / f32(most) * 0.5);
  var deepest = InFire(-9.0, 0.0, 9.0);
  var on = span.near + least * 0.5;
  var deepestOn = on;
  var haze = 0.0;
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
  let veils = 1.0 - smoothstep(0.0, wide * ${f(FLAME.veils.within)}, solid - deepestOn);
  deepest.full -= veils * ${f(FLAME.veils.thins)} * body.made.w;
  let edge = mix(${f(FLAME.softCalm)}, ${f(FLAME.softWild)}, wild) + pixel / wide * 0.7;
  let shown = smoothstep(0.0, edge, deepest.full);
  let glow = ${vec3(FIRE_COLOURS.body)} * exp(min(deepest.full, 0.0) * ${f(FLAME.halo.falls)}) * ${f(FLAME.halo.gain)} * (1.0 - shown) * (1.0 - 0.7 * deepest.high) * (1.0 - body.made.w * step(solid, through.far));
  return vec4f(fireColour(deepest.full, deepest.high, wild) * shown + glow, shown * mix(${f(FLAME.hides[0])}, ${f(FLAME.hides[1])}, wild));
}
`;

export const FLAME_WGSL = `${FLAME_STRUCT_WGSL}${flameWgsl('flames[nth]')}`;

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
