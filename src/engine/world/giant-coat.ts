/** @central The coat of a giant: how thick the down on its hide stands. It covers nearly all of the body and only changes in length, softly, so no patch is left bald but the beak, which is horn, and the eyes, which must see. One formula over the body at rest is read by the picture, which grows the down there, and by climbing, where thick down is easier to hold than thin. Climbing reads it as `giantHoldAt`, before the beak and the eyes are stripped, so dressing the head never makes it harder to climb. `GIANT_BEAK` is where the horn begins and how it lies: a line from the brow to the hook. Places are in giant heights. */
import { smoothstep } from '../math/smoothstep.ts';
import { cross, dot, length, normalize, sub, type Vec3 } from '../math/vec3.ts';
import { f, vec3 } from '../math/wgsl-values.ts';
import { gradientNoise3 } from './noise.ts';

export const GIANT_COAT = { patches: [27, 17, 27], thickens: [-0.6, -0.1], shortest: 0.3, seed: 177 } as const;
export const GIANT_BEAK = { brow: [0.312, 0.706, 0.08], hook: [0.43, 0.706, 0.109], begins: [0.07, 0.079], onAtSides: 0.22, onAtChin: 0.45, girth: 0.0145 } as const;
export const GIANT_EYES = { at: [[0.3565, 0.7215, 0.1135], [0.3725, 0.721, 0.0805]], open: [0.004, 0.012] } as const;

const { patches: PATCHES, thickens: THICKENS, seed: SEED } = GIANT_COAT;
const AHEAD = normalize(sub(GIANT_BEAK.hook, GIANT_BEAK.brow));
const ASIDE = normalize(cross(AHEAD, [0, 1, 0]));
const OVER = cross(ASIDE, AHEAD);

const inBeak = (place: Vec3): Vec3 => {
  const off = sub(place, GIANT_BEAK.brow);
  return [dot(off, ASIDE), dot(off, OVER), dot(off, AHEAD)];
};

export const giantBeakAt = (place: Vec3): number => {
  const [aside, over, ahead] = inBeak(place);
  return smoothstep(GIANT_BEAK.begins[0], GIANT_BEAK.begins[1], ahead - GIANT_BEAK.onAtSides * Math.abs(aside) + GIANT_BEAK.onAtChin * Math.min(over, 0));
};

const giantLidsAt = (place: Vec3): number => Math.min(...GIANT_EYES.at.map((eye) => smoothstep(GIANT_EYES.open[0], GIANT_EYES.open[1], length(sub(place, eye)))));

const longerBy = (share: number): number => GIANT_COAT.shortest + (1 - GIANT_COAT.shortest) * share;

export const giantHoldAt = ([x, y, z]: Vec3): number => longerBy(smoothstep(THICKENS[0], THICKENS[1], gradientNoise3(x * PATCHES[0], y * PATCHES[1], z * PATCHES[2], SEED)));

export const giantCoatAt = (place: Vec3): number => giantHoldAt(place) * (1 - giantBeakAt(place)) * giantLidsAt(place);

export const GIANT_COAT_WGSL = `
fn inBeak(place: vec3f) -> vec3f {
  let off = place - ${vec3(GIANT_BEAK.brow)};
  return vec3f(dot(off, ${vec3(ASIDE)}), dot(off, ${vec3(OVER)}), dot(off, ${vec3(AHEAD)}));
}

fn beakAt(place: vec3f) -> f32 {
  let found = inBeak(place);
  return smoothstep(${f(GIANT_BEAK.begins[0])}, ${f(GIANT_BEAK.begins[1])}, found.z - ${f(GIANT_BEAK.onAtSides)} * abs(found.x) + ${f(GIANT_BEAK.onAtChin)} * min(found.y, 0.0));
}

fn lidsAt(place: vec3f) -> f32 {
  let nearest = min(${GIANT_EYES.at.map((eye) => `distance(place, ${vec3(eye)})`).join(', ')});
  return smoothstep(${f(GIANT_EYES.open[0])}, ${f(GIANT_EYES.open[1])}, nearest);
}

fn coatAt(place: vec3f) -> f32 {
  return mix(${f(GIANT_COAT.shortest)}, 1.0, smoothstep(${f(THICKENS[0])}, ${f(THICKENS[1])}, gradientNoise3(place * vec3f(${PATCHES.map(f).join(', ')}), ${SEED}u))) * (1.0 - beakAt(place)) * lidsAt(place);
}
`;
