/** @central Granular textures, made once in code. A texture is a loop of a few seconds in which many tiny grains of one tone overlap, each with its own moment, side, length and slight mistuning, so a held note lives like air over a reed, a bow on a string or people singing one vowel. `createGrains` works them out a slice at a time, whenever `open` is called; until a texture is ready its layer stays silent. */
import { hurried, type Patient } from '../../../engine/math/index.ts';
import { createRng, type Rng } from '../../../engine/rng/index.ts';

export const GRAINS = {
  seconds: 3,
  hertz: 220,
  perSlice: 4,
  level: 0.5,
  seed: 611,
  textures: {
    air: { grains: 260, lasts: [0.05, 0.14], strayCents: 14, overtones: [1, 0.12, 0.1, 0.03], breath: 0.5 },
    bow: { grains: 220, lasts: [0.09, 0.26], strayCents: 11, overtones: [1, 0.55, 0.38, 0.24, 0.16, 0.1], breath: 0.12 },
    voices: { grains: 240, lasts: [0.16, 0.4], strayCents: 17, overtones: [1, 0.7, 0.55, 0.16, 0.08, 0.05], breath: 0.1 },
    dust: { grains: 90, lasts: [0.02, 0.07], strayCents: 24, overtones: [1, 0.2, 0.05], breath: 0.2 },
  },
} as const;

export type Texture = keyof typeof GRAINS.textures;
export type BothSides = readonly [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];

export interface Grains {
  readonly open: () => void;
  readonly of: (texture: Texture) => AudioBuffer | undefined;
}

const CYCLE = 4096;
const cycleOf = (overtones: readonly number[]): Float32Array => Float32Array.from({ length: CYCLE }, (_, at) => overtones.reduce((sum, share, index) => sum + share * Math.sin((2 * Math.PI * at * (index + 1)) / CYCLE), 0));
const PURE = cycleOf([1]);

export function* texturePatiently(sampleRate: number, texture: Texture, random: Rng): Patient<BothSides> {
  const { grains, lasts, strayCents, overtones, breath } = GRAINS.textures[texture];
  const cycle = cycleOf(overtones);
  const count = Math.floor(sampleRate * GRAINS.seconds);
  const sides = [new Float32Array(count), new Float32Array(count)] as const;
  for (let grain = 0; grain < grains; grain++) {
    if (grain % GRAINS.perSlice === GRAINS.perSlice - 1) yield;
    const from = Math.floor(((grain + random()) / grains) * count);
    const length = Math.floor(sampleRate * (lasts[0] + (lasts[1] - lasts[0]) * random()));
    const turn = (CYCLE * GRAINS.hertz * 2 ** (((2 * random() - 1) * strayCents) / 1200)) / sampleRate;
    const starts = CYCLE * random();
    const side = random();
    const [left, right] = [Math.cos((side * Math.PI) / 2), Math.sin((side * Math.PI) / 2)];
    let hiss = 0;
    for (let index = 0; index < length; index++) {
      const phase = Math.floor(starts + turn * index) % CYCLE;
      hiss += 0.12 * (2 * random() - 1 - hiss);
      const grown = (0.5 - 0.5 * Math.cos((2 * Math.PI * index) / length)) * (cycle[phase]! + breath * 4 * hiss * PURE[phase]!);
      const at = (from + index) % count;
      sides[0][at]! += left * grown;
      sides[1][at]! += right * grown;
    }
  }
  const energy = sides.reduce((sum, side) => sum + side.reduce((total, value) => total + value * value, 0), 0) / (2 * count);
  sides.forEach((side) => side.forEach((value, index) => (side[index] = (value * GRAINS.level) / Math.sqrt(energy))));
  return sides;
}

export const textureOf = (sampleRate: number, texture: Texture, seed: number): BothSides => hurried(texturePatiently(sampleRate, texture, createRng(seed)));

export function createGrains(context: BaseAudioContext): Grains {
  const ready = new Map<Texture, AudioBuffer>();
  const waiting = (Object.keys(GRAINS.textures) as Texture[]).map((texture, index) => ({ texture, working: texturePatiently(context.sampleRate, texture, createRng(GRAINS.seed + index)) }));
  return {
    of: (texture) => ready.get(texture),
    open: () => {
      const [next] = waiting;
      if (!next) return;
      const { done, value: sides } = next.working.next();
      if (!done) return;
      const buffer = context.createBuffer(2, sides[0].length, context.sampleRate);
      sides.forEach((side, channel) => buffer.copyToChannel(side, channel));
      ready.set(next.texture, buffer);
      waiting.shift();
    },
  };
}
