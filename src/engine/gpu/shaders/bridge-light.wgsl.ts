/** @central How light finds its way into the towers of the great bridge and between its arches. Nothing is guessed from a picture: a ray to the sun is followed through the wall itself, so it comes in only where a window or the door lets it, and the same answer lights the steps and the dust in the air. At midnight the low glow of the country comes in by the same windows. Under the bridge a haze drifts from one side to the other, and the piers and spandrels cut it into shafts. */
import { MOON_GLIMMER, NIGHT_LIGHT } from '../../world/night-light.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { type Bridge, isMasonry, MASONRY, masonryPlan, type MasonryPlan } from '../../world/bridges/index.ts';
import { f, vec3 } from './wgsl-values.ts';

export const TOWER_LIGHT = {
  soft: 0.05,
  steps: 14,
  dust: 0.055,
  dustGlows: 4,
  narrow: 3,
  flare: { gain: 0.5, narrow: 60 },
  moonRises: 0.42,
} as const;

export const SPAN_HAZE = {
  steps: 12,
  within: 800,
  half: 96,
  over: 13,
  under: 128,
  heart: -34,
  tall: 40,
  drifts: 2.4,
  grain: [0.021, 0.034, 0.0052],
  thick: 0.0092,
  most: 0.62,
  lit: 0.5,
  shade: 0.42,
  narrow: 5,
} as const;

interface Lit {
  readonly bridge: Bridge;
  readonly plan: MasonryPlan;
}

function litBridge({ recipe, seed }: PlanetPlan): Lit | undefined {
  const bridge = recipe.trails?.bridgesOf(seed).findLast((standing) => isMasonry(standing) && standing.level.name === 'fortress');
  return bridge && { bridge, plan: masonryPlan(bridge) };
}

export const RIFT_LIGHT = { cliffs: 6, soft: 14, under: 2, dimsOver: 170 } as const;

const DARK_WGSL = `
fn riftDeep(world: vec3f) -> f32 {
  return 0.0;
}

fn riftSun(world: vec3f, sun: vec3f) -> f32 {
  return 0.0;
}

fn wardOpen(tower: u32, local: vec3f, way: vec3f) -> f32 {
  return 0.0;
}

fn wardLocal(tower: u32, world: vec3f) -> vec3f {
  return vec3f(0.0);
}

fn wardTall(tower: u32) -> f32 {
  return 0.0;
}

fn spanWay(way: vec3f) -> vec3f {
  return way;
}

fn windowLight(tower: u32, local: vec3f, n: vec3f) -> f32 {
  return 0.0;
}
`;

function openWgsl({ bridge, plan }: Lit): string {
  const openings = plan.wards.flatMap(({ openings: all, low }) => all.map((opening) => ({ ...opening, low: opening.low - low })));
  let first = 0;
  const wards = plan.wards.map(({ at, low, tall, inner, outer, openings: { length } }) => {
    const row = `Ward(vec3f(${f(at[0])}, ${f(low)}, ${f(at[1])}), ${f(tall)}, ${f(inner)}, ${f(outer)}, ${first}u, ${length}u)`;
    first += length;
    return row;
  });
  return `
struct Ward {
  foot: vec3f,
  tall: f32,
  inner: f32,
  outer: f32,
  first: u32,
  count: u32,
}

struct Slit {
  angle: f32,
  low: f32,
  top: f32,
  inside: f32,
  outside: f32,
}

const WARD_COUNT = ${plan.wards.length}u;
const SLIT_COUNT = ${openings.length}u;
const WARDS = array<Ward, ${plan.wards.length}>(${wards.join(', ')});
const SLITS = array<Slit, ${openings.length}>(${openings.map(({ angle, low, tall, inside, outside }) => `Slit(${[angle, low, low + tall, inside, outside].map(f).join(', ')})`).join(', ')});
const SPAN_FOOT = ${vec3([...bridge.foot])};
const SPAN_AHEAD = ${vec3([...bridge.ahead])};
const SPAN_UP = ${vec3([...bridge.up])};
const SPAN_ASIDE = ${vec3([...bridge.aside])};

fn spanWay(way: vec3f) -> vec3f {
  return vec3f(dot(way, SPAN_AHEAD), dot(way, SPAN_UP), dot(way, SPAN_ASIDE));
}

fn riftDeep(world: vec3f) -> f32 {
  let away = spanWay(world - SPAN_FOOT);
  return max(-away.y - ${f(RIFT_LIGHT.under)}, 0.0) * step(abs(away.x), ${f(bridge.long / 2 - RIFT_LIGHT.cliffs * 2)}) * step(dot(away, away), ${f(bridge.long ** 2)});
}

fn riftSun(world: vec3f, sun: vec3f) -> f32 {
  let away = spanWay(world - SPAN_FOOT);
  let way = spanWay(sun);
  if (way.y <= 0.02) {
    return 0.0;
  }
  let rim = abs(away.x - way.x * away.y / way.y);
  return 1.0 - smoothstep(${f(bridge.long / 2 - RIFT_LIGHT.cliffs - RIFT_LIGHT.soft)}, ${f(bridge.long / 2 - RIFT_LIGHT.cliffs)}, rim);
}

fn wardLocal(tower: u32, world: vec3f) -> vec3f {
  return spanWay(world - SPAN_FOOT) - WARDS[tower].foot;
}

fn wardTall(tower: u32) -> f32 {
  return WARDS[tower].tall;
}

fn metresOut(local: vec3f, way: vec3f, radius: f32) -> f32 {
  let a = max(dot(way.xz, way.xz), 1e-6);
  let b = dot(local.xz, way.xz);
  let c = dot(local.xz, local.xz) - radius * radius;
  return (sqrt(max(b * b - a * c, 0.0)) - b) / a;
}

fn turnedBetween(one: f32, other: f32) -> f32 {
  return abs(fract((one - other) / 6.2831853 + 0.5) - 0.5) * 6.2831853;
}

fn wardOpen(tower: u32, local: vec3f, way: vec3f) -> f32 {
  let ward = WARDS[tower];
  let within = local + way * metresOut(local, way, ward.inner);
  let beyond = local + way * metresOut(local, way, ward.outer);
  if (max(within.y, beyond.y) > ward.tall || min(within.y, beyond.y) < 0.0) {
    return 0.0;
  }
  let angles = vec2f(atan2(within.z, within.x), atan2(beyond.z, beyond.x));
  let soft = ${f(TOWER_LIGHT.soft)} + 0.012 * distance(local, within);
  var open = 0.0;
  for (var index = ward.first; index < ward.first + min(ward.count, SLIT_COUNT); index++) {
    let slit = SLITS[index];
    let aside = vec2f(slit.inside - turnedBetween(angles.x, slit.angle) * ward.inner, slit.outside - turnedBetween(angles.y, slit.angle) * ward.outer);
    let upright = min(min(within.y, beyond.y) - slit.low, slit.top - max(within.y, beyond.y));
    open = max(open, smoothstep(0.0, soft, min(aside.x, aside.y)) * smoothstep(0.0, soft, upright));
  }
  return open;
}

fn windowLight(tower: u32, local: vec3f, n: vec3f) -> f32 {
  let ward = WARDS[tower];
  var light = 0.0;
  for (var index = ward.first; index < ward.first + min(ward.count, SLIT_COUNT); index++) {
    let slit = SLITS[index];
    let out = vec3f(cos(slit.angle), 0.0, sin(slit.angle));
    let toward = out * ward.inner + vec3f(0.0, (slit.low + slit.top) * 0.5, 0.0) - local;
    let square = dot(toward, toward);
    let way = toward / sqrt(max(square, 1e-4));
    light += (slit.top - slit.low) * 2.0 * slit.inside * max(dot(way, out), 0.0) * (0.2 + 0.8 * max(dot(n, way), 0.0)) / (square + 0.6);
  }
  return light;
}
`;
}

export function towerLightWgsl(plan: PlanetPlan): string {
  const lit = litBridge(plan);
  return lit ? openWgsl(lit) : DARK_WGSL;
}

export const MOON_WAY_WGSL = `
fn moonWay(up: vec3f) -> vec3f {
  return normalize(frame.nightToward.xyz - up * dot(frame.nightToward.xyz, up) + up * ${f(TOWER_LIGHT.moonRises)});
}
`;

const NO_AIR_WGSL = `
fn towerRays(direction: vec3f, metres: f32, jitter: f32) -> vec3f {
  return vec3f(0.0);
}

fn spanHaze(direction: vec3f, metres: f32, jitter: f32) -> vec4f {
  return vec4f(0.0);
}
`;

function airWgsl({ bridge: { long, tilt, level }, plan: { bays } }: Lit): string {
  const H = SPAN_HAZE;
  const T = TOWER_LIGHT;
  const half = long / 2;
  const springs = MASONRY.arch.fill + MASONRY.arch.ring + 0.1 + bays.rise;
  return `
fn towerRays(direction: vec3f, metres: f32, jitter: f32) -> vec3f {
  let way = spanWay(direction);
  let eye = spanWay(frame.camera.xyz - SPAN_FOOT);
  let sun = spanWay(frame.sun.xyz);
  let moon = spanWay(moonWay(normalize(frame.camera.xyz)));
  let sunlit = roots.sunlight.rgb * (0.12 + 0.88 * pow(max(dot(way, sun), 0.0), ${f(T.narrow)}));
  let moonlit = ${MOON_GLIMMER} * ${f(NIGHT_LIGHT.glowsInDust)} * (0.25 + 0.75 * pow(max(dot(way, moon), 0.0), ${f(T.narrow)}));
  var gathered = vec3f(0.0);
  for (var tower = 0u; tower < WARD_COUNT; tower++) {
    let ward = WARDS[tower];
    let local = eye - ward.foot;
    let nearest = local.xz - way.xz * dot(local.xz, way.xz) / max(dot(way.xz, way.xz), 1e-6);
    if (dot(nearest, nearest) > ward.inner * ward.inner) {
      continue;
    }
    let out = metresOut(local, way, ward.inner);
    let entry = -metresOut(local, -way, ward.inner);
    let ends = (vec2f(0.0, ward.tall) - local.y) / select(way.y, 1e-5, abs(way.y) < 1e-5);
    let enters = max(max(entry, min(ends.x, ends.y)), 0.0);
    let leaves = min(min(out, max(ends.x, ends.y)), metres);
    if (leaves <= enters) {
      continue;
    }
    let stride = (leaves - enters) / ${f(T.steps)};
    for (var step = 0; step < ${T.steps}; step++) {
      let p = local + way * (enters + (f32(step) + jitter) * stride);
      if (roots.sunlight.w > 0.0) {
        gathered += sunlit * wardOpen(tower, p, sun) * stride;
      }
      if (any(moonlit > vec3f(0.0))) {
        gathered += moonlit * wardOpen(tower, p, moon) * stride;
      }
    }
    if (dot(local.xz, local.xz) < ward.inner * ward.inner && local.y > 0.0 && local.y < ward.tall) {
      for (var index = ward.first; index < ward.first + min(ward.count, SLIT_COUNT); index++) {
        let slit = SLITS[index];
        let toward = vec3f(cos(slit.angle) * ward.outer, (slit.low + slit.top) * 0.5, sin(slit.angle) * ward.outer) - local;
        if (length(toward) < metres + 2.5) {
          let glare = pow(max(dot(way, normalize(toward)), 0.0), ${f(T.flare.narrow)}) * ${f(T.flare.gain)};
          gathered += glare * (roots.skyFill.rgb + roots.sunlight.rgb * 0.12 * max(dot(normalize(toward), sun), 0.0) + ${MOON_GLIMMER} * ${f(NIGHT_LIGHT.glowsInDust)});
        }
      }
    }
  }
  return gathered * ${f(T.dust * T.dustGlows)};
}

fn spanDeck(front: f32) -> f32 {
  let share = front / ${f(half)};
  return ${f(0.08)} + ${f(tilt)} * front + ${f(level.rises * long)} * max(0.0, 1.0 - share * share);
}

fn sunPastSpan(p: vec3f, sun: vec3f) -> f32 {
  let across = -p.z / select(sun.z, 1e-4, abs(sun.z) < 1e-4);
  if (across <= 0.0) {
    return 1.0;
  }
  let q = p + sun * across;
  let deck = spanDeck(q.x);
  if (abs(q.x) > ${f(half)} || q.y > deck + 1.6) {
    return 1.0;
  }
  let bay = (q.x + ${f(half)}) / ${f(bays.long)};
  let along = (fract(bay) - 0.5) * ${f(bays.long)};
  let middle = (floor(bay) + 0.5) * ${f(bays.long)} - ${f(half)};
  let bow = spanDeck(middle) - ${f(springs)} + ${f(bays.rise)} * sqrt(max(1.0 - along * along / ${f(bays.opens ** 2)}, 0.0));
  let open = smoothstep(0.0, 1.2, bow - q.y) * smoothstep(0.0, 1.2, ${f(bays.opens)} - abs(along));
  return mix(open, 1.0, smoothstep(60.0, 170.0, across));
}

fn spanHaze(direction: vec3f, metres: f32, jitter: f32) -> vec4f {
  let eye = spanWay(frame.camera.xyz - SPAN_FOOT);
  if (dot(eye, eye) > ${f(H.within ** 2)}) {
    return vec4f(0.0);
  }
  let way = spanWay(direction);
  let steep = select(way, vec3f(1e-5), abs(way) < vec3f(1e-5));
  let low = (vec3f(${f(-half)}, ${f(-H.under)}, ${f(-H.half)}) - eye) / steep;
  let high = (vec3f(${f(half)}, ${f(H.over)}, ${f(H.half)}) - eye) / steep;
  let nearest = min(low, high);
  let farthest = max(low, high);
  let enters = max(max(nearest.x, max(nearest.y, nearest.z)), 0.0);
  let leaves = min(min(farthest.x, min(farthest.y, farthest.z)), metres);
  if (leaves <= enters) {
    return vec4f(0.0);
  }
  let sun = spanWay(frame.sun.xyz);
  let stride = (leaves - enters) / ${f(H.steps)};
  let forward = ${f(H.lit)} * (0.35 + 0.65 * pow(max(dot(way, sun), 0.0), ${f(H.narrow)}));
  let fill = ${vec3([0.56, 0.6, 0.62])} * roots.across.w * ${f(H.shade)} + roots.skyFill.rgb * 0.5;
  var light = vec3f(0.0);
  var passes = 1.0;
  for (var step = 0; step < ${H.steps}; step++) {
    let p = eye + way * (enters + (f32(step) + jitter) * stride);
    let drift = vec3f(p.x, p.y + 0.12 * p.z, p.z - frame.camera.w * ${f(H.drifts)});
    let cloud = smoothstep(0.36, 0.72, grainAt(drift * ${vec3([...H.grain])})) * (0.55 + 0.9 * grainAt(drift * ${vec3(H.grain.map((size) => size * 3.7))} + 0.37));
    let off = (p.y - ${f(H.heart)}) / ${f(H.tall)};
    let lies = exp(-off * off);
    let edges = (1.0 - smoothstep(${f(H.half * 0.55)}, ${f(H.half)}, abs(p.z))) * (1.0 - smoothstep(${f(half - 26)}, ${f(half)}, abs(p.x))) * (1.0 - smoothstep(0.0, ${f(H.over)}, p.y));
    let caught = 1.0 - exp(-${f(H.thick)} * cloud * lies * edges * stride * 1.6);
    light += passes * caught * (fill + roots.sunlight.rgb * forward * sunPastSpan(p, sun));
    passes *= 1.0 - caught;
  }
  let share = 1.0 - passes;
  return vec4f(light / max(share, 1e-4), min(share, ${f(H.most)}));
}
`;
}

export function bridgeAirWgsl(plan: PlanetPlan): string {
  const lit = litBridge(plan);
  return lit ? `${openWgsl(lit)}${MOON_WAY_WGSL}${airWgsl(lit)}` : NO_AIR_WGSL;
}
