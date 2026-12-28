/** @central The air of the waterfalls, in three layers: spray thrown up where the water lands, a torn veil that comes down with it, and heavy mist that heaps up over the pool and creeps along it. Every fall is one flat piece that covers a ball of air around its foot, drawn over the picture in the pass of the air, so a fall that is far off, behind the eye or small in the picture costs almost nothing. The air is walked in steps inside that ball alone. With the sun behind the eye the drops bend it back into a rainbow, and only in air that is wet and sunlit. A small fall throws the same shapes as a great one, only smaller and thinner. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { normalize } from '../../math/vec3.ts';
import type { RiverFalling } from '../../world/rivers/index.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { WATERFALL_WGSL } from './waterfall.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const FALL_MIST = {
  measured: { drop: 30, least: 0.3, half: 6.5 },
  around: 17, middle: 6, reach: 9, steps: 14, thick: 0.42, heavy: 1.4,
  seenUntil: [220, 420], forward: 0.55, evenly: 0.3, sunShare: 1.6, skyShare: 1.7,
  rainbow: { red: 0.7396, violet: 0.7604, gain: 0.16, fades: 0.3 },
} as const;

const M = FALL_MIST;

export const mistScaleOf = ({ drop, half }: Pick<RiverFalling, 'drop' | 'half'>): number => Math.max(M.measured.least, Math.sqrt((drop / M.measured.drop) * Math.max(half / M.measured.half, 0.5)) * 1.1);

const airOf = (fall: RiverFalling): string => `Fall(vec4f(${vec3(fall.foot)}, ${f(mistScaleOf(fall))}), vec4f(${vec3(normalize(fall.toward))}, ${f(fall.half)}), ${f(fall.drop)})`;

export function fallMistWgsl(plan: PlanetPlan): string | undefined {
  const falls = plan.recipe.rivers?.fallsOf(plan.seed) ?? [];
  if (falls.length === 0) return undefined;
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SUN_VISIBILITY_WGSL}
${INTERLEAVED_WGSL}

fn noise(p: vec3f) -> f32 {
  return clamp(0.5 + 0.72 * gradientNoise3(p, 470u), 0.0, 1.0);
}
${WATERFALL_WGSL}
@group(1) @binding(0) var sceneDepth: texture_depth_2d;

struct Fall { foot: vec4f, toward: vec4f, drop: f32 }

const FALLS = array<Fall, ${falls.length}>(${falls.map(airOf).join(', ')});
const CORNERS = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));

struct Air {
  @builtin(position) clip: vec4f,
  @location(0) @interpolate(flat) fall: u32,
  @location(1) @interpolate(flat) shows: f32,
  @location(2) @interpolate(flat) sunLight: vec3f,
}

fn middleOf(fall: Fall) -> vec3f {
  return fall.foot.xyz + normalize(fall.foot.xyz) * ${f(M.middle)} * fall.foot.w;
}

@vertex
fn vertexMain(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> Air {
  let fall = FALLS[index];
  let middle = middleOf(fall);
  let around = ${f(M.around)} * fall.foot.w;
  let toMiddle = middle - frame.camera.xyz;
  let away = length(toMiddle);
  let shows = 1.0 - smoothstep(${M.seenUntil.map(f).join(', ')}, away);
  if (shows <= 0.0) {
    return Air(vec4f(0.0, 0.0, -1.0, 1.0), index, 0.0, vec3f(0.0));
  }
  let sun = frame.sun.xyz;
  let sunLight = sunLightAt(middle, sun, frame.sun.w) * frame.lightTint.rgb * groundVisibility(middle, sun, SHADOW_STEPS_FAR) * cloudShade(middle);
  if (away < around * 1.2) {
    return Air(vec4f(CORNERS[vertex], 0.5, 1.0), index, shows, sunLight);
  }
  let toward = toMiddle / away;
  let across = normalize(cross(toward, normalize(middle)));
  let wide = around * away / sqrt(away * away - around * around);
  let corner = middle + (across * CORNERS[vertex].x + cross(across, toward) * CORNERS[vertex].y) * wide;
  return Air(frame.viewProjection * vec4f(corner, 1.0), index, shows, sunLight);
}

fn unproject(ndc: vec2f, depth: f32) -> vec3f {
  let p = frame.inverseViewProjection * vec4f(ndc, depth, 1.0);
  return p.xyz / p.w;
}

fn sprayAt(p: vec3f, fall: Fall, seconds: f32) -> f32 {
  let size = fall.foot.w;
  let up = normalize(fall.foot.xyz);
  let away = p - fall.foot.xyz;
  let at = vec3f(dot(away, fall.toward.xyz), dot(away, up), dot(away, cross(up, fall.toward.xyz))) / size;
  if (at.y < -0.5) {
    return 0.0;
  }
  let half = fall.toward.w / size;
  let landing = vec4f(0.0, -half, 0.0, half);
  let above = vec3f(at.x, max(at.y, 0.0), at.z);
  let thrown = thrownSpray(above, landing, ${f(M.reach)}, seconds) + ${f(M.heavy)} * heavyMist(above, landing, ${f(M.reach)}, seconds);
  let inBall = smoothstep(${f(M.around)}, ${f(M.around * 0.6)}, distance(at, vec3f(0.0, ${f(M.middle)}, 0.0)));
  return ${f(M.thick)} / size * (thrown + veilMist(above, landing, fall.drop / size, seconds)) * inBall;
}

fn rainbowAt(direction: vec3f, sun: vec3f) -> vec3f {
  let hue = (dot(direction, -sun) - ${f(M.rainbow.red)}) / ${f(M.rainbow.violet - M.rainbow.red)};
  let apart = (vec3f(hue) - vec3f(0.12, 0.45, 0.8)) / ${f(M.rainbow.fades)};
  let bands = max(1.0 - apart * apart, vec3f(0.0));
  return bands * bands * ${f(M.rainbow.gain)};
}

@fragment
fn mistFragment(air: Air) -> @location(0) vec4f {
  let fall = FALLS[air.fall];
  let middle = middleOf(fall);
  let around = ${f(M.around)} * fall.foot.w;
  let ndc = vec2f(air.clip.x / frame.screen.x * 2.0 - 1.0, 1.0 - air.clip.y / frame.screen.y * 2.0);
  let lens = frame.camera.xyz;
  let direction = normalize(unproject(ndc, 0.0001) - lens);
  let toMiddle = middle - lens;
  let along = dot(toMiddle, direction);
  let inside = around * around - dot(toMiddle, toMiddle) + along * along;
  if (inside <= 0.0) {
    return vec4f(0.0);
  }
  let depth = textureLoad(sceneDepth, vec2i(air.clip.xy), 0);
  let seen = select(1e6, dot(unproject(ndc, depth) - lens, direction), depth > 0.0);
  let start = max(max(entryMetres(lens, direction), 0.0), along - sqrt(inside));
  let stride = (min(along + sqrt(inside), seen) - start) / ${f(M.steps)};
  if (stride <= 0.0) {
    return vec4f(0.0);
  }
  let sun = frame.sun.xyz;
  let phase = mix(henyeyGreenstein(dot(direction, sun), ${f(M.forward)}), 0.25 / PI, ${f(M.evenly)}) * ${f(M.sunShare)};
  let glow = skyAmbient(normalize(middle), sun) * ${f(M.skyShare)} * frame.shadeTint.rgb + air.sunLight * phase;
  let offset = interleaved(air.clip.xy, frame.screen.z % 64.0);
  var thickness = 0.0;
  for (var step = 0; step < ${M.steps}; step++) {
    thickness += sprayAt(lens + direction * (start + (f32(step) + offset) * stride), fall, frame.camera.w);
  }
  let covers = (1.0 - exp(-thickness * stride)) * air.shows;
  return vec4f(glow * covers + rainbowAt(direction, sun) * air.sunLight * covers, covers);
}
`;
}
