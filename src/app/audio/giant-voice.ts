/** @central What a giant sounds like: heavy, but discreet. Each footfall on land is a low soft thud that the ground colours a little, never a bang. In a lake the foot comes down like a felled tree, as lake-crash.ts describes it, and the water it lifts pours back off in a cascade that thins to drips. Each giant has one output of its own, without place or distance: far-sound.ts puts it in the world, later the farther it is. */
import type { GiantHeard, GiantStepHeard } from '../../engine/physics/index.ts';
import type { Rng } from '../../engine/rng/index.ts';
import type { GroundKind } from '../../engine/world/index.ts';
import { type Bubble, bubbleDamping, bubbleHertz, bubbleSeconds, BUBBLE, drawBubble, renderWater } from './bubbles.ts';
import { CASCADE, cascade, type LakeCrash, lakeCrash, rainDrops, type Swell } from './lake-crash.ts';

export const GIANT_VOICE = {
  thudHertz: 52,
  thudFallsTo: 29,
  thudSeconds: 1.1,
  thudLevel: 0.8,
  bodyHertz: 170,
  bodySeconds: 0.55,
  bodyLevel: 0.6,
  attackSeconds: 0.035,
  crumbleSeconds: 1.3,
  crumbleDelay: 0.07,
  liftShare: 0.22,
  damped: 0.45,
  wadeHertz: 340,
  wadeLevel: 0.12,
  wadeSpeed: 16,
  wadeFollows: 0.25,
} as const;

export const GIANT_GROUNDS: Readonly<Record<GroundKind, { readonly hertz: number; readonly level: number }>> = {
  rock: { hertz: 900, level: 0.1 },
  gravel: { hertz: 1500, level: 0.16 },
  sand: { hertz: 480, level: 0.13 },
  grass: { hertz: 700, level: 0.09 },
  snow: { hertz: 380, level: 0.17 },
  wood: { hertz: 520, level: 0.1 },
};

export interface GiantVoice {
  readonly output: AudioNode;
  readonly hear: (heard: GiantHeard, seconds: number) => void;
}

const share = (value: number, full: number): number => Math.max(0, Math.min(1, value / full));

export function createGiantVoice(context: BaseAudioContext, noise: AudioBuffer, random: Rng): GiantVoice {
  const output = context.createGain();
  const wadeTone = new BiquadFilterNode(context, { type: 'bandpass', frequency: GIANT_VOICE.wadeHertz, Q: 0.6 });
  const wadeLevel = new GainNode(context, { gain: 0 });
  const water = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
  water.connect(wadeTone).connect(wadeLevel).connect(output);
  water.start(0, random() * noise.duration);

  const swelled = (level: number, now: number, attack: number, seconds: number): GainNode => {
    const envelope = new GainNode(context, { gain: 0 });
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(level, now + attack);
    envelope.gain.setTargetAtTime(0, now + attack, seconds / 4);
    envelope.connect(output);
    return envelope;
  };
  const thud = (level: number, now: number): void => {
    const tone = new OscillatorNode(context, { frequency: GIANT_VOICE.thudHertz });
    tone.frequency.setValueAtTime(GIANT_VOICE.thudHertz, now);
    tone.frequency.exponentialRampToValueAtTime(GIANT_VOICE.thudFallsTo, now + GIANT_VOICE.thudSeconds);
    tone.connect(swelled(level * GIANT_VOICE.thudLevel, now, GIANT_VOICE.attackSeconds, GIANT_VOICE.thudSeconds));
    tone.start(now);
    tone.stop(now + GIANT_VOICE.thudSeconds * 2);
  };
  const rumble = (type: BiquadFilterType, hertz: number, level: number, start: number, attack: number, seconds: number): void => {
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    source.connect(new BiquadFilterNode(context, { type, frequency: hertz, Q: 0.6 })).connect(swelled(level, start, attack, seconds));
    source.start(start, random() * noise.duration);
    source.stop(start + seconds * 2);
  };
  const played = (samples: Float32Array<ArrayBuffer>, level: number, start: number, playbackRate = 1): void => {
    const buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.copyToChannel(samples, 0);
    const source = new AudioBufferSourceNode(context, { buffer, playbackRate });
    source.connect(new GainNode(context, { gain: level })).connect(output);
    source.start(start);
  };
  const push = ({ level, hertz, fallsTo, rises, seconds }: LakeCrash['push'], now: number): void => {
    const tone = new OscillatorNode(context, { frequency: hertz });
    tone.frequency.setValueAtTime(hertz, now);
    tone.frequency.exponentialRampToValueAtTime(fallsTo, now + seconds);
    tone.connect(swelled(level, now, rises, seconds));
    tone.start(now);
    tone.stop(now + seconds * 2);
  };
  const swell = ({ at, rises, seconds, level, hertz, opensTo, closesTo }: Swell, now: number): void => {
    const start = now + at;
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true, playbackRate: 0.8 + 0.4 * random() });
    const opening = new BiquadFilterNode(context, { type: 'lowpass', frequency: hertz, Q: 0.4 });
    opening.frequency.setValueAtTime(hertz, start);
    opening.frequency.exponentialRampToValueAtTime(opensTo, start + rises);
    opening.frequency.exponentialRampToValueAtTime(closesTo, start + rises + seconds);
    source.connect(opening).connect(swelled(level, start, rises, seconds * 1.6));
    source.start(start, random() * noise.duration);
    source.stop(start + rises + seconds * 2.5);
  };
  const gulp = ({ delay, radius, loudness }: Bubble, now: number): void => {
    const start = now + delay;
    const ends = start + bubbleSeconds(radius);
    const tone = new OscillatorNode(context, { frequency: bubbleHertz(radius) });
    tone.frequency.setValueAtTime(bubbleHertz(radius), start);
    tone.frequency.linearRampToValueAtTime(bubbleHertz(radius) * (1 + BUBBLE.rises * bubbleDamping(radius)), ends);
    tone.connect(swelled(loudness, start, GIANT_VOICE.attackSeconds, 4 / bubbleDamping(radius)));
    tone.start(start);
    tone.stop(ends);
  };
  const rain = renderWater(context.sampleRate, rainDrops(random), null, random);
  const crash = (waterDepth: number, now: number): void => {
    const heard = lakeCrash(waterDepth, random);
    push(heard.push, now);
    heard.swells.forEach((each) => swell(each, now));
    heard.gulps.forEach((each) => gulp(each, now));
    played(rain, heard.rain.level, now + heard.rain.at, 0.8 + 0.4 * random());
  };
  const falling = (frequency: number, Q: number): GainNode => {
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    const level = new GainNode(context, { gain: 0 });
    source.connect(new BiquadFilterNode(context, { type: 'bandpass', frequency, Q })).connect(level).connect(output);
    source.start(0, random() * noise.duration);
    return level;
  };
  const rush = falling(CASCADE.rushHertz, 0.4);
  const hiss = falling(CASCADE.hissHertz, 0.5);
  const pourOff = (shed: number, seconds: number, now: number): void => {
    const heard = cascade(shed);
    rush.gain.setTargetAtTime(heard.rush, now, CASCADE.follows);
    hiss.gain.setTargetAtTime(heard.hiss, now, CASCADE.follows);
    if (random() > heard.drips * seconds) return;
    const drop = drawBubble(0, CASCADE.smallestDrip, CASCADE.largestDrip, random);
    played(renderWater(context.sampleRate, [drop], null, random), CASCADE.dripLevel, now + random() * seconds);
  };
  const step = (heard: GiantStepHeard, now: number): void => {
    const isWet = heard.waterDepth > 0;
    const level = (heard.kind === 'lands' ? 1 : GIANT_VOICE.liftShare) * (isWet ? GIANT_VOICE.damped : 1);
    if (isWet && heard.kind === 'lands') crash(heard.waterDepth, now);
    if (heard.kind === 'lands') {
      thud(level, now);
      rumble('lowpass', GIANT_VOICE.bodyHertz, level * GIANT_VOICE.bodyLevel, now, GIANT_VOICE.attackSeconds, GIANT_VOICE.bodySeconds);
    }
    const ground = GIANT_GROUNDS[heard.ground];
    if (!isWet) rumble('bandpass', ground.hertz, level * ground.level, now + GIANT_VOICE.crumbleDelay, GIANT_VOICE.attackSeconds * 2, GIANT_VOICE.crumbleSeconds);
  };
  return {
    output,
    hear: ({ steps, wading, shed }, seconds) => {
      const now = context.currentTime;
      wadeLevel.gain.setTargetAtTime(GIANT_VOICE.wadeLevel * share(wading, GIANT_VOICE.wadeSpeed), now, GIANT_VOICE.wadeFollows);
      pourOff(shed, seconds, now);
      steps.forEach((heard) => step(heard, now));
    },
  };
}
