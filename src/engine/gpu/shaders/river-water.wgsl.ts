/** @central What all running water of the worlds has in common, under the sky and under the stone: how a sheet folds and tears as it falls, how rapids go white, how the rings of whatever breaks the water lie on it, how the shore melts into the bank without a hard line, and how the water thins out where it runs into another. The files that draw it add only the light of where they are. The caller brings `noise`, `gradientNoise3`, the falling and running water of the techniques and the rings of the sea. */
import { f, vec3 } from './wgsl-values.ts';

export const RIVER_WATER = {
  folds: { steep: 6, most: 1.4, bends: 0.7, lifts: 0.35 },
  hollows: { least: 0.74, from: 0.3, to: 0.62 },
  rapids: { from: 1.02, to: 1.3, lifts: 0.25 },
  ringsLean: 3.2,
  shoreMetres: 1.3,
  runsOut: [0.1, 0.85],
  tongue: 0.7,
  frays: 0.5,
} as const;

export interface RiverManners {
  readonly sheet: readonly [number, number, number];
  readonly foam: readonly [number, number, number];
  readonly probe: number;
  readonly melts: number;
}

const W = RIVER_WATER;

export const riverWaterWgsl = ({ sheet, foam, probe, melts }: RiverManners): string => `
struct FallingSheet { flow: Falling, normal: vec3f, paint: vec3f }

fn fallingSheet(place: f32, half: f32, fallen: f32, layer: f32, ahead: vec3f, up: vec3f, aside: vec3f) -> FallingSheet {
  let flow = fallFlow(place, half, fallen, frame.camera.w, layer);
  let ridge = fallFlow(place + ${f(probe)}, half, fallen, frame.camera.w, layer).body - flow.body;
  let normal = normalize(ahead + up * ${f(W.folds.lifts)} + aside * (place / half * ${f(W.folds.bends)} - clamp(ridge * ${f(W.folds.steep)}, ${f(-W.folds.most)}, ${f(W.folds.most)})));
  let paint = mix(${vec3([...sheet])}, ${vec3([...foam])}, flow.white) * mix(${f(W.hollows.least)}, 1.0, smoothstep(${f(W.hollows.from)}, ${f(W.hollows.to)}, flow.body));
  return FallingSheet(flow, normal, paint);
}

struct Drift { place: vec2f, white: f32 }

fn driftOf(place: vec2f, water: vec4f, layer: f32) -> Drift {
  if (layer < -0.5) {
    return Drift(vec2f(water.y, place.y), 0.0);
  }
  return Drift(place, water.y);
}

fn rapidFoam(white: f32, froth: f32) -> f32 {
  return smoothstep(${f(W.rapids.from)} - white, ${f(W.rapids.to)} - white, froth + ${f(W.rapids.lifts)}) * step(0.02, white);
}

fn rippledBy(up: vec3f, rings: vec3f, aside: vec3f, ahead: vec3f, slope: vec2f) -> vec3f {
  return normalize(up - rings * ${f(W.ringsLean)} - (aside * slope.x + ahead * slope.y));
}

fn shoreWanders(at: vec3f) -> f32 {
  return gradientNoise3(at / ${f(W.shoreMetres)}, 597u);
}

fn meltsAtShore(toBank: f32) -> f32 {
  return smoothstep(${f(-melts)}, ${f(melts)}, toBank);
}

fn staysUntil(leaves: f32, across: f32, froth: f32) -> f32 {
  return 1.0 - smoothstep(${W.runsOut.map(f).join(', ')}, leaves * (1.0 + ${f(W.tongue)} * across * across) + ${f(W.frays)} * (froth - 0.5));
}
`;
