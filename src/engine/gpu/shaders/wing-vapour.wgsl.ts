/** @central Draws the vapour of the staff glider: a thin sheet that forms over the wings and is gone behind them, and a thread from each wing tip that widens and thins as it is left behind. Every puff is a soft round picture that hides behind whatever stands nearer, and lets the lens see through it when it comes close. */
import { mistPhaseWgsl, WING_VAPOUR_WGSL } from '../../techniques/index.ts';
import { GLIDER } from '../../world/glider.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f } from './wgsl-values.ts';

const TIP = { across: 2.55, along: 0.1 } as const;

export const VAPOUR_LOOK = {
  flows: 14, threads: 44, sheet: 40, trails: 11, threadWide: [0.035, 0.4], threadThick: 0.34, sheetWide: [0.16, 0.42], sheetThick: 0.2,
  sheetFrom: 0.62, sheetLong: 1.15, over: 0.1, clearNear: [0.7, 2.6], softens: 0.35, forward: 0.55, evenly: 0.45, sunShare: 2.6, skyShare: 0.9,
} as const;

const L = VAPOUR_LOOK;
export const VAPOUR_PUFFS = 2 * L.threads + L.sheet;
const pair = (values: readonly number[]): string => values.map(f).join(', ');

export function wingVapourWgsl(plan: PlanetPlan): string | undefined {
  const { wingVapour, clouds, shape } = plan.recipe;
  if (!wingVapour || !clouds) return undefined;
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SUN_VISIBILITY_WGSL}
${WING_VAPOUR_WGSL}
@group(1) @binding(0) var sceneDepth: texture_depth_2d;

struct Puff {
  @builtin(position) clip: vec4f,
  @location(0) local: vec2f,
  @location(1) world: vec3f,
  @location(2) @interpolate(flat) thick: f32,
}

const CORNERS = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
const NO_PUFF = Puff(vec4f(0.0, 0.0, -1.0, 1.0), vec2f(0.0), vec3f(0.0), 0.0);

fn outOfSail(v: vec3f) -> vec3f {
  let q = casters.sail.turn;
  let t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}

fn chance(puff: u32, which: i32) -> f32 {
  return f32(hash3(vec3i(i32(puff), which, 5), 911u) & 0xffffu) / 65536.0;
}

fn threadPuff(puff: u32, time: f32) -> array<vec4f, 2> {
  let side = select(-1.0, 1.0, puff % 2u == 0u);
  let age = fract((f32(puff / 2u) + 0.5) / ${f(L.threads)} + time * ${f(L.flows)} / ${f(L.trails)});
  let wide = mix(${pair(L.threadWide)}, sqrt(age));
  let curl = vec2f(sin(age * 19.0 + side), cos(age * 23.0)) * 0.12 * age;
  let place = vec3f(side * ${f(TIP.across)} + curl.x, ${f(TIP.across * Math.tan(GLIDER.dihedral))} + curl.y, ${f(TIP.along)} - age * ${f(L.trails)});
  return array<vec4f, 2>(vec4f(place, wide), vec4f(${f(L.threadThick)} * (1.0 - age) * (1.0 - age) * smoothstep(0.0, 0.03, age), 0.0, 0.0, 0.0));
}

fn sheetPuff(puff: u32, time: f32) -> array<vec4f, 2> {
  let across = chance(puff, 0) * 2.0 - 1.0;
  let age = fract(chance(puff, 1) + time * ${f(L.flows)} / ${f(L.sheetLong * 3)});
  let wide = mix(${pair(L.sheetWide)}, age);
  let bulge = sin(age * 3.14159);
  let place = vec3f(across * ${f(TIP.across * 0.9)}, abs(across) * ${f(TIP.across * 0.9 * Math.tan(GLIDER.dihedral))} + ${f(L.over)} + 0.12 * bulge, ${f(L.sheetFrom)} - age * ${f(L.sheetLong)});
  return array<vec4f, 2>(vec4f(place, wide), vec4f(${f(L.sheetThick)} * bulge * (1.0 - 0.6 * abs(across)), 0.0, 0.0, 0.0));
}

@vertex
fn vertexMain(@builtin(vertex_index) vertex: u32, @builtin(instance_index) puff: u32) -> Puff {
  let sail = casters.sail;
  let white = condensed(sail.look.z, sail.look.w, wetness(length(sail.at.xyz) - ${f(shape.radius)}, ${f(clouds.bottom)})) * sail.at.w;
  if (white <= 0.0) {
    return NO_PUFF;
  }
  var laid: array<vec4f, 2>;
  if (puff < ${2 * L.threads}u) {
    laid = threadPuff(puff, frame.camera.w);
  } else {
    laid = sheetPuff(puff, frame.camera.w);
  }
  let centre = sail.at.xyz + outOfSail(laid[0].xyz);
  let toEye = frame.camera.xyz - centre;
  let away = length(toEye);
  let right = normalize(cross(toEye, normalize(centre)));
  let over = normalize(cross(right, toEye));
  let corner = CORNERS[vertex];
  let world = centre + (right * corner.x + over * corner.y) * laid[0].w;
  return Puff(frame.viewProjection * vec4f(world, 1.0), corner, world, laid[1].x * white * smoothstep(${pair(L.clearNear)}, away));
}

@fragment
fn mistFragment(puff: Puff) -> @location(0) vec4f {
  let round = 1.0 - dot(puff.local, puff.local);
  if (puff.thick <= 0.0 || round <= 0.0 || textureLoad(sceneDepth, vec2i(puff.clip.xy), 0) > puff.clip.z || cutAway(puff.world)) {
    discard;
    return vec4f(0.0);
  }
  let sun = frame.sun.xyz;
  let lens = frame.camera.xyz;
  let phase = ${mistPhaseWgsl(L, 'dot(normalize(puff.world - lens), sun)')};
  let share = puff.thick * round * round;
  let light = sunLightAt(puff.world, sun, frame.sun.w) * phase * frame.lightTint.rgb * cloudShade(puff.world) + skyAmbient(normalize(puff.world), sun) * frame.shadeTint.rgb * ${f(L.skyShare)};
  return vec4f(light * share, share);
}
`;
}
