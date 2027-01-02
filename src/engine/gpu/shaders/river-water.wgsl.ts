/** @central What all running water of the worlds has in common, under the sky and under the stone: how a sheet folds and tears as it falls, how rapids go white, how the rings of whatever breaks the water lie on it, how the water ends at its bank, how much of the bed a slanting look still finds, how spray that has lost its sheet is a round column that faces whoever looks, and how the water thins out where it runs into another. The files that draw it add only the light of where they are. The edge has a body: the bank holds the water back, so it stands still where it touches the ground and runs free over `holds.metres` of depth; it ends at a line and not in a haze, and darkens the bed as any wet ground is darker, as far as that line (`film`); it climbs the bank by a few centimetres, as water does, and that lip catches the light (`lip`); and what it mirrors there is the dark bank above it and not the sky. The caller brings `noise`, `gradientNoise3`, the falling and running water of the techniques and the rings of the sea. */
import { FALL_BEADS_WGSL } from '../../techniques/index.ts';
import { FALLING } from '../../world/woodland/waterfall.ts';
import { f, vec3 } from './wgsl-values.ts';

export const RIVER_WATER = {
  folds: { steep: 6, most: 1.4, bends: 0.7, lifts: 0.35 },
  hollows: { least: 0.74, from: 0.3, to: 0.62 },
  rapids: { from: 0.95, to: 1.55, lifts: 0.3, comesOver: 0.3 },
  ringsLean: 3.2,
  crests: { foams: 0.5, darkens: 0.9 },
  shoreMetres: 1.3,
  runsOut: [0.1, 0.85],
  tongue: 0.7,
  frays: 0.5,
  leastSeen: 0.012,
  shore: { from: 0.012, frays: 0.07, over: 0.01, fineMetres: 0.22, fine: 0.4, stripEnds: [0.98, 1.14], measuredUntil: [40, 80], laps: { at: 0.05, over: 0.045 } },
  holds: { least: 0.04, metres: 0.22 },
  lip: { metres: 0.03, leans: 0.9, finest: 0.1 },
  underBank: { metres: 0.16, darkest: 0.45 },
  film: { covers: 0.6, darkens: 0.2 },
  softBehind: 0.7,
  slantest: 0.12,
  glassyUntil: 1.6,
} as const;

export interface RiverManners {
  readonly sheet: readonly [number, number, number];
  readonly foam: readonly [number, number, number];
  readonly probe: number;
  readonly melts: number;
}

const W = RIVER_WATER;

export const riverWaterWgsl = ({ sheet, foam, probe, melts }: RiverManners): string => `
${FALL_BEADS_WGSL}
@group(2) @binding(0) var groundDepth: texture_depth_2d;

fn groundBehind(clip: vec4f) -> f32 {
  return clip.z / max(textureLoad(groundDepth, vec2i(clip.xy), 0), 1e-7);
}

fn metresOver(ground: f32, seen: vec3f, up: vec3f) -> f32 {
  return min(abs(dot(seen, up)) * (ground - 1.0), 50.0);
}

fn lostBelow(deep: f32, headOn: f32, over: f32) -> f32 {
  return 1.0 - exp(-deep / (max(headOn, ${f(W.slantest)}) * over));
}

fn asideToEye(aside: vec3f, up: vec3f, toEye: vec3f, share: f32) -> vec3f {
  let square = cross(toEye, up);
  let facing = square / max(length(square), 1e-4) * select(-1.0, 1.0, dot(square, aside) >= 0.0);
  return normalize(mix(aside, facing, share) + aside * 1e-4);
}

fn againstGround(ground: f32, away: f32) -> f32 {
  return smoothstep(0.0, ${f(W.softBehind)}, away * (ground - 1.0));
}

struct FallingSheet { flow: Falling, normal: vec3f, paint: vec3f }

fn fallingSheet(place: f32, half: f32, fallen: f32, speed: f32, layer: f32, metresPerPixel: f32, ahead: vec3f, up: vec3f, aside: vec3f) -> FallingSheet {
  let flow = fallFlow(place, half, fallen, frame.camera.w, layer);
  let bead = fallBeads(place, fallen, frame.camera.w, layer, flow.body, metresPerPixel);
  let ridge = fallFlow(place + ${f(probe)}, half, fallen, frame.camera.w, layer).body - flow.body;
  let drops = sqrt(${f(2 * FALLING.gravity)} * fallen);
  let runs = max(speed - drops, 0.5);
  let normal = normalize(ahead * drops + up * (runs + ${f(W.folds.lifts)} * drops) + drops * aside * (place / half * ${f(W.folds.bends)} - clamp(ridge * ${f(W.folds.steep)}, ${f(-W.folds.most)}, ${f(W.folds.most)}) - bead.leans));
  let paint = mix(${vec3([...sheet])}, ${vec3([...foam])}, flow.white) * mix(${f(W.hollows.least)}, 1.0, smoothstep(${f(W.hollows.from)}, ${f(W.hollows.to)}, flow.body)) * bead.whitens;
  return FallingSheet(flow, normal, paint);
}

struct Drift { place: vec2f, white: f32 }

fn driftOf(place: vec2f, water: vec4f, layer: f32) -> Drift {
  if (layer < -0.5) {
    return Drift(vec2f(water.y, place.y), 0.0);
  }
  return Drift(place, water.y);
}

fn frothLit(froth: Froth, aside: vec3f, ahead: vec3f, up: vec3f, sun: vec3f) -> f32 {
  let domed = normalize(up - aside * froth.slope.x - ahead * froth.slope.y);
  return froth.tone * clamp(1.0 + 0.6 * (dot(domed, sun) - dot(up, sun)), 0.5, 1.5);
}

fn rapidFoam(white: f32, froth: f32) -> f32 {
  return smoothstep(${f(W.rapids.from)} - white, ${f(W.rapids.to)} - white, froth + ${f(W.rapids.lifts)}) * smoothstep(0.0, ${f(W.rapids.comesOver)}, white);
}

fn frothOn(froth: f32, crest: f32) -> f32 {
  return froth + ${f(W.crests.foams)} * clamp(crest, -0.5, 0.5);
}

fn troughShade(crest: f32) -> f32 {
  return 1.0 + ${f(W.crests.darkens)} * clamp(crest, -0.6, 0.0);
}

fn rippledBy(up: vec3f, rings: vec3f, aside: vec3f, ahead: vec3f, slope: vec2f) -> vec3f {
  return normalize(up - rings * ${f(W.ringsLean)} - (aside * slope.x + ahead * slope.y));
}

fn shoreWanders(at: vec3f) -> f32 {
  return gradientNoise3(at / ${f(W.shoreMetres)}, 597u);
}

struct WaterEdge { covers: f32, laps: f32, lip: f32, mirrors: f32 }

fn heldByBank(speed: f32, metres: f32) -> f32 {
  let free = 1.0 - exp(-metres / ${f(W.holds.metres)});
  return speed * mix(${f(W.holds.least)}, 1.0, free);
}

fn filmDarkens(hides: f32) -> f32 {
  return mix(${f(W.film.darkens)}, 1.0, hides);
}

fn lippedBy(normal: vec3f, toBank: vec3f, lip: f32) -> vec3f {
  return normalize(normal - toBank * ${f(W.lip.leans)} * lip);
}

fn coversBed(hides: f32) -> f32 {
  return mix(${f(W.film.covers)}, 1.0, hides);
}

fn shoreOf(at: vec3f, metres: f32, toBank: f32, half: f32, away: f32, metresPerPixel: f32, seconds: f32) -> WaterEdge {
  let relief = clamp(0.5 + shoreWanders(at) + ${f(W.shore.fine)} * gradientNoise3(at / ${f(W.shore.fineMetres)}, 598u), 0.0, 1.0);
  let breathes = 0.6 + 0.4 * sin(seconds * 0.8 + 6.0 * shoreWanders(at * 0.4));
  let starts = ${f(W.shore.from)} + ${f(W.shore.frays)} * relief * breathes;
  let measured = smoothstep(starts, starts + ${f(W.shore.over)}, metres) * (1.0 - smoothstep(${W.shore.stripEnds.map(f).join(', ')}, 1.0 - toBank / half + 0.16 * relief));
  let lapping = 1.0 - smoothstep(0.0, ${f(W.shore.laps.over)}, abs(metres - starts - ${f(W.shore.laps.at)}));
  let afar = smoothstep(${W.shore.measuredUntil.map(f).join(', ')}, away);
  let lip = exp(-max(metres - starts, 0.0) / ${f(W.lip.metres)}) * (1.0 - smoothstep(0.0, ${f(W.lip.finest)}, metresPerPixel));
  let mirrors = mix(${f(W.underBank.darkest)}, 1.0, smoothstep(0.0, ${f(W.underBank.metres)}, metres - starts));
  return WaterEdge(mix(measured, smoothstep(${f(-melts)}, ${f(melts)}, toBank + ${f(melts)} * shoreWanders(at)), afar), lapping * smoothstep(0.35, 0.75, relief) * (1.0 - afar), lip * (1.0 - afar), mix(mirrors, 1.0, afar));
}

fn glassyAt(fallen: f32, white: f32) -> f32 {
  return (1.0 - smoothstep(0.0, ${f(W.glassyUntil)}, fallen)) * (1.0 - white * smoothstep(0.0, ${f(W.glassyUntil)}, fallen));
}

fn isBarelyThere(covers: f32) -> bool {
  return covers < ${f(W.leastSeen)};
}

fn staysUntil(leaves: f32, across: f32, froth: f32) -> f32 {
  return 1.0 - smoothstep(${W.runsOut.map(f).join(', ')}, leaves * (1.0 + ${f(W.tongue)} * across * across) + ${f(W.frays)} * (froth - 0.5));
}

fn lakeAlight(at: vec3f, up: vec3f, view: vec3f, rings: RippleWave, laps: f32, metres: f32, speed: f32, metresPerPixel: f32) -> vec3f {
  if (!isSparkling()) {
    return vec3f(0.0);
  }
  return seaSparkle(at, up, view, stirredInLake(stirredByRings(rings.crest, rings.foam), laps, metres, speed), metresPerPixel, frame.camera.w);
}
`;
