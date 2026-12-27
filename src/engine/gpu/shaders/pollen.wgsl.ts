/** @central The pollen in the air of the woods: a great many tiny golden grains that drift on the wind and turn in small eddies around the eye. Nothing is stored. Every grain has its own place in a box that repeats through the world, and only the box around the lens is drawn. A grain glows when the sun reaches it, most of all when it hangs between the eye and the sun, and fades before the box ends. A grain close to the lens is a wide faint disc, as a lens would show it. It is drawn over the picture, in the pass of the air, and hides behind whatever stands nearer. */
import { declaredWgsl, type PlanetPlan } from '../../world/planet-recipe.ts';
import { saltCoverWgsl } from '../../world/salt-land.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const POLLEN = {
  grains: 7000, boxMetres: 13, fadesFrom: 0.3, nearest: [0.25, 0.7],
  size: [0.0035, 0.0095], leastAngle: 0.0018, blurWithin: 1.6, blur: 0.006,
  drift: [0.13, 0.05], sinks: 0.02, eddy: { metres: 0.22, turns: 0.5 },
  glow: [1.0, 0.8, 0.42], sunlit: 1, againstSun: 6, shade: 1.6, forward: 6,
} as const;

const P = POLLEN;

export function pollenWgsl(plan: PlanetPlan): string | undefined {
  const { woodsOpen } = plan.recipe;
  if (!woodsOpen) return undefined;
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SUN_VISIBILITY_WGSL}
${declaredWgsl([woodsOpen], plan.seed)}
${saltCoverWgsl(plan)}
@group(1) @binding(0) var sceneDepth: texture_depth_2d;

struct Grain {
  @builtin(position) clip: vec4f,
  @location(0) local: vec2f,
  @location(1) @interpolate(flat) world: vec3f,
  @location(2) @interpolate(flat) bright: f32,
}

const CORNERS = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));

fn chance(grain: u32, which: i32) -> f32 {
  return f32(hash3(vec3i(i32(grain), which, 7), 131u) & 0xffffu) / 65536.0;
}

@vertex
fn vertexMain(@builtin(vertex_index) vertex: u32, @builtin(instance_index) grain: u32) -> Grain {
  let lens = frame.camera.xyz;
  let up = normalize(lens);
  let open = woodsShare(up);
  if (open <= 0.0) {
    return Grain(vec4f(0.0, 0.0, -1.0, 1.0), vec2f(0.0), vec3f(0.0), 0.0);
  }
  let own = vec3f(chance(grain, 0), chance(grain, 1), chance(grain, 2));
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
  return Grain(frame.viewProjection * vec4f(world, 1.0), corner, centre, open * fades * min(1.0, size / wide));
}

fn woodsShare(up: vec3f) -> f32 {
  return ${woodsOpen.called}(up) * (1.0 - saltOn(up));
}

@fragment
fn mistFragment(grain: Grain) -> @location(0) vec4f {
  let round = max(1.0 - dot(grain.local, grain.local), 0.0);
  if (round * grain.bright <= 0.0 || textureLoad(sceneDepth, vec2i(grain.clip.xy), 0) > grain.clip.z || cutAway(grain.world)) {
    discard;
    return vec4f(0.0);
  }
  let sun = frame.sun.xyz;
  let up = normalize(grain.world);
  let against = pow(max(dot(normalize(grain.world - frame.camera.xyz), sun), 0.0), ${f(P.forward)});
  let reaches = treeShade(grain.world) * cloudShade(grain.world);
  let sunLight = sunLightAt(grain.world, sun, frame.sun.w) * frame.lightTint.rgb * reaches * (${f(P.sunlit)} + ${f(P.againstSun)} * against);
  let sky = skyAmbient(up, sun) * frame.shadeTint.rgb * ${f(P.shade)};
  return vec4f((sunLight + sky) * ${vec3(P.glow)} * round * grain.bright, 0.0);
}
`;
}
