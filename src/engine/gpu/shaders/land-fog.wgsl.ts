/** @central How the picture sees the fog of the land of the roots. `fogOnLand` walks from the eye to whatever stands there, but only through the heights where fog can lie, so its few steps are spent in it. The body drifts in clouds, and where the fog ends billows of two sizes eat pores into it, so neither rock nor eye ever meets a cut. The light is that of the day over the land and dims toward the foot of a pit. Its measures and where it lies are LAND_FOG's in world/roots/land-fog.ts. It needs grainAt, saltAt and the uniforms of the roots around it. */
import { marchStepsWgsl } from '../../math/march-steps.ts';
import { type FogOpening, LAND_FOG } from '../../world/roots/land-fog.ts';
import { f, vec3 } from './wgsl-values.ts';

const { body, seam, openings, light, march } = LAND_FOG;
const LOWEST = Math.min(seam.land, ...openings.map(({ foot }) => foot - seam.soft));
const range = ([from, to]: readonly [number, number]): string => `${f(from)}, ${f(to)}`;

const placed = ({ at, foot, within }: FogOpening): string => `vec4f(${[...at, foot, within].map(f).join(', ')})`;

export const LAND_FOG_LOOK = {
  colour: [0.56, 0.55, 0.52],
  day: 0.6,
  sky: 0.7,
  sun: 0.06,
  veils: [{ at: 177, tall: 4.5, grain: [0.006, 0.05, 0.006], drift: [-0.5, 0.25], thick: 1.5 }, { at: 189, tall: 6, grain: [0.004, 0.035, 0.004], drift: [0.35, 0.55], thick: 1.1 }],
  veilsFrom: 160,
  closedBelow: 0.02,
} as const;

const L = LAND_FOG_LOOK;

export const LAND_FOG_WGSL = `
fn fogEaten(inside: f32, billow: f32) -> f32 {
  return smoothstep(0.0, 1.0, inside * ${f(1 + seam.pores)} - ${f(seam.pores)} * (1.0 - billow));
}

fn fogBillow(p: vec3f) -> f32 {
  let rising = vec3f(frame.camera.w * ${f(seam.rises)}, frame.camera.w * ${f(-seam.rises / 2)}, 0.0);
  let billow = ${seam.grains.map((grain, which) => `grainAt((p + rising * ${f(which === 0 ? 1 : -1)}) * ${vec3([...grain])}) * ${f(seam.shares[which]!)}`).join(' + ')};
  return smoothstep(${range(seam.gathers)}, billow);
}

fn insideOpening(p: vec3f, opening: vec4f) -> f32 {
  let deep = (p.y - opening.z) / ${f(seam.soft)} + 1.0;
  if (deep <= 0.0) {
    return 0.0;
  }
  return min(clamp(deep, 0.0, 1.0), clamp(1.0 - (distance(p.xz, opening.xy) - opening.w) / ${f(seam.aside)}, 0.0, 1.0));
}

struct FogPlace {
  land: f32,
  beside: f32,
${openings.map((_, which) => `  opening${which}: f32,`).join('\n')}
}

fn fogPlaceOf(p: vec3f) -> FogPlace {
  let beside = smoothstep(${range([LAND_FOG.beside[0], LAND_FOG.beside[1]])}, abs(p.x));
  return FogPlace(select(0.0, clamp((p.y - ${f(seam.land)}) / ${f(seam.soft)}, 0.0, 1.0), beside > 0.0), beside, ${openings.map((opening) => `insideOpening(p, ${placed(opening)})`).join(', ')});
}

fn fogEatenBy(p: vec3f, place: FogPlace, billow: f32) -> f32 {
  var share = fogEaten(place.land, billow) * place.beside;
${openings.map(({ foot, thinsTo }, which) => `  share = max(share, fogEaten(place.opening${which}, billow) * mix(${f(thinsTo)}, 1.0, smoothstep(${f(foot)}, ${f(LAND_FOG.over)}, p.y)));`).join('\n')}
  return share;
}

fn landFogShare(p: vec3f) -> f32 {
  let place = fogPlaceOf(p);
  let inside = ${openings.reduce((all, _, which) => `max(${all}, place.opening${which})`, 'place.land')};
  if (inside <= 0.0) {
    return 0.0;
  }
  if (inside >= 1.0) {
    return fogEatenBy(p, place, 1.0);
  }
  return fogEatenBy(p, place, fogBillow(p));
}

fn skyIsFogged(eye: vec3f) -> f32 {
  let sunken = ${openings.reduce((all, opening) => `max(${all}, insideOpening(eye, ${placed(opening)}))`, '0.0')};
  return smoothstep(0.0, 1.0, sunken) * (1.0 - smoothstep(${range([LAND_FOG.sky[0], LAND_FOG.sky[1]])}, eye.y));
}

fn landFogThick(p: vec3f) -> f32 {
  let share = landFogShare(p);
  if (share <= 0.0) {
    return 0.0;
  }
  let cloud = smoothstep(${range(body.gathers)}, grainAt((p + ${vec3([...body.drift])} * frame.camera.w) * ${vec3([...body.grain])}));
  var layers = exp(-max(p.y - ${f(LAND_FOG.over)}, 0.0) / ${f(LAND_FOG.tall)}) * (${f(body.least)} + ${f(body.clouds)} * cloud);
  if (p.y > ${f(L.veilsFrom)}) {
${L.veils.map(({ at, tall, grain, drift: [dx, dz], thick }) => `    layers += exp(-(p.y - ${f(at)}) * (p.y - ${f(at)}) / ${f(tall * tall)}) * ${f(thick)} * smoothstep(0.42, 0.7, grainAt((p + vec3f(frame.camera.w * ${f(dx)}, 0.0, frame.camera.w * ${f(dz)})) * ${vec3([...grain])}));`).join('\n')}
    layers *= 1.0 - 0.85 * saltAt(p.xz);
  }
  return layers * share;
}

fn fogOnLand(eye: vec3f, there: vec3f, metres: f32, jitter: f32) -> vec4f {
  let rise = there.y - eye.y;
  let steep = select(rise, select(-0.01, 0.01, rise >= 0.0), abs(rise) < 0.01);
  let crossings = (vec2f(${f(LOWEST)}, ${f(LAND_FOG.top)}) - eye.y) / steep;
  let enters = clamp(min(crossings.x, crossings.y), 0.0, 1.0);
  let leaves = clamp(max(crossings.x, crossings.y), 0.0, 1.0);
  if (leaves <= enters) {
    return vec4f(0.0);
  }
  let steps = ${marchStepsWgsl('(leaves - enters) * metres', march)};
  let stride = (leaves - enters) * metres / f32(steps);
  var passes = 1.0;
  var lit = 0.0;
  for (var step = 0; step < steps; step++) {
    let p = mix(eye, there, mix(enters, leaves, (f32(step) + jitter) / f32(steps)));
    let taken = passes * (1.0 - exp(-landFogThick(p) * stride / ${f(LAND_FOG.metres)}));
    lit += taken * mix(${f(light.below)}, 1.0, smoothstep(${range(light.fades)}, p.y));
    passes -= taken;
    if (passes < ${f(L.closedBelow)}) {
      break;
    }
  }
  let share = 1.0 - passes;
  let day = ${vec3([...L.colour])} * roots.across.w * ${f(L.day)} + roots.skyFill.rgb * ${f(L.sky)} + roots.sunlight.rgb * max(roots.sunWay.y, 0.0) * ${f(L.sun)};
  return vec4f(day * lit / max(share, 1e-4), share);
}
`;
