/** @central How a look walks through mist that lies on the land or on the water, on every planet. `MIST_LOOK_WGSL` tells which way a pixel looks and how far it sees before something stands in the way. `mistWalkWgsl` goes on from there, once the shader has found where the mist `start`s and how many metres of it lie ahead (`gone`): it asks a few knots along the way how much mist there `covers`, gives up if there `isAny` nowhere, and gathers light in steps that grow. A mist only says how `thick` it is at a place, given how much of it covers that place, and which `shade` the sun crosses to get there. */
import { f } from '../math/wgsl-values.ts';
import { mistPhaseWgsl, type MistLight } from './mist-light.wgsl.ts';

export interface MistWalk extends MistLight {
  readonly steps: number;
  readonly knots: number;
  readonly skyShare: number;
}

export interface MistPlace {
  readonly covers: string;
  readonly isAny?: string;
  readonly thick: string;
  readonly shade: string;
}

export const MIST_LOOK_WGSL = `
struct MistLook {
  lens: vec3f,
  direction: vec3f,
  seen: f32,
}

fn mistLook(at: vec2f, farthest: f32) -> MistLook {
  let ndc = vec2f(at.x / frame.screen.x * 2.0 - 1.0, 1.0 - at.y / frame.screen.y * 2.0);
  let lens = frame.camera.xyz;
  let direction = normalize(unproject(ndc, 0.0001) - lens);
  let depth = textureLoad(sceneDepth, vec2i(at), 0);
  return MistLook(lens, direction, select(farthest, dot(unproject(ndc, depth) - lens, direction), depth > 0.0));
}
`;

export const mistWalkWgsl = (walk: MistWalk, { covers, isAny = 'covering[knot]', thick, shade }: MistPlace): string => `
  var covering: array<f32, ${walk.knots}>;
  var most = 0.0;
  for (var knot = 0; knot < ${walk.knots}; knot++) {
    let p = lens + direction * (start + gone * f32(knot) / ${f(walk.knots - 1)});
    covering[knot] = ${covers};
    most = max(most, ${isAny});
  }
  if (most <= 0.0) {
    return vec4f(0.0);
  }
  let phase = ${mistPhaseWgsl(walk, 'dot(direction, sun)')};
  let sky = skyAmbient(up, sun) * ${f(walk.skyShare)} * frame.shadeTint.rgb;
  let sunLight = sunLightAt(lens, sun, frame.sun.w) * phase * frame.lightTint.rgb;
  let offset = interleaved(at.xy, frame.screen.z % 64.0);
  var light = vec3f(0.0);
  var passed = 1.0;
  var before = 0.0;
  for (var step = 0; step < ${walk.steps}; step++) {
    let share = (f32(step) + 1.0) / ${f(walk.steps)};
    let after = gone * share * share;
    let metres = start + mix(before, after, offset);
    let p = lens + direction * metres;
    let place = (metres - start) / gone * ${f(walk.knots - 1)};
    let knot = min(i32(place), ${walk.knots - 2});
    let covered = mix(covering[knot], covering[knot + 1], place - f32(knot));
    let kept = exp(-${thick} * (after - before));
    if (kept < 0.9999) {
      light += (sky + sunLight * ${shade}) * passed * (1.0 - kept);
      passed *= kept;
    }
    before = after;
  }
`;
