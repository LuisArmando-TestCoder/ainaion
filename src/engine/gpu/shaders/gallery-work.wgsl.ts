/** @central The works this world paints for its own gallery. Each style is one small painter that turns a place on the canvas and a seed into colour: things seen on the walk here, drawn with very little. A picture file can hang in place of any of them. */
import { COVER_WGSL } from './screen.wgsl.ts';

export const WORK_STYLES = ['ringed planet', 'dunes', 'aurora', 'maze', 'jelly', 'ridges', 'orbits', 'moss', 'bands', 'drops', 'tree', 'square'] as const;
export type WorkStyle = (typeof WORK_STYLES)[number];

export const WORK_PAINT_FLOATS = 20;
export const WORK_PICTURE_SIZE = [384, 480] as const;

export const GALLERY_WORK_WGSL = `
struct Paint {
  ground: vec4f,
  ink: vec4f,
  light: vec4f,
  accent: vec4f,
  look: vec4f,
}
@group(0) @binding(0) var<uniform> paint: Paint;
${COVER_WGSL}
fn hashed(p: vec2f) -> f32 {
  let q = vec2u(vec2i(floor(p)) + 4096);
  var h = q.x * 374761393u + q.y * 668265263u + u32(paint.look.y) * 1274126177u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return f32((h ^ (h >> 16u)) & 0xffffffu) / 16777215.0;
}

fn smoothNoise(p: vec2f) -> f32 {
  let cell = floor(p);
  let t = fract(p);
  let s = t * t * (3.0 - 2.0 * t);
  return mix(mix(hashed(cell), hashed(cell + vec2f(1.0, 0.0)), s.x), mix(hashed(cell + vec2f(0.0, 1.0)), hashed(cell + vec2f(1.0)), s.x), s.y);
}

fn layered(p: vec2f) -> f32 {
  return 0.52 * smoothNoise(p) + 0.26 * smoothNoise(p * 2.03 + 7.0) + 0.13 * smoothNoise(p * 4.1 + 3.0) + 0.07 * smoothNoise(p * 8.3);
}

fn within(gap: f32) -> f32 {
  return 1.0 - smoothstep(-0.0018, 0.0018, gap);
}

fn own(index: f32) -> f32 {
  return fract(sin(index * 91.7 + paint.look.y * 13.13) * 43758.5453);
}

fn planet(p: vec2f) -> vec3f {
  let at = p - vec2f(0.02, 0.06);
  let turned = vec2f(at.x * 0.94 + at.y * 0.34, at.y * 0.94 - at.x * 0.34);
  let radius = 0.2 + 0.05 * own(1.0);
  let ring = length(vec2f(turned.x, turned.y * 4.6));
  let isRing = step(radius * 1.28, ring) * step(ring, radius * 2.25) * (1.0 - within(abs(ring - radius * 1.86) - 0.007));
  let bands = 0.5 + 0.5 * sin(ring * 260.0 * (1.0 + 0.2 * own(2.0)));
  let ball = within(length(at) - radius);
  let lit = smoothstep(-0.7, 1.0, dot(normalize(vec3f(at, sqrt(max(radius * radius - dot(at, at), 0.0)))), normalize(vec3f(-0.6, 0.5, 0.5))));
  var color = mix(paint.ground.rgb, paint.light.rgb * 0.75, step(0.9965, hashed(p * 210.0)) * hashed(p * 210.0 + 9.0));
  color = mix(color, mix(paint.ink.rgb, paint.light.rgb, lit * (0.85 + 0.15 * sin(turned.y * 90.0))), ball);
  let front = max(1.0 - ball, step(turned.y, 0.0));
  return mix(color, mix(paint.accent.rgb, paint.light.rgb, 0.5 * bands), isRing * front * (0.35 + 0.5 * bands));
}

fn dunes(p: vec2f) -> vec3f {
  var color = mix(paint.light.rgb, paint.ground.rgb, smoothstep(-0.1, 0.7, p.y));
  let sun = vec2f(0.28 * (own(1.0) - 0.5), 0.24);
  color = mix(color, paint.accent.rgb, within(length(p - sun) - 0.075));
  for (var i = 0.0; i < 6.0; i += 1.0) {
    let crest = 0.16 - i * 0.115 + 0.075 * sin(p.x * (3.4 - i * 0.27) + own(i) * 6.28) + 0.03 * sin(p.x * 7.0 + own(i + 9.0) * 6.28);
    let below = crest - p.y;
    let depth = i / 5.0;
    let face = smoothstep(0.0, 0.34, below) + 0.1 * sin((below * 60.0 + p.x * 9.0)) * exp(-below * 9.0);
    color = mix(color, mix(mix(paint.light.rgb, paint.ink.rgb, 0.25 + 0.6 * depth), paint.ink.rgb, clamp(face, 0.0, 1.0)), within(-below));
  }
  return color;
}

fn auroraStrip(p: vec2f) -> vec3f {
  var color = mix(paint.ground.rgb, paint.ink.rgb, smoothstep(0.65, -0.65, p.y) * 0.6);
  for (var i = 0.0; i < 5.0; i += 1.0) {
    let bend = 0.16 * sin(p.x * 3.1 + own(i) * 6.28) + 0.06 * sin(p.x * 8.0 + own(i + 4.0) * 6.28) - 0.22 + i * 0.11;
    let above = p.y - bend;
    let curtain = step(0.0, above) * exp(-above * (5.5 + 2.0 * own(i + 2.0))) * (0.55 + 0.45 * smoothNoise(vec2f(p.x * 48.0, i * 7.0)));
    color += mix(paint.accent.rgb, paint.light.rgb, own(i + 6.0)) * curtain * 0.42;
  }
  let hill = -0.42 + 0.05 * layered(vec2f(p.x * 6.0, 1.0));
  return mix(color, paint.ground.rgb * 0.35, within(p.y - hill));
}

fn maze(p: vec2f) -> vec3f {
  let count = 17.0;
  let q = p * count * 0.94;
  let cell = floor(q);
  let t = fract(q) - 0.5;
  let isEast = step(0.5, hashed(cell));
  let gap = mix(abs(t.x + t.y), abs(t.x - t.y), isEast) * 0.7071;
  let inside = step(max(abs(p.x) - 0.42 * paint.look.z, abs(p.y) - 0.5), 0.0);
  let line = 1.0 - smoothstep(0.075, 0.12, gap);
  let hot = step(0.965, hashed(cell + 31.0));
  return mix(paint.ground.rgb, mix(paint.ink.rgb, paint.accent.rgb, hot), line * inside);
}

fn jelly(p: vec2f) -> vec3f {
  var color = mix(paint.ground.rgb, paint.ink.rgb, 0.5 * smoothstep(0.7, -0.5, length(p - vec2f(0.0, 0.2))));
  let at = p - vec2f(0.04, 0.2);
  let bell = max(length(at * vec2f(1.0, 1.25)) - 0.2, -at.y - 0.03 - 0.012 * cos(at.x * 80.0));
  let rim = exp(-abs(bell) * 55.0);
  color += paint.light.rgb * rim * 0.75 + paint.accent.rgb * within(bell) * 0.22;
  for (var i = 0.0; i < 9.0; i += 1.0) {
    let root = (i - 4.0) * 0.042;
    let sway = root * (1.0 + 0.3 * at.y) + 0.045 * sin(at.y * 11.0 + own(i) * 6.28) * smoothstep(0.0, -0.5, at.y);
    let long = -0.3 - 0.4 * own(i + 3.0);
    let strand = exp(-abs(at.x - sway) * 210.0) * step(at.y, -0.03) * smoothstep(long, long + 0.25, at.y);
    color += mix(paint.accent.rgb, paint.light.rgb, own(i + 8.0)) * strand * 0.8;
  }
  return color;
}

fn ridges(p: vec2f) -> vec3f {
  var color = paint.ground.rgb;
  for (var i = 0.0; i < 34.0; i += 1.0) {
    let foot = 0.44 - i * 0.026;
    let envelope = exp(-p.x * p.x * 10.9);
    let lift = envelope * (0.17 * layered(vec2f(p.x * 11.0 + i * 3.7, i * 1.9 + paint.look.y)) + 0.05 * smoothNoise(vec2f(p.x * 42.0, i)));
    let top = foot - 0.07 + lift;
    let inside = step(abs(p.x), 0.36);
    color = mix(color, paint.ground.rgb, step(p.y, top) * inside);
    color = mix(color, mix(paint.ink.rgb, paint.accent.rgb, smoothstep(0.05, 0.16, lift)), within(abs(p.y - top) - 0.0016) * inside);
  }
  return color;
}

fn orbits(p: vec2f) -> vec3f {
  var color = paint.ground.rgb;
  let heart = vec2f(0.0, -0.02);
  color = mix(color, paint.accent.rgb, within(length(p - heart) - 0.035));
  for (var i = 1.0; i < 9.0; i += 1.0) {
    let radius = 0.045 + i * 0.043;
    color = mix(color, paint.ink.rgb, within(abs(length(p - heart) - radius) - 0.0011));
    let turn = own(i) * 6.283;
    let moon = heart + vec2f(cos(turn), sin(turn)) * radius;
    color = mix(color, mix(paint.ink.rgb, paint.light.rgb, own(i + 20.0)), within(length(p - moon) - 0.007 - 0.013 * own(i + 30.0)));
  }
  return color;
}

fn mossField(p: vec2f) -> vec3f {
  let q = p * 3.2 + vec2f(paint.look.y, 1.7);
  let warp = vec2f(layered(q), layered(q + 5.2));
  let height = layered(q + warp * 2.4);
  let lines = abs(fract(height * 15.0) - 0.5);
  let contour = 1.0 - smoothstep(0.03, 0.09, lines);
  let color = mix(paint.ground.rgb, paint.ink.rgb, smoothstep(0.35, 0.72, height));
  let bright = smoothstep(0.62, 0.78, height);
  return mix(color, mix(paint.accent.rgb, paint.light.rgb, bright), contour * (0.25 + 0.75 * bright));
}

fn bands(p: vec2f) -> vec3f {
  let y = p.y + 0.014 * (layered(vec2f(p.x * 9.0, p.y * 40.0)) - 0.5);
  let grain = 0.94 + 0.1 * layered(p * vec2f(12.0, 130.0));
  let first = -0.12 + 0.1 * own(1.0);
  let second = 0.2 + 0.08 * own(2.0);
  var color = mix(paint.ink.rgb, paint.accent.rgb, smoothstep(-0.02, 0.02, y - first));
  color = mix(color, paint.light.rgb, smoothstep(-0.03, 0.03, y - second));
  let edge = max(abs(p.x) - 0.5 * paint.look.z + 0.045, abs(p.y) - 0.455);
  return mix(color * grain, paint.ground.rgb, smoothstep(-0.008, 0.008, edge + 0.012 * (layered(p * 22.0) - 0.5)));
}

fn drops(p: vec2f) -> vec3f {
  var slope = 0.0;
  for (var i = 0.0; i < 4.0; i += 1.0) {
    let at = vec2f(own(i) - 0.5, own(i + 5.0) - 0.5) * vec2f(0.8 * paint.look.z, 0.8);
    let away = length(p - at);
    slope += sin(away * (120.0 + 40.0 * own(i + 9.0))) * exp(-away * 3.6);
  }
  let shine = smoothstep(0.1, 0.85, abs(slope));
  return mix(mix(paint.ground.rgb, paint.ink.rgb, 0.5 + 0.5 * clamp(slope, -1.0, 1.0)), paint.light.rgb, shine * shine * 0.7);
}

fn tree(p: vec2f) -> vec3f {
  var color = mix(paint.ground.rgb, paint.ink.rgb, 0.35 * smoothstep(0.6, 0.0, length(p - vec2f(0.0, 0.1))));
  color = mix(color, paint.ink.rgb, within(p.y + 0.4 + 0.006 * sin(p.x * 30.0)));
  for (var i = 0.0; i < 46.0; i += 1.0) {
    let lean = (own(i) - 0.5) * 2.0;
    let share = clamp((p.y + 0.4) / (0.55 + 0.26 * own(i + 50.0)), 0.0, 1.0);
    let spine = lean * 0.36 * share * share * share + 0.012 * sin(share * 17.0 + i);
    let wide = 0.0012 + 0.009 * (1.0 - share) * (1.0 - share);
    let line = within(abs(p.x - spine) - wide) * step(-0.4, p.y) * step(share, 0.995);
    color = mix(color, mix(paint.light.rgb, paint.accent.rgb, share), line * (0.5 + 0.5 * share));
    let tip = vec2f(lean * 0.36 + 0.012 * sin(17.0 + i), -0.4 + 0.55 + 0.26 * own(i + 50.0));
    color = mix(color, paint.accent.rgb, within(length(p - tip) - 0.005 - 0.006 * own(i + 70.0)));
  }
  return color;
}

fn squares(p: vec2f) -> vec3f {
  var color = paint.ground.rgb;
  for (var i = 0.0; i < 4.0; i += 1.0) {
    let half = 0.39 - i * 0.093;
    let gap = max(abs(p.x), abs(p.y + i * 0.028)) - half;
    let tone = mix(mix(paint.ink.rgb, paint.accent.rgb, i / 3.0), paint.light.rgb, 0.12 * i);
    color = mix(color, tone * (0.97 + 0.05 * layered(p * 60.0)), within(gap));
  }
  return color;
}

@fragment
fn fragmentMain(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let uv = at.xy / vec2f(${WORK_PICTURE_SIZE.map((side) => side.toFixed(1)).join(', ')});
  let p = vec2f((uv.x - 0.5) * paint.look.z, 0.5 - uv.y);
  var color = paint.ground.rgb;
  switch u32(paint.look.x) {
    case 0u: { color = planet(p); }
    case 1u: { color = dunes(p); }
    case 2u: { color = auroraStrip(p); }
    case 3u: { color = maze(p); }
    case 4u: { color = jelly(p); }
    case 5u: { color = ridges(p); }
    case 6u: { color = orbits(p); }
    case 7u: { color = mossField(p); }
    case 8u: { color = bands(p); }
    case 9u: { color = drops(p); }
    case 10u: { color = tree(p); }
    default: { color = squares(p); }
  }
  let grain = 0.985 + 0.03 * hashed(at.xy);
  return vec4f(clamp(color * grain, vec3f(0.0), vec3f(1.0)), 1.0);
}
`;

export const GALLERY_SHRINK_WGSL = `
@group(0) @binding(0) var larger: texture_2d<f32>;
@group(0) @binding(1) var largerSampler: sampler;
${COVER_WGSL}
@fragment
fn fragmentMain(@builtin(position) at: vec4f) -> @location(0) vec4f {
  return textureSampleLevel(larger, largerSampler, at.xy * 2.0 / vec2f(textureDimensions(larger)), 0.0);
}
`;
