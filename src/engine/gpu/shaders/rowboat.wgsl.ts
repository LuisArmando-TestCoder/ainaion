/** @central Paints the rowing boats: wood with grain running along each plank, worn paint that lets the wood show, a dark wet band by the waterline, and a soft shine where the varnish faces the sun. */
import { BOAT_PAINTS } from '../../world/rowboat.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

export const DRY_MARK = 2;

export const ROWBOAT_LOOK = {
  grainAlong: 1.1,
  grainAcross: 26,
  grainDark: 0.55,
  wearsBelow: 0.4,
  wetReaches: 0.07,
  wetDark: 0.5,
  shine: 90,
  shineGain: 0.55,
  ownTint: 0.12,
} as const;

const f = (value: number): string => value.toFixed(4);
const paints = Object.values(BOAT_PAINTS);

export function rowboatWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${LIT_SURFACE_WGSL}

struct Placed {
  turn: vec4f,
  at: vec4f,
}

@group(1) @binding(0) var<storage, read> placed: array<Placed>;

const PAINTS = array<vec4f, ${paints.length}>(${paints.map(({ color, gloss }) => `vec4f(${[...color, gloss].map(f).join(', ')})`).join(', ')});
const GRAINS = array<f32, ${paints.length}>(${paints.map(({ grain }) => f(grain)).join(', ')});
const BARE = vec3f(${BOAT_PAINTS.cedar.color.map((value) => f(value * 1.05)).join(', ')});

struct VertexIn {
  @location(0) at: vec4f,
  @location(1) normal: vec4f,
  @location(2) grain: vec2f,
}

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) grain: vec2f,
  @location(3) open: f32,
  @location(4) @interpolate(flat) paint: u32,
  @location(5) @interpolate(flat) own: f32,
}

fn turned(q: vec4f, v: vec3f) -> vec3f {
  let t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}

@vertex
fn vertexMain(in: VertexIn, @builtin(instance_index) index: u32) -> VertexOut {
  let place = placed[index];
  let world = place.at.xyz + turned(place.turn, in.at.xyz);
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, turned(place.turn, in.normal.xyz), in.grain, in.normal.w, u32(in.at.w), place.at.w);
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let paint = PAINTS[in.paint];
  let grain = GRAINS[in.paint];
  let place = vec3f(in.grain.x * ${f(ROWBOAT_LOOK.grainAlong)}, in.grain.y * ${f(ROWBOAT_LOOK.grainAcross)}, in.own * 7.3 + f32(in.paint));
  let close = 1.0 - smoothstep(6.0, 28.0, distance(frame.camera.xyz, in.world));
  let fibre = gradientNoise3(place, 311u) + 0.5 * gradientNoise3(place * vec3f(2.3, 3.1, 1.0), 312u) * close;
  let streaks = clamp(0.5 + fibre * 0.9, 0.0, 1.0);
  var albedo = paint.rgb * mix(1.0, mix(${f(1 - ROWBOAT_LOOK.grainDark)}, 1.25, streaks), grain);
  let wear = gradientNoise3(vec3f(in.grain * vec2f(2.6, 9.0), in.own * 3.1), 313u) + 0.35 * fibre;
  albedo = mix(albedo, BARE * (0.6 + 0.6 * streaks), smoothstep(${f(ROWBOAT_LOOK.wearsBelow)}, ${f(ROWBOAT_LOOK.wearsBelow + 0.12)}, wear) * (1.0 - grain) * 0.75);
  albedo *= 1.0 + ${f(ROWBOAT_LOOK.ownTint)} * sin(in.own * 12.9 + f32(in.paint) * 1.7);
  let over = length(in.world) - SEA_RADIUS;
  let wet = 1.0 - smoothstep(0.02, ${f(ROWBOAT_LOOK.wetReaches)}, over + 0.02 * fibre);
  albedo *= 1.0 - ${f(ROWBOAT_LOOK.wetDark)} * wet * step(0.99, in.open);
  let view = normalize(frame.camera.xyz - in.world);
  let normal = normalize(in.normal);
  let n = select(normal, -normal, dot(normal, view) < 0.0 && in.open > 0.99);
  let sun = frame.sun.xyz;
  let lit = litSurface(in.world, n, albedo * mix(in.open, 1.0, 0.25), in.open);
  let shine = pow(max(dot(n, normalize(sun + view)), 0.0), ${f(ROWBOAT_LOOK.shine)}) * paint.a * ${f(ROWBOAT_LOOK.shineGain)};
  let seen = clamp(dot(lit, vec3f(0.333)) / max(dot(albedo, vec3f(0.333)), 0.01), 0.0, 6.0);
  let skyShine = pow(max(1.0 - max(dot(n, view), 0.0), 0.0), 4.0) * paint.a * 0.22 * in.open;
  return vec4f(lit + shine * seen * vec3f(1.0, 0.92, 0.8) + skyShine * skyAmbient(reflect(-view, n), sun), select(1.0, ${f(DRY_MARK)}, in.open < 0.99));
}
`;
}
