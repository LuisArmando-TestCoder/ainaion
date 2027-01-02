/** @central The light a small thing throws round itself, drawn as one square that covers the ball it reaches. Lamps (lamp-light.wgsl.ts) and whatever burns (fire.wgsl.ts) share it. `surfaceLit` finds the surface under a pixel from the depth of the scene and tells what share of the light reaches it, by distance and facing, unless something close on the screen stands between; it looks the less often the fewer pixels lie between, and then takes things for as thick as its steps are long, so no shadow slips through; the last `within` metres before the light are never asked, so a burning body does not stand in its own light. `brightened` turns that light into how many times brighter the surface becomes, so a lamp gives the same light however dark it is around. `litAir` is the glow of the air round it. It needs the frame, `eastOf`, `unproject` and a `sceneDepth`. */
import { LAMP_LIGHT_REACH as R } from '../../world/lamp-lights.ts';
import { f } from './wgsl-values.ts';

export const THROWN_LIGHT_WGSL = `
const FAR = 1e4;

fn coveringCorner(at: vec3f, reach: f32, corner: vec2f) -> vec4f {
  let toward = at - frame.camera.xyz;
  let metres = length(toward);
  if (metres < reach * 1.15) {
    return vec4f(corner, 0.5, 1.0);
  }
  let ahead = toward / metres;
  let east = eastOf(ahead);
  let half = reach * metres / sqrt(metres * metres - reach * reach);
  let clip = frame.viewProjection * vec4f(at + (east * corner.x + cross(ahead, east) * corner.y) * half * 1.02, 1.0);
  return vec4f(clip.xy, clip.w * 0.5, clip.w);
}

fn metresTo(pixel: vec2i, ndc: vec2f) -> f32 {
  let depth = textureLoad(sceneDepth, pixel, 0);
  return select(FAR, distance(unproject(ndc, max(depth, 1e-9)), frame.camera.xyz), depth > 0.0);
}

fn onScreen(at: vec3f) -> vec3f {
  let clip = frame.viewProjection * vec4f(at, 1.0);
  return vec3f(clip.xy / max(clip.w, 1e-6), clip.w);
}

fn shadeStepsFrom(p: vec3f, end: vec3f) -> f32 {
  let last = onScreen(end);
  let pixels = length((last.xy - onScreen(p).xy) * 0.5 * frame.screen.xy);
  return select(clamp(ceil(pixels / ${f(R.shadePixels)}), ${f(R.fewestShadeSteps)}, ${f(R.shadeSteps)}), ${f(R.shadeSteps)}, last.z <= 0.0);
}

fn unshaded(p: vec3f, toLight: vec3f, metres: f32, jitter: f32) -> f32 {
  let reach = min(metres * 0.8, ${f(R.shadeMetres)});
  let steps = shadeStepsFrom(p, p + toLight * reach);
  let thick = max(${f(R.shadeThickness)}, reach / steps * ${f(R.shadeOverlaps)});
  for (var step = 0.0; step < steps; step += 1.0) {
    let probe = p + toLight * reach * (step + 0.4 + 0.6 * jitter) / steps;
    let on = onScreen(probe);
    if (on.z <= 0.0 || any(abs(on.xy) >= vec2f(1.0))) {
      return 1.0;
    }
    let pixel = vec2i((on.xy * vec2f(0.5, -0.5) + 0.5) * frame.screen.xy);
    let behind = distance(probe, frame.camera.xyz) - metresTo(pixel, on.xy);
    if (behind > 0.03 && behind < thick) {
      return mix(${f(R.shadeDarkest)}, 1.0, step / steps);
    }
  }
  return 1.0;
}

fn fading(metres: f32, reach: f32) -> f32 {
  let share = clamp(metres / reach, 0.0, 1.0);
  let edge = 1.0 - share * share * share * share;
  return edge * edge;
}

fn litAir(direction: vec3f, limit: f32, at: vec3f, reach: f32) -> f32 {
  let along = dot(at - frame.camera.xyz, direction);
  let across = distance(at, frame.camera.xyz + direction * along);
  let softened = sqrt(across * across + 0.09);
  return (atan((limit - along) / softened) + atan(along / softened)) / softened * fading(across, reach);
}

struct Seen {
  direction: vec3f,
  limit: f32,
}

fn seenThrough(clip: vec4f) -> Seen {
  let ndc = vec2f(clip.x / frame.screen.x * 2.0 - 1.0, 1.0 - clip.y / frame.screen.y * 2.0);
  return Seen(normalize(unproject(ndc, 0.0001) - frame.camera.xyz), metresTo(vec2i(clip.xy), ndc));
}

fn surfaceLit(seen: Seen, p: vec3f, facet: vec3f, at: vec3f, reach: f32, within: f32, jitter: f32) -> f32 {
  let away = at - p;
  let metres = length(away);
  if (metres >= reach) {
    return 0.0;
  }
  let toLight = away / max(metres, 1e-3);
  let n = normalize(facet - seen.direction * 1e-9);
  let facing = max(dot(n * sign(dot(n, -seen.direction)), toLight), 0.0);
  let near = metres / ${f(R.softenedMetres)};
  let reached = fading(metres, reach) / (1.0 + near * near) * mix(1.0, facing, ${f(R.faces)});
  return reached * unshaded(p, toLight, max(metres - within, 0.0), jitter);
}

fn brightened(light: vec3f, around: f32) -> vec3f {
  return min(light, vec3f(${f(R.brightest)})) / max(around, ${f(R.leastAmbient)});
}
`;
