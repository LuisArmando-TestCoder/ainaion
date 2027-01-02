/** @central How the straight tunnel through the planetoid looks. Its wall is made in the vertex program, ring by ring, so five kilometres of it cost no more than what the eye can tell apart. The stone is the limestone of every cave (LIMESTONE_GRAMMAR), and its beds stand out of the wall as ledges; its light changes with the way: green and teal by the hall, blue and violet farther in, the gold of the warm heart at the deepest spot, and back again to the moss and the day of the wood. Hoops of crystal veins glow at even steps, so whoever slides sees how fast it goes, and the slick floor mirrors them, reckoned on the wall itself since the tunnel is straight. */
import type { Frame } from '../../world/planet-sky.ts';
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { CHORD, chordIn } from '../../world/roots/chord.ts';
import { PLATEAU_BALL } from '../../world/roots/salar.ts';
import { GROWN_WGSL, heapedKitWgsl, layeredWgsl, LIMESTONE_GRAMMAR, THRIFT_WGSL } from '../../mappings/textures/index.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const CHORD_LOOK = {
  sides: 56,
  uneven: { broad: [5.2, 1.5], fine: [1.7, 0.42], seed: 971, calmBy: [70, 24], byHall: { share: 0.3, until: [84, 130] }, flares: [1.6, 16, 26] },
  stone: [0.05, 0.055, 0.062],
  strata: { metres: 3.1, bends: 9, stands: 0.34, crisp: 0.35, wet: 0.35, deepens: 1.6, thriftiest: 2.5 },
  hues: [
    { at: 0, colour: [0.06, 0.62, 0.5] },
    { at: 0.18, colour: [0.06, 0.4, 1] },
    { at: 0.36, colour: [0.42, 0.2, 1] },
    { at: 0.5, colour: [1, 0.5, 0.12] },
    { at: 0.64, colour: [0.42, 0.2, 1] },
    { at: 0.82, colour: [0.06, 0.4, 1] },
    { at: 1, colour: [0.2, 0.75, 0.3] },
  ],
  hoops: { every: 48, wide: 0.55, gain: 5, spreads: 7, lights: 1.1 },
  veins: { metres: 7, winds: 0.9, thin: 0.014, gain: 1.6, seed: 977 },
  dots: { cell: 1.15, share: 0.4, wide: 0.075, gain: 3.2, until: 130 },
  faint: 0.12,
  floor: { mirrors: 0.75, ripples: 0.03, tint: [0.5, 0.75, 0.85] },
  haze: { metres: 520, gain: 0.16 },
  day: { wood: 26, hall: 14, gain: 1.1, moss: [0.03, 0.042, 0.012], leaves: [0.085, 0.05, 0.008], leavesWithin: 7 },
} as const;

const L = CHORD_LOOK;
export const CHORD_CORNERS = L.sides * 6;
const TROUGH = CHORD.trough;

const between = (value: (hue: (typeof L.hues)[number]) => string): string =>
  L.hues.slice(1).reduce((sum, hue, index) => `mix(${sum}, ${value(hue)}, smoothstep(${f(L.hues[index]!.at)}, ${f(hue.at)}, share))`, value(L.hues[0]!));

export const chordWgsl = (frame: Frame): string => {
  const { start, way, side, over, metres } = chordIn(frame);
  return `
${ROOTS_COMMON_WGSL}
${GRADIENT_NOISE_WGSL}
${heapedKitWgsl({ grit: 'grit', sampler: 'grainSampler' })}${GROWN_WGSL}${THRIFT_WGSL}${layeredWgsl('limestoneGrown', LIMESTONE_GRAMMAR)}
const START = ${vec3([...start])};
const WAY = ${vec3([...way])};
const SIDE = ${vec3([...side])};
const OVER = ${vec3([...over])};
const METRES = ${f(metres)};
const RADIUS = ${f(CHORD.radius)};

struct WallOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) spot: vec3f,
  @location(2) normal: vec3f,
}

fn troughAt(aside: f32) -> f32 {
  return max(${f(-TROUGH.under)} + ${f(TROUGH.curls)} * aside * aside, -sqrt(max(RADIUS * RADIUS - aside * aside, 0.0)));
}

fn unevenAt(round: vec2f, along: f32) -> f32 {
  let p = vec3f(round * RADIUS, along);
  let broad = gradientNoise3(p / ${f(L.uneven.broad[0])}, ${L.uneven.seed}u) * ${f(L.uneven.broad[1])};
  let fine = gradientNoise3(p / ${f(L.uneven.fine[0])}, ${L.uneven.seed + 1}u) * ${f(L.uneven.fine[1])};
  let calm = smoothstep(${f(L.uneven.calmBy[1])}, ${f(L.uneven.calmBy[0])}, METRES - along);
  let bed = sin((p.y + broad) * ${f((2 * Math.PI) / L.strata.metres)});
  let ledge = ${f(L.strata.stands)} * bed / sqrt(bed * bed + ${f(L.strata.crisp ** 2)});
  return (broad + fine + ledge) * calm * mix(${f(L.uneven.byHall.share)}, 1.0, smoothstep(${L.uneven.byHall.until.map(f).join(', ')}, along)) + ${f(L.uneven.flares[0])} * (1.0 - smoothstep(${f(L.uneven.flares[1])}, ${f(L.uneven.flares[2])}, along));
}

fn wallAt(turn: f32, along: f32) -> vec3f {
  let round = vec2f(cos(turn), sin(turn));
  let flat = round * (RADIUS + unevenAt(round, along));
  let floor = troughAt(clamp(flat.x, -RADIUS, RADIUS)) - ${f(L.uneven.flares[0])} * (1.0 - smoothstep(${f(L.uneven.flares[1])}, ${f(L.uneven.flares[2])}, along));
  return vec3f(flat.x, max(flat.y, select(floor, flat.y, abs(flat.x) >= RADIUS || round.y > 0.0)), along);
}

fn fromChord(spot: vec3f) -> vec3f {
  return SIDE * spot.x + OVER * spot.y + WAY * spot.z;
}

const CORNERS = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, 1.0), vec2f(0.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0));

@vertex
fn wallVertex(@builtin(vertex_index) vertex: u32, @location(0) ring: vec2f) -> WallOut {
  let corner = CORNERS[vertex % 6u];
  let turn = (f32(vertex / 6u) + corner.x) * ${f((2 * Math.PI) / L.sides)};
  let shuts = ring.y < ring.x;
  let along = select(mix(ring.x, ring.y, corner.y), ring.x, shuts);
  let reach = select(1.0, corner.y, shuts);
  let spot = wallAt(turn, along) * vec3f(reach, reach, 1.0);
  let step = 0.35;
  let normal = cross(wallAt(turn + step / RADIUS, along) - spot, wallAt(turn, along + step) - spot);
  let facing = normalize(normal) * select(-1.0, 1.0, dot(normal.xy, spot.xy) < 0.0);
  let world = START + fromChord(spot);
  return WallOut(frame.viewProjection * vec4f(world, 1.0), world, spot, facing);
}

fn hueAt(along: f32) -> vec3f {
  let share = clamp(along / METRES, 0.0, 1.0);
  return ${between(({ colour }) => vec3([...colour]))};
}

fn hoopAt(along: f32) -> f32 {
  return (fract(along / ${f(L.hoops.every)}) - 0.5) * ${f(L.hoops.every)};
}

fn glowAt(spot: vec3f, away: f32) -> vec3f {
  let round = normalize(spot.xy);
  let p = vec3f(round * RADIUS, spot.z);
  let winding = vec3f(grainAt(p / 3.1), grainAt(p / 3.1 + 0.37), grainAt(p / 3.1 + 0.71)) - 0.5;
  let q = p * vec3f(1.0, 1.0, 0.55) / ${f(L.veins.metres)} + winding * ${f(L.veins.winds)};
  let vein = abs(gradientNoise3(q, ${L.veins.seed}u));
  let runs = smoothstep(0.02, 0.4, gradientNoise3(q * 0.61 + 7.3, ${L.veins.seed + 1}u));
  let thin = ${f(L.veins.thin)} * (0.4 + 1.6 * runs);
  let spread = thin + away * 0.0007;
  let thread = (smoothstep(spread, 0.0, vein) + 0.12 * smoothstep(spread * 9.0, 0.0, vein)) * thin / spread * runs;
  let toHoop = hoopAt(spot.z) + 1.6 * (grainAt(p / 9.0 + 0.7) - 0.5);
  let wide = ${f(L.hoops.wide)} + away * 0.004;
  let hoop = exp(-toHoop * toHoop / (wide * wide)) * ${f(L.hoops.wide)} / wide * (0.1 + 2.4 * smoothstep(0.38, 0.7, 0.45 * grainAt(p / 2.3) + 0.55 * grainAt(p / 0.6)));
  let cell = vec2f(atan2(round.y, round.x) * RADIUS, spot.z) / ${f(L.dots.cell)};
  let own = fract(sin(vec3f(dot(floor(cell), vec2f(127.1, 311.7)), dot(floor(cell), vec2f(269.5, 183.3)), dot(floor(cell), vec2f(419.2, 371.9)))) * 43758.5453);
  let size = max(${f(L.dots.wide)}, away * 0.0011);
  let toDot = length((fract(cell) - 0.2 - 0.6 * own.xy) * ${f(L.dots.cell)}) / size;
  let dot = exp(-toDot * toDot) * step(own.z, ${f(L.dots.share)}) * step(0.0, spot.y) * ${f(L.dots.wide)} / size * (1.0 - smoothstep(${f(L.dots.until * 0.4)}, ${f(L.dots.until)}, away));
  return hueAt(spot.z) * (hoop * ${f(L.hoops.gain)} + thread * ${f(L.veins.gain)} * (0.65 + 0.35 * sin(spot.z * 0.13 - frame.camera.w * 1.4)) + dot * ${f(L.dots.gain)});
}

fn dayAt(along: f32) -> vec3f {
  let byWood = exp(-max(METRES - along, 0.0) / ${f(L.day.wood)});
  let sky = roots.skyFill.rgb * 0.8 + roots.sunlight.rgb * 0.12;
  return sky * byWood * ${f(L.day.gain)};
}

fn litAt(spot: vec3f, normal: vec3f) -> vec3f {
  let toHoop = hoopAt(spot.z);
  let near = ${f(L.hoops.spreads * L.hoops.spreads)} / (toHoop * toHoop + ${f(L.hoops.spreads * L.hoops.spreads)});
  let facing = max(-normal.z * sign(toHoop) * 0.7 + 0.45, 0.0);
  return hueAt(spot.z) * (near * near * facing * ${f(L.hoops.lights)} + ${f(L.faint)});
}

struct TunnelStone {
  paint: vec3f,
  n: vec3f,
}

fn stoneAt(lying: Spot, normal: vec3f) -> TunnelStone {
  let spot = lying.at;
  let p = vec3f(normalize(spot.xy) * RADIUS, spot.z);
  let bend = grainAt(p / ${f(L.strata.bends * 3)}) - 0.5;
  let thrift = min(thriftOf(pixelOf(lying.across, lying.down)), ${f(L.strata.thriftiest)});
  let grown = limestoneGrown(thriftily(lying, thrift), Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), ${f(L.strata.wet)}, 0.0, 0.5 + bend);
  let tone = pow(grown.tone, vec3f(${f(L.strata.deepens)}));
  let bed = 0.5 + 0.5 * sin((spot.y + bend * ${f(L.strata.bends)}) * ${f((2 * Math.PI) / L.strata.metres)});
  var paint = ${vec3([...L.stone])} * tone * (0.8 + 0.4 * bed);
  let byWood = exp(-max(METRES - spot.z, 0.0) / ${f(L.day.wood * 1.5)});
  if (byWood > 0.01) {
    let mossy = byWood * smoothstep(0.35, 0.6, 0.5 * grainAt(p / 5.0) + 0.5 * grainAt(p / 1.1) + 0.3 * normal.y);
    let fallen = mix(${vec3([...L.day.moss])}, ${vec3([...L.day.leaves])}, clamp(exp(-max(METRES - spot.z, 0.0) / ${f(L.day.leavesWithin)}) + 0.8 * (grainAt(p / 2.2) - 0.5), 0.0, 1.0)) * tone;
    paint = mix(paint, fallen, mossy);
  }
  return TunnelStone(paint, tippedBy(grown.climbs / thrift, normal, lying.across, lying.down));
}

fn stoneLit(lying: Spot, normal: vec3f, onFloor: f32, away: f32) -> vec3f {
  let stone = stoneAt(lying, normal);
  let along = lying.at.z;
  let byWood = exp(-max(METRES - along, 0.0) / ${f(L.day.wood * 1.5)});
  return stone.paint * (litAt(lying.at, normalize(mix(stone.n, normal, onFloor))) * 6.0 + dayAt(along) * 6.0) + glowAt(lying.at, away) * (1.0 - 0.8 * byWood);
}

fn mirroredIn(spot: vec3f, way: vec3f) -> vec3f {
  let a = dot(way.xy, way.xy);
  let b = dot(spot.xy, way.xy);
  let c = dot(spot.xy, spot.xy) - RADIUS * RADIUS;
  let far = min((-b + sqrt(max(b * b - a * c, 0.0))) / max(a, 1e-5), 900.0);
  let there = spot + way * far;
  let haze = exp(-far / ${f(L.haze.metres)});
  return (glowAt(there, far + 30.0) + ${vec3([...L.stone])} * litAt(there, vec3f(-normalize(there.xy), 0.0)) * 5.0 + dayAt(there.z) * 0.5) * haze;
}

@fragment
fn wallFragment(in: WallOut) -> @location(0) vec4f {
  let lying = Spot(in.spot, dpdx(in.spot), dpdy(in.spot));
  if (cutAway(in.world) || (in.spot.z > METRES * 0.5 && length(in.world) > ${f(PLATEAU_BALL + CHORD.exit.level)})) {
    discard;
    return vec4f(0.0);
  }
  let toEye = frame.camera.xyz - in.world;
  let away = length(toEye);
  let normal = normalize(in.normal);
  let onFloor = smoothstep(0.35, 0.05, in.spot.y - troughAt(clamp(in.spot.x, -RADIUS, RADIUS))) * smoothstep(${f(L.uneven.flares[1])}, 60.0, in.spot.z) * smoothstep(0.0, 40.0, METRES - in.spot.z);
  var color = stoneLit(lying, normal, onFloor, away);
  if (onFloor > 0.0) {
    let way = -toEye / away;
    let ripple = vec3f(grainAt(in.spot * vec3f(0.4, 1.0, 0.05)) - 0.5, 0.0, 0.0) * ${f(L.floor.ripples)};
    let n = normalize(normal + ripple);
    let local = vec3f(dot(way, SIDE), dot(way, OVER), dot(way, WAY));
    let grazing = 1.0 - max(-dot(local, n), 0.0);
    let share = onFloor * mix(0.12, ${f(L.floor.mirrors)}, grazing * grazing * grazing);
    color = mix(color, mirroredIn(in.spot, reflect(local, n)) * ${vec3([...L.floor.tint])}, share);
  }
  let hazed = 1.0 - exp(-away / ${f(L.haze.metres)});
  return vec4f(mix(color, hueAt(in.spot.z) * ${f(L.haze.gain)}, hazed), 1.0);
}
`;
};
