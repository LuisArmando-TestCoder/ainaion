/** @central Water that moves without a single moving corner: `waveSlope` leans the normal of open water after six trains of waves, each shorter, lower and turned from the last and each dragging the next along, and lets go of those too small for a pixel. */
import { GRAVITY } from '../gravity/pull.ts';
import { f } from '../math/wgsl-values.ts';

export const SEA_WAVES = { count: 6, longest: 5.5, tall: 0.055, shorter: 0.62, lower: 0.6, from: 0.4, turns: 2.2, drag: 0.12 } as const;

const W = SEA_WAVES;

export const SEA_WAVES_WGSL = `
struct Tangents {
  east: vec3f,
  north: vec3f,
}

fn tangentsOf(up: vec3f) -> Tangents {
  let axis = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(up.y) > 0.9);
  let east = normalize(cross(axis, up));
  return Tangents(east, cross(up, east));
}

fn waveSlope(p: vec3f, up: vec3f, seconds: f32, footprint: f32) -> vec3f {
  let basis = tangentsOf(up);
  var slope = vec3f(0.0);
  var at = p;
  var angle = ${f(W.from)};
  var wavelength = ${f(W.longest)};
  var height = ${f(W.tall)};
  for (var i = 0; i < ${W.count}; i++) {
    let heading = basis.east * cos(angle) + basis.north * sin(angle);
    let k = 6.2831853 / wavelength;
    let phase = dot(at, heading) * k + seconds * sqrt(${f(GRAVITY)} * k) * 0.55;
    let crest = exp(sin(phase) - 1.0);
    let steepness = height * k * crest * cos(phase) * smoothstep(1.5, 4.0, wavelength / footprint);
    slope += heading * steepness;
    at -= heading * steepness * ${f(W.drag)} * wavelength;
    angle += ${f(W.turns)};
    wavelength *= ${f(W.shorter)};
    height *= ${f(W.lower)};
  }
  return slope;
}
`;
