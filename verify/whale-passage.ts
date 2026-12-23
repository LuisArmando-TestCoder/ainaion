/** @central Whale calls to listen to, played through the game's own sound code into a recording. `scripts/listen-whales.mjs` runs each scene in a browser and measures the result. */
import { type HeardWhale } from '../src/app/audio/whale-loudness.ts';
import { CALL_KINDS } from '../src/app/audio/whale-calls.ts';
import { createWhaleSound, type WhaleSound } from '../src/app/audio/whale-sound.ts';
import { composeCall, whaleVoice } from '../src/app/audio/whale-choir.ts';
import { add, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createRng } from '../src/engine/rng/index.ts';
import { FIRST_HOME, PLANET, whaleAt, WHALES } from '../src/engine/world/index.ts';

const RATE = 48000;
const QUANTUM = 128;
const STEP = 1 / 30;
const PASSING = { startsBefore: 200, hurry: 3 };
const EARS: Vec3 = scale(FIRST_HOME, PLANET.radius + 2);
const GAP_BETWEEN_CALLS = 13;
const LENGTHS = WHALES.map((whale) => whale.lengthMetres);

type Scene = (sound: WhaleSound, seconds: number, step: number) => void;

const besideTheEars = (metres: number): readonly HeardWhale[] =>
  WHALES.map((whale, index) => {
    const angle = (index * Math.PI) / 2;
    const aside: Vec3 = [Math.cos(angle), 0, Math.sin(angle)];
    return { at: add(EARS, scale(aside, metres + whale.lengthMetres / 2)), lengthMetres: whale.lengthMetres };
  });

const callOf = (whale: number, kind: (typeof CALL_KINDS)[number], seed: number) => composeCall(whale, whaleVoice(LENGTHS[whale]!, whale), kind, [], createRng(seed));

const BREAKS_HEARD = 6;

const SCENES: Readonly<Record<string, Scene>> = {
  passing: (sound, seconds, step) => void sound.update(WHALES.map((whale) => ({ at: whaleAt(whale, seconds * PASSING.hurry - PASSING.startsBefore).at, lengthMetres: whale.lengthMetres })), EARS, step),
  gathered: (sound, _, step) => void sound.update(besideTheEars(0), EARS, step),
  shouting: (sound, seconds, step) => {
    sound.update(besideTheEars(0), EARS, 0);
    if (Math.floor(seconds / 2) !== Math.floor((seconds - step) / 2)) LENGTHS.forEach((_, whale) => sound.sing(callOf(whale, 'arch', whale + 1)));
  },
  breaks: (sound, seconds, step) => {
    sound.update(besideTheEars(0).map((whale, index) => (index === 0 ? whale : { ...whale, at: scale(whale.at, 9) })), EARS, 0);
    const turn = Math.floor(seconds / GAP_BETWEEN_CALLS);
    if (turn < BREAKS_HEARD && turn !== Math.floor((seconds - step) / GAP_BETWEEN_CALLS)) sound.sing(callOf(0, 'valley', turn + 1));
  },
  oneByOne: (sound, seconds, step) => {
    sound.update(besideTheEars(0).map((whale, index) => (index === 0 ? whale : { ...whale, at: scale(whale.at, 9) })), EARS, 0);
    const turn = Math.floor(seconds / GAP_BETWEEN_CALLS);
    const kind = CALL_KINDS[turn];
    if (kind && turn !== Math.floor((seconds - step) / GAP_BETWEEN_CALLS)) sound.sing(callOf(0, kind, turn + 1));
  },
};

export async function recordWhales(scene: string, seconds: number): Promise<{ readonly channels: readonly Float32Array[]; readonly note: string }> {
  const context = new OfflineAudioContext(2, RATE * seconds, RATE);
  const up = normalize(EARS);
  const { listener } = context;
  [listener.positionX, listener.positionY, listener.positionZ].forEach((param, axis) => (param.value = EARS[axis]!));
  [listener.upX, listener.upY, listener.upZ].forEach((param, axis) => (param.value = up[axis]!));
  const sound = createWhaleSound(context, context.destination, LENGTHS);
  for (let tick = 0; tick < Math.floor(seconds / STEP) - 1; tick++) {
    const at = (Math.round((tick * STEP * RATE) / QUANTUM) * QUANTUM) / RATE;
    void context.suspend(at).then(() => {
      SCENES[scene]!(sound, tick * STEP, STEP);
      return context.resume();
    });
  }
  const recorded = await context.startRendering();
  return { channels: [recorded.getChannelData(0), recorded.getChannelData(1)], note: scene };
}
