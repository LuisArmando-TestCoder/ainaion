/** @central How falling water is painted, layer by layer, without solving any physics: strands that stretch as the water gains speed, clear as glass where it bends over the edge and white once the air has torn it, a pool that is white where the fall lands, calmer further out and white again at its rim, waves that spread in the shape of the landing line, spray that is thrown up and curls, and heavy mist that piles up and creeps outward. Close by the strands come apart into threads and the threads into drops, each fed by the one above. That needs `boiled` of the water skin and stands by itself in FALL_BEADS_WGSL, since mist has no threads. The caller brings `gradientNoise3`, and the light through thin things. */
import { FALLING } from '../world/woodland/waterfall.ts';
import { WATER_WRAPS } from '../mappings/textures/index.ts';
import { f } from '../math/wgsl-values.ts';

export const WATERFALL_LOOK = { strands: 1.5, glassUntil: [0.6, 4.5], ropes: 0.9, threads: 5.5, pulses: 2.6, tears: 0.34, waves: 1.15, travels: 2.8, whiteFor: 7, rimFor: 2.2, curls: 0.22, risesFor: 9, heavyTall: 2.6, veilWide: 2.6, veilFrom: 0.12, edgeFrays: 1.1, backlight: 1.5, tongues: { ages: [0.1, 7], reach: [0.05, 0.4], long: 0.9, short: 2.7, most: 0.45 }, dissolves: { from: 18, to: 80, frays: 0.9, covers: 0.62, puffs: { wide: 0.7, tall: 0.2, sinks: 11, from: 0.22, to: 0.62 } }, beads: { wide: 0.045, tall: 0.5, runs: 3.4, tears: 2.6, whitens: 0.5, leans: 0.35, repeats: 512 }, whiteLit: { evenly: 0.24, facing: 0.42, through: 0.75, sky: 1.7 } } as const;

const L = WATERFALL_LOOK;

export const WATER_NOISE_WGSL = `
fn noise(p: vec3f) -> f32 {
  return clamp(0.5 + 0.72 * gradientNoise3(p, 470u), 0.0, 1.0);
}
`;

export const FALL_BEADS_WGSL = `
struct Beads { leans: f32, whitens: f32 }

fn fallBeads(across: f32, fallen: f32, seconds: f32, sheet: f32, body: f32, metresPerPixel: f32) -> Beads {
  let run = (sqrt(2.0 * max(fallen, 0.0) / ${f(FALLING.gravity)}) - seconds % ${f(L.beads.repeats)}) * ${f(L.beads.runs)};
  let foot = LevelFoot(vec2f(metresPerPixel, 0.0), vec2f(0.0, metresPerPixel));
  let thread = boiled(vec2f(across + 0.3 * body + sheet * 3.1, run), vec2f(${f(WATER_WRAPS / L.beads.wide)}, ${f(WATER_WRAPS / L.beads.tall)}), 0.0, 811u, foot);
  let drop = boiled(vec2f(across + sheet * 5.3, run) + thread.slope * ${f(L.beads.wide / 4)}, vec2f(${f(WATER_WRAPS / L.beads.wide * L.beads.tears)}, ${f(WATER_WRAPS / L.beads.tall * L.beads.tears * 3)}), 0.0, 823u, foot);
  let torn = smoothstep(0.2, 3.0, fallen);
  let grown = thread.high * (0.6 + 0.8 * body) + drop.high * max(1.0 + thread.high, 0.0) * torn * 0.7;
  return Beads((thread.slope.x + drop.slope.x * torn) * ${f(L.beads.leans)}, max(1.0 + grown * ${f(L.beads.whitens)}, 0.2));
}
`;

export const WATERFALL_WGSL = `
struct Falling { white: f32, covers: f32, body: f32 }

fn isSpray(fallen: f32) -> f32 {
  return smoothstep(${f(L.dissolves.from)}, ${f(L.dissolves.to)}, fallen);
}

fn fallFlow(across: f32, half: f32, fallen: f32, seconds: f32, sheet: f32) -> Falling {
  let since = sqrt(2.0 * max(fallen, 0.0) / ${f(FALLING.gravity)}) - seconds + sheet * 3.7;
  let sway = noise(vec3f(across * 0.4, since * 1.1, 4.0 + sheet)) * 1.2;
  let fold = noise(vec3f((across + sway * 1.6) * 0.55, since * 0.8, 2.0 + sheet));
  let strand = noise(vec3f((across + sway) * ${f(L.strands)}, since * ${f(L.pulses)}, 0.0));
  let thread = noise(vec3f((across + sway * 0.5) * ${f(L.threads)}, since * ${f(L.pulses * 1.7)}, 9.0));
  let rope = noise(vec3f(across * ${f(L.ropes)}, fallen * 0.05, 20.0 + sheet));
  let body = fold * 0.36 + strand * 0.3 + thread * 0.18 + rope * 0.16;
  let age = smoothstep(1.0, 14.0, fallen);
  let side = select(0.0, 17.0, across > 0.0) + sheet * 5.3;
  let loosens = smoothstep(${L.tongues.ages.map(f).join(', ')}, fallen);
  let tongue = noise(vec3f(side, since * ${f(L.tongues.long)}, 31.0)) * 0.65 + noise(vec3f(side, since * ${f(L.tongues.short)}, 47.0)) * 0.35;
  let frays = min(${f(L.edgeFrays)} * (0.25 + loosens) * (0.4 + strand), half * ${f(L.tongues.most)});
  let dissolves = isSpray(fallen);
  let veil = mix(frays, half * ${f(L.dissolves.frays)}, dissolves);
  let inward = half * (1.0 - mix(${L.tongues.reach.map(f).join(', ')}, loosens) * tongue) - abs(across);
  let edge = smoothstep(0.0, veil, inward + frays * loosens * (thread - 0.5));
  let sinking = fallen - seconds * ${f(L.dissolves.puffs.sinks)};
  let puff = noise(vec3f((across + sway) * ${f(L.dissolves.puffs.wide)}, sinking * ${f(L.dissolves.puffs.tall)}, 61.0 + sheet * 7.0)) * 0.6 + noise(vec3f((across - sway) * ${f(L.dissolves.puffs.wide * 2.7)}, sinking * ${f(L.dissolves.puffs.tall * 2.3)}, 73.0 + sheet * 7.0)) * 0.4;
  let strands = mix(1.0, smoothstep(${f(L.tears * 0.8)}, ${f(L.tears * 1.4)}, body), clamp(0.25 + 0.6 * age + 0.22 * sheet, 0.0, 1.0) * smoothstep(0.0, 1.5, fallen));
  let torn = mix(strands, smoothstep(${f(L.dissolves.puffs.from)}, ${f(L.dissolves.puffs.to)}, puff), dissolves);
  let white = smoothstep(0.3, 0.6, body) * mix(0.18, 1.0, smoothstep(${L.glassUntil.map(f).join(', ')}, fallen + 2.0 * (strand - 0.5)));
  return Falling(white, edge * torn * mix(1.0, ${f(L.dissolves.covers)}, dissolves), body);
}

fn veilGlow(againstSun: f32) -> f32 {
  return shinesThrough(againstSun, 3.0) * ${f(L.backlight)};
}

fn whiteInLight(sunLight: vec3f, skyLight: vec3f, facing: f32, againstSun: f32) -> vec3f {
  return sunLight * (${f(L.whiteLit.evenly)} + ${f(L.whiteLit.facing)} * max(facing, 0.0) + ${f(L.whiteLit.through)} * veilGlow(againstSun)) + skyLight * ${f(L.whiteLit.sky)};
}

fn poolWaves(toLine: f32, seconds: f32, at: vec2f) -> f32 {
  let warp = noise(vec3f(at * 0.45, seconds * 0.5)) * 5.0;
  let wave = 0.5 + 0.5 * sin(toLine * ${f(L.waves)} * 2.0 - seconds * ${f(L.travels)} + warp);
  return wave * wave * exp(-toLine * 0.11);
}

fn poolWhite(toLine: f32, toRim: f32, seconds: f32, at: vec2f) -> f32 {
  let churn = noise(vec3f(at * 1.3 + vec2f(sin(seconds * 0.7), cos(seconds * 0.6)) * 0.4, seconds * 1.4)) * 0.6 + noise(vec3f(at * 3.7, seconds * 2.2)) * 0.4;
  let landing = exp(-toLine * toLine / ${f(L.whiteFor ** 2)});
  let rim = 1.0 - smoothstep(0.0, ${f(L.rimFor)}, toRim);
  return clamp(landing * (0.62 + 0.75 * churn) + poolWaves(toLine, seconds, at) * (0.25 + 0.7 * churn) + rim * smoothstep(0.32, 0.6, churn) * 0.8, 0.0, 1.0);
}

fn curled(p: vec3f, seconds: f32) -> vec3f {
  var at = p;
  for (var turn = 1; turn <= 3; turn++) {
    let k = ${f(L.curls)} * exp2(f32(turn));
    at += vec3f(sin(at.y * k + seconds * 0.7) + cos(at.z * k), cos(at.x * k) * 0.8, sin(at.x * k - seconds * 0.5) - cos(at.y * k)) * 0.55 / k * 0.5;
  }
  return at;
}

fn toLanding(p: vec3f, landing: vec4f) -> f32 {
  let line = landing.zw - landing.xy;
  let share = clamp(dot(p.xz - landing.xy, line) / max(dot(line, line), 1e-6), 0.0, 1.0);
  return length(p.xz - landing.xy - line * share);
}

fn thrownSpray(p: vec3f, landing: vec4f, reach: f32, seconds: f32) -> f32 {
  let away = toLanding(p, landing) / reach;
  let puffs = noise(curled(p - vec3f(0.0, seconds * 1.3, 0.0), seconds) * 0.42) * 0.65 + noise(curled(p * 1.7 - vec3f(0.0, seconds * 2.4, 0.0), seconds) * 0.8) * 0.35;
  let height = max(p.y, 0.0) / ${f(L.risesFor)};
  return exp(-away * away * 2.2 - height * height) * smoothstep(0.34, 0.72, puffs);
}

fn veilMist(p: vec3f, landing: vec4f, drop: f32, seconds: f32) -> f32 {
  let away = toLanding(p, landing) / ${f(L.veilWide)};
  let fallen = clamp(1.0 - p.y / drop, 0.0, 1.0);
  let torn = noise(curled(p * 0.8 + vec3f(0.0, seconds * 4.0, 0.0), seconds) * vec3f(0.7, 0.25, 0.7));
  return exp(-away * away) * fallen * smoothstep(drop * 1.02, drop * 0.9, p.y) * smoothstep(0.3, 0.75, torn) * ${f(L.veilFrom)};
}

fn heavyMist(p: vec3f, landing: vec4f, reach: f32, seconds: f32) -> f32 {
  let away = toLanding(p, landing) / reach;
  let lumps = noise(vec3f(p.x * 0.35, p.y * 0.5, p.z * 0.35) + vec3f(0.0, -seconds * 0.25, 0.0));
  let top = ${f(L.heavyTall)} * exp(-away * away * 0.7) * (0.45 + 1.1 * lumps);
  return smoothstep(0.0, 1.0, top - p.y) * exp(-away * away * 0.5);
}
`;
