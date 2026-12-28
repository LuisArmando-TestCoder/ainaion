/** @central The water of a river, running toward the next point of its net. Two copies of the ripples are carried along by the current and take turns, each fading out before the current has pulled it apart (Vlachos 2010), so the faster a reach is the faster and the longer its ripples run. Shallow water shows its bed and deep water hides it, and its edge wanders and thins out over `melts` metres, so no shore is a straight cut. Foam grows where the net says the water is white, in rapids and pools, and as a thin line that comes and goes along the banks. Falling water is painted by waterfall.wgsl.ts. Far away the ground is drawn more coarsely than a river is wide, so the water is moved toward the eye there: it stays in its place on the screen and only passes in front of that ground. RIVER_LOOK holds every knob. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { RIVER_LAND } from '../../world/rivers/index.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { WATERFALL_WGSL } from './waterfall.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const RIVER_LOOK = {
  shallow: [0.05, 0.16, 0.13],
  deep: [0.008, 0.052, 0.06],
  foam: [0.8, 0.85, 0.86],
  sheet: [0.09, 0.2, 0.2],
  falls: { probe: 0.12, folds: 6, hollows: 0.74, evenly: 0.24, facing: 0.42, sky: 1.7, landing: 1.7 },
  hidesBedOver: 0.32,
  cycle: 2.6,
  ripples: [{ metres: 1.7, stretch: 2.4, rises: 0.11 }, { metres: 0.55, stretch: 1.7, rises: 0.05 }, { metres: 0.19, stretch: 1.3, rises: 0.012 }],
  probe: 0.07,
  livelier: [0.7, 0.55],
  mirrors: 1.7,
  glitter: { sharp: 260, gain: 2.2 },
  bankFoam: 0.35,
  melts: { over: 0.75, wanders: 0.4, metres: 1.3 },
  runsOut: [0.1, 0.85],
  tongue: 0.7,
  frays: 0.5,
  streaks: { from: 0.5, full: 0.78, light: 0.16 },
  mostMirror: 0.62,
  seenThrough: { from: 45, full: 220, metres: 5 },
} as const;

const L = RIVER_LOOK;

export const riverWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}

fn noise(p: vec3f) -> f32 {
  return clamp(0.5 + 0.72 * gradientNoise3(p, 470u), 0.0, 1.0);
}
${WATERFALL_WGSL}

struct RiverOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) along: vec3f,
  @location(2) place: vec2f,
  @location(3) water: vec3f,
  @location(4) half: f32,
  @location(5) ends: vec2f,
}

@vertex
fn riverVertex(@location(0) at: vec4f, @location(1) along: vec4f, @location(2) water: vec4f, @location(3) ends: vec2f) -> RiverOut {
  let toEye = frame.camera.xyz - at.xyz;
  let away = length(toEye);
  let nearer = smoothstep(${f(L.seenThrough.from)}, ${f(L.seenThrough.full)}, away) * ${f(L.seenThrough.metres)};
  let drawn = at.xyz + toEye / max(away, 1e-3) * nearer;
  return RiverOut(frame.viewProjection * vec4f(drawn, 1.0), at.xyz, along.xyz, vec2f(at.w, along.w), water.xyz, water.w, ends);
}

fn ripplesAt(place: vec2f, carried: f32, turn: f32, seconds: f32) -> f32 {
  let run = place.y - carried;
  return ${L.ripples.map(({ metres, stretch, rises }, index) => `${f(rises)} * gradientNoise3(vec3f(place.x / ${f(metres)}, run / ${f(metres * stretch)} + turn * 7.3, seconds * ${f(0.35 + 0.3 * index)}), ${590 + index}u)`).join(' + ')};
}

struct Carried {
  rises: f32,
  slope: vec2f,
  froth: f32,
}

fn carriedAt(place: vec2f, speed: f32, seconds: f32, phase: f32, turn: f32) -> Carried {
  let carried = speed * phase * ${f(L.cycle)};
  let here = ripplesAt(place, carried, turn, seconds);
  let slope = vec2f(ripplesAt(place + vec2f(${f(L.probe)}, 0.0), carried, turn, seconds), ripplesAt(place + vec2f(0.0, ${f(L.probe)}), carried, turn, seconds)) - here;
  let froth = noise(vec3f(place.x * 1.1, (place.y - carried) * 0.42 + turn * 3.1, seconds * 0.5)) * 0.6 + noise(vec3f(place.x * 4.3, (place.y - carried) * 1.9, seconds * 1.1 + turn)) * 0.4;
  return Carried(here, slope / ${f(L.probe)}, froth);
}

fn currentAt(place: vec2f, speed: f32, seconds: f32) -> Carried {
  let cycle = seconds / ${f(L.cycle)};
  let first = fract(cycle);
  let second = fract(cycle + 0.5);
  let one = carriedAt(place, speed, seconds, first, floor(cycle) % 64.0);
  let other = carriedAt(place, speed, seconds, second, floor(cycle + 0.5) % 64.0 + 0.5);
  let share = abs(2.0 * first - 1.0);
  return Carried(mix(one.rises, other.rises, share), mix(one.slope, other.slope, share), mix(one.froth, other.froth, share));
}

@fragment
fn riverFragment(in: RiverOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let sun = frame.sun.xyz;
  let up = normalize(in.world);
  let toEye = normalize(frame.camera.xyz - in.world);
  let seconds = frame.camera.w;
  let ahead = normalize(in.along);
  let aside = normalize(cross(ahead, up));
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * sunVisibility(in.world + up * 0.3, sun, SHADOW_STEPS_FAR);
  if (in.water.z < 0.0) {
    let fallen = -in.water.z;
    let flow = fallFlow(in.place.x, in.half, fallen, seconds, in.ends.y);
    let ridge = fallFlow(in.place.x + ${f(L.falls.probe)}, in.half, fallen, seconds, in.ends.y).body - flow.body;
    let bends = in.place.x / in.half;
    let n = normalize(ahead + up * 0.35 + aside * (bends * 0.7 - clamp(ridge * ${f(L.falls.folds)}, -1.4, 1.4)));
    let through = veilGlow(dot(-toEye, sun)) * (0.25 + 0.5 * flow.white);
    let paint = mix(${vec3(L.sheet)}, ${vec3(L.foam)}, flow.white) * mix(${f(L.falls.hollows)}, 1.0, smoothstep(0.3, 0.62, flow.body));
    let glance = pow(1.0 - clamp(dot(n, toEye), 0.0, 1.0), 4.0) * (1.0 - flow.white);
    let mirrored = skyAmbient(reflect(-toEye, n), sun) * ${f(L.mirrors)} + sunLight * pow(max(dot(reflect(-toEye, n), sun), 0.0), 60.0) * 0.6;
    let falling = paint * (sunLight * (${f(L.falls.evenly)} + ${f(L.falls.facing)} * max(dot(n, sun), 0.0) + through) + skyAmbient(n, sun) * ${f(L.falls.sky)});
    return vec4f(mix(falling, mirrored, glance), clamp(flow.covers * mix(0.72, 1.05, flow.white), 0.0, 1.0));
  }
  let speed = in.water.x;
  let current = currentAt(in.place, speed, seconds);
  let lively = ${f(L.livelier[0])} + ${f(L.livelier[1])} * speed;
  let far = 1.0 - smoothstep(30.0, 160.0, distance(frame.camera.xyz, in.world));
  let n = normalize(up - (aside * current.slope.x + ahead * current.slope.y) * lively * mix(0.35, 1.0, far));
  let across = abs(in.place.x) / in.half;
  let depth = in.water.z * pow(max(1.0 - across * across, 0.0), ${f(RIVER_LAND.round)});
  let toBank = in.half - abs(in.place.x) + ${f(L.melts.wanders)} * gradientNoise3(in.world / ${f(L.melts.metres)}, 597u);
  let breathing = 0.16 + 0.1 * sin(in.place.y * 0.7 - seconds * 1.3) + 0.35 * (current.froth - 0.5);
  let edge = ${f(L.bankFoam)} * (1.0 - smoothstep(0.0, max(breathing, 0.02), abs(toBank - 0.12))) * smoothstep(0.3, 1.2, speed);
  let foam = clamp(smoothstep(1.02 - in.water.y, 1.3 - in.water.y, current.froth + 0.25) * step(0.02, in.water.y) + edge, 0.0, 1.0);
  let glance = min(0.03 + 0.97 * pow(max(1.0 - max(dot(n, toEye), 0.0), 0.0), 5.0), ${f(L.mostMirror)});
  let streak = smoothstep(${f(L.streaks.from)}, ${f(L.streaks.full)}, current.froth) * ${f(L.streaks.light)} * clamp(speed, 0.4, 1.4);
  let bounced = reflect(-toEye, n);
  let mirrored = skyAmbient(normalize(bounced + up * 0.15), sun) * ${f(L.mirrors)} + sunLight * pow(max(dot(bounced, sun), 0.0), ${f(L.glitter.sharp)}) * ${f(L.glitter.gain)};
  let lit = sunLight * max(dot(n, sun), 0.0) * 0.6 + skyAmbient(n, sun);
  let hides = 1.0 - exp(-depth / ${f(L.hidesBedOver)});
  let paint = mix(${vec3(L.shallow)}, ${vec3(L.deep)}, smoothstep(0.1, 1.3, depth));
  let body = mix(paint, ${vec3(L.foam)}, streak) * lit;
  let water = mix(mix(body, mirrored, glance), ${vec3(L.foam)} * (lit + skyAmbient(up, sun) * (${f(L.falls.landing)} - 1.0)), foam);
  let stays = 1.0 - smoothstep(${L.runsOut.map(f).join(', ')}, in.ends.x * (1.0 + ${f(L.tongue)} * across * across) + ${f(L.frays)} * (current.froth - 0.5));
  let covers = max(max(0.3 + 0.7 * hides, glance), foam) * smoothstep(${f(-L.melts.over / 2)}, ${f(L.melts.over / 2)}, toBank) * stays;
  return vec4f(water, covers);
}
`;
