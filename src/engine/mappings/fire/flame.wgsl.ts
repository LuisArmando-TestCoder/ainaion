/** @central One flame for every fire there is. `flameBehindGlass` is the same flame for a lamp that paints its own glass, asked for upright in the room of the lamp. `flameFrame` gives the box a flame stands in, and `flameSeen` walks a ray through it. Each step asks which part of the burning line this spot of gas left and how high it has come since, so the same few lines draw a wick, a log and a burning arm. The gas is torn by three layers of noise that climb with it, more the higher it is and the larger the flame; a flame as small as a candle's stays calm and is blue at its root. Whoever takes it brings `flameNoise(at)`, which repeats and runs from minus one to one. */
import { FIRE_COLOURS, FIRE_LAYERS, FLAME } from './fire-grammar.ts';

const f = (value: number): string => value.toFixed(5);
const vec3 = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;
const layers = Object.values(FIRE_LAYERS);

export const FLAME_WGSL = `
struct Flame {
  root: vec4f,
  tip: vec4f,
  lean: vec4f,
  traits: vec4f,
}

struct FlameFrame {
  middle: vec3f,
  along: vec3f,
  rises: vec3f,
  aside: vec3f,
  half: vec3f,
}

fn flameRises(flame: Flame) -> vec3f {
  return normalize(normalize(flame.root.xyz) + flame.lean.xyz);
}

fn flameFrame(flame: Flame, rises: vec3f) -> FlameFrame {
  let line = flame.tip.xyz - flame.root.xyz;
  let climbs = dot(line, rises);
  let flat = line - rises * climbs;
  let long = length(flat);
  let spare = cross(rises, select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.0, 1.0), abs(rises.x) > 0.7));
  let along = select(normalize(spare), flat / max(long, 1e-6), long > 1e-4);
  let room = flame.root.w * ${f(FLAME.swells)};
  let low = min(climbs, 0.0) - room;
  let high = max(climbs, 0.0) + flame.tip.w;
  return FlameFrame(flame.root.xyz + flat * 0.5 + rises * (low + high) * 0.5, along, rises, cross(along, rises), vec3f(long * 0.5 + room, (high - low) * 0.5, room));
}

fn flameSpan(frame: FlameFrame, eye: vec3f, way: vec3f) -> vec2f {
  let off = eye - frame.middle;
  let from_ = vec3f(dot(off, frame.along), dot(off, frame.rises), dot(off, frame.aside));
  let raw = vec3f(dot(way, frame.along), dot(way, frame.rises), dot(way, frame.aside));
  let slope = select(vec3f(-1.0), vec3f(1.0), raw >= vec3f(0.0)) * max(abs(raw), vec3f(1e-6));
  let one = (-frame.half - from_) / slope;
  let other = (frame.half - from_) / slope;
  let near = min(one, other);
  let far = max(one, other);
  return vec2f(max(max(near.x, near.y), max(near.z, 0.0)), min(far.x, min(far.y, far.z)));
}

struct Gas {
  away: f32,
  high: f32,
}

fn gasAt(flame: Flame, rises: vec3f, off: vec3f) -> Gas {
  let line = flame.tip.xyz - flame.root.xyz;
  let climbs = dot(line, rises);
  let square = dot(line, line);
  let flat = square - climbs * climbs;
  let level = (dot(off, line) - climbs * dot(off, rises)) / max(flat, 1e-7);
  let beside = dot(off, line) / max(square, 1e-7);
  let share = clamp(select(level, beside, flat < square * 0.06 + 1e-7), 0.0, 1.0);
  let left = off - line * share;
  let risen = clamp(dot(left, rises), 0.0, flame.tip.w);
  return Gas(length(left - rises * risen), risen / flame.tip.w);
}

fn flameSeen(flame: Flame, rises: vec3f, eye: vec3f, way: vec3f, span: vec2f, pixel: f32, seconds: f32, jitter: f32) -> vec4f {
  let wide = flame.root.w;
  let tall = flame.tip.w;
  let heat = flame.lean.w;
  let own = flame.traits.x;
  let wild = smoothstep(${f(FLAME.calmUnder)}, ${f(FLAME.tornFrom)}, tall);
  let speed = ${f(FLAME.risesBy)} * sqrt(max(tall, 0.02));
  let cell = 1.0 / (wide * 4.0);
  let steps = i32(clamp((span.y - span.x) / (wide * 0.28), ${f(FLAME.steps[0])}, mix(${f(FLAME.steps[0])}, ${f(FLAME.steps[1])}, clamp(wide / (pixel * 9.0), 0.0, 1.0))));
  let stride = (span.y - span.x) / f32(steps);
  let bends = vec2f(sin(seconds * 2.3 + own * 41.0), cos(seconds * 1.9 + own * 23.0)) * wide * 0.45;
  let along = normalize(cross(rises, vec3f(0.31, 0.52, 0.79)));
  let aside = cross(along, rises);
  var light = vec3f(0.0);
  var clear = 1.0;
  for (var step = 0; step < ${FLAME.steps[1]}; step++) {
    if (step >= steps || clear < 0.03) {
      break;
    }
    let at = eye + way * (span.x + (f32(step) + 0.25 + 0.5 * jitter) * stride);
    let first = at - flame.root.xyz;
    let lift = clamp(dot(first, rises) / tall, 0.0, 1.0);
    let off = first - (along * bends.x + aside * bends.y) * lift * lift;
    let gas = gasAt(flame, rises, off);
    let drift = off - rises * (dot(off, rises) * ${f(1 - FLAME.stretched)});
    var torn = 0.0;
${layers.map(({ cells, strength, rises, fadesUnder }, nth) => `    torn += ${f(strength)} * smoothstep(0.4, 1.0, wide / (pixel * ${f(fadesUnder * cells)})) * flameNoise(drift * cell * ${f(cells)} - rises * seconds * speed * cell * ${f(cells * rises * FLAME.stretched)} + own * ${f(7.3 + nth * 3.1)});`).join('\n')}
    let reached = gas.high * mix(1.0, 1.0 / max(0.5 + 0.55 * torn, 0.16), wild);
    let round = pow(max(1.0 - reached, 0.0), 0.7) * (0.62 + 1.25 * reached) * (1.0 + 0.35 * wild);
    let full = 1.0 - gas.away / (wide * max(round, 1e-3)) + wild * (torn * (0.55 + 1.5 * gas.high) - 0.12 - 0.3 * gas.high);
    let body = smoothstep(0.0, mix(0.55, 0.38, wild), full) * smoothstep(1.0, 0.8, gas.high) * smoothstep(${f(FLAME.swells)}, ${f(FLAME.swells * 0.8)}, gas.away / wide);
    if (body <= 0.0) {
      continue;
    }
    let hot = clamp(full * 1.1 - gas.high * 0.75 * wild + 0.02, 0.0, 1.0) * body;
    let warm = mix(mix(${vec3(FIRE_COLOURS.tip)} * 0.35, ${vec3(FIRE_COLOURS.body)}, smoothstep(0.0, 0.45, hot)), ${vec3(FIRE_COLOURS.core)} * 1.5, smoothstep(${f(FLAME.whitens[0])}, ${f(FLAME.whitens[1])}, hot));
    let rooted = (1.0 - smoothstep(0.02, 0.28, gas.high)) * (1.0 - 0.75 * wild);
    let glows = mix(warm * body, ${vec3(FIRE_COLOURS.root)} * 0.16 * body, rooted) * heat;
    let passes = stride / wide;
    light += glows * clear * passes * ${f(FLAME.gain / 2)};
    clear *= exp(-body * passes * ${f(FLAME.hides)} * wild);
  }
  return vec4f(light, (1.0 - clear) * heat);
}

fn flameBehindGlass(foot: vec3f, size: vec2f, eye: vec3f, way: vec3f, pixel: f32, seconds: f32, own: f32) -> vec3f {
  let rises = vec3f(0.0, 1.0, 0.0);
  let flame = Flame(vec4f(foot, size.x), vec4f(foot + rises * size.x, size.y), vec4f(0.0, 0.0, 0.0, 1.0), vec4f(own, 0.0, 0.0, 0.0));
  let span = flameSpan(flameFrame(flame, rises), eye, way);
  if (span.y <= span.x) {
    return vec3f(0.0);
  }
  return flameSeen(flame, rises, eye, way, span, pixel, seconds, 0.5).rgb;
}
`;
