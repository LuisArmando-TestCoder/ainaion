/** @central The coat of a giant: how thick the down on its hide stands. It covers nearly all of the body and only changes in length, softly, so no patch is left bald but the beak, which is horn and grows out of a bare skin, the cere, and the eyes, which must see. The down thins out over the cere along a frayed line (`frays`), never a cut. `soiledAt` is how much of the ground clings to a spot: most at the feet, some round the beak, higher up in wet land and more on the old (`GIANT_SOIL`). `eyeBallMet` is where a look meets the ball of an eye, sunk into the head, so no mesh has to hold one. One formula over the body at rest is read by the picture, which grows the down there, and by climbing, where thick down is easier to hold than thin. Climbing reads it as `giantHoldAt`, before the beak and the eyes are stripped, so dressing the head never makes it harder to climb. `GIANT_BEAK` is where the horn begins and how it lies: a line from the brow to the hook. Places are in giant heights. */
import { smoothstep } from '../math/smoothstep.ts';
import { cross, dot, length, normalize, sub, type Vec3 } from '../math/vec3.ts';
import { f, vec3 } from '../math/wgsl-values.ts';
import { gradientNoise3 } from './noise.ts';

export const GIANT_COAT = { patches: [27, 17, 27], thickens: [-0.6, -0.1], shortest: 0.3, seed: 177 } as const;
export const GIANT_BEAK = { brow: [0.312, 0.706, 0.08], hook: [0.43, 0.706, 0.109], begins: [0.074, 0.094], onAtSides: 0.22, onAtChin: 0.45, girth: 0.0145, frays: { often: [150, 150, 45], by: 0.016, seed: 181 }, wears: [0.096, 0.122] } as const;
export const GIANT_CERE = { begins: [0.062, 0.08], nostrils: [[0.01, 0.0147, 0.0878], [-0.0067, 0.015, 0.0893]], opens: [0.0004, 0.0023], longer: 2.9 } as const;
export const GIANT_SOIL = { feet: [0.03, 0.3], chin: 0.35, often: [34, 21, 34], uneven: 0.9, seed: 183, damp: 0.6, rises: 0.16, aged: 0.5, worn: 0.35 } as const;
export const GIANT_EYES = { at: [[0.3565, 0.7215, 0.1135], [0.3725, 0.721, 0.0805]], open: [0.0045, 0.012], wide: 0.0062, sunk: 0.75, within: 2.2 } as const;

const { patches: PATCHES, thickens: THICKENS, seed: SEED } = GIANT_COAT;
const AHEAD = normalize(sub(GIANT_BEAK.hook, GIANT_BEAK.brow));
const ASIDE = normalize(cross(AHEAD, [0, 1, 0]));
const OVER = cross(ASIDE, AHEAD);

const inBeak = (place: Vec3): Vec3 => {
  const off = sub(place, GIANT_BEAK.brow);
  return [dot(off, ASIDE), dot(off, OVER), dot(off, AHEAD)];
};

const { often: FRAYS, by: FRAYED, seed: FRAY_SEED } = GIANT_BEAK.frays;
const BEHIND = GIANT_CERE.begins[0] - FRAYED;

const towardHook = (place: Vec3): number => {
  const [aside, over, ahead] = inBeak(place);
  const smooth = ahead - GIANT_BEAK.onAtSides * Math.abs(aside) + GIANT_BEAK.onAtChin * Math.min(over, 0);
  return smooth < BEHIND ? smooth : smooth + FRAYED * gradientNoise3(aside * FRAYS[0], over * FRAYS[1], ahead * FRAYS[2], FRAY_SEED);
};

export const giantBeakAt = (place: Vec3): number => smoothstep(GIANT_BEAK.begins[0], GIANT_BEAK.begins[1], towardHook(place));
export const giantCereAt = (place: Vec3): number => smoothstep(GIANT_CERE.begins[0], GIANT_CERE.begins[1], towardHook(place));

const sideOf = (eye: 0 | 1): string => f(Math.sign(inBeak(GIANT_EYES.at[eye])[0]));

const giantLidsAt = (place: Vec3): number => Math.min(...GIANT_EYES.at.map((eye) => smoothstep(GIANT_EYES.open[0], GIANT_EYES.open[1], length(sub(place, eye)))));

const longerBy = (share: number): number => GIANT_COAT.shortest + (1 - GIANT_COAT.shortest) * share;

export const giantHoldAt = ([x, y, z]: Vec3): number => longerBy(smoothstep(THICKENS[0], THICKENS[1], gradientNoise3(x * PATCHES[0], y * PATCHES[1], z * PATCHES[2], SEED)));

export const giantCoatAt = (place: Vec3): number => giantHoldAt(place) * (1 - giantCereAt(place)) * giantLidsAt(place);

export const GIANT_COAT_WGSL = `
fn inBeak(place: vec3f) -> vec3f {
  let off = place - ${vec3(GIANT_BEAK.brow)};
  return vec3f(dot(off, ${vec3(ASIDE)}), dot(off, ${vec3(OVER)}), dot(off, ${vec3(AHEAD)}));
}

fn towardHook(place: vec3f) -> f32 {
  let found = inBeak(place);
  let smoothly = found.z - ${f(GIANT_BEAK.onAtSides)} * abs(found.x) + ${f(GIANT_BEAK.onAtChin)} * min(found.y, 0.0);
  if (smoothly < ${f(BEHIND)}) {
    return smoothly;
  }
  return smoothly + ${f(FRAYED)} * gradientNoise3(found * vec3f(${FRAYS.map(f).join(', ')}), ${FRAY_SEED}u);
}

fn beakFrom(toward: f32) -> f32 {
  return smoothstep(${f(GIANT_BEAK.begins[0])}, ${f(GIANT_BEAK.begins[1])}, toward);
}

fn cereFrom(toward: f32) -> f32 {
  return smoothstep(${f(GIANT_CERE.begins[0])}, ${f(GIANT_CERE.begins[1])}, toward);
}

fn nostrilAt(place: vec3f) -> f32 {
  let found = inBeak(place);
  let nearest = min(${GIANT_CERE.nostrils.map((at) => `length((found - ${vec3(at)}) * vec3f(1.0, 1.0, ${f(1 / GIANT_CERE.longer)}))`).join(', ')});
  return 1.0 - smoothstep(${f(GIANT_CERE.opens[0])}, ${f(GIANT_CERE.opens[1])}, nearest);
}

fn soiledAt(place: vec3f, toward: f32, damp: f32, aged: f32) -> f32 {
  let low = max(1.0 - smoothstep(${f(GIANT_SOIL.feet[0])}, ${f(GIANT_SOIL.feet[1])} + ${f(GIANT_SOIL.rises)} * max(damp, 0.0), place.y), ${f(GIANT_SOIL.chin)} * cereFrom(toward));
  return clamp(low * max(1.0 + ${f(GIANT_SOIL.damp)} * damp + ${f(GIANT_SOIL.aged)} * aged, 0.0) * (1.0 + ${f(GIANT_SOIL.uneven)} * 2.0 * gradientNoise3(place * vec3f(${GIANT_SOIL.often.map(f).join(', ')}), ${GIANT_SOIL.seed}u)), 0.0, 1.0);
}

struct EyeBall {
  isMet: bool,
  at: vec3f,
  faces: vec3f,
}

fn eyeBallMet(place: vec3f, toLens: vec3f) -> EyeBall {
  let found = inBeak(place);
  let offs = array(${GIANT_EYES.at.map((eye) => `found - ${vec3(inBeak(eye))}`).join(', ')});
  let isOther = dot(offs[1], offs[1]) < dot(offs[0], offs[0]);
  let side = select(${sideOf(0)}, ${sideOf(1)}, isOther);
  let off = offs[select(0, 1, isOther)] / ${f(GIANT_EYES.wide)} + vec3f(side * ${f(GIANT_EYES.sunk)}, 0.0, 0.0);
  let sight = vec3f(dot(toLens, ${vec3(ASIDE)}), dot(toLens, ${vec3(OVER)}), dot(toLens, ${vec3(AHEAD)}));
  let along = dot(off, sight);
  let under = along * along - dot(off, off) + 1.0;
  let hit = off + sight * (sqrt(max(under, 0.0)) - along);
  let isNear = dot(off, off) < ${f(GIANT_EYES.within ** 2)};
  return EyeBall(isNear && under > 0.0 && hit.x * side > 0.0, hit.zyx, ${vec3(ASIDE)} * hit.x + ${vec3(OVER)} * hit.y + ${vec3(AHEAD)} * hit.z);
}

fn lidsAt(place: vec3f) -> f32 {
  let nearest = min(${GIANT_EYES.at.map((eye) => `distance(place, ${vec3(eye)})`).join(', ')});
  return smoothstep(${f(GIANT_EYES.open[0])}, ${f(GIANT_EYES.open[1])}, nearest);
}

fn wornFrom(toward: f32, aged: f32) -> f32 {
  return clamp(smoothstep(${f(GIANT_BEAK.wears[0])}, ${f(GIANT_BEAK.wears[1])}, toward) * (1.0 + 0.5 * aged) + ${f(GIANT_SOIL.worn)} * aged, 0.0, 1.0);
}

fn coatFrom(place: vec3f, toward: f32) -> f32 {
  return mix(${f(GIANT_COAT.shortest)}, 1.0, smoothstep(${f(THICKENS[0])}, ${f(THICKENS[1])}, gradientNoise3(place * vec3f(${PATCHES.map(f).join(', ')}), ${SEED}u))) * (1.0 - cereFrom(toward)) * lidsAt(place);
}

fn coatAt(place: vec3f) -> f32 {
  return coatFrom(place, towardHook(place));
}
`;
