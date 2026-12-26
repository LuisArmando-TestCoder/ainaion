/** @central How the menu's glass looks. Each panel is a drop of clear glass with a rounded rim: its middle lets the world through softly, its rim bends the light in from beside it and splits it into colours, and a lamp up on the left draws a gloss along its edges. Nothing here is painted on; what the glass shows is the world behind it. */
import { FINISH } from './finish.wgsl.ts';
import { COVER_WGSL } from './screen.wgsl.ts';

export const GLASS = {
  mostPanels: 48,
  floatsPerPanel: 8,
  drawnFor: 720,
  shadowReach: 26,
  shadowSoft: 9,
  shadowFall: 5,
  shadowDark: 0.3,
  rimShare: 0.3,
  rimPerCorner: 1.05,
  widestRim: 42,
  bend: 84,
  magnify: 0.07,
  split: 0.5,
  taps: 12,
  frostAtRim: 0.8,
  frostInside: 5,
  dim: 0.74,
  brightest: 0.06,
  colour: 1.18,
  gloss: 2.6,
  edgeWide: 1.5,
  edgeLight: 0.22,
  lampLight: 1.5,
  farLight: 0.8,
  innerGlow: 0.3,
  sheen: 0.06,
  rainbow: 0.4,
  litLight: 0.03,
} as const;

const f = (value: number): string => value.toFixed(4);

export const GLASS_LIGHT_WGSL = `
@group(0) @binding(0) var picture: texture_2d<f32>;
@group(0) @binding(1) var smoothSampler: sampler;
${COVER_WGSL}
@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let texel = 1.0 / vec2f(textureDimensions(picture));
  let middle = clip.xy * 2.0 * texel;
  var gathered = vec4f(0.0);
  for (var corner = 0; corner < 4; corner++) {
    let aside = vec2f(f32(corner & 1), f32(corner >> 1)) * 2.0 - 1.0;
    gathered += textureSampleLevel(picture, smoothSampler, middle + aside * texel, 0.0);
  }
  return gathered / 4.0;
}
`;

export const GLASS_WGSL = `
struct Panel {
  place: vec4f,
  look: vec4f,
}
struct Panels {
  size: vec4f,
  each: array<Panel, ${GLASS.mostPanels}>,
}
@group(0) @binding(0) var<uniform> panels: Panels;
@group(0) @binding(1) var clear: texture_2d<f32>;
@group(0) @binding(2) var frosted: texture_2d<f32>;
@group(0) @binding(3) var smoothSampler: sampler;

struct Drawn {
  @builtin(position) clip: vec4f,
  @location(0) @interpolate(flat) index: u32,
}

@vertex
fn vertexMain(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> Drawn {
  let panel = panels.each[index];
  let unit = panels.size.y / ${f(GLASS.drawnFor)};
  let corner = vec2f(f32(vertex & 1u), f32((vertex >> 1u) & 1u));
  let at = panel.place.xy + corner * panel.place.zw + (corner * 2.0 - 1.0) * ${f(GLASS.shadowReach)} * unit;
  let uv = at / panels.size.xy;
  return Drawn(vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0), index);
}

fn away(at: vec2f, half: vec2f, corner: f32) -> f32 {
  let past = abs(at) - half + corner;
  return length(max(past, vec2f(0.0))) + min(max(past.x, past.y), 0.0) - corner;
}

fn luminance(color: vec3f) -> f32 {
  return dot(color, vec3f(0.2126, 0.7152, 0.0722));
}

fn spectrum(share: f32) -> vec3f {
  let far = (vec3f(share) - vec3f(0.8, 0.5, 0.2)) / 0.24;
  return exp(-far * far);
}

@fragment
fn fragmentMain(drawn: Drawn) -> @location(0) vec4f {
  let panel = panels.each[drawn.index];
  let unit = panels.size.y / ${f(GLASS.drawnFor)};
  let half = panel.place.zw * 0.5;
  let corner = panel.look.x;
  let at = drawn.clip.xy - panel.place.xy - half;
  let outside = away(at, half, corner);
  let shade = ${f(GLASS.shadowDark)} * exp(-max(away(at - vec2f(0.0, ${f(GLASS.shadowFall)} * unit), half, corner), 0.0) / (${f(GLASS.shadowSoft)} * unit)) * smoothstep(${f(GLASS.shadowReach)}, ${f(GLASS.shadowReach / 2)}, outside / unit);
  let covered = clamp(0.5 - outside, 0.0, 1.0);
  if (covered <= 0.0) {
    return vec4f(0.0, 0.0, 0.0, shade * panel.look.y);
  }
  let step = 0.75;
  let slope = vec2f(away(at + vec2f(step, 0.0), half, corner) - away(at - vec2f(step, 0.0), half, corner), away(at + vec2f(0.0, step), half, corner) - away(at - vec2f(0.0, step), half, corner));
  let outward = slope / max(length(slope), 1e-4);
  let rim = min(min(min(half.x, half.y) * 2.0 * ${f(GLASS.rimShare)}, corner * ${f(GLASS.rimPerCorner)}), ${f(GLASS.widestRim)} * unit);
  let depth = clamp(-outside / rim, 0.0, 1.0);
  let tilt = 1.0 - sqrt(1.0 - (1.0 - depth) * (1.0 - depth));
  let bend = -outward * tilt * min(${f(GLASS.bend)} * unit, rim * 2.4) - at * ${f(GLASS.magnify)} * depth;
  let frost = mix(${f(GLASS.frostAtRim)}, ${f(GLASS.frostInside)}, depth) * unit;
  var gathered = vec3f(0.0);
  var weights = vec3f(0.0);
  for (var tap = 0; tap < ${GLASS.taps}; tap++) {
    let share = (f32(tap) + 0.5) / ${f(GLASS.taps)};
    let turned = f32(tap) * 2.3999632;
    let aside = vec2f(cos(turned), sin(turned)) * sqrt(share) * frost;
    let uv = (drawn.clip.xy + bend * (1.0 + ${f(GLASS.split)} * (share - 0.5) * 2.0) + aside) / panels.size.xy;
    let weight = spectrum(share);
    let seen = mix(textureSampleLevel(clear, smoothSampler, uv, 0.0).rgb, textureSampleLevel(frosted, smoothSampler, uv, 0.0).rgb, smoothstep(0.35, 0.95, depth));
    gathered += seen * weight;
    weights += weight;
  }
  let light = gathered / weights * ${f(GLASS.dim)};
  let vivid = max(mix(vec3f(luminance(light)), light, ${f(GLASS.colour)}), vec3f(0.0));
  let over = luminance(vivid) * ${f(FINISH.exposure)} / ${f(GLASS.brightest)};
  let held = vivid / sqrt(1.0 + over * over);
  let facing = dot(outward, normalize(vec2f(-0.55, -0.83)));
  let lamp = ${f(GLASS.lampLight)} * pow(max(facing, 0.0), 2.4) + ${f(GLASS.farLight)} * pow(max(-facing, 0.0), 3.2);
  let edge = smoothstep(${f(GLASS.edgeWide * 2)}, 0.0, -outside / unit);
  let bow = 0.5 + 0.5 * cos(6.2831853 * (vec3f(0.0, 0.33, 0.67) + facing * 0.7 + depth * 1.6));
  let tinge = mix(vec3f(1.0), bow * 1.5, ${f(GLASS.rainbow)});
  let sheen = ${f(GLASS.sheen)} * smoothstep(0.1, -1.0, at.y / half.y + 0.35 * at.x / half.x);
  let lit = panel.look.z;
  let gloss = tinge * (edge * (${f(GLASS.edgeLight)} + lamp) * (1.0 + 0.6 * lit) + tilt * lamp * ${f(GLASS.innerGlow)}) + sheen + lit * ${f(GLASS.litLight)} * (0.45 + 0.55 * tilt);
  let color = held + gloss * ${f(GLASS.gloss)};
  let cover = mix(shade, 1.0, covered) * panel.look.y;
  return vec4f(color * covered * panel.look.y, cover);
}
`;
