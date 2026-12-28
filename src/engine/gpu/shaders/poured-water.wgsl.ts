/** @central Water that pours off an edge, for everything that sheds it: sanctuaries that climb out of the sea and giants that lift a foot. It is a distance to the nearest water on a flat strip, worked out from `time` alone: sheets that thin, tear and bead as they speed up, and drops that swell, hang, neck and let go. `amount` says how much is left to pour, 0 to 1. For something n times larger, divide lengths by n and `time` by the root of n, and the water keeps its weight. */
import { GRAVITY } from '../../gravity/pull.ts';
import { FALLS } from '../../mesh/sanctuary/stone.ts';

export const POURED_WATER = {
  gravity: GRAVITY,
  sheetPerSecond: 3.4,
  threadsPerMetre: 11,
  thinsWithSpeed: 0.55,
  strays: 0.22,
  beadsPerSecond: 9,
  breaksUp: 0.5,
  sheetSlope: 0.12,
  clearMetres: 0.012,
  body: 0.24,
  lanes: 4,
  mostBeats: 2.99,
  slowestDrip: 3.4,
  swellsFor: 0.6,
  smallest: 0.013,
  largest: 0.026,
  hangs: 1.9,
  neckSeconds: 0.16,
  neckWide: 0.005,
  wobbleHertz: 6.5,
  wobble: 0.3,
  calmsIn: 0.45,
  stretchSeconds: 0.009,
  goo: 0.016,
  dripsFrom: 0.02,
  sprayStretch: 0.12,
  spraySize: 0.6,
} as const;

const f = (value: number): string => value.toFixed(4);

export const POURED_WATER_WGSL = `
const STRIP = ${f(FALLS.stripMetres)};
const GOO = ${f(POURED_WATER.goo)};
const LANE = ${f(FALLS.stripMetres / POURED_WATER.lanes)};

fn ownRoll(own: f32, salt: f32) -> f32 {
  return fract(sin(own * 91.7 + salt * 37.3) * 43758.5453);
}

fn melted(a: f32, b: f32) -> f32 {
  let near = max(GOO - abs(a - b), 0.0) / GOO;
  return min(a, b) - near * near * GOO * 0.25;
}

fn capsuleGap(p: vec2f, top: f32, bottom: f32, wide: f32) -> f32 {
  return length(vec2f(p.x, p.y - clamp(p.y, top, bottom))) - wide;
}

fn dripGap(p: vec2f, lane: f32, own: f32, time: f32) -> f32 {
  let first = ownRoll(own + lane * 0.173, 11.0);
  let second = ownRoll(own + lane * 0.311, 12.0);
  let beats = floor(1.0 + first * ${f(POURED_WATER.mostBeats)});
  let every = ${f(POURED_WATER.slowestDrip)} / beats;
  let seconds = fract(time / every + second) * every;
  let swells = every * ${f(POURED_WATER.swellsFor)};
  let grown = pow(clamp(seconds / swells, 0.0, 1.0), 0.45);
  let radius = mix(${f(POURED_WATER.smallest)}, ${f(POURED_WATER.largest)}, second * second);
  let hung = radius * ${f(POURED_WATER.hangs)};
  let x = p.x - (lane + 0.25 + 0.5 * first) * LANE;
  if (seconds < swells) {
    let sag = hung * grown * grown;
    return melted(capsuleGap(vec2f(x, p.y), 0.0, sag * 0.5, radius * 0.45 * grown), length(vec2f(x, p.y - sag)) - radius * grown);
  }
  let free = seconds - swells;
  let speed = ${f(POURED_WATER.gravity)} * free;
  let fallen = hung + 0.5 * speed * free;
  let rings = ${f(POURED_WATER.wobble)} * sin(free * ${f(POURED_WATER.wobbleHertz * 2 * Math.PI)}) * exp(-free / ${f(POURED_WATER.calmsIn)});
  let shaped = vec2f(x * (1.0 + rings), (p.y - fallen) / (1.0 + rings));
  let drop = capsuleGap(shaped, -speed * ${f(POURED_WATER.stretchSeconds)}, 0.0, radius);
  let left = 1.0 - free / ${f(POURED_WATER.neckSeconds)};
  let bead = length(vec2f(x, p.y)) - radius * 0.4 * max(left, 0.0);
  if (left <= 0.0) {
    return drop;
  }
  return melted(melted(drop, bead), capsuleGap(vec2f(x, p.y), 0.0, fallen, ${f(POURED_WATER.neckWide)} * left));
}

fn secondsFallen(drop: f32) -> f32 {
  return sqrt(2.0 * max(drop, 0.0) / ${f(POURED_WATER.gravity)});
}

fn sheetGap(across: f32, drop: f32, edge: f32, own: f32, amount: f32, time: f32) -> f32 {
  let falls = secondsFallen(drop);
  let left = (time - falls) * ${f(POURED_WATER.sheetPerSecond)};
  let strays = across + ${f(POURED_WATER.strays)} * falls * gradientNoise3(vec3f(left * 0.6, own * 7.0, 0.5), 62u);
  let threads = 0.5 + 0.5 * gradientNoise3(vec3f(strays * ${f(POURED_WATER.threadsPerMetre)}, left * 0.55, own * 9.0), 63u);
  let torn = 0.5 + 0.5 * gradientNoise3(vec3f(strays * 7.0, left * 1.5, own * 5.0), 64u);
  let thins = 1.0 / (1.0 + ${f(POURED_WATER.thinsWithSpeed)} * falls);
  let held = (0.6 * smoothstep(0.05, 0.9, amount) * thins + 0.1 * smoothstep(0.02, 0.3, amount)) * edge;
  let beads = gradientNoise3(vec3f(strays * 9.0, left * ${f(POURED_WATER.beadsPerSecond / POURED_WATER.sheetPerSecond)}, own * 13.0), 66u);
  return (threads * 0.6 + torn * 0.4 + beads * ${f(POURED_WATER.breaksUp)} * falls - held) * ${f(POURED_WATER.sheetSlope)};
}

fn waterGap(across: f32, drop: f32, own: f32, amount: f32, time: f32) -> f32 {
  let edge = 1.0 - pow(abs(across / STRIP * 2.0 - 1.0), 4.0);
  var gap = sheetGap(across, drop, edge, own, amount, time);
  let lane = clamp(floor(across / LANE), 0.0, ${f(POURED_WATER.lanes - 1)});
  if (ownRoll(own + lane * 0.077, 13.0) < 0.25 + amount) {
    gap = melted(gap, dripGap(vec2f(across, drop), lane, own, time));
  }
  return gap;
}

fn pouredColour(paint: vec3f, across: f32, drop: f32, own: f32, amount: f32, time: f32) -> vec3f {
  let gap = waterGap(across, drop, own, amount, time);
  if (gap > 0.0) {
    discard;
    return vec3f(0.0);
  }
  let depth = 1.0 - exp(gap / ${f(POURED_WATER.clearMetres)});
  let rim = 1.0 - smoothstep(0.0, 0.6, depth);
  let left = (time - secondsFallen(drop)) * ${f(POURED_WATER.sheetPerSecond)};
  let glint = smoothstep(0.6, 0.82, 0.5 + 0.5 * gradientNoise3(vec3f(across * 34.0, left * 1.8, own * 3.0), 65u));
  return paint * (${f(POURED_WATER.body)} + 0.22 * depth) + vec3f(0.32 * rim * rim + 0.85 * glint * depth);
}
`;
