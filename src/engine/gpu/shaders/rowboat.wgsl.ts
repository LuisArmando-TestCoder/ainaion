/** @central Paints the rowing boats: old wood gone silver in uneven patches with grain running along each plank, faded paint that lets the wood show, and a dark wet band by the waterline. The varnish is long gone, so only a trace of shine is left on what is bronze. The light comes from boat-light.wgsl.ts, so the paint is one in every place. */
import { WOOD_FIBRE_WGSL } from '../../techniques/index.ts';
import { BOAT_PAINTS } from '../../world/rowboat.ts';
import { OLD_WOOD, OLD_WOOD_WGSL } from './old-wood.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const DRY_MARK = 2;

export const ROWBOAT_LOOK = {
  grainAlong: 1.1,
  grainAcross: 26,
  grainDark: 0.55,
  wearsBelow: 0.4,
  wetReaches: 0.07,
  wetDark: 0.5,
  shine: 40,
  shineGain: 0.05,
  skyGain: 0.03,
  silvers: 0.68,
  ownTint: 0.12,
  rim: { wide: 0.07, light: [1.5, 1.9, 2.4] },
} as const;

const paints = Object.values(BOAT_PAINTS);

export const ROWBOAT_PLACE_WGSL = `
struct Placed {
  turn: vec4f,
  at: vec4f,
}

@group(1) @binding(0) var<storage, read> placed: array<Placed>;
`;

export function rowboatWgsl(light: string): string {
  return `
${light}
${OLD_WOOD_WGSL}
${WOOD_FIBRE_WGSL}

${ROWBOAT_PLACE_WGSL}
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
  @location(6) over: f32,
  @location(7) @interpolate(flat) faded: f32,
}

@vertex
fn vertexMain(in: VertexIn, @builtin(instance_index) index: u32) -> VertexOut {
  let place = placed[index];
  let world = place.at.xyz + turnedBy(place.turn, in.at.xyz);
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, turnedBy(place.turn, in.normal.xyz), in.grain, in.normal.w, u32(in.at.w), floor(place.at.w), in.at.y, fract(place.at.w));
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let crumbles = 0.5 + 0.5 * gradientNoise3(vec3f(in.grain * vec2f(7.0, 31.0), in.own + f32(in.paint)), 317u);
  let left = crumbles - in.faded * 1.1;
  if (in.faded > 0.0 && left < 0.0) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let rim = step(1e-4, in.faded) * (1.0 - smoothstep(0.0, ${f(ROWBOAT_LOOK.rim.wide)}, left));
  let paint = PAINTS[in.paint];
  let grain = GRAINS[in.paint];
  let place = vec3f(in.grain.x * ${f(ROWBOAT_LOOK.grainAlong)}, in.grain.y * ${f(ROWBOAT_LOOK.grainAcross)}, in.own * 7.3 + f32(in.paint));
  let close = 1.0 - smoothstep(6.0, 28.0, distance(frame.camera.xyz, in.world));
  let fibre = woodFibre(place, vec3f(2.3, 3.1, 1.0), 0.5 * close, 311u);
  let streaks = woodStreaks(fibre, 0.9);
  var albedo = paint.rgb * mix(1.0, mix(${f(1 - ROWBOAT_LOOK.grainDark)}, 1.25, streaks), grain);
  let wear = gradientNoise3(vec3f(in.grain * vec2f(2.6, 9.0), in.own * 3.1), 313u) + 0.35 * fibre;
  albedo = mix(albedo, BARE * (0.6 + 0.6 * streaks), smoothstep(${f(ROWBOAT_LOOK.wearsBelow)}, ${f(ROWBOAT_LOOK.wearsBelow + 0.12)}, wear) * (1.0 - grain) * 0.75);
  albedo *= 1.0 + ${f(ROWBOAT_LOOK.ownTint)} * sin(in.own * 12.9 + f32(in.paint) * 1.7);
  let isWood = step(paint.a, 0.95);
  let patch_ = agePatches(place * vec3f(1.0, 0.16, 2.0));
  albedo = mix(albedo, ${vec3(OLD_WOOD.silver)} * (0.7 + 0.6 * streaks), isWood * clamp(${f(ROWBOAT_LOOK.silvers)} * (0.75 + patch_) * (0.35 + 0.65 * grain), 0.0, 0.75));
  let wet = 1.0 - smoothstep(0.02, ${f(ROWBOAT_LOOK.wetReaches)}, in.over + 0.02 * fibre);
  albedo *= 1.0 - ${f(ROWBOAT_LOOK.wetDark)} * wet * step(0.99, in.open);
  let view = normalize(frame.camera.xyz - in.world);
  let normal = normalize(in.normal);
  let n = select(normal, -normal, dot(normal, view) < 0.0 && in.open > 0.99);
  let sun = frame.sun.xyz;
  let lit = boatLight(in.world, n, albedo * mix(in.open, 1.0, 0.25), in.open, 1.0 - isWood);
  let shine = sunOnBoat(in.world) * pow(max(dot(n, normalize(sun + view)), 0.0), ${f(ROWBOAT_LOOK.shine)}) * paint.a * mix(0.55, ${f(ROWBOAT_LOOK.shineGain)}, isWood);
  let seen = clamp(dot(lit, vec3f(0.333)) / max(dot(albedo, vec3f(0.333)), 0.01), 0.0, 6.0);
  let skyShine = pow(max(1.0 - max(dot(n, view), 0.0), 0.0), 4.0) * paint.a * mix(0.22, ${f(ROWBOAT_LOOK.skyGain)}, isWood) * in.open;
  return vec4f(lit + shine * seen * vec3f(1.0, 0.92, 0.8) + skyShine * boatMirrors(in.world, reflect(-view, n)) + ${vec3(ROWBOAT_LOOK.rim.light)} * rim, select(1.0, ${f(DRY_MARK)}, in.open < 0.99));
}
`;
}
