/** @central How meadow grass lies: combed along the prevailing wind into tresses that heap up and roll over each other. `silkMound` is how high a tress stands, 0 to 1; `combedWay` is where its blades lie down to; `silkLie` is what the sun makes of it: the lit side of a mound tilts towards the sun, and its far side and the hollow behind it lie in its shade. `heaps` is how many metres a full mound lifts them. Blades, clumps and the bare ground beyond them all ask here, so a mound keeps its place through every distance. SILK holds the measures. */
import { PREVAILING } from './wind-params.ts';

export const SILK = {
  crestMetres: 1.9,
  alongMetres: 4.6,
  bowMetres: 7,
  bows: 0.9,
  wanderMetres: 6,
  wanders: 1.5,
  mound: [-0.4, 0.42],
  shadeReach: 0.42,
  shadeFrom: 0.02,
  shadeFull: 0.34,
  hollowShade: 0.62,
  tilts: 1.1,
  heaps: 0.3,
  salt: 270,
} as const;

export const SILK_LAND = { finest: 0.25, coarsest: 1.1, crest: 1.22, hollow: 0.55 } as const;

const f = (value: number): string => value.toFixed(5);
const [LOW, HIGH] = SILK.mound;

export const SILK_WGSL = `
const COMBED = vec3f(${PREVAILING.map(f).join(', ')});

struct SilkLie {
  mound: f32,
  shade: f32,
  ground: vec3f,
}

fn silkMound(flat: vec3f) -> f32 {
  let bow = ${f(SILK.bows)} * gradientNoise3(flat * ${f(1 / SILK.bowMetres)}, SEED + ${SILK.salt}u);
  let place = flat * ${f(1 / SILK.alongMetres)} + COMBED * (dot(flat, COMBED) * ${f(1 / SILK.crestMetres - 1 / SILK.alongMetres)} + bow);
  return smoothstep(${f(LOW)}, ${f(HIGH)}, gradientNoise3(place, SEED + ${SILK.salt + 1}u));
}

fn combedWay(flat: vec3f, up: vec3f) -> vec3f {
  let blown = COMBED - up * dot(COMBED, up);
  let along = normalize(blown + cross(up, COMBED.yzx) * 1e-3);
  let turn = ${f(SILK.wanders)} * gradientNoise3(flat * ${f(1 / SILK.wanderMetres)}, SEED + ${SILK.salt + 2}u);
  return along * cos(turn) + cross(up, along) * sin(turn);
}

fn silkLie(flat: vec3f, up: vec3f, ground: vec3f, sun: vec3f) -> SilkLie {
  let low = sun - up * dot(sun, up);
  let slant = length(low);
  let toward = low / max(slant, 1e-3);
  let here = silkMound(flat);
  let beside = silkMound(flat + toward * ${f(SILK.shadeReach)}) - here;
  let beyond = silkMound(flat + toward * ${f(SILK.shadeReach * 2)}) - here;
  let thrown = smoothstep(${f(SILK.shadeFrom)}, ${f(SILK.shadeFull)}, max(beside, beyond * 0.7) * smoothstep(0.0, 0.5, slant));
  let sunk = (1.0 - here) * (1.0 - here) * ${f(SILK.hollowShade)};
  return SilkLie(here, 1.0 - (1.0 - thrown) * (1.0 - sunk), normalize(ground - toward * beside * ${f(SILK.tilts)}));
}
`;
