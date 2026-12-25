/** @central How a view of the planet becomes concept art. Each look repaints the same picture the way a hand would: oil in strokes that keep the edges, watercolour that pools at them on rough paper, ink with a wash, a print in four flat inks, a pencil sheet with hatching. `plain` hangs a picture as it is. The four inks of a work are its paper, its line, its light and its accent. */
import { WORK_PICTURE_SIZE } from './gallery-work.wgsl.ts';
import { COVER_WGSL } from './screen.wgsl.ts';
import { f } from './wgsl-values.ts';

export const VIEW_LOOKS = ['plain', 'oil', 'watercolour', 'ink', 'print', 'pencil'] as const;
export type ViewLook = (typeof VIEW_LOOKS)[number];

export const VIEW_BRUSH = { oil: 3, oilStep: 0.0042, wet: 0.011, line: 0.0024, margin: 0.045, middle: 0.46 } as const;

const { oil, oilStep, wet, line, margin, middle } = VIEW_BRUSH;

export const GALLERY_VIEW_WGSL = `
struct Paint {
  paper: vec4f,
  ink: vec4f,
  light: vec4f,
  accent: vec4f,
  look: vec4f,
}
@group(0) @binding(0) var<uniform> paint: Paint;
@group(0) @binding(1) var view: texture_2d<f32>;
@group(0) @binding(2) var viewSampler: sampler;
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
  return 0.55 * smoothNoise(p) + 0.29 * smoothNoise(p * 2.03 + 7.0) + 0.16 * smoothNoise(p * 4.1 + 3.0);
}

fn seen(p: vec2f) -> vec3f {
  let size = vec2f(textureDimensions(view));
  let wide = size.x / size.y;
  let fit = select(vec2f(1.0, wide / paint.look.z), vec2f(paint.look.z / wide, 1.0), wide > paint.look.z);
  let uv = vec2f(p.x / paint.look.z, -p.y) * fit + 0.5;
  return textureSampleLevel(view, viewSampler, uv, 0.0).rgb;
}

fn greyOf(color: vec3f) -> f32 {
  return sqrt(dot(color, vec3f(0.2126, 0.7152, 0.0722)));
}

fn exposure() -> f32 {
  var sum = 0.0;
  for (var index = 0; index < 25; index++) {
    let spot = (vec2f(f32(index % 5), f32(index / 5)) - 2.0) * 0.2;
    sum += greyOf(seen(spot * vec2f(paint.look.z, 1.0)));
  }
  return clamp(${f(middle)} / max(sum / 25.0, 0.05), 0.8, 3.0);
}

fn slopeAt(p: vec2f, reach: f32) -> vec2f {
  let e = vec2f(reach, 0.0);
  return vec2f(greyOf(seen(p + e)) - greyOf(seen(p - e)), greyOf(seen(p + e.yx)) - greyOf(seen(p - e.yx)));
}

fn brushed(p: vec2f, reach: f32) -> vec3f {
  let lean = slopeAt(p, 0.012);
  let turn = atan2(lean.y, lean.x) + 0.8 * (smoothNoise(p * 14.0) - 0.5);
  let along = vec2f(-sin(turn), cos(turn));
  let over = vec2f(cos(turn), sin(turn));
  var best = vec3f(0.0);
  var calmest = 1e9;
  for (var quarter = 0; quarter < 4; quarter++) {
    let side = vec2f(select(-1.0, 1.0, (quarter & 1) == 1), select(-1.0, 1.0, quarter > 1));
    var sum = vec3f(0.0);
    var squares = vec3f(0.0);
    for (var i = 0; i <= ${oil}; i++) {
      for (var j = 0; j <= ${oil}; j++) {
        let color = seen(p + (over * f32(i) * side.x + along * f32(j) * side.y * 1.9) * reach);
        sum += color;
        squares += color * color;
      }
    }
    let count = ${f((oil + 1) ** 2)};
    let mean = sum / count;
    let spread = dot(abs(squares / count - mean * mean), vec3f(1.0));
    if (spread < calmest) {
      calmest = spread;
      best = mean;
    }
  }
  return best;
}

fn oil(p: vec2f) -> vec3f {
  let lifted = exposure();
  let color = brushed(p, ${f(oilStep)}) * mix(1.0, lifted * lifted, 0.45);
  let bristles = layered(vec2f(dot(p, vec2f(0.8, 0.6)) * 26.0, dot(p, vec2f(-0.6, 0.8)) * 190.0));
  let grey = dot(color, vec3f(0.3, 0.6, 0.1));
  return max(mix(vec3f(grey), color, 1.22), vec3f(0.0)) * (0.86 + 0.28 * bristles);
}

fn watercolour(p: vec2f) -> vec3f {
  let warp = (vec2f(layered(p * 9.0), layered(p * 9.0 + 31.0)) - 0.5) * 0.02;
  let color = brushed(p + warp, ${f(wet / oil)}) * exposure();
  let pooled = length(slopeAt(p + warp, ${f(wet)}));
  let tooth = layered(p * 120.0);
  let thin = 0.5 + 0.35 * layered(p * 5.0 + 11.0);
  let grey = dot(color, vec3f(0.3, 0.6, 0.1));
  let pigment = sqrt(max(mix(vec3f(grey), color, 1.35), vec3f(0.0)) * 1.25 + 0.012);
  let washed = mix(vec3f(1.0), clamp(pigment, vec3f(0.0), vec3f(1.0)), 0.92 - 0.24 * thin);
  let edge = max(abs(p.x) - 0.5 * paint.look.z, abs(p.y) - 0.5) + ${f(margin)} + 0.016 * (layered(p * 16.0) - 0.5);
  let laid = 1.0 - smoothstep(-0.004, 0.004, edge);
  let rim = exp(-abs(edge) * 160.0) * laid * 0.16;
  let sheet = mix(paint.light.rgb, paint.paper.rgb, smoothstep(0.35, 0.75, greyOf(paint.paper.rgb)));
  return sheet * mix(vec3f(1.0), washed * washed * (1.0 - min(pooled * 0.55, 0.4)) * (0.93 + 0.12 * tooth) * (1.0 - rim), laid);
}

fn inked(p: vec2f) -> vec3f {
  let shake = (vec2f(layered(p * 22.0), layered(p * 22.0 + 9.0)) - 0.5) * 0.006;
  let lifted = exposure();
  let grey = greyOf(brushed(p + shake, ${f(oilStep)})) * lifted;
  let outline = smoothstep(0.05, 0.2, lifted * length(slopeAt(p + shake, ${f(line)})) * (0.7 + 0.6 * layered(p * 40.0)));
  let wash = smoothstep(0.62, 0.05, grey + 0.12 * (layered(p * 7.0) - 0.5));
  let deep = smoothstep(0.26, 0.12, grey);
  var color = mix(paint.paper.rgb, mix(paint.paper.rgb, paint.accent.rgb, 0.72), wash);
  color = mix(color, paint.ink.rgb, max(deep * 0.88, outline));
  return mix(color, paint.light.rgb, smoothstep(0.72, 0.9, grey) * 0.75);
}

fn printed(p: vec2f) -> vec3f {
  let grey = greyOf(brushed(p, ${f(oilStep * 0.8)})) * exposure() + 0.03 * (layered(p * 90.0) - 0.5);
  let soft = 0.012;
  var color = mix(paint.ink.rgb, paint.accent.rgb, smoothstep(-soft, soft, grey - 0.2));
  color = mix(color, mix(paint.accent.rgb, paint.paper.rgb, 0.55), smoothstep(-soft, soft, grey - 0.33));
  color = mix(color, paint.paper.rgb, smoothstep(-soft, soft, grey - 0.45));
  color = mix(color, mix(paint.paper.rgb, paint.light.rgb, 0.6), smoothstep(-soft, soft, grey - 0.57));
  return mix(color, paint.light.rgb, smoothstep(-soft, soft, grey - 0.68));
}

fn hatch(p: vec2f, turn: f32, each: f32, dark: f32) -> f32 {
  let across = dot(p, vec2f(cos(turn), sin(turn))) * each + 0.9 * layered(p * 6.0);
  let gap = abs(fract(across) - 0.5) * 2.0;
  return smoothstep(1.0 - dark, 1.25 - dark, 1.0 - gap) * smoothstep(0.0, 0.2, dark);
}

fn pencilled(p: vec2f) -> vec3f {
  let shake = (vec2f(layered(p * 15.0), layered(p * 15.0 + 9.0)) - 0.5) * 0.005;
  let lifted = exposure();
  let grey = greyOf(brushed(p, ${f(oilStep * 0.7)})) * lifted;
  let dark = 1.0 - smoothstep(0.02, 0.62, grey);
  let outline = smoothstep(0.035, 0.17, lifted * length(slopeAt(p + shake, ${f(line)})));
  let fades = smoothstep(0.0, 0.16, 0.5 - max(abs(p.x) / paint.look.z, abs(p.y)) + 0.07 * (layered(p * 8.0) - 0.5));
  let strokes = max(hatch(p, 0.7, 70.0, dark * 0.5), hatch(p, 1.15, 64.0, max(dark - 0.5, 0.0) * 1.1));
  let tooth = 0.62 + 0.5 * layered(p * 210.0);
  let tint = mix(paint.paper.rgb, paint.accent.rgb, 0.6 * dark * fades);
  return mix(tint, paint.ink.rgb, clamp(max(strokes * 0.7, outline) * tooth * fades, 0.0, 0.94));
}

@fragment
fn fragmentMain(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let uv = at.xy / vec2f(${WORK_PICTURE_SIZE.map((side) => side.toFixed(1)).join(', ')});
  let p = vec2f((uv.x - 0.5) * paint.look.z, 0.5 - uv.y);
  var color = vec3f(0.0);
  switch u32(paint.look.x) {
    case 0u: { color = seen(p); }
    case 1u: { color = oil(p); }
    case 2u: { color = watercolour(p); }
    case 3u: { color = inked(p); }
    case 4u: { color = printed(p); }
    default: { color = pencilled(p); }
  }
  return vec4f(clamp(color * (0.985 + 0.03 * hashed(at.xy)), vec3f(0.0), vec3f(1.0)), 1.0);
}
`;
