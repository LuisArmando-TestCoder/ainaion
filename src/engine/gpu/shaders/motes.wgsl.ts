/** @central The white dust in the air under the crowns: a great many tiny motes that drift slowly and turn in small eddies around the eye. A mote shows only where crowns stand over it and a ray of the sun comes through them, so the dust draws the rays, and each mote lights up and goes out as it drifts through one. Nothing is stored. Every mote has its own place in a box that repeats through the world, and only the box around the eye is drawn, in the pass that lays the air. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const MOTES = {
  grains: 7000, boxMetres: 13, fadesFrom: 0.3, nearest: [0.25, 0.7],
  size: [0.0018, 0.0048], leastAngle: 0.0012, blurWithin: 1.6, blur: 0.006,
  drift: [0.07, 0.03], sinks: 0.015, eddy: { metres: 0.2, turns: 0.3 },
  white: [1.0, 0.97, 0.9], sunlit: 1.6, againstSun: 6, forward: 6, leastCrowns: [0.05, 0.4], inRay: [0.15, 0.6],
} as const;

const P = MOTES;

export function motesWgsl(plan: PlanetPlan): string | undefined {
  if (plan.recipe.skyUnderCrowns === undefined) return undefined;
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SUN_VISIBILITY_WGSL}
@group(1) @binding(0) var sceneDepth: texture_depth_2d;

struct Mote {
  @builtin(position) clip: vec4f,
  @location(0) local: vec2f,
  @location(1) @interpolate(flat) world: vec3f,
  @location(2) @interpolate(flat) bright: f32,
}

const CORNERS = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));

fn chance(mote: u32, which: i32) -> f32 {
  return f32(hash3(vec3i(i32(mote), which, 7), 131u) & 0xffffu) / 65536.0;
}

@vertex
fn vertexMain(@builtin(vertex_index) vertex: u32, @builtin(instance_index) mote: u32) -> Mote {
  let lens = frame.camera.xyz;
  let up = normalize(lens);
  let own = vec3f(chance(mote, 0), chance(mote, 1), chance(mote, 2));
  let time = frame.camera.w;
  let ahead = normalize(cross(up, vec3f(0.31, 0.83, 0.47)));
  let aside = cross(up, ahead);
  let carried = (ahead * ${f(P.drift[0])} + aside * ${f(P.drift[1])} - up * ${f(P.sinks)}) * time;
  let beat = time * ${f(P.eddy.turns)} * (0.6 + 0.8 * own.x) + own * ${f(2 * Math.PI)};
  let eddy = (ahead * sin(beat.x) + aside * cos(beat.y * 1.0) + up * 0.6 * sin(beat.z)) * ${f(P.eddy.metres)};
  let centre = lens + (fract(own + (carried - lens) / ${f(P.boxMetres)}) - 0.5) * ${f(P.boxMetres)} + eddy;
  let away = distance(centre, lens);
  let size = mix(${P.size.map(f).join(', ')}, own.y * own.y);
  let wide = max(size, away * ${f(P.leastAngle)}) + ${f(P.blur)} * max(0.0, 1.0 - away / ${f(P.blurWithin)});
  let fades = (1.0 - smoothstep(${f(P.boxMetres * P.fadesFrom)}, ${f(P.boxMetres * 0.5)}, away)) * smoothstep(${P.nearest.map(f).join(', ')}, away);
  let toEye = (lens - centre) / max(away, 1e-3);
  let across = normalize(cross(up, toEye));
  let over = cross(toEye, across);
  let corner = CORNERS[vertex];
  let world = centre + (across * corner.x + over * corner.y) * wide;
  return Mote(frame.viewProjection * vec4f(world, 1.0), corner, centre, fades * smoothstep(${P.leastCrowns.map(f).join(', ')}, crownsOver(centre)) * min(1.0, size / wide));
}

@fragment
fn mistFragment(mote: Mote) -> @location(0) vec4f {
  let round = max(1.0 - dot(mote.local, mote.local), 0.0);
  if (round * mote.bright <= 0.0 || textureLoad(sceneDepth, vec2i(mote.clip.xy), 0) > mote.clip.z || cutAway(mote.world)) {
    discard;
    return vec4f(0.0);
  }
  let sun = frame.sun.xyz;
  let against = pow(max(dot(normalize(mote.world - frame.camera.xyz), sun), 0.0), ${f(P.forward)});
  let reaches = smoothstep(${P.inRay.map(f).join(', ')}, treeShade(mote.world)) * cloudShade(mote.world);
  let sunLight = sunLightAt(mote.world, sun, frame.sun.w) * frame.lightTint.rgb * reaches * (${f(P.sunlit)} + ${f(P.againstSun)} * against);
  return vec4f(sunLight * ${vec3(P.white)} * round * mote.bright, 0.0);
}
`;
}
