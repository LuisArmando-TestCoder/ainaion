/** @central The one echo of every enclosed place. A loop of eight delays, each fed back below its own strength, is worked out once in small slices and laid to rest at true silence, so it can never grow; every sound of a hall or a cave is sent through it. `createEnclosedEcho` gives an `input` to send to and an `open` to call each frame while someone is near such a place: the first calls work the echo out, a slice a frame. `depthMix` says how much one hears dry and how much through the walls, from 0 at the entrance to 1 deep inside. */
import { hurried, type Patient, smoothstep } from '../../engine/math/index.ts';
import { createRng, type Rng } from '../../engine/rng/index.ts';

export const HALL_ECHO = {
  seconds: 11,
  fallsBySeconds: 8.5,
  delays: [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0617, 0.0683, 0.0797],
  darkens: 0.24,
  restsFrom: 0.72,
  dry: { near: 1, deep: 0.22 },
  wet: { near: 0.12, deep: 0.85 },
  followSeconds: 0.35,
  seed: 1724,
} as const;

export interface EchoShape {
  readonly seconds: number;
  readonly fallsBySeconds: number;
  readonly delays: readonly number[];
  readonly darkens: number;
  readonly restsFrom: number;
  readonly seed: number;
}

const ECHO_SLICE = 8192;
export const echoGain = (delay: number, fallsBySeconds: number = HALL_ECHO.fallsBySeconds): number => 10 ** ((-3 * delay) / fallsBySeconds);

type BothSides = readonly [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];

export function* hallEchoPatiently(sampleRate: number, random: Rng, shape: EchoShape = HALL_ECHO): Patient<BothSides> {
  const { seconds, delays, darkens, restsFrom, fallsBySeconds } = shape;
  const count = Math.floor(sampleRate * seconds);
  const out = [new Float32Array(count), new Float32Array(count)] as const;
  const lines = delays.map((delay) => new Float64Array(Math.round(delay * sampleRate)));
  const gains = delays.map((delay) => echoGain(delay, fallsBySeconds));
  const softened = delays.map(() => 0);
  const heads = delays.map(() => 0);
  const fed = delays.map(() => 0);
  const burst = Math.floor(sampleRate * 0.012);
  let energy = 0;
  for (let index = 0; index < count; index++) {
    if (index % ECHO_SLICE === ECHO_SLICE - 1) yield;
    let sum = 0;
    for (let line = 0; line < lines.length; line++) {
      const read = lines[line]![heads[line]!]!;
      softened[line]! += (1 - darkens) * (read - softened[line]!);
      fed[line] = softened[line]! * gains[line]!;
      sum += fed[line]!;
    }
    const struck = index < burst ? (random() * 2 - 1) * (1 - index / burst) : 0;
    const rests = 1 - smoothstep(restsFrom, 1, (index + 1) / count);
    let [left, right] = [0, 0];
    for (let line = 0; line < lines.length; line++) {
      lines[line]![heads[line]!] = fed[line]! - (2 / lines.length) * sum + struck * (line % 2 === 0 ? 1 : -1);
      heads[line] = (heads[line]! + 1) % lines[line]!.length;
      if (line % 2 === 0) left += fed[line]!;
      else right += fed[line]!;
    }
    out[0][index] = left * rests;
    out[1][index] = right * rests;
    energy += (left * left + right * right) * rests * rests;
  }
  const level = 1 / Math.sqrt(energy / 2);
  for (const side of out) for (let index = 0; index < count; index++) side[index] = side[index]! * level;
  return out;
}

export const hallEcho = (sampleRate: number, random: Rng): BothSides => hurried(hallEchoPatiently(sampleRate, random));

export interface EchoMix {
  readonly dry: number;
  readonly wet: number;
}

export function depthMix(depth: number): EchoMix {
  const { dry, wet } = HALL_ECHO;
  return { dry: dry.near * (dry.deep / dry.near) ** depth, wet: wet.near + (wet.deep - wet.near) * depth };
}

export interface EnclosedEcho {
  readonly input: AudioNode;
  readonly open: () => void;
}

export function createEnclosedEcho(context: BaseAudioContext, into: AudioNode, shape: EchoShape = HALL_ECHO): EnclosedEcho {
  const input = new GainNode(context, { gain: 1 });
  const working = hallEchoPatiently(context.sampleRate, createRng(shape.seed), shape);
  let isOpen = false;
  return {
    input,
    open: () => {
      if (isOpen) return;
      const { done, value: sides } = working.next();
      if (!done) return;
      isOpen = true;
      const buffer = context.createBuffer(2, sides[0].length, context.sampleRate);
      sides.forEach((side, channel) => buffer.copyToChannel(side, channel));
      input.connect(new ConvolverNode(context, { buffer, disableNormalization: true })).connect(into);
    },
  };
}
