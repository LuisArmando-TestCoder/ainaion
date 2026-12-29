/** @central The day that falls through a hole in the roof of a cave, after the dolines of Hang Son Doong. The hole itself is the brightest thing in sight and the roof round it stays dark, for that roof sees no sky. Under it stands a beam of white day that leans away from the sun and wanders as the sun does, broken into single rays by whatever hangs over the lip, and where it lands lies a pool of the same rays. A hole with a shaft is lit from its top down, stone and mist alike. Stone, mist and motes all ask here, and every hole of SKYLIGHTS is lit by these same lines. The beam and the shaft are found by reckoning where a look enters and leaves them, so even a narrow one is smooth from afar. It needs greatDay, the grit and the uniforms of the roots around it. */
import { type Skylight, SKYLIGHTS } from '../../world/roots/skylights.ts';
import { f, LUMA, vec3 } from './wgsl-values.ts';

export const SKYLIGHT_LOOK = {
  whitens: 0.6,
  stone: { gain: 14, wraps: 0.16, bounce: 0.13, hides: 120 },
  leans: { atRest: [0.16, 0.24], most: 0.34, sunFrom: [0.08, 0.45] },
  beam: { widens: 0.004, edge: [0.6, 1.12], begins: [-3, 4], reach: 140, ends: 0.8, fades: 130, shine: 1.3, toward: [1, 0.2], covers: 0.35, pool: 9, steps: 6 },
  rays: { apart: 1.8, gathers: [0.4, 0.6], least: 0.3, drifts: 0.006 },
  shaft: { begins: [-3, 9], within: [2, 2.6], atFoot: 0.45, fades: 120, stone: 12, thick: 0.012, shine: 3.4, steps: 6 },
  haze: { glow: 2.6, hides: 62 },
  clearNear: 30,
} as const;

const L = SKYLIGHT_LOOK;
const range = ([from, to]: readonly [number, number]): string => `${f(from)}, ${f(to)}`;
const written = ({ at: [x, z], radius, spreads, foot, top }: Skylight): string => `Skylight(${vec3([x, foot, z])}, ${f(radius)}, ${f(spreads)}, ${f(top)})`;
const widest = (1 + L.beam.widens * L.beam.reach) * L.beam.edge[1];

export const SKYLIGHT_WGSL = `
struct Skylight {
  foot: vec3f,
  radius: f32,
  spreads: f32,
  top: f32,
}

const SKYLIGHTS = array<Skylight, ${SKYLIGHTS.length}>(${SKYLIGHTS.map(written).join(', ')});

fn skylightDay() -> vec3f {
  let day = greatDay();
  return mix(day, vec3f(dot(day, ${LUMA})), ${f(L.whitens)});
}

fn beamLean() -> vec2f {
  let sun = roots.sunWay.xyz;
  let falls = -sun.xz / max(sun.y, 0.05);
  let held = falls * min(1.0, ${f(L.leans.most)} / max(length(falls), 1e-4));
  return mix(vec2f(${range(L.leans.atRest)}), held, smoothstep(${range(L.leans.sunFrom)}, sun.y));
}

fn beamHeart(hole: Skylight, down: f32, lean: vec2f) -> vec2f {
  return hole.foot.xz + lean * down;
}

fn beamWide(hole: Skylight, down: f32) -> f32 {
  return hole.radius * (1.0 + max(down, 0.0) * ${f(L.beam.widens)});
}

fn beamShare(p: vec3f, hole: Skylight, lean: vec2f) -> f32 {
  let down = hole.foot.y - p.y;
  let across = (p.xz - beamHeart(hole, down, lean)) / beamWide(hole, down);
  let inside = (1.0 - smoothstep(${range(L.beam.edge)}, length(across))) * smoothstep(${range(L.beam.begins)}, down) * (1.0 - smoothstep(${f(L.beam.ends * L.beam.reach)}, ${f(L.beam.reach)}, down));
  if (inside <= 0.0) {
    return 0.0;
  }
  let ray = grittyAt(vec3f(across.x, frame.camera.w * ${f(L.rays.drifts)}, across.y) / ${f(L.rays.apart)} + hole.foot * 0.13);
  return inside * exp(-max(down, 0.0) / ${f(L.beam.fades)}) * mix(${f(L.rays.least)}, 1.0, smoothstep(${range(L.rays.gathers)}, ray));
}

fn skylightBeams(p: vec3f) -> f32 {
  let lean = beamLean();
  return ${SKYLIGHTS.map((_, which) => `beamShare(p, SKYLIGHTS[${which}], lean)`).join(' + ')};
}

fn shaftDay(hole: Skylight, y: f32) -> f32 {
  return mix(${f(L.shaft.atFoot)}, 1.0, exp(-max(hole.top - y, 0.0) / ${f(L.shaft.fades)}));
}

fn inShaft(p: vec3f, hole: Skylight) -> f32 {
  let inside = 1.0 - smoothstep(${f(L.shaft.within[0])} * hole.radius, ${f(L.shaft.within[1])} * hole.radius, distance(p.xz, hole.foot.xz));
  return inside * smoothstep(${range(L.shaft.begins)}, p.y - hole.foot.y) * step(hole.foot.y + 1.0, hole.top);
}

fn skylit(hole: Skylight, local: vec3f, n: vec3f, open: f32, skySeen: f32) -> vec3f {
  let toHole = hole.foot - local;
  let square = dot(toHole, toHole);
  let way = toHole / sqrt(max(square, 1.0));
  let wide = hole.spreads * hole.spreads;
  let sees = wide / (square + wide) * exp(-length(toHole.xz) / ${f(L.stone.hides)});
  let straight = sees * max(way.y, 0.05) * max(dot(n, way) * ${f(1 - L.stone.wraps)} + ${f(L.stone.wraps)}, 0.0) * skySeen * mix(0.45, 1.0, open);
  let thrown = sees * ${f(L.stone.bounce)} * open * open * (0.7 + 0.3 * n.y);
  let lean = beamLean();
  let pool = beamShare(local, hole, lean) * max(dot(n, normalize(vec3f(-lean.x, 1.0, -lean.y))), 0.0) * mix(0.3, 1.0, skySeen * open);
  let down = inShaft(local, hole) * shaftDay(hole, local.y) * (0.6 + 0.4 * n.y);
  return greatDay() * ${f(L.stone.gain)} * (straight + thrown) + skylightDay() * (${f(L.beam.pool)} * pool + ${f(L.shaft.stone)} * down);
}

fn skylightHaze(hole: Skylight, p: vec3f) -> f32 {
  let toHole = hole.foot - p;
  let wide = hole.spreads * hole.spreads * 2.0;
  return ${f(L.haze.glow)} * wide / (dot(toHole, toHole) + wide) * exp(-length(toHole.xz) / ${f(L.haze.hides)});
}
`;

export const SKYLIGHT_AIR_WGSL = `
fn metresInColumn(eye: vec3f, way: vec3f, hole: Skylight, lean: vec2f, radius: f32, levels: vec2f, seen: vec2f) -> vec2f {
  let start = eye.xz - beamHeart(hole, hole.foot.y - eye.y, lean);
  let moves = way.xz + lean * way.y;
  let a = max(dot(moves, moves), 1e-6);
  let b = dot(start, moves);
  let inside = b * b - a * (dot(start, start) - radius * radius);
  if (inside <= 0.0) {
    return vec2f(0.0);
  }
  let half = sqrt(inside) / a;
  let steep = select(way.y, select(-1e-5, 1e-5, way.y >= 0.0), abs(way.y) < 1e-5);
  let heights = (levels - eye.y) / steep;
  let enters = max(max(seen.x, -b / a - half), min(heights.x, heights.y));
  let leaves = min(min(seen.y, -b / a + half), max(heights.x, heights.y));
  return vec2f(enters, max(leaves, enters));
}

fn beamAir(hole: Skylight, eye: vec3f, way: vec3f, seen: vec2f, jitter: f32, thick: f32) -> vec4f {
  let lean = beamLean();
  let span = metresInColumn(eye, way, hole, lean, hole.radius * ${f(widest)}, hole.foot.y - vec2f(${f(L.beam.reach)}, ${f(L.beam.begins[0])}), seen);
  if (span.y <= span.x) {
    return vec4f(0.0);
  }
  let stride = (span.y - span.x) / ${f(L.beam.steps)};
  var gathered = 0.0;
  for (var step = 0; step < ${L.beam.steps}; step++) {
    let there = span.x + (f32(step) + jitter) * stride;
    gathered += beamShare(eye + way * there, hole, lean) * smoothstep(0.0, ${f(L.clearNear)}, there) * stride;
  }
  let share = 1.0 - exp(-gathered / hole.radius);
  let toward = max(dot(way, normalize(vec3f(-lean.x, 1.0, -lean.y))), 0.0);
  return vec4f(skylightDay() * ${f(L.beam.shine)} * (${f(L.beam.toward[0])} + ${f(L.beam.toward[1])} * toward), ${f(L.beam.covers)}) * share * exp(-thick * span.x);
}

fn shaftAir(hole: Skylight, eye: vec3f, way: vec3f, seen: vec2f, jitter: f32, thick: f32) -> vec4f {
  if (hole.top <= hole.foot.y) {
    return vec4f(0.0);
  }
  let span = metresInColumn(eye, way, hole, vec2f(0.0), hole.radius * ${f(L.shaft.within[1])}, vec2f(hole.foot.y + ${f(L.shaft.begins[0])}, hole.top), seen);
  if (span.y <= span.x) {
    return vec4f(0.0);
  }
  let stride = (span.y - span.x) / ${f(L.shaft.steps)};
  var passes = 1.0;
  var light = 0.0;
  for (var step = 0; step < ${L.shaft.steps}; step++) {
    let there = span.x + (f32(step) + jitter) * stride;
    let p = eye + way * there;
    let taken = 1.0 - exp(-${f(L.shaft.thick)} * inShaft(p, hole) * smoothstep(0.0, ${f(L.clearNear)}, there) * stride);
    light += passes * taken * shaftDay(hole, p.y);
    passes *= 1.0 - taken;
  }
  return vec4f(skylightDay() * light * ${f(L.shaft.shine)}, 1.0 - passes) * exp(-thick * span.x);
}

fn skylightAir(eye: vec3f, way: vec3f, near: f32, far: f32, jitter: f32, thick: f32) -> vec4f {
  let seen = vec2f(near, far);
  var light = vec3f(0.0);
  var passes = 1.0;
  for (var which = 0; which < ${SKYLIGHTS.length}; which++) {
    let hole = SKYLIGHTS[which];
    let beam = beamAir(hole, eye, way, seen, jitter, thick);
    let shaft = shaftAir(hole, eye, way, seen, jitter, thick);
    light += passes * (beam.rgb + shaft.rgb * (1.0 - beam.a));
    passes *= (1.0 - beam.a) * (1.0 - shaft.a);
  }
  return vec4f(light, 1.0 - passes);
}
`;
