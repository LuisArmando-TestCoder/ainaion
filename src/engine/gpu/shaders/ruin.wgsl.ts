/** @central How ruin stone is shaded: a weathered grey whose grain follows the stone's own frame, courses of masonry, sand settled on upward faces and damp shade where the stone meets the ground. */
import { LIGHTHOUSE, LIGHTHOUSE_PAINT, lighthouseLantern } from '../../world/lighthouse.ts';
import { STONE_LOOKS } from '../../world/ruins.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

export const STONE = {
  pale: [0.56, 0.53, 0.47],
  dark: [0.33, 0.31, 0.29],
  dust: [0.76, 0.66, 0.47],
  course: 0.5,
  joint: 0.035,
  dustOnTop: 0.55,
  groundShade: 0.5,
  groundShadeDepth: 0.6,
} as const;

const rgb = (colour: readonly number[]): string => `vec3f(${colour.join(', ')})`;

export function ruinWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${LIT_SURFACE_WGSL}

struct RuinVertex {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) stone: vec3f,
  @location(3) @interpolate(flat) look: f32,
}

const BANDED = ${STONE_LOOKS.indexOf('banded')}.0;

fn stoneHash(cell: vec3f) -> f32 {
  return fract(sin(dot(cell, vec3f(12.9898, 78.233, 37.719))) * 43758.5453);
}

fn stoneGrain(p: vec3f) -> f32 {
  let cell = floor(p);
  let t = fract(p);
  let w = t * t * (3.0 - 2.0 * t);
  let low = mix(mix(stoneHash(cell), stoneHash(cell + vec3f(1.0, 0.0, 0.0)), w.x), mix(stoneHash(cell + vec3f(0.0, 1.0, 0.0)), stoneHash(cell + vec3f(1.0, 1.0, 0.0)), w.x), w.y);
  let high = mix(mix(stoneHash(cell + vec3f(0.0, 0.0, 1.0)), stoneHash(cell + vec3f(1.0, 0.0, 1.0)), w.x), mix(stoneHash(cell + vec3f(0.0, 1.0, 1.0)), stoneHash(cell + vec3f(1.0, 1.0, 1.0)), w.x), w.y);
  return mix(low, high, w.z);
}

fn masonryJoint(stone: vec3f) -> f32 {
  let row = floor(stone.y / ${STONE.course});
  let shifted = stone + vec3f(row * 0.37, 0.0, row * 0.61);
  let brick = abs(fract(shifted / vec3f(${STONE.course * 2}, ${STONE.course}, ${STONE.course * 2})) - 0.5) * vec3f(${STONE.course * 2}, ${STONE.course}, ${STONE.course * 2});
  let edge = min(min(${STONE.course} - brick.x, ${STONE.course / 2} - brick.y), ${STONE.course} - brick.z);
  return 1.0 - smoothstep(0.0, ${STONE.joint}, edge);
}

fn bandedTower(world: vec3f, n: vec3f, stone: vec3f) -> vec3f {
  if (stone.y > ${lighthouseLantern().from} && stone.y < ${lighthouseLantern().to} && abs(n.y) < 0.5) {
    return ${rgb(LIGHTHOUSE_PAINT.glow)};
  }
  let band = floor(max(stone.y, 0.0) / ${LIGHTHOUSE.bandMetres.toFixed(1)});
  let paint = mix(${rgb(LIGHTHOUSE_PAINT.pale)}, ${rgb(LIGHTHOUSE_PAINT.band)}, band - 2.0 * floor(band / 2.0));
  let grain = stoneGrain(stone * 4.0) * 0.5 + stoneGrain(stone * 13.0) * 0.5;
  let course = abs(fract(stone.y / ${LIGHTHOUSE_PAINT.course}) - 0.5) * ${LIGHTHOUSE_PAINT.course};
  let joint = 1.0 - smoothstep(0.0, ${STONE.joint}, ${LIGHTHOUSE_PAINT.course / 2} - course);
  let albedo = paint * (0.86 + 0.14 * grain) * (1.0 - 0.25 * joint);
  return litSurface(world, n, pow(albedo, vec3f(2.2)), 1.0);
}

@vertex
fn ruinVertex(@location(0) world: vec3f, @location(1) normal: vec3f, @location(2) stone: vec3f, @location(3) look: f32) -> RuinVertex {
  return RuinVertex(frame.viewProjection * vec4f(world, 1.0), world, normal, stone, look);
}

@fragment
fn ruinFragment(in: RuinVertex) -> @location(0) vec4f {
  if (dot(in.world, frame.clip.xyz) + frame.clip.w < 0.0) {
    discard;
  }
  let n = normalize(in.normal);
  let up = normalize(in.world);
  if (in.look == BANDED) {
    return vec4f(bandedTower(in.world, n, in.stone), 1.0);
  }
  let grain = stoneGrain(in.stone * 3.0) * 0.6 + stoneGrain(in.stone * 11.0) * 0.4;
  let block = stoneHash(floor(in.stone / ${STONE.course}));
  let rock = mix(${rgb(STONE.dark)}, ${rgb(STONE.pale)}, clamp(grain * 0.7 + block * 0.3, 0.0, 1.0)) * (1.0 - 0.45 * masonryJoint(in.stone));
  let dusted = mix(rock, ${rgb(STONE.dust)}, ${STONE.dustOnTop} * smoothstep(0.6, 0.95, dot(n, up)) * (0.5 + 0.5 * grain));
  let height = length(in.world) - PLANET_RADIUS - terrainHeight(up);
  let occlusion = mix(${STONE.groundShade}, 1.0, smoothstep(0.0, ${STONE.groundShadeDepth}, height));
  return vec4f(litSurface(in.world, n, pow(dusted, vec3f(2.2)) * occlusion, occlusion), 1.0);
}
`;
}
