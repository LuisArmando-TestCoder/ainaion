import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

export const COTTON = {
  red: [0.5, 0.022, 0.03],
  threadsAcross: 170,
  threadsDown: 200,
  weaveDepth: 0.16,
  slub: 0.12,
  fuzz: 0.22,
  shineThrough: 0.28,
  hem: 0.025,
  hemShade: 0.72,
} as const;

const f = (value: number): string => value.toFixed(4);

export function capeWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}

const COTTON_RED = vec3f(${COTTON.red.map(f).join(', ')});
const THREADS = vec2f(${f(COTTON.threadsAcross)}, ${f(COTTON.threadsDown)});

struct CapeOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) cloth: vec2f,
}

@vertex
fn capeVertex(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) cloth: vec2f) -> CapeOut {
  return CapeOut(frame.viewProjection * vec4f(position, 1.0), position, normal, cloth);
}

fn threadNoise(cell: vec2f, salt: u32) -> f32 {
  return f32(hash3(vec3i(vec2i(floor(cell)), 0), SEED + salt) & 0xffffu) / 65535.0;
}

fn weave(cloth: vec2f) -> vec3f {
  let thread = cloth * THREADS;
  let cell = floor(thread);
  let part = fract(thread) - 0.5;
  let warpOver = (i32(cell.x) + i32(cell.y)) % 2 == 0;
  let along = select(part.x, part.y, warpOver);
  let acrossThread = select(part.y, part.x, warpOver);
  let crown = cos(along * 3.14159) * (1.0 - 1.6 * acrossThread * acrossThread);
  let tilt = select(vec2f(-sin(along * 3.14159), 0.0), vec2f(0.0, -sin(along * 3.14159)), warpOver);
  return vec3f(tilt, crown);
}

@fragment
fn capeFragment(in: CapeOut, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  if (dot(in.world, frame.clip.xyz) + frame.clip.w < 0.0) {
    discard;
  }
  let view = normalize(frame.camera.xyz - in.world);
  let sun = frame.sun.xyz;
  let up = normalize(in.world);
  var n = normalize(in.normal);
  if (dot(n, view) < 0.0) {
    n = -n;
  }
  let footprint = max(fwidth(in.cloth.x) * THREADS.x, fwidth(in.cloth.y) * THREADS.y);
  let sharp = 1.0 - smoothstep(0.35, 1.1, footprint);
  let knit = weave(in.cloth);
  let acrossCloth = normalize(dpdx(in.world) * dpdy(in.cloth.y) - dpdy(in.world) * dpdx(in.cloth.y));
  let downCloth = normalize(cross(n, acrossCloth));
  n = normalize(n + (acrossCloth * knit.x + downCloth * knit.y) * ${f(COTTON.weaveDepth)} * 2.0 * sharp);
  let warpSlub = threadNoise(vec2f(in.cloth.x * THREADS.x, in.cloth.y * 9.0), 71u) - 0.5;
  let weftSlub = threadNoise(vec2f(in.cloth.x * 9.0, in.cloth.y * THREADS.y), 72u) - 0.5;
  let slub = 1.0 + (warpSlub + weftSlub) * ${f(COTTON.slub)} * mix(0.35, 1.0, sharp);
  let edge = min(min(in.cloth.x, 1.0 - in.cloth.x), 1.0 - in.cloth.y);
  let hem = mix(${f(COTTON.hemShade)}, 1.0, smoothstep(${f(COTTON.hem * 0.6)}, ${f(COTTON.hem)}, edge));
  let albedo = COTTON_RED * slub * hem * (1.0 + ${f(COTTON.weaveDepth)} * knit.z * sharp);

  let shadow = terrainShadow(in.world + up * 0.05, sun, SHADOW_STEPS_NEAR);
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * shadow;
  let facing = dot(n, sun);
  let wrap = clamp((facing + 0.35) / 1.35, 0.0, 1.0);
  let through = clamp(-facing, 0.0, 1.0) * ${f(COTTON.shineThrough)};
  let ambient = skyAmbient(up, sun) * (0.55 + 0.45 * dot(n, up));
  let fuzz = pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 3.0) * ${f(COTTON.fuzz)};
  let fibres = mix(albedo, vec3f(dot(albedo, vec3f(0.4)) + 0.25), 0.35) * fuzz;
  let color = albedo * (sunLight * (wrap + through) + ambient) + fibres * (sunLight * 0.5 + ambient);
  return vec4f(color, 1.0);
}
`;
}
