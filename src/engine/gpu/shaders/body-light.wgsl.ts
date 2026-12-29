/** @central The light a body takes wherever it walks. Under the open sky it is `litSurface`; between the walls of the great hall it is the light of that hall: the coloured picture of the windows where a ray comes down, turned dark by whoever stands in it, and all round the glow of the windows, the lanterns and the candles, each from its own side, with the haze of the shafts before it. In a doorway the one passes into the other over the thickness of the wall, so no edge runs across a body that walks through. BODY_LIGHT holds the strengths. A shader that takes this in gives its pass the air of the hall as group 2. */
import { SHRINE } from '../../world/shrine.ts';
import { HALL_PLANT_LIGHT_WGSL } from './hall-plant-light.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { HALL_LIGHT } from './temple-light.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const BODY_LIGHT = {
  roundTheEdge: 0.25,
  rim: 0.08,
  gloss: 0.1,
  belowFloor: 0.5,
  offSkin: 0.02,
} as const;

const B = BODY_LIGHT;

export const BODY_LIGHT_WGSL = `
${LIT_SURFACE_WGSL}
${HALL_PLANT_LIGHT_WGSL}
fn turnedIntoRoom(way: vec3f) -> vec3f {
  return vec3f(dot(way, hallPlace.front.xyz), dot(way, hallPlace.up.xyz), dot(way, hallPlace.side.xyz));
}

fn shareIndoors(p: vec3f) -> f32 {
  if (dot(hallPlace.up.xyz, hallPlace.up.xyz) < 0.5) {
    return 0.0;
  }
  let walls = select(HALL_HALF.xz, WELL_HALF.xz, p.y > HALL_HALF.y) - abs(p.xz);
  let storey = min(p.y + ${f(B.belowFloor)}, ${f(SHRINE.well.tall + SHRINE.dome)} - p.y);
  return smoothstep(-${f(SHRINE.hall.wall)}, 0.0, min(min(walls.x, walls.y), storey));
}

fn bodyInRoom(world: vec3f, n: vec3f, albedo: vec3f, seed: f32) -> vec3f {
  let p = hallPointOf(world + n * ${f(B.offSkin)});
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - world);
  let facing = turnedIntoRoom(n);
  let shaft = shaftInRoom(p, world);
  let around = hallGlow(p, facing, Lit(turnedIntoRoom(view), sunInRoom(), hallDay.open.rgb)) + lanternGlow(p, facing) + ${vec3(HALL_LIGHT.settled)};
  let wrap = clamp((dot(n, sun) + ${f(B.roundTheEdge)}) / ${f(1 + B.roundTheEdge)}, 0.0, 1.0);
  let rim = pow(max(1.0 - max(dot(n, view), 0.0), 0.0), 4.0) * ${f(B.rim)} * (shaft + around);
  let gloss = pow(max(dot(n, normalize(sun + view)), 0.0), 40.0) * ${f(B.gloss)} * shaft;
  return albedo * (shaft * wrap + around) + rim + gloss + hazeBefore(world, seed);
}

fn litWhereItStands(world: vec3f, n: vec3f, albedo: vec3f, seed: f32) -> vec3f {
  let indoors = shareIndoors(hallPointOf(world));
  if (indoors >= 1.0) {
    return bodyInRoom(world, n, albedo, seed);
  }
  let open = litSurface(world, n, albedo, 1.0);
  if (indoors <= 0.0) {
    return open;
  }
  return mix(open, bodyInRoom(world, n, albedo, seed), indoors);
}
`;
