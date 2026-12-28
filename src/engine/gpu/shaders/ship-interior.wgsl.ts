/** @central The look of the inside of the great ship. Everything is worked out in the ship's own metres, so nothing trembles however far out the ship flies: lamps with soft shadows, sunlight that comes in through the panes and draws the window frames on the consoles, daylight at the foot of the open hatch, and instruments that show the real flight. The layers of the `passage` open around the eye as it comes near them, with a hot edge where they part. Seen from outside the same room is drawn into the land; seen from inside it is drawn over it. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { DECK } from '../../world/ship-deck.ts';
import { INTERIOR_BLOCKERS, INTERIOR_LAMPS, INTERIOR_MOVERS, INTERIOR_PAINTS, type InteriorLook, PASSAGE } from '../../world/ship-interior.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { PRISM_SHAPE_WGSL } from './prism-shape.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const INTERIOR_LOOK = { lampLight: 1.5, faintest: 0.028, throughHatch: 2.6, shine: 0.9, bounce: 0.1, sunShare: 0.8, skyShare: 0.55, hatchLight: 0.9, screenLight: 1.7, headLight: 0.8, bevel: 0.007, edgeGlow: 5, behindPassage: 0.01, screenShine: 0.12 } as const;
export const INTERIOR_PAINTS_EACH = 64;
export const ABOARD_FLOATS = 32 + 6 * 4 + INTERIOR_MOVERS.length * 16;

const looks: readonly InteriorLook[] = Object.values(INTERIOR_PAINTS);
const PATTERNS = ['plain', 'panel', 'tread', 'brushed', 'cloth', 'cable', 'circuit', 'foil', 'lamp', 'crate', 'jar', 'buttons', 'captions', 'horizon', 'engines', 'radar', 'systems', 'telemetry'] as const satisfies readonly InteriorLook['pattern'][];
const LETTERS = [0x7b6f, 0x2c97, 0x73e7, 0x73cf, 0x5bc9, 0x79cf, 0x79ef, 0x7249, 0x7bef, 0x7bcf];

export const ABOARD_WGSL = `struct Aboard {
  clipFromShip: mat4x4f,
  worldFromShip: mat4x4f,
  eye: vec4f,
  sun: vec4f,
  top: vec4f,
  dials: vec4f,
  flight: vec4f,
  passage: vec4f,
  movers: array<mat4x4f, ${INTERIOR_MOVERS.length}>,
}
`;

export function shipInteriorWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${PRISM_SHAPE_WGSL}
${ABOARD_WGSL}@group(1) @binding(0) var<uniform> aboard: Aboard;
@group(1) @binding(1) var<storage, read> prisms: array<Prism>;
const COLORS = array<vec4f, ${looks.length}>(${looks.map(({ color, gloss }) => `vec4f(${color.map(f).join(', ')}, ${f(gloss)})`).join(', ')});
const KINDS = array<vec2f, ${looks.length}>(${looks.map(({ pattern, glow = 0 }) => `vec2f(${f(PATTERNS.indexOf(pattern))}, ${f(glow)})`).join(', ')});
const LAMP_FROM = array<vec4f, ${INTERIOR_LAMPS.length}>(${INTERIOR_LAMPS.map(({ from, power }) => `vec4f(${from.map(f).join(', ')}, ${f(power)})`).join(', ')});
const LAMP_TO = array<vec3f, ${INTERIOR_LAMPS.length}>(${INTERIOR_LAMPS.map(({ to }) => vec3(to)).join(', ')});
const LAMP_COLOR = array<vec3f, ${INTERIOR_LAMPS.length}>(${INTERIOR_LAMPS.map(({ color }) => vec3(color)).join(', ')});
const LEAST = array<vec3f, ${INTERIOR_BLOCKERS.length}>(${INTERIOR_BLOCKERS.map(([least]) => vec3(least)).join(', ')});
const MOST = array<vec3f, ${INTERIOR_BLOCKERS.length}>(${INTERIOR_BLOCKERS.map(([, most]) => vec3(most)).join(', ')});
const DIGITS = array<u32, 10>(${LETTERS.map((bits) => `${bits}u`).join(', ')});
const PASSAGE_MOVER = ${INTERIOR_MOVERS.indexOf('passage')}u;

struct InsideOut {
  @builtin(position) clip: vec4f,
  @location(0) ship: vec3f,
  @location(1) local: vec3f,
  @location(2) edges: vec4f,
  @location(3) @interpolate(flat) tag: u32,
  @location(4) @interpolate(flat) along: vec3f,
  @location(5) @interpolate(flat) normal: vec3f,
  @location(6) place: vec2f,
}

@vertex
fn insideVertex(@builtin(vertex_index) index: u32, @builtin(instance_index) instance: u32) -> InsideOut {
  let prism = prisms[instance];
  let tag = u32(prism.rest.w);
  let mover = aboard.movers[tag / ${INTERIOR_PAINTS_EACH}u];
  let point = prismPoint(prism, index);
  var out: InsideOut;
  out.ship = (mover * vec4f(point.local, 1.0)).xyz;
  if (aboard.eye.w > 0.5) {
    out.clip = aboard.clipFromShip * vec4f(out.ship, 1.0);
    if (aboard.passage.z > 0.0 && tag / ${INTERIOR_PAINTS_EACH}u != PASSAGE_MOVER) {
      out.clip.z *= ${f(INTERIOR_LOOK.behindPassage)};
    }
  } else {
    out.clip = frame.viewProjection * vec4f((aboard.worldFromShip * vec4f(out.ship, 1.0)).xyz, 1.0);
  }
  out.local = point.local;
  out.edges = point.edges;
  out.tag = tag;
  out.along = (mover * vec4f(point.along, 0.0)).xyz;
  out.normal = (mover * vec4f(point.normal, 0.0)).xyz;
  out.place = vec2f(dot(point.local, point.along), dot(point.local, cross(point.normal, point.along)));
  return out;
}

fn hash2(p: vec2f) -> f32 {
  let q = fract(p * vec2f(0.1031, 0.1137) + 0.37);
  let r = q + dot(q, q.yx + 33.33);
  return fract((r.x + r.y) * r.x);
}

fn lineAt(distance: f32, half: f32, pixel: f32) -> f32 {
  return (1.0 - smoothstep(half - pixel * 0.5, half + pixel, abs(distance))) * min(1.0, half * 2.0 / max(pixel, 1e-5) + 0.15);
}

fn past(start: vec3f, way: vec3f, far: f32) -> f32 {
  let turned = 1.0 / select(way, vec3f(1e-5), abs(way) < vec3f(1e-5));
  var open = 1.0;
  for (var index = 0u; index < ${INTERIOR_BLOCKERS.length}u; index++) {
    let one = (LEAST[index] - start) * turned;
    let other = (MOST[index] - start) * turned;
    let near = min(one, other);
    let away = max(one, other);
    let enters = max(max(near.x, near.y), max(near.z, 0.0));
    let leaves = min(min(away.x, away.y), min(away.z, far));
    open *= 1.0 - smoothstep(0.0, 0.1, leaves - enters);
    if (open <= 0.0) {
      break;
    }
  }
  return open;
}

fn paneReach(q: vec3f) -> f32 {
  let near = clamp((q.z - 5.17) / 2.23, 0.0, 1.0);
  let ahead = clamp((q.z - 7.4) / 1.6, 0.0, 1.0);
  let wide = mix(mix(1.0, 0.92, near), 0.5, ahead);
  let high = mix(mix(0.98, 0.88, near), 0.42, ahead);
  let over = abs(vec2f(q.x / wide, (q.y - mix(1.1, 1.02, ahead)) / high));
  return max(max(over.x, over.y), (over.x + over.y) * 0.70711);
}

fn sunInside(at: vec3f, normal: vec3f) -> f32 {
  let sun = aboard.sun.xyz;
  if (at.z < 5.1) {
    return 0.0;
  }
  var inside = 0.0;
  var outside = 4.5;
  for (var halving = 0u; halving < 9u; halving++) {
    let middle = (inside + outside) * 0.5;
    let q = at + sun * middle;
    if (paneReach(q) > 1.0 || q.z > 9.0 || q.z < 5.17) {
      outside = middle;
    } else {
      inside = middle;
    }
  }
  let q = at + sun * outside;
  let over = abs(vec2f(q.x, q.y - 1.1));
  let corner = min(abs(over.x - over.y * 2.41421), abs(over.y - over.x * 2.41421)) * 0.38;
  let framed = smoothstep(0.035, 0.05, corner) * smoothstep(0.035, 0.05, abs(q.z - 7.4));
  let sill = smoothstep(0.76, 0.79, q.y) * step(5.25, q.z);
  let roof = 1.0 - step(abs(q.x), 0.27) * step(1.7, q.y) * step(q.z, 6.6);
  return framed * sill * roof * past(at + normal * 0.03, sun, 4.0);
}

fn digitAt(uv: vec2f, value: u32) -> f32 {
  if (any(uv < vec2f(0.0)) || any(uv >= vec2f(1.0))) {
    return 0.0;
  }
  let cell = vec2u(uv * vec2f(3.0, 5.0));
  let bit = 14u - ((4u - cell.y) * 3u + cell.x);
  return f32((DIGITS[value] >> bit) & 1u);
}

fn numberAt(uv: vec2f, at: vec2f, size: f32, value: f32) -> f32 {
  let whole = u32(clamp(value, 0.0, 99999.0));
  let local = (uv - at) / vec2f(size * 0.6, size);
  let place = i32(floor(local.x));
  if (place < 0 || place > 4) {
    return 0.0;
  }
  var shown = whole;
  for (var skipped = 0; skipped < min(4 - place, 4); skipped++) {
    shown /= 10u;
  }
  if (shown == 0u && place < 4) {
    return 0.0;
  }
  return digitAt(vec2f(fract(local.x) * 1.35, local.y), shown % 10u);
}

fn horizonScreen(uv: vec2f, pixel: f32) -> vec3f {
  let p = (uv - 0.5) * vec2f(1.12, 1.0);
  let top = aboard.top.xyz;
  let flat = max(length(top.xy), 1e-3);
  let over = vec2f(-top.x, top.y) / flat;
  let pitch = asin(clamp(top.z, -1.0, 1.0));
  let level = dot(p, over) + pitch * 0.55;
  let aside = dot(p, vec2f(over.y, -over.x));
  var color = mix(vec3f(0.16, 0.085, 0.035), vec3f(0.035, 0.16, 0.36), smoothstep(-pixel, pixel, level));
  color += vec3f(0.9) * lineAt(level, 0.004, pixel);
  let rung = (level - round(level / 0.095) * 0.095);
  let rank = abs(round(level / 0.095));
  let wide = select(0.06, 0.12, u32(rank) % 2u == 0u);
  color += vec3f(0.75) * lineAt(rung, 0.002, pixel) * step(abs(aside), wide) * step(0.5, rank) * step(rank, 4.5);
  let bird = lineAt(p.y, 0.006, pixel) * step(0.07, abs(p.x)) * step(abs(p.x), 0.2) + lineAt(length(p), 0.008, pixel);
  color = mix(color, vec3f(1.4, 0.6, 0.05), clamp(bird, 0.0, 1.0));
  let ring = lineAt(length(p) - 0.42, 0.003, pixel) * step(0.12, p.y);
  let mark = lineAt(length(p - over * 0.4), 0.012, pixel);
  color += vec3f(0.8) * ring + vec3f(1.0, 0.8, 0.2) * mark;
  let tape = step(uv.x, 0.17) + step(0.83, uv.x);
  color = mix(color, vec3f(0.01, 0.015, 0.02), clamp(tape, 0.0, 1.0) * 0.85);
  color += vec3f(0.3, 1.0, 0.55) * numberAt(uv, vec2f(0.015, 0.46), 0.075, aboard.flight.x);
  color += vec3f(0.35, 0.85, 1.0) * numberAt(uv, vec2f(0.845, 0.46), 0.075, aboard.flight.y);
  let ticks = lineAt(fract(uv.y * 14.0 + select(aboard.flight.x * 0.02, aboard.flight.y * 0.002, uv.x > 0.5)) - 0.5, 0.05, pixel * 14.0) * (step(0.13, uv.x) * step(uv.x, 0.165) + step(0.835, uv.x) * step(uv.x, 0.87));
  return color + vec3f(0.45) * ticks;
}

fn engineScreen(uv: vec2f, pixel: f32) -> vec3f {
  var color = vec3f(0.006, 0.014, 0.018);
  let shares = array<f32, 5>(aboard.dials.x, aboard.dials.y, aboard.dials.z, max(aboard.dials.y * 0.93, 0.06), aboard.dials.w);
  let column = i32(floor(uv.x * 5.0));
  let within = fract(uv.x * 5.0);
  let share = clamp(shares[clamp(column, 0, 4)] + 0.012 * sin(frame.camera.w * 7.0 + f32(column) * 2.1), 0.02, 1.0);
  let tall = clamp((uv.y - 0.2) / 0.62, -0.1, 1.1);
  let bar = step(0.3, within) * step(within, 0.7) * step(0.0, tall) * step(tall, 1.0);
  let segments = smoothstep(0.1, 0.2, fract(tall * 16.0));
  let hot = mix(vec3f(0.15, 0.95, 0.45), vec3f(1.3, 0.35, 0.05), smoothstep(0.7, 0.9, tall));
  color += bar * segments * mix(vec3f(0.02, 0.035, 0.035), hot, step(tall, share));
  color += vec3f(0.35, 0.8, 0.9) * numberAt(vec2f(within, uv.y), vec2f(-0.05, 0.06), 0.09, share * 100.0);
  color += vec3f(0.2, 0.4, 0.45) * (lineAt(uv.y - 0.9, 0.004, pixel) + lineAt(uv.y - 0.17, 0.003, pixel));
  return color;
}

fn radarScreen(uv: vec2f, pixel: f32) -> vec3f {
  let p = (uv - vec2f(0.5, 0.5)) * vec2f(1.15, 1.0);
  let far = length(p);
  let sweep = fract(atan2(p.x, p.y) / 6.2831853 - frame.camera.w * 0.28);
  var color = vec3f(0.004, 0.02, 0.016) + vec3f(0.03, 0.42, 0.24) * pow(max(1.0 - sweep, 0.0), 6.0) * step(far, 0.46) * 0.7;
  for (var ring = 1; ring < 4; ring++) {
    color += vec3f(0.06, 0.38, 0.26) * lineAt(far - f32(ring) * 0.153, 0.002, pixel);
  }
  color += vec3f(0.04, 0.26, 0.18) * (lineAt(p.x, 0.0015, pixel) + lineAt(p.y, 0.0015, pixel)) * step(far, 0.46);
  for (var blip = 0; blip < 5; blip++) {
    let n = f32(blip);
    let at = vec2f(sin(n * 2.4 + 0.7), cos(n * 2.4 + 0.7)) * (0.14 + 0.07 * n);
    let turned = fract(atan2(at.x, at.y) / 6.2831853 - frame.camera.w * 0.28);
    color += vec3f(0.5, 1.2, 0.7) * lineAt(length(p - at), 0.011, pixel) * pow(max(1.0 - turned, 0.0), 2.0);
  }
  let hull = max(abs(p.x) * 2.2 + p.y * 0.8, -p.y) - 0.022;
  return color + vec3f(1.3, 0.6, 0.08) * (1.0 - smoothstep(0.0, pixel * 1.5, hull));
}

fn systemsScreen(uv: vec2f, pixel: f32) -> vec3f {
  var color = vec3f(0.006, 0.012, 0.018);
  let p = (uv - vec2f(0.5, 0.62)) * vec2f(1.0, 1.25);
  let q = vec2f(abs(p.x), p.y);
  let hull = max(q.x - 0.055 * smoothstep(0.38, 0.1, p.y), abs(p.y) - 0.34);
  let wing = max(abs(q.y + 0.08 + q.x * 0.2) - 0.035, abs(q.x - 0.2) - 0.18);
  let gun = max(abs(q.x - 0.38) - 0.012, abs(q.y - 0.02) - 0.16);
  let shape = min(min(hull, wing), gun);
  color += vec3f(0.1, 0.75, 0.9) * lineAt(shape, 0.005, pixel) + vec3f(0.02, 0.12, 0.15) * step(shape, 0.0);
  let row = floor(uv.y * 14.0);
  let inRow = step(uv.y, 0.27) * step(0.25, fract(uv.y * 14.0)) * step(fract(uv.y * 14.0), 0.7);
  let long = 0.25 + 0.55 * hash2(vec2f(row, 3.0));
  let state = select(vec3f(0.15, 0.9, 0.4), vec3f(1.2, 0.5, 0.05), hash2(vec2f(row, 9.0)) > 0.7);
  return color + inRow * (state * step(0.1, uv.x) * step(uv.x, 0.16) + vec3f(0.2, 0.4, 0.45) * step(0.22, uv.x) * step(uv.x, 0.22 + long * 0.6));
}

fn telemetryScreen(uv: vec2f) -> vec3f {
  let lines = 15.0;
  let scrolled = uv.y * lines - floor(frame.camera.w * 1.3);
  let row = floor(scrolled);
  let letter = floor(uv.x * 26.0);
  let indent = floor(hash2(vec2f(row, 1.0)) * 3.0);
  let long = 8.0 + floor(hash2(vec2f(row, 2.0)) * 14.0);
  let within = vec2f(fract(uv.x * 26.0), fract(scrolled));
  let dots = vec2f(floor(within.x * 4.0), floor(within.y * 6.0));
  let lit = step(0.45, hash2(vec2f(letter * 7.0 + dots.x, row * 11.0 + dots.y))) * step(dots.x, 2.5) * step(0.5, dots.y);
  let shown = lit * step(indent, letter - 1.0) * step(letter, indent + long) * step(0.2, hash2(vec2f(letter, row * 3.0)));
  return vec3f(0.004, 0.012, 0.014) + mix(vec3f(0.12, 0.75, 0.6), vec3f(1.1, 0.55, 0.08), step(0.86, hash2(vec2f(row, 5.0)))) * shown;
}

struct Matter {
  base: vec3f,
  gloss: f32,
  glow: vec3f,
  lean: vec2f,
}

fn buttonsAt(size: vec4f, base: vec3f, pixel: f32) -> Matter {
  let pitch = 0.0185;
  let wide = vec2f(size.z + size.w, size.x + size.y);
  let count = max(floor(wide / pitch), vec2f(1.0));
  let grid = vec2f(size.z, size.x) / wide * count;
  let cell = floor(grid);
  let seen = 1.0 - smoothstep(0.35, 0.9, pixel / pitch);
  let within = (fract(grid) - 0.5) * wide / count;
  let cap = max(abs(within.x), abs(within.y)) - 0.0063;
  let isCap = (1.0 - smoothstep(-pixel * 0.5, pixel * 0.5 + 1e-4, cap)) * seen;
  let chance = hash2(cell + wide * 71.0);
  let kind = hash2(cell * 3.7 + wide * 13.0);
  let blink = step(0.5, fract(frame.camera.w * (0.4 + kind) + chance * 7.0));
  let isLit = step(0.52, chance) * mix(1.0, blink, step(0.86, chance));
  var tint = vec3f(1.0, 0.62, 0.24);
  if (kind > 0.45) { tint = vec3f(0.6, 0.9, 1.0); }
  if (kind > 0.7) { tint = vec3f(0.25, 1.0, 0.45); }
  if (kind > 0.88) { tint = vec3f(1.0, 0.1, 0.05); }
  let face = mix(vec3f(0.16), vec3f(0.34, 0.33, 0.3), step(0.5, kind));
  let lean = clamp(within / 0.0063, vec2f(-1.0), vec2f(1.0));
  let sloped = pow(abs(lean), vec2f(6.0)) * sign(lean) * 0.6 * isCap;
  let away = mix(0.18, 1.0, seen);
  return Matter(mix(base, mix(face, tint * 0.4, isLit), isCap), 0.35, tint * isLit * mix(0.09, isCap, seen) * 0.85 * away, sloped.yx);
}

fn captionsAt(size: vec4f, base: vec3f, pixel: f32) -> Matter {
  let pitch = vec2f(0.046, 0.0175);
  let wide = vec2f(size.z + size.w, size.x + size.y);
  let count = max(floor(wide / pitch), vec2f(1.0));
  let grid = vec2f(size.z, size.x) / wide * count;
  let cell = floor(grid);
  let within = (fract(grid) - 0.5) * wide / count;
  let half = wide / count * 0.5 - 0.0018;
  let tile = (1.0 - smoothstep(-pixel, pixel + 1e-4, max(abs(within.x) - half.x, abs(within.y) - half.y)));
  let chance = hash2(cell + wide * 37.0);
  let blink = step(0.5, fract(frame.camera.w * 0.7 + chance * 5.0));
  let isLit = step(0.4, chance) * mix(1.0, blink, step(0.92, chance));
  var tint = vec3f(0.2, 0.95, 0.4);
  if (chance > 0.66) { tint = vec3f(1.0, 0.55, 0.08); }
  if (chance > 0.9) { tint = vec3f(1.0, 0.08, 0.04); }
  let letters = step(0.42, hash2(floor(within * vec2f(620.0, 700.0)) + cell * 17.0)) * step(abs(within.y), 0.0035) * step(abs(within.x), half.x * 0.72);
  let read = letters * (1.0 - smoothstep(0.0008, 0.002, pixel));
  return Matter(mix(base, tint * 0.05 + 0.01, tile), 0.4, tint * tile * (isLit * (0.75 - 0.6 * read) + 0.03), vec2f(0.0));
}

fn circuitAt(place: vec2f, base: vec3f, pixel: f32) -> Matter {
  let scaled = place * 22.0;
  let cell = floor(scaled);
  let within = fract(scaled) - 0.5;
  let turn = hash2(cell + 0.5);
  let p = select(within, vec2f(-within.x, within.y), turn > 0.5);
  let fade = 1.0 - smoothstep(0.004, 0.02, pixel);
  let bend = min(abs(length(p - vec2f(0.5)) - 0.5), abs(length(p + vec2f(0.5)) - 0.5));
  let trace = lineAt(bend, 0.055, pixel * 22.0) * fade;
  let pad = lineAt(length(within), 0.13, pixel * 22.0) * step(0.8, hash2(cell * 1.7)) * fade;
  let pulse = pow(max(0.5 + 0.5 * sin(place.x * 9.0 + place.y * 13.0 - frame.camera.w * 6.0), 0.0), 12.0);
  let copper = mix(vec3f(0.02, 0.16, 0.09), vec3f(0.62, 0.38, 0.12), pad);
  return Matter(mix(base, copper, max(trace, pad)), 0.5, vec3f(0.15, 1.0, 0.55) * (trace * (0.12 + 1.6 * pulse)), vec2f(0.0));
}

@fragment
fn insideFragment(in: InsideOut) -> @location(0) vec4f {
  let paint = in.tag % ${INTERIOR_PAINTS_EACH}u;
  let mover = in.tag / ${INTERIOR_PAINTS_EACH}u;
  let pixel = max(length(fwidth(in.place)) * 0.7, 1e-4);
  let kind = u32(KINDS[paint].x);
  let isPassage = mover == PASSAGE_MOVER;
  let world = (aboard.worldFromShip * vec4f(in.ship, 1.0)).xyz;
  let ahead = in.local.z - aboard.passage.x;
  let grain = gradientNoise3(in.local * vec3f(7.0, 7.0, 3.0), SEED + 811u);
  let ring = length(in.local.xy * vec2f(0.8, 1.15)) + 0.07 * grain;
  let opened = ${f(PASSAGE.wide)} * pow(1.0 - smoothstep(${f(PASSAGE.opensBy)}, ${f(PASSAGE.opensFrom)}, ahead), 1.6);
  if (isPassage) {
    if (ring < opened) {
      discard;
      return vec4f(0.0);
    }
  } else if (aboard.eye.w < 0.5 && cutAway(world)) {
    discard;
    return vec4f(0.0);
  }
  let look4 = COLORS[paint];
  let nearestX = min(in.edges.x, in.edges.y);
  let nearestZ = min(in.edges.z, in.edges.w);
  let nearest = min(nearestX, nearestZ);
  let across = cross(in.normal, in.along);
  var matter = Matter(look4.xyz, look4.w, vec3f(0.0), vec2f(0.0));
  let noise = gradientNoise3(in.local * 3.1, SEED + 801u);
  let fine = gradientNoise3(in.local * 23.0, SEED + 802u) * (1.0 - smoothstep(0.01, 0.05, pixel));
  let isCloseUp = 1.0 - smoothstep(0.002, 0.009, pixel);
  let uv = vec2f(in.edges.z / max(in.edges.z + in.edges.w, 1e-4), in.edges.x / max(in.edges.x + in.edges.y, 1e-4));
  let screenPixel = pixel / max(in.edges.z + in.edges.w, 1e-3);
  switch kind {
    case 1u: {
      let bolt = length(vec2f(nearestX, nearestZ) - 0.028);
      let isBolt = (1.0 - smoothstep(0.007, 0.0085, bolt)) * isCloseUp * step(0.1, min(in.edges.x + in.edges.y, in.edges.z + in.edges.w));
      let worn = (1.0 - smoothstep(0.004, 0.016 + 0.012 * noise, nearest)) * smoothstep(-0.1, 0.5, fine + noise);
      let streak = gradientNoise3(vec3f(in.local.x * 9.0, in.local.y * 0.8, in.local.z * 9.0), SEED + 803u);
      matter.base = matter.base * (0.9 + 0.14 * noise + 0.12 * streak + 0.06 * fine);
      matter.base = mix(matter.base, vec3f(0.3, 0.295, 0.28), worn * 0.55);
      matter.base = mix(matter.base, vec3f(0.12), isBolt * 0.6);
      let roomy = step(0.3, min(in.edges.x + in.edges.y, in.edges.z + in.edges.w));
      let groove = lineAt(nearest - 0.055, 0.003, pixel) * roomy;
      let rivets = (1.0 - smoothstep(0.0035, 0.005, length(vec2f(nearest - 0.04, (fract(select(in.place.x, in.place.y, nearestX < nearestZ) * 9.0) - 0.5) / 9.0)))) * isCloseUp * roomy;
      let scuffed = smoothstep(0.35, 0.75, gradientNoise3(in.local * vec3f(2.0, 5.0, 2.0) + 9.0, SEED + 813u)) * (0.6 + 0.4 * fine);
      matter.base *= (1.0 - 0.55 * groove) * (1.0 - 0.3 * scuffed * roomy) * mix(1.0, 0.72, roomy * (1.0 - smoothstep(0.0, 0.16, nearest)));
      matter.base = mix(matter.base, vec3f(0.24), rivets * 0.6);
      matter.gloss += 0.15 * worn + 0.3 * isBolt + 0.3 * rivets;
    }
    case 2u: {
      let spot = in.place * 21.0;
      let cell = floor(spot);
      let q = fract(spot) - 0.5;
      let turned = select(vec2f(q.x + q.y, q.x - q.y), vec2f(q.x - q.y, q.x + q.y), (i32(cell.x + cell.y) & 1) == 0);
      let bump = (1.0 - smoothstep(0.7, 1.0, length(turned * vec2f(1.5, 5.0)))) * isCloseUp;
      matter.lean = q * bump * 1.1;
      matter.base = matter.base * (0.8 + 0.25 * noise) + 0.07 * bump;
      matter.gloss += 0.25 * bump;
    }
    case 3u: {
      let brushed = gradientNoise3(vec3f(in.place.x * 5.0, in.place.y * 160.0, 0.0), SEED + 804u) * (1.0 - smoothstep(0.001, 0.005, pixel));
      matter.base *= 0.88 + 0.14 * noise + 0.12 * brushed;
    }
    case 4u: {
      let weave = sin(in.place.x * 900.0) * sin(in.place.y * 900.0) * (1.0 - smoothstep(0.0008, 0.0025, pixel));
      let stitch = lineAt(nearestZ - 0.018, 0.0015, pixel) * step(0.4, fract(in.place.x * 90.0)) * isCloseUp;
      let fold = gradientNoise3(in.local * vec3f(9.0, 6.0, 7.0), SEED + 805u);
      matter.base *= 0.88 + 0.22 * fold + 0.1 * weave;
      matter.base += stitch * 0.16;
      matter.lean = vec2f(fold * 0.35, noise * 0.3);
    }
    case 5u: {
      matter.base *= 0.9 + 0.2 * noise;
      matter.base = mix(matter.base, vec3f(0.6), step(0.965, fract(in.place.x * 2.3 + look4.x * 5.0)) * 0.7);
    }
    case 6u: { matter = circuitAt(in.place, matter.base, pixel); }
    case 7u: {
      let creased = vec2f(gradientNoise3(in.local * 13.0, SEED + 806u), gradientNoise3(in.local * 13.0 + 5.0, SEED + 807u));
      matter.lean = creased * 0.9;
      let quilt = min(abs(fract(in.place.x * 4.0) - 0.5), abs(fract(in.place.y * 4.0) - 0.5));
      matter.base *= 0.75 + 0.25 * smoothstep(0.0, 0.06, quilt);
    }
    case 8u: { matter.glow = matter.base * KINDS[paint].y; }
    case 9u: {
      matter.base *= 0.86 + 0.16 * noise + 0.1 * fine;
      let slat = lineAt(fract(in.place.x * 11.0) - 0.5, 0.05, pixel * 11.0) * isCloseUp;
      matter.base *= 1.0 - 0.35 * slat;
      let label = step(0.32, uv.x) * step(uv.x, 0.68) * step(0.36, uv.y) * step(uv.y, 0.64);
      let row = floor(uv.y * 26.0);
      let letters = step(0.35, hash2(vec2f(floor(uv.x * 90.0), row))) * step(0.5, fract(row * 0.5)) * step(abs(uv.y - 0.5), 0.1) * step(uv.x, 0.4 + 0.26 * hash2(vec2f(row, 4.0))) * step(0.35, uv.x);
      matter.base = mix(matter.base, vec3f(0.55, 0.54, 0.5) * (1.0 - 0.8 * letters), label * isCloseUp * 0.9);
      matter.base = mix(matter.base, vec3f(0.28), (1.0 - smoothstep(0.006, 0.012, nearest)) * 0.7);
    }
    case 10u: {
      let swirl = gradientNoise3(in.local * 9.0 + vec3f(0.0, -frame.camera.w * 0.22, frame.camera.w * 0.1), SEED + 808u);
      let mote = pow(max(gradientNoise3(in.local * 31.0 + vec3f(0.0, -frame.camera.w * 0.5, 0.0), SEED + 809u), 0.0), 2.0);
      matter.glow = matter.base * KINDS[paint].y * (0.55 + 0.6 * swirl + 2.0 * mote);
      matter.base *= 0.1;
    }
    case 11u: { matter = buttonsAt(in.edges, matter.base, pixel); }
    case 12u: { matter = captionsAt(in.edges, matter.base, pixel); }
    case 13u: { matter.glow = horizonScreen(uv, screenPixel) * ${f(INTERIOR_LOOK.screenLight)}; }
    case 14u: { matter.glow = engineScreen(uv, screenPixel) * ${f(INTERIOR_LOOK.screenLight)}; }
    case 15u: { matter.glow = radarScreen(uv, screenPixel) * ${f(INTERIOR_LOOK.screenLight)}; }
    case 16u: { matter.glow = systemsScreen(uv, screenPixel) * ${f(INTERIOR_LOOK.screenLight)}; }
    case 17u: { matter.glow = telemetryScreen(uv) * ${f(INTERIOR_LOOK.screenLight)}; }
    default: { matter.base *= 0.92 + 0.12 * noise; }
  }
  let round = ${f(INTERIOR_LOOK.bevel)};
  let bent = vec2f(
    smoothstep(round, 0.0, in.edges.y) - smoothstep(round, 0.0, in.edges.x),
    smoothstep(round, 0.0, in.edges.z) - smoothstep(round, 0.0, in.edges.w),
  ) * isCloseUp * 0.8;
  let n = normalize(in.normal + in.along * (bent.x + matter.lean.x) + across * (bent.y + matter.lean.y));
  let toEye = aboard.eye.xyz - in.ship;
  let look = normalize(toEye);
  let isScreen = step(12.5, KINDS[paint].x);
  let sharp = mix(10.0, 140.0, matter.gloss * matter.gloss);
  let fresnel = 0.06 + 0.94 * pow(max(1.0 - max(dot(n, look), 0.0), 0.0), 5.0);
  if (isPassage) {
    let near = 1.0 / (0.35 + dot(toEye, toEye));
    let shine = pow(max(dot(n, look), 0.0), sharp) * matter.gloss;
    let slant = normalize(in.ship - aboard.eye.xyz + aboard.movers[PASSAGE_MOVER][1].xyz * 1.3 + aboard.movers[PASSAGE_MOVER][0].xyz * 0.9);
    let side = max(dot(n, -slant), 0.0);
    let deep = 0.45 + 0.55 * smoothstep(0.0, 0.05, nearest);
    let rim = 1.0 - smoothstep(0.0, 0.05 + 0.04 * grain, ring - opened);
    let hot = vec3f(1.0, 0.36, 0.07) * rim * step(0.02, opened) * smoothstep(0.35, 0.8, abs(dot(in.normal, aboard.movers[PASSAGE_MOVER][2].xyz))) * ${f(INTERIOR_LOOK.edgeGlow)};
    let lit = matter.base * (0.25 + 0.55 * max(dot(n, look), 0.0) + 1.1 * side) * near * ${f(INTERIOR_LOOK.headLight)} * 2.0 * deep;
    return vec4f(lit + shine * near * 0.7 + matter.glow + hot, 1.0);
  }

  var light = vec3f(0.0);
  var shiny = vec3f(0.0);
  let start = in.ship + in.normal * 0.025;
  for (var index = 0u; index < ${INTERIOR_LAMPS.length}u; index++) {
    let lamp = LAMP_FROM[index];
    let line = LAMP_TO[index] - lamp.xyz;
    let share = clamp(dot(in.ship - lamp.xyz, line) / max(dot(line, line), 1e-4), 0.0, 1.0);
    let toward = lamp.xyz + line * share - in.ship;
    let squared = dot(toward, toward);
    let strength = lamp.w / (squared + 0.05) - ${f(INTERIOR_LOOK.faintest)};
    if (strength <= 0.0) {
      continue;
    }
    let far = sqrt(squared);
    let way = toward / max(far, 1e-3);
    let facing = max(dot(n, way) * 0.85 + 0.15, 0.0);
    let open = past(start, way, max(far - 0.12, 0.0));
    let shone = LAMP_COLOR[index] * strength * mix(0.12, 1.0, open);
    light += shone * facing;
    shiny += shone * pow(max(dot(n, normalize(way + look)), 0.0), sharp) * matter.gloss * open * step(0.0, dot(in.normal, way));
  }
  light *= ${f(INTERIOR_LOOK.lampLight)} * select(${f(INTERIOR_LOOK.throughHatch)}, 1.0, aboard.eye.w > 0.5);
  let deckAt = ${f(DECK.floor)};
  let low = smoothstep(0.0, 0.45, in.ship.y - deckAt);
  let tight = 0.5 + 0.5 * smoothstep(0.0, 0.02, nearest);
  let crowded = mix(0.55, 1.0, low) * tight * mix(0.7, 1.0, smoothstep(1.3, 0.7, abs(in.ship.x)));
  let isHold = 1.0 - smoothstep(4.4, 5.2, in.ship.z);
  light += mix(vec3f(0.05, 0.06, 0.075), vec3f(1.0, 0.82, 0.62), isHold) * ${f(INTERIOR_LOOK.bounce)} * crowded * (1.0 + 0.4 * n.y);

  let up = normalize(aboard.worldFromShip[3].xyz);
  let sun = frame.sun.xyz;
  let shining = sunLightAt(aboard.worldFromShip[3].xyz, sun, frame.sun.w);
  let sunFacing = step(0.0, dot(in.normal, aboard.sun.xyz)) * max(dot(n, aboard.sun.xyz), 0.0);
  var sunned = 0.0;
  if (sunFacing > 0.0) {
    sunned = sunFacing * sunInside(in.ship, in.normal);
  }
  light += shining * sunned * ${f(INTERIOR_LOOK.sunShare)};
  shiny += shining * sunned * pow(max(dot(n, normalize(aboard.sun.xyz + look)), 0.0), sharp) * matter.gloss * 1.5;
  let facingWorld = normalize((aboard.worldFromShip * vec4f(n, 0.0)).xyz);
  let paned = smoothstep(5.0, 5.6, in.ship.z) * smoothstep(0.15, 1.15, in.ship.y) * (0.45 + 0.55 * clamp(n.y * 0.7 + n.z * 0.7, 0.0, 1.0));
  let sky = skyFacing(facingWorld, up, sun) * aboard.top.w;
  light += (sky + vec3f(0.012, 0.018, 0.028)) * paned * tight * ${f(INTERIOR_LOOK.skyShare)};
  let toHatch = vec3f(0.0, -1.7, -5.2) - in.ship;
  let hatched = aboard.flight.w * max(dot(n, normalize(toHatch)) * 0.6 + 0.4, 0.0) / (0.6 + dot(toHatch, toHatch));
  light += (skyAmbient(up, sun) + shining * 0.12) * hatched * ${f(INTERIOR_LOOK.hatchLight)} * aboard.top.w;

  let reflected = reflect(-look, n);
  let faint = (light * 0.35 + sky * paned * max(reflected.y + 0.4, 0.0)) * fresnel * matter.gloss * 1.6;
  return vec4f(matter.base * light + shiny * mix(1.0, ${f(INTERIOR_LOOK.screenShine)}, isScreen) * ${f(INTERIOR_LOOK.shine)} * mix(vec3f(1.0), matter.base * 2.0, 0.4) + faint + matter.glow, 1.0);
}
`;
}

export const INTERIOR_LAY_WGSL = `
@group(0) @binding(0) var seen: texture_2d<f32>;

@vertex
fn coverVertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  let corner = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return vec4f(corner * 2.0 - 1.0, 0.0, 1.0);
}

@group(0) @binding(1) var<uniform> shown: vec4f;

@fragment
fn layFragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  return textureLoad(seen, vec2i(at.xy), 0) * shown.x;
}

@fragment
fn wallFragment(@builtin(position) at: vec4f) -> @builtin(frag_depth) f32 {
  if (textureLoad(seen, vec2i(at.xy), 0).a * shown.x <= 0.5) {
    discard;
    return 1.0;
  }
  return 1.0;
}
`;
