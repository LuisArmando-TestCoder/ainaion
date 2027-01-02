/** @central The skin of any water, from the wind that runs over a whole bay down to the shiver of a few millimetres. A skin is a grammar like that of every other material: a list of layers from coarse to fine, each with a true width in metres. `trains` are waves that run with the wind, each as fast as its own length lets it under gravity and the pull of the skin; `boils` are the swirls of water that is carried along, or the gusts that pass over it, and with `warps` they bend, by so many metres, whatever lies on them, so no crest is a ruled line. Each layer is fed by those above: it is moved along by their slopes, as small waves ride on large ones, it stands stronger or weaker on their crests (`heeds`, see heeds.ts), and with `fronts` it gathers on the steep side its parent pushes before it. What lies round the water reaches every layer through `Stir`: how hard the wind blows and how fast the water runs. `steep` is the mean slope of a layer without any stir and with the whole of it. A wave fades by the width of a pixel along its own way, so waves that run across the look hold longer than those that come toward it. A layer too fine to see leaves its slope behind as `rough`, and whoever lights the water spreads its light by that, so the far sea glitters although no wave of it is drawn. Every pattern begins anew after WATER_WRAPS metres, so a place is counted from near the lens and stays sharp anywhere on a planet. `waterSkinWgsl` writes a grammar as a function of a level place, `waterOnBallWgsl` lays it round a planet, and `waterFocusWgsl` gives the light that the layers no narrower than `from` metres gather on a bed `deep` metres below, as a share of even light: every patch of skin is a weak lens, and where their light meets lie bright borders, so the net is made of wandering cells (water-cells.wgsl.ts) bent by the slopes of those layers. The deeper the bed, the wider its meshes and the softer its lines; a fine net breaks the coarse one into knots, and wind or a fast current wear it away. Whoever asks says how hard the world pulls, for waves on a lighter planet are slower. It needs WATER_SKIN_WGSL and `stillSeen`, and the light needs SUN_NET_WGSL. */
import { f } from '../../math/wgsl-values.ts';
import { type Heed, heededWgsl } from './heeds.ts';

export const WATER_WRAPS = 512;
export const WATER_SKIN = { pull: 7.4e-5, drags: 0.16, repeats: 256, blurs: 0.009, carriedFor: 2.6, net: { least: 0.07, grows: 0.3, starts: 0.12, levels: 5, line: 0.2, swings: 1.5, bends: 0.3, between: 0.66, gain: 3, uneven: 0.75, calmedBy: 0.3 }, chartsBlend: 0.16, boilSlope: 0.56, boilHeight: 0.2 } as const;

interface SkinLayerBase {
  readonly name: string;
  readonly like: string;
  readonly steep: readonly [number, number];
  readonly stirredBy: 'wind' | 'current';
  readonly heeds?: readonly Heed[];
  readonly fronts?: number;
  readonly froths?: number;
}

export interface TrainLayer extends SkinLayerBase {
  readonly made: 'trains';
  readonly metres: readonly [number, number];
  readonly trains: number;
  readonly spreads: number;
  readonly crisp: number;
}

export interface BoilLayer extends SkinLayerBase {
  readonly made: 'boils';
  readonly metres: readonly [number, number];
  readonly swirls: number;
  readonly drifts?: number;
  readonly warps?: number;
}

export type WaterLayer = TrainLayer | BoilLayer;
export interface WaterGrammar {
  readonly blows: number;
  readonly layers: readonly WaterLayer[];
}

export interface WaveTrain {
  readonly turns: readonly [number, number];
  readonly metres: number;
  readonly beats: number;
}

const S = WATER_SKIN;
const TAU = 2 * Math.PI;
const DRIFTS_FOR = S.repeats * 16;

export const beatsOf = (metres: number, gravity: number): number => {
  const k = TAU / metres;
  return Math.sqrt(gravity * k + S.pull * k ** 3) / TAU;
};

export const trainsOf = ({ metres: [longest, shortest], trains, spreads }: TrainLayer, blows: number, index: number, gravity: number): readonly WaveTrain[] => Array.from({ length: trains }, (_, each) => {
  const asked = longest * (shortest / longest) ** (trains === 1 ? 0 : each / (trains - 1));
  const aside = spreads * (((each * 0.618034 + index * 0.37) % 1) * 2 - 1);
  const turns = [Math.cos, Math.sin].map((of) => Math.round((WATER_WRAPS / asked) * of(blows + aside))) as unknown as readonly [number, number];
  const metres = WATER_WRAPS / Math.hypot(...turns);
  return { turns, metres, beats: Math.round(beatsOf(metres, gravity) * S.repeats) / S.repeats };
});

interface Crest {
  readonly mean: number;
  readonly high: number;
  readonly slope: number;
}

const STEPS = 720;
const meanOf = (of: (turn: number) => number): number => Array.from({ length: STEPS }, (_, step) => of((TAU * step) / STEPS)).reduce((sum, value) => sum + value, 0) / STEPS;
export const crestOf = (crisp: number): Crest => {
  const rises = (turn: number): number => Math.exp(crisp * (Math.sin(turn) - 1));
  const mean = meanOf(rises);
  return { mean, high: Math.sqrt(meanOf((turn) => (rises(turn) - mean) ** 2)), slope: Math.sqrt(meanOf((turn) => (crisp * Math.cos(turn) * rises(turn)) ** 2)) };
};

export const WATER_SKIN_WGSL = `
struct Stir { wind: f32, runs: f32 }
struct Foot { ahead: vec3f, aside: vec3f }
struct LevelFoot { ahead: vec2f, aside: vec2f }
struct WaterLayer { high: f32, slope: vec2f, shown: f32 }
struct WaterSkin { slope: vec2f, high: f32, rough: f32, froth: f32 }
struct BallSkin { slope: vec3f, high: f32, rough: f32, froth: f32 }

fn footOn(direction: vec3f, up: vec3f, metresPerPixel: f32) -> Foot {
  let down = dot(direction, up);
  let level = direction - up * down;
  let ahead = level / max(length(level), 1e-4);
  return Foot(ahead * metresPerPixel / max(abs(down), 0.03), cross(up, ahead) * metresPerPixel);
}

fn levelFoot(foot: Foot, across: vec3f, along: vec3f) -> LevelFoot {
  return LevelFoot(vec2f(dot(foot.ahead, across), dot(foot.ahead, along)), vec2f(dot(foot.aside, across), dot(foot.aside, along)));
}

fn windShare(metresPerSecond: f32) -> f32 {
  return clamp(metresPerSecond / 6.0, 0.15, 1.5);
}

fn waveTrain(at: vec2f, turns: vec2f, long: f32, beats: f32, crisp: f32, mean: f32, seconds: f32, foot: LevelFoot) -> WaterLayer {
  let way = turns * (1.0 / ${f(WATER_WRAPS)});
  let shown = stillSeen(0.5, length(vec2f(dot(way, foot.ahead), dot(way, foot.aside))));
  if (shown <= 0.0) {
    return WaterLayer(0.0, vec2f(0.0), 0.0);
  }
  let turn = ${f(TAU)} * fract(dot(at, way) - beats * (seconds % ${f(S.repeats)}));
  let rises = exp(crisp * (sin(turn) - 1.0));
  return WaterLayer((rises - mean) * shown, way * long * crisp * cos(turn) * rises * shown, shown * shown);
}

fn boilWay(cell: vec2i, cells: vec2i, seed: u32, swirls: f32) -> vec2f {
  let c = vec2u(((cell % cells) + cells) % cells);
  var h = (c.x * 0x8da6b343u) ^ (c.y * 0xd8163841u) ^ (seed * 0x165667b1u);
  h = (h ^ (h >> 15u)) * 0x7feb352du;
  h = (h ^ (h >> 14u)) * 0x846ca68bu;
  let first = f32((h >> 16u) & 0xffffu) * ${f(TAU)} / 65536.0;
  let turned = first + swirls * (0.6 + 0.8 * f32(h & 0xffu) / 255.0) * select(-1.0, 1.0, (h & 0x100u) == 0u);
  return vec2f(cos(turned), sin(turned));
}

fn boiled(at: vec2f, cells: vec2f, swirls: f32, seed: u32, foot: LevelFoot) -> WaterLayer {
  let often = cells * (1.0 / ${f(WATER_WRAPS)});
  let shown = stillSeen(0.7, length(vec2f(length(foot.ahead * often), length(foot.aside * often))));
  if (shown <= 0.0) {
    return WaterLayer(0.0, vec2f(0.0), 0.0);
  }
  let p = at * often;
  let c = floor(p);
  let d = p - c;
  let cell = vec2i(c);
  let many = vec2i(cells);
  let a = boilWay(cell, many, seed, swirls);
  let b = boilWay(cell + vec2i(1, 0), many, seed, swirls);
  let e = boilWay(cell + vec2i(0, 1), many, seed, swirls);
  let g = boilWay(cell + vec2i(1, 1), many, seed, swirls);
  let va = dot(a, d);
  let vb = dot(b, d - vec2f(1.0, 0.0));
  let ve = dot(e, d - vec2f(0.0, 1.0));
  let vg = dot(g, d - vec2f(1.0, 1.0));
  let u = d * d * d * (d * (d * 6.0 - 15.0) + 10.0);
  let du = 30.0 * d * d * (d - 1.0) * (d - 1.0);
  let high = mix(mix(va, vb, u.x), mix(ve, vg, u.x), u.y);
  let goes = mix(mix(a, b, u.x), mix(e, g, u.x), u.y) + du * (u.yx * (va - vb - ve + vg) + vec2f(vb, ve) - va);
  return WaterLayer(high * ${f(0.5 / S.boilHeight)} * shown, goes * often / length(often) * ${f(1 / S.boilSlope)} * shown, shown * shown);
}
`;

const number = (value: number): string => value.toFixed(6);
const cellsOf = ([across, along]: readonly [number, number]): string => `vec2f(${[across, along].map((metres) => f(Math.max(1, Math.round(WATER_WRAPS / metres)))).join(', ')})`;
const stirOf = ({ stirredBy }: WaterLayer): string => (stirredBy === 'wind' ? 'stir.wind' : 'stir.runs');

const drawnOf = (layer: WaterLayer, blows: number, index: number, gravity: number): readonly string[] => {
  const { name } = layer;
  if (layer.made === 'boils') {
    const drifts = layer.drifts ? ` - vec2f(${[Math.cos(blows), Math.sin(blows)].map((way) => number(Math.round(way * layer.drifts! * DRIFTS_FOR / WATER_WRAPS) * WATER_WRAPS / DRIFTS_FOR)).join(', ')}) * (seconds % ${f(DRIFTS_FOR)})` : '';
    return [`let ${name}Is = boiled(at${drifts}, ${cellsOf(layer.metres)}, seconds * ${number(layer.swirls)}, ${7 + index * 31}u, foot);`];
  }
  const { mean, high, slope } = crestOf(layer.crisp);
  const share = 1 / Math.sqrt(layer.trains);
  const parts = trainsOf(layer, blows, index, gravity).map(({ turns, metres, beats }, each) => `let ${name}${each} = waveTrain(at, vec2f(${turns.map(f).join(', ')}), ${number(metres)}, ${number(beats)}, ${number(layer.crisp)}, ${number(mean)}, seconds, foot);`);
  const sum = (of: string): string => parts.map((_, each) => `${name}${each}.${of}`).join(' + ');
  return [...parts, `let ${name}Is = WaterLayer((${sum('high')}) * ${number((0.5 * share) / high)}, (${sum('slope')}) * ${number(share / slope)}, (${sum('shown')}) * ${number(1 / layer.trains)});`];
};

const layerLines = (blows: number, gravity: number) => (layer: WaterLayer, index: number, layers: readonly WaterLayer[]): string => {
  const { name, steep: [calm, whole], heeds, fronts = 0, froths = 0 } = layer;
  const above = layers.slice(0, index).map((each) => `${each.name}Is.high`);
  const parent = layers[index - 1];
  if (fronts > 0 && !parent) throw new Error(`${name} has no parent whose front it could ride on`);
  const gathers = fronts > 0 ? ` * max(1.0 - ${number(fronts)} * dot(${parent!.name}Is.slope, WAY), 0.0)` : '';
  const wide = layer.metres[0];
  return [
    ...drawnOf(layer, blows, index, gravity),
    `let ${name}By = mix(${number(calm)}, ${number(whole)}, ${stirOf(layer)}) * ${heededWgsl(heeds, above)}${gathers};`,
    `let ${name}Leans = ${name}By * ${name}Is.slope;`,
    `skin.slope += ${name}Leans;`,
    `skin.high += ${number(wide / TAU)} * ${name}By * ${name}Is.high;`,
    `skin.rough += ${name}By * ${name}By * max(1.0 - ${name}Is.shown, 0.0);`,
    ...(froths > 0 ? [`skin.froth += ${number(froths)} * ${name}Is.high;`] : []),
    ...(layer.made === 'boils' && layer.warps ? [`at += ${name}Is.slope * ${number(layer.warps)};`] : []),
    ...(index < layers.length - 1 && whole > 0 ? [`at -= ${name}Leans * ${number(S.drags * wide)};`] : []),
  ].join('\n  ');
};

export const waterSkinWgsl = (name: string, { blows, layers }: WaterGrammar, gravity: number): string => `
fn ${name}(place: vec2f, foot: LevelFoot, stir: Stir, seconds: f32) -> WaterSkin {
  let WAY = vec2f(${number(Math.cos(blows))}, ${number(Math.sin(blows))});
  var at = place;
  var skin = WaterSkin(vec2f(0.0), 0.0, 0.0, 0.5);
  ${layers.map(layerLines(blows, gravity)).join('\n  ')}
  return skin;
}
`;

export const waterCarriedWgsl = (name: string, grammar: WaterGrammar, gravity: number): string => `
${waterSkinWgsl(`${name}Still`, grammar, gravity)}
fn ${name}(place: vec2f, foot: LevelFoot, stir: Stir, seconds: f32) -> WaterSkin {
  let cycle = seconds / ${f(S.carriedFor)};
  let first = fract(cycle);
  let second = fract(cycle + 0.5);
  let share = abs(2.0 * first - 1.0);
  let runs = vec2f(0.0, stir.runs * ${f(S.carriedFor)});
  let other = vec2f(7.31, 13.7);
  let one = ${name}Still(place - runs * (first - 0.5) + other * (floor(cycle) % 32.0), foot, stir, seconds);
  let two = ${name}Still(place - runs * (second - 0.5) + other * (floor(cycle + 0.5) % 32.0 + 32.5), foot, stir, seconds);
  let whole = 1.0 / sqrt(share * share + (1.0 - share) * (1.0 - share));
  return WaterSkin(mix(one.slope, two.slope, share) * whole, mix(one.high, two.high, share) * whole, mix(one.rough, two.rough, share), 0.5 + (mix(one.froth, two.froth, share) - 0.5) * whole);
}
`;

export const waterOnBallWgsl = (name: string): string => `
fn ${name}OnBall(lens: vec3f, fromLens: vec3f, up: vec3f, foot: Foot, stir: Stir, seconds: f32) -> BallSkin {
  let at = lens - ${f(WATER_WRAPS)} * floor(lens / ${f(WATER_WRAPS)}) + fromLens;
  let faces = abs(up);
  let most = max(faces.x, max(faces.y, faces.z));
  var shares = smoothstep(vec3f(most - ${f(S.chartsBlend)}), vec3f(most), faces);
  shares /= shares.x + shares.y + shares.z;
  var ball = BallSkin(vec3f(0.0), 0.0, 0.0, 0.0);
  if (shares.x > 0.0) {
    let skin = ${name}(at.yz, LevelFoot(foot.ahead.yz, foot.aside.yz), stir, seconds);
    ball = BallSkin(vec3f(0.0, skin.slope) * shares.x, skin.high * shares.x, skin.rough * shares.x, skin.froth * shares.x);
  }
  if (shares.y > 0.0) {
    let skin = ${name}(at.zx, LevelFoot(foot.ahead.zx, foot.aside.zx), stir, seconds);
    ball = BallSkin(ball.slope + vec3f(skin.slope.y, 0.0, skin.slope.x) * shares.y, ball.high + skin.high * shares.y, ball.rough + skin.rough * shares.y, ball.froth + skin.froth * shares.y);
  }
  if (shares.z > 0.0) {
    let skin = ${name}(at.xy, LevelFoot(foot.ahead.xy, foot.aside.xy), stir, seconds);
    ball = BallSkin(ball.slope + vec3f(skin.slope, 0.0) * shares.z, ball.high + skin.high * shares.z, ball.rough + skin.rough * shares.z, ball.froth + skin.froth * shares.z);
  }
  ball.slope -= up * dot(ball.slope, up);
  return ball;
}
`;

const casting = ({ blows, layers }: WaterGrammar, from: number): WaterGrammar => ({ blows, layers: layers.filter(({ metres }) => metres[0] >= from) });

const netAt = (level: string, seed: number): string => `netOfLight(at, ${level}, seconds, blur, ${seed}u)`;

export const SUN_NET_WGSL = `
fn netOfLight(at: vec2f, level: f32, seconds: f32, blur: f32, seed: u32) -> f32 {
  let many = floor(${f(WATER_WRAPS / S.net.least)} * exp2(-level) + 0.5);
  let often = many / ${f(WATER_WRAPS)};
  let cell = waterCells(at * often, vec2i(i32(many)), seconds * ${f(S.net.swings)} * exp2(-0.5 * level), seed + u32(level));
  let soft = ${f(S.net.line)} + blur * often;
  let line = soft / (soft + cell.wall);
  return line * line * line;
}
`;

export const waterFocusWgsl = (name: string, grammar: WaterGrammar, gravity: number, from: number): string => `
${waterSkinWgsl(`${name}Casting`, casting(grammar, from), gravity)}
fn ${name}Focus(place: vec2f, deep: f32, metresPerPixel: f32, stir: Stir, seconds: f32) -> f32 {
  let blur = max(metresPerPixel, deep * ${f(S.blurs)});
  let foot = LevelFoot(vec2f(blur, 0.0), vec2f(0.0, blur));
  let at = place + ${name}Casting(place, foot, stir, seconds).slope * ${f(S.net.bends)} * (0.3 + deep);
  let level = clamp(log2(${f(S.net.grows)} * (deep + ${f(S.net.starts)}) / ${f(S.net.least)}), 0.0, ${f(S.net.levels)});
  let coarse = floor(level);
  let net = mix(${netAt('coarse', 701)}, ${netAt('coarse + 1.0', 701)}, level - coarse);
  let fine = ${netAt('max(coarse - 1.0, 0.0)', 751)};
  let shown = stillSeen(${f(S.net.least)} * exp2(coarse), metresPerPixel);
  let gathers = boiled(at, vec2f(floor(${f(WATER_WRAPS / S.net.least / 2.6)} * exp2(-coarse) + 0.5)), seconds * 0.9, 733u, foot).high;
  let lit = net * max(1.0 + ${f(2 * S.net.uneven)} * gathers, 0.1) * (0.5 + 1.5 * fine) + 0.1 * fine;
  let torn = ${f(S.net.calmedBy)} * clamp(stir.wind + 0.6 * stir.runs, 0.0, 1.5);
  return mix(1.0, ${f(S.net.between)} + ${f(S.net.gain)} * lit, shown * (1.0 - torn));
}
`;

export const waterFocusOnBallWgsl = (name: string): string => `
fn ${name}FocusOnBall(lens: vec3f, fromLens: vec3f, up: vec3f, deep: f32, metresPerPixel: f32, stir: Stir, seconds: f32) -> f32 {
  let at = lens - ${f(WATER_WRAPS)} * floor(lens / ${f(WATER_WRAPS)}) + fromLens;
  let faces = abs(up);
  if (faces.x >= faces.y && faces.x >= faces.z) {
    return ${name}Focus(at.yz, deep, metresPerPixel, stir, seconds);
  }
  if (faces.y >= faces.z) {
    return ${name}Focus(at.zx, deep, metresPerPixel, stir, seconds);
  }
  return ${name}Focus(at.xy, deep, metresPerPixel, stir, seconds);
}
`;
