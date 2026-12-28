/** @central Whatever stands between the eye and the being thins out in dots, so the being is never lost behind a plant. One formula for both planets and for every growth that may hide the being, the first planet's jungle among them: it gives the share of a place that is kept, one away from the line of sight and nought on it, and the caller throws away the pixels whose dot is above that share. The line runs from the eye to the being's body, from the feet to the head, and whatever touches the lens itself thins out too. What is stood on is another matter: a hole in it would show what lies buried under the land. So whatever can be ground asks `groundHidesBeing`, which keeps everything that lies under the line from the eye to the feet, where it hides nothing, and the bumps that rise a little over that line while they face up. Seen from behind, from inside the stone, nothing counts as ground. */
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { f } from './wgsl-values.ts';

export const SIGHT_VEIL = {
  wide: 0.45,
  clearsBy: 1.15,
  body: [0.1, 1.75],
  chest: 0.95,
  before: 0.96,
  goneByLens: 0.35,
  clearOfLens: 1.3,
  ground: { facesUp: [0.45, 0.7], bump: 0.9, fadesOver: 0.35 },
} as const;

export const SIGHT_KEEPS_WGSL = `
fn sightKeeps(place: vec3f, eye: vec3f, feet: vec3f, up: vec3f) -> f32 {
  let toFeet = feet - eye;
  let away = place - eye;
  let middle = toFeet + up * ${f(SIGHT_VEIL.chest)};
  let toward = away / max(dot(away, middle) / max(dot(middle, middle), 1e-3), 0.05);
  let way = toFeet + up * clamp(dot(toward - toFeet, up), ${f(SIGHT_VEIL.body[0])}, ${f(SIGHT_VEIL.body[1])});
  let share = dot(away, way) / max(dot(way, way), 1e-3);
  let aside = length(away - way * clamp(share, 0.0, 1.0));
  let opened = select(1.0, smoothstep(${f(SIGHT_VEIL.wide)}, ${f(SIGHT_VEIL.clearsBy)}, aside), share > 0.0 && share < ${f(SIGHT_VEIL.before)});
  return opened * smoothstep(${f(SIGHT_VEIL.goneByLens)}, ${f(SIGHT_VEIL.clearOfLens)}, length(away));
}
`;

const { ground } = SIGHT_VEIL;

export const GROUND_KEEPS_WGSL = `
fn groundKeeps(place: vec3f, normal: vec3f, eye: vec3f, feet: vec3f, up: vec3f) -> f32 {
  let veiled = sightKeeps(place, eye, feet, up);
  let toFeet = feet - eye;
  let away = place - eye;
  if (veiled >= 1.0 || dot(away, normal) >= 0.0) {
    return veiled;
  }
  let level = toFeet - up * dot(toFeet, up);
  let share = clamp(dot(away, level) / max(dot(level, level), 1e-3), 0.0, 1.0);
  let lift = dot(away - toFeet * share, up);
  let facesUp = smoothstep(${ground.facesUp.map(f).join(', ')}, dot(normal, up));
  return max(veiled, 1.0 - smoothstep(0.0, ${f(ground.fadesOver)}, lift - ${f(ground.bump)} * facesUp));
}
`;

export const SIGHT_VEIL_WGSL = `
${INTERLEAVED_WGSL}
${SIGHT_KEEPS_WGSL}

fn hidesBeing(place: vec3f, eye: vec3f, feet: vec3f, up: vec3f, pixel: vec2f, frameIndex: f32) -> bool {
  return sightKeeps(place, eye, feet, up) < interleaved(pixel, frameIndex % 64.0);
}
`;

export const GROUND_VEIL_WGSL = `
${GROUND_KEEPS_WGSL}
fn groundHidesBeing(place: vec3f, normal: vec3f, eye: vec3f, feet: vec3f, up: vec3f, pixel: vec2f, frameIndex: f32) -> bool {
  return groundKeeps(place, normal, eye, feet, up) < interleaved(pixel, frameIndex % 64.0);
}
`;
