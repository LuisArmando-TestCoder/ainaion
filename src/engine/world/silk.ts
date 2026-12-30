/** @central How meadow grass lies: combed along the prevailing wind into tresses that heap up and roll over each other. `silkMound` is how high a tress stands, 0 to 1; `combedWay` is where its blades lie down to; `silkLie` is what the light makes of it, the sun by day and the moon, far fainter, by night: the lit side of a mound tilts towards the light, and its far side and the hollow behind it lie in its shade. `heaps` is how many metres a full mound lifts their tips, while their feet stay in the ground (`rooted.ts`). Blades, clumps and the bare ground beyond them all ask here, so a mound keeps its place through every distance. `thatchAt` is the matted old grass on the ground between the blades, streaked the way they are combed. `turfNightWgsl` is how far night has come to the grass, and TURF_NIGHT the tint that both the blades and the ground under them then take, so a gap between blades never shows as another colour. SILK and THATCH hold the measures. */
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
  hollowShade: 0.4,
  meanShade: 0.3,
  byNight: 0.3,
  tilts: 1.1,
  heaps: 0.3,
  salt: 270,
} as const;

export const THATCH = { acrossMetres: 0.035, alongMetres: 0.3, deep: 0.62, pale: 1.08, finest: 0.012, coarsest: 0.03 } as const;

export const SILK_LAND = { finest: 0.25, coarsest: 1.1, crest: 1.15, hollow: 0.72 } as const;

export const TURF_NIGHT = { tint: [1.1, 1.5, 2.1], from: -0.2, until: 0.05, onGround: 0.78 } as const;

export const turfNightWgsl = (up: string): string => `(1.0 - smoothstep(${TURF_NIGHT.from.toFixed(2)}, ${TURF_NIGHT.until.toFixed(2)}, dot(${up}, sun)))`;

const f = (value: number): string => value.toFixed(5);
const [LOW, HIGH] = SILK.mound;

export const SILK_WGSL = `
const COMBED = vec3f(${PREVAILING.map(f).join(', ')});

struct SilkKey {
  toward: vec3f,
  strength: f32,
}

fn silkKey(up: vec3f) -> SilkKey {
  let day = smoothstep(0.0, 0.15, dot(up, frame.sun.xyz));
  if (day > 0.0) {
    return SilkKey(frame.sun.xyz, day);
  }
  let moon = normalize(frame.moon.xyz + up * 1e-4);
  return SilkKey(moon, ${f(SILK.byNight)} * smoothstep(0.0, 0.2, dot(up, moon)));
}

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

fn thatchAt(flat: vec3f) -> f32 {
  let place = flat * ${f(1 / THATCH.acrossMetres)} - COMBED * (dot(flat, COMBED) * ${f(1 / THATCH.acrossMetres - 1 / THATCH.alongMetres)});
  return mix(${f(THATCH.deep)}, ${f(THATCH.pale)}, smoothstep(-0.35, 0.4, gradientNoise3(place, SEED + ${SILK.salt + 3}u)));
}

fn combedWay(flat: vec3f, up: vec3f) -> vec3f {
  let blown = COMBED - up * dot(COMBED, up);
  let along = normalize(blown + cross(up, COMBED.yzx) * 1e-3);
  let turn = ${f(SILK.wanders)} * gradientNoise3(flat * ${f(1 / SILK.wanderMetres)}, SEED + ${SILK.salt + 2}u);
  return along * cos(turn) + cross(up, along) * sin(turn);
}

fn silkLie(flat: vec3f, up: vec3f, ground: vec3f) -> SilkLie {
  let key = silkKey(up);
  let low = key.toward - up * dot(key.toward, up);
  let slant = length(low);
  let toward = low / max(slant, 1e-3);
  var mounds = vec3f(0.0);
  for (var nth = 0u; nth < 3u; nth++) {
    mounds[nth] = silkMound(flat + toward * ${f(SILK.shadeReach)} * f32(nth));
  }
  let here = mounds.x;
  let beside = mounds.y - here;
  let beyond = mounds.z - here;
  let thrown = smoothstep(${f(SILK.shadeFrom)}, ${f(SILK.shadeFull)}, max(beside, beyond * 0.7) * smoothstep(0.0, 0.5, slant));
  let sunk = (1.0 - here) * (1.0 - here) * ${f(SILK.hollowShade)};
  return SilkLie(here, (1.0 - (1.0 - thrown) * (1.0 - sunk)) * key.strength, normalize(ground - toward * beside * ${f(SILK.tilts)}));
}
`;
