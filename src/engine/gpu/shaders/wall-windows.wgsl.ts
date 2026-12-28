/** @central The windows of the villages in the walls of the rift, laid as light on the stone that is already drawn. Every window looks up which spot of the picture lies behind its pixel: within its frame it shows the lit pane, round it the warm light that falls on the wall, and in the haze before it a glow. The light is that of the lit windows of every planet; deep in the rift it is dusk all day, so the lamps never go out there. */
import { LIT_WINDOWS_WGSL } from '../../techniques/index.ts';
import { RIFT_HAZE_WGSL } from './rift-haze.wgsl.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const WALL_WINDOWS = { half: 0.42, tall: 1.25, deep: 1.6, bars: 0.045, reach: 8, rock: [0.11, 0.09, 0.07], spills: 0.5, near: 0.35, haze: 0.011, hazeNear: 0.22, duskAt: 0.1, seen: 210, dimmest: 0.35 } as const;

const W = WALL_WINDOWS;

export const WALL_WINDOWS_WGSL = `
${ROOTS_COMMON_WGSL}
@group(1) @binding(1) var sceneDepth: texture_depth_2d;
${SCREEN_WGSL}
${RIFT_HAZE_WGSL}
${LIT_WINDOWS_WGSL}

struct WindowOut {
  @builtin(position) clip: vec4f,
  @location(0) @interpolate(flat) at: vec4f,
  @location(1) @interpolate(flat) out: vec4f,
  @location(2) @interpolate(flat) passes: f32,
}

const CORNERS = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));

@vertex
fn windowVertex(@builtin(vertex_index) vertex: u32, @location(0) at: vec4f, @location(1) out: vec4f) -> WindowOut {
  let world = rootsWorld(at.xyz);
  let toEye = frame.camera.xyz - world;
  let away = length(toEye);
  let facing = toEye / max(away, 1e-3);
  let right = normalize(cross(normalize(world), facing));
  let over = cross(facing, right);
  let corner = CORNERS[vertex] * ${f(W.reach)};
  let nearer = facing * min(${f(W.reach)}, 0.8 * away);
  let passes = exp(-0.6 * hazeBefore(at.xyz)) * (1.0 - smoothstep(${f(W.seen * 0.8)}, ${f(W.seen)}, away)) * select(1.0, 0.0, cutAway(world));
  let clip = select(vec4f(0.0, 0.0, -1.0, 1.0), frame.viewProjection * vec4f(world + nearer + right * corner.x + over * corner.y, 1.0), passes > 0.01);
  return WindowOut(clip, at, out, passes);
}

fn paneShare(spot: vec3f, size: f32) -> f32 {
  let half = ${f(W.half)} * size;
  let tall = ${f(W.tall)} * size;
  let arch = half * sqrt(max(1.0 - pow(clamp((spot.y - (tall - half)) / half, 0.0, 1.0), 2.0), 0.0));
  if (spot.y < 0.0 || spot.y > tall || abs(spot.x) > arch || abs(spot.z) > ${f(W.deep)}) {
    return 0.0;
  }
  let bars = min(abs(spot.x), abs(spot.y - 0.55 * tall));
  return smoothstep(${f(W.bars * 0.5)}, ${f(W.bars)}, bars);
}

@fragment
fn windowFragment(in: WindowOut) -> @location(0) vec4f {
  let uv = in.clip.xy / frame.screen.xy;
  let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  let depth = textureLoad(sceneDepth, vec2i(in.clip.xy), 0);
  let way = normalize(rootsWay(unproject(ndc, 0.0001) - frame.camera.xyz));
  let eye = roots.eye.xyz;
  let burns = paneLight(vec3f(min(roots.sunWay.y, ${f(W.duskAt)}), 0.0, 0.0), vec3f(1.0, 0.0, 0.0), frame.camera.w, in.at.w * 40.0) * (${f(W.dimmest)} + ${f(1 - W.dimmest)} * fract(in.at.w * 7.31));
  let lamp = in.at.xyz + vec3f(in.out.x * 0.4, 0.6 * in.out.z, in.out.y * 0.4);
  let toLamp = lamp - eye;
  var metres = 1e6;
  if (depth > 0.0) {
    metres = distance(unproject(ndc, depth), frame.camera.xyz);
  }
  var light = vec3f(0.0);
  if (depth > 0.0) {
    let apart = eye + way * metres - in.at.xyz;
    let spot = vec3f(dot(apart.xz, vec2f(-in.out.y, in.out.x)), apart.y, dot(apart.xz, in.out.xy));
    let fromLamp = eye + way * metres - lamp;
    let square = dot(fromLamp, fromLamp);
    let fades = max(1.0 - square / ${f(W.reach ** 2)}, 0.0);
    let rock = ${vec3([...W.rock])} * (0.5 + grainAt((eye + way * metres) * 0.9));
    light += burns * paneShare(spot, in.out.z) + rock * burns * ${f(W.spills)} * fades * fades / (square + ${f(W.near)});
  }
  let along = clamp(dot(toLamp, way), 0.0, metres);
  let off = way * along - toLamp;
  let aside = dot(off, off);
  let hazed = max(1.0 - aside / ${f(W.reach ** 2)}, 0.0);
  light += burns * ${f(W.haze)} * hazed * hazed / (aside + ${f(W.hazeNear)});
  return vec4f(light * in.passes, 0.0);
}
`;
