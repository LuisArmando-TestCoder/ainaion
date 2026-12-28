/** @central How the grass of the rift and of its caves lies: combed into tresses that heap up and roll over each other, as on the open meadows, whose silk this follows. That silk is made of noises too dear for so many blades on ground that is a mesh, so here waves that bend each other do the same work. `lawnLie` says for a spot where its blades lie down to, how high its tress stands, which way that tress tilts, and how much of it is in the shade of the next one, seen from where the light comes; the blades and the ground under them both ask it. `lawnSheen` is the light that runs along a blade that lies across it. */
import { f } from './wgsl-values.ts';

export const LAWN_SILK = {
  combs: 0.5,
  wanders: 0.7,
  wanderMetres: [21, 13],
  crestMetres: 3.7,
  acrossMetres: 9.5,
  bends: 1.7,
  mound: [-0.55, 0.6],
  shadeReach: 0.45,
  shade: [0.03, 0.4],
  hollowShade: 0.45,
  tilts: 0.9,
  heaps: 0.2,
  tall: [0.74, 1.12],
  lies: [0.75, 1.15],
  crest: 1.18,
  hollow: 0.66,
  sheen: 0.9,
  sheenTight: 22,
  gloss: 0.16,
  glossTight: 5,
  seen: [60, 140],
} as const;

const S = LAWN_SILK;
const turns = (metres: number): string => f((2 * Math.PI) / metres);

export const LAWN_SILK_WGSL = `
struct LawnLie {
  combed: vec3f,
  mound: f32,
  ground: vec3f,
  shade: f32,
}

fn lawnMound(spot: vec2f) -> f32 {
  let along = dot(spot, vec2f(${f(Math.cos(S.combs))}, ${f(Math.sin(S.combs))}));
  let over = dot(spot, vec2f(${f(-Math.sin(S.combs))}, ${f(Math.cos(S.combs))}));
  let roll = along * ${turns(S.crestMetres)} + ${f(S.bends)} * sin(over * ${turns(S.acrossMetres)} + 0.8 * sin(along * 0.37 + 1.0));
  let wave = 0.5 * sin(roll) + 0.3 * sin(roll * 0.618 + over * 0.83 + 1.7) + 0.2 * sin(over * 1.37 - roll * 0.31);
  return smoothstep(${f(S.mound[0])}, ${f(S.mound[1])}, wave);
}

fn lawnLie(spot: vec2f, light: vec3f) -> LawnLie {
  let turn = ${f(S.combs)} + ${f(S.wanders)} * (sin(spot.x * ${turns(S.wanderMetres[0])} + 1.3 * sin(spot.y * 0.23)) + sin(spot.y * ${turns(S.wanderMetres[1])} + 1.1 * sin(spot.x * 0.19 + 1.0)));
  let slant = length(light.xz);
  let toward = light.xz / max(slant, 1e-3);
  let mound = lawnMound(spot);
  let beside = lawnMound(spot + toward * ${f(S.shadeReach)}) - mound;
  let thrown = smoothstep(${f(S.shade[0])}, ${f(S.shade[1])}, beside * smoothstep(0.0, 0.5, slant));
  let sunk = (1.0 - mound) * (1.0 - mound) * ${f(S.hollowShade)};
  return LawnLie(vec3f(cos(turn), 0.0, sin(turn)) * mix(${f(S.lies[0])}, ${f(S.lies[1])}, mound), mound, normalize(vec3f(-toward.x * beside * ${f(S.tilts)}, 1.0, -toward.y * beside * ${f(S.tilts)})), 1.0 - (1.0 - thrown) * (1.0 - sunk));
}

fn lawnTone(shade: f32) -> f32 {
  return mix(${f(S.crest)}, ${f(S.hollow)}, shade);
}

fn lawnSheen(tangent: vec3f, toEye: vec3f, light: vec3f, up: f32) -> f32 {
  let along = dot(normalize(tangent), normalize(light + toEye));
  let across = max(1.0 - along * along, 0.0);
  return (${f(S.sheen)} * pow(max(across, 0.0), ${f(S.sheenTight)}) + ${f(S.gloss)} * pow(max(across, 0.0), ${f(S.glossTight)})) * up * up;
}
`;
