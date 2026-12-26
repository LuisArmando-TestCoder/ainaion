/** @central A stage for recordings: the world's own echo, warmth and ceiling around whatever is played on it. `repeats` sends the top of a voice round again three times, softer and darker each time, while slow hands turn the knobs of each repeat: its tone, its timing, its loudness and its side. `perform` plays each cue a little before its moment, so a long recording never carries more sound at once than a listener would. */
import { createEnclosedEcho } from '../src/app/audio/enclosed-echo.ts';
import { createWorkshop, type Workshop } from '../src/app/audio/music/blend.ts';
import { MUSIC } from '../src/app/audio/music/music.ts';
import { warm } from '../src/app/audio/music/shapes.ts';
import { createRng, type Rng } from '../src/engine/rng/index.ts';

const RATE = 48000;
const QUANTUM = 128;
const SLICES = 6000;
const AHEAD_SECONDS = 0.4;
const LOUDNESS = 0.8;
const REPEATS = [
  { level: 0.55, aside: -0.4, opensHertz: 1700, turns: 1 },
  { level: 0.4, aside: 0.4, opensHertz: 1400, turns: 1.31 },
  { level: 0.28, aside: 0, opensHertz: 1150, turns: 0.77 },
] as const;
const RESONANCE_DECIBELS = 5;
const KNOBS = {
  tone: { hertz: 0.13, swings: 1300 },
  time: { hertz: 0.31, swings: 0.0045 },
  level: { hertz: 0.083, swings: 0.45 },
  aside: { hertz: 0.061, swings: 0.5 },
} as const;

export interface Stage {
  readonly context: BaseAudioContext;
  readonly workshop: Workshop;
  readonly noise: AudioBuffer;
  readonly random: Rng;
  readonly place: (level: number, echo: number, dry?: number) => AudioNode;
  readonly repeats: (from: AudioNode, every: number, above: number) => void;
}

export interface Cue {
  readonly at: number;
  readonly play: () => void;
}

export async function perform(seconds: number, seed: number, cuesOn: (stage: Stage) => readonly Cue[]): Promise<{ readonly channels: readonly Float32Array[]; readonly note: unknown }> {
  const context = new OfflineAudioContext(2, RATE * seconds, RATE);
  const random = createRng(seed);
  const noise = new AudioBuffer({ length: RATE * 2, sampleRate: RATE });
  noise.getChannelData(0).set(Float32Array.from({ length: noise.length }, () => random() * 2 - 1));
  const workshop = createWorkshop(context);
  const whole = new GainNode(context, { gain: LOUDNESS });
  whole.connect(new DynamicsCompressorNode(context, MUSIC.ceiling)).connect(context.destination);
  const echoReturn = new GainNode(context, { gain: MUSIC.echoLevel });
  echoReturn.connect(whole);
  const echo = createEnclosedEcho(context, echoReturn, MUSIC.echo);
  for (let slice = 0; slice < SLICES; slice++) {
    workshop.grains.open();
    echo.open();
  }
  const echoSend = new BiquadFilterNode(context, { type: 'highpass', Q: 0.5, frequency: MUSIC.highFrom });
  echoSend.connect(echo.input);
  const place = (level: number, wet: number, dry = 1): AudioNode => {
    const bus = new GainNode(context, { gain: level });
    bus.connect(warm(context, MUSIC.drives.singer)).connect(new GainNode(context, { gain: dry })).connect(whole);
    bus.connect(new GainNode(context, { gain: wet })).connect(echoSend);
    return bus;
  };
  const repeats = (from: AudioNode, every: number, above: number): void => {
    const top = new BiquadFilterNode(context, { type: 'highpass', Q: 0.5, frequency: above });
    from.connect(top);
    REPEATS.forEach(({ level, aside, opensHertz, turns }, index) => {
      const late = new DelayNode(context, { delayTime: every * (index + 1), maxDelayTime: every * REPEATS.length + 1 });
      const tone = new BiquadFilterNode(context, { type: 'lowpass', Q: RESONANCE_DECIBELS, frequency: opensHertz });
      const loudness = new GainNode(context, { gain: level });
      const side = new StereoPannerNode(context, { pan: aside });
      const turn = ({ hertz, swings }: (typeof KNOBS)[keyof typeof KNOBS], knob: AudioParam, share = 1): void => {
        const hand = new OscillatorNode(context, { frequency: hertz * turns });
        hand.connect(new GainNode(context, { gain: swings * share })).connect(knob);
        hand.start();
      };
      turn(KNOBS.tone, tone.detune);
      turn(KNOBS.time, late.delayTime);
      turn(KNOBS.level, loudness.gain, level);
      turn(KNOBS.aside, side.pan);
      top.connect(late).connect(tone).connect(loudness).connect(side).connect(whole);
    });
  };
  const cues = cuesOn({ context, workshop, noise, random, place, repeats });
  const playSecond = (second: number): void => cues.filter(({ at }) => Math.max(0, Math.floor(at - AHEAD_SECONDS)) === second).forEach(({ play }) => play());
  playSecond(0);
  Array.from({ length: seconds - 1 }, (_, index) => index + 1).forEach((second) => {
    void context.suspend((Math.round((second * RATE) / QUANTUM) * QUANTUM) / RATE).then(() => {
      playSecond(second);
      return context.resume();
    });
  });
  const recorded = await context.startRendering();
  return { channels: [recorded.getChannelData(0), recorded.getChannelData(1)], note: null };
}
