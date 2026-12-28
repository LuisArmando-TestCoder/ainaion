/** @central How the light of the great hall falls on grass and flowers. It is the light of its floor: the coloured picture of the windows where a ray comes down, else what the windows, the lanterns and the candles give all round. A plant asks once for each of its corners, so the picture runs over the blades and petals. The haze of the shafts that hangs before a plant is asked for in few steps, because there are many plants, and is spread by the seed of each. The air stands nearly still indoors. HALL_PLANTS holds the strengths. */
import { HALL_GLOW_WGSL, HALL_LIGHT, hallAirWgsl } from './temple-light.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const HALL_PLANTS = {
  around: [2.3, 3, 2],
  hazeSteps: 7,
  curl: 0.75,
  margin: 0.3,
  breeze: 0.16,
  rayFrom: [0.04, 0.3],
  rayGlows: 0.06,
} as const;

const P = HALL_PLANTS;

export const HALL_PLANT_LIGHT_WGSL = `
${hallAirWgsl(2)}
${HALL_GLOW_WGSL}
fn isIndoors(p: vec3f) -> bool {
  return all(abs(p.xz) < HALL_HALF.xz + ${f(P.margin)}) && p.y > -${f(P.margin)} && p.y < HALL_HALF.y;
}

fn sunInRoom() -> vec3f {
  return vec3f(dot(frame.sun.xyz, hallPlace.front.xyz), dot(frame.sun.xyz, hallPlace.up.xyz), dot(frame.sun.xyz, hallPlace.side.xyz));
}

fn shaftOnPlant(p: vec3f, world: vec3f) -> vec3f {
  let light = shaftAt(p);
  if (max(light.r, max(light.g, light.b)) <= 0.001) {
    return vec3f(0.0);
  }
  return hallDay.open.rgb * light * (${f(HALL_LIGHT.sunThroughGlass)} * bodiesShadow(world, frame.sun.xyz));
}

fn roomLight(p: vec3f) -> vec3f {
  let up = vec3f(0.0, 1.0, 0.0);
  return (hallGlow(p, up, Lit(up, sunInRoom(), hallDay.open.rgb)) + lanternGlow(p, up) + ${vec3(HALL_LIGHT.settled)}) * ${vec3(P.around)};
}

fn rayInRoom(p: vec3f) -> f32 {
  let light = shaftAt(p);
  return smoothstep(${P.rayFrom.map(f).join(', ')}, max(light.r, max(light.g, light.b))) * smoothstep(0.0, 0.5, max(hallDay.open.r, hallDay.open.b)) * ${f(P.rayGlows)};
}

fn hazeBefore(world: vec3f, seed: f32) -> vec3f {
  let p = hallPointOf(world);
  if (!isIndoors(p) || max(hallDay.open.r, hallDay.open.b) <= 0.001) {
    return vec3f(0.0);
  }
  let eye = hallPointOf(frame.camera.xyz);
  let way = p - eye;
  let metres = max(length(way), 1e-3);
  let steep = select(way, vec3f(1e-5), abs(way) < vec3f(1e-5));
  let low = (vec3f(-HALL_HALF.x, 0.0, -HALL_HALF.z) - eye) / steep;
  let high = (vec3f(HALL_HALF.x, WELL_HALF.y, HALL_HALF.z) - eye) / steep;
  let enters = clamp(max(max(min(low.x, high.x), min(low.y, high.y)), min(low.z, high.z)), 0.0, 1.0);
  let stride = (1.0 - enters) / ${f(P.hazeSteps)};
  var total = vec3f(0.0);
  for (var step = 0; step < ${P.hazeSteps}; step++) {
    total += shaftAt(eye + way * (enters + (f32(step) + seed) * stride));
  }
  let forward = 0.55 + 1.6 * pow(max(0.5 + 0.5 * dot(way / metres, sunInRoom()), 0.0), 6.0);
  return hallDay.open.rgb * total * (stride * metres * ${f(HALL_LIGHT.haze * P.curl)} * forward);
}

fn breezeAt(world: vec3f) -> f32 {
  return select(1.0, ${f(P.breeze)}, isIndoors(hallPointOf(world)));
}
`;
