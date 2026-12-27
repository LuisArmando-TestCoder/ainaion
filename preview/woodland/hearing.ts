/** @central Lets one hear the waterfall of the study from where one stands, with the engine's own voice and its own rule for distance. Browsers allow sound only after a press, so a button starts and stops it. */
import { placeFarSound } from '../../src/app/audio/far-sound.ts';
import { createWaterfallVoice } from '../../src/app/audio/waterfall-voice.ts';
import { sub, type Vec3 } from '../../src/engine/math/vec3.ts';
import { createRng } from '../../src/engine/rng/index.ts';
import type { Waterfall } from '../../src/engine/world/woodland/index.ts';

const NOISE = { seconds: 2, seed: 11 } as const;

function noiseOf(context: BaseAudioContext): AudioBuffer {
  const random = createRng(NOISE.seed);
  const buffer = context.createBuffer(1, context.sampleRate * NOISE.seconds, context.sampleRate);
  buffer.getChannelData(0).forEach((_, index, samples) => (samples[index] = random() * 2 - 1));
  return buffer;
}

export function hearFall(button: HTMLButtonElement, fall: Waterfall, ears: Vec3): { readonly offer: (isHere: boolean) => void } {
  let context: AudioContext | undefined;
  const quiet = (): void => {
    void context?.close();
    context = undefined;
    button.textContent = 'Hear the fall';
  };
  button.addEventListener('click', () => {
    if (context) return quiet();
    context = new AudioContext();
    const place = placeFarSound(context, createWaterfallVoice(context, noiseOf(context), fall), context.destination);
    place.move(sub([fall.lip[0], fall.lip[1] - fall.drop, fall.lip[2]], ears), [0, 0, 0], context.currentTime);
    button.textContent = 'Quiet';
  });
  return {
    offer: (isHere) => {
      button.hidden = !isHere;
      if (!isHere) quiet();
    },
  };
}
