/** @central What a giant sounds like: heavy, but discreet. Each footfall is a low soft thud that the ground colours a little, never a bang. In water the foot plunges, pushes up a slow wave of large bubbles and lets it run off as it lifts, and a leg that moves through the water hushes. Each giant has one output of its own, without place or distance: far-sound.ts puts it in the world. */
import type { GiantHeard, GiantStepHeard } from '../../engine/physics/index.ts';
import type { Rng } from '../../engine/rng/index.ts';
import type { GroundKind } from '../../engine/world/index.ts';
import { type Bubble, drawBubble, renderWater, type Slap } from './bubbles.ts';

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
  fullDepth: 1.2,
  plungeBubbles: 170,
  runOffBubbles: 90,
  plungeSeconds: 0.55,
  runOffSeconds: 0.9,
  smallestRadius: 0.0016,
  largestRadius: 0.03,
  waterLevel: 0.34,
  slap: { level: 0.7, hertz: 620, seconds: 0.09 },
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
};

export interface GiantVoice {
  readonly output: AudioNode;
  readonly hear: (heard: GiantHeard) => void;
}

export interface FootSplash {
  readonly bubbles: readonly Bubble[];
  readonly slap: Slap | null;
}

const share = (value: number, full: number): number => Math.max(0, Math.min(1, value / full));

export function footSplash({ kind, waterDepth }: GiantStepHeard, random: Rng): FootSplash {
  const depth = share(waterDepth, GIANT_VOICE.fullDepth);
  const [count, seconds] = kind === 'lands' ? [GIANT_VOICE.plungeBubbles, GIANT_VOICE.plungeSeconds] : [GIANT_VOICE.runOffBubbles, GIANT_VOICE.runOffSeconds];
  const largest = GIANT_VOICE.largestRadius * (0.35 + 0.65 * depth);
  const bubbles = Array.from({ length: Math.round(count * (0.3 + 0.7 * depth)) }, () => drawBubble(-Math.log(1 - random() * 0.98) * seconds, GIANT_VOICE.smallestRadius, largest, random));
  return { bubbles, slap: kind === 'lands' ? { ...GIANT_VOICE.slap, level: GIANT_VOICE.slap.level * (0.4 + 0.6 * depth) } : null };
}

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
  const plunge = (step: GiantStepHeard): void => {
    const { bubbles, slap } = footSplash(step, random);
    const samples = renderWater(context.sampleRate, bubbles, slap, random);
    const buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.copyToChannel(samples, 0);
    const source = new AudioBufferSourceNode(context, { buffer });
    source.connect(new GainNode(context, { gain: GIANT_VOICE.waterLevel })).connect(output);
    source.start();
  };
  const step = (heard: GiantStepHeard, now: number): void => {
    const isWet = heard.waterDepth > 0;
    if (isWet) plunge(heard);
    const level = (heard.kind === 'lands' ? 1 : GIANT_VOICE.liftShare) * (isWet ? GIANT_VOICE.damped : 1);
    if (heard.kind === 'lands') {
      thud(level, now);
      rumble('lowpass', GIANT_VOICE.bodyHertz, level * GIANT_VOICE.bodyLevel, now, GIANT_VOICE.attackSeconds, GIANT_VOICE.bodySeconds);
    }
    const ground = GIANT_GROUNDS[heard.ground];
    if (!isWet) rumble('bandpass', ground.hertz, level * ground.level, now + GIANT_VOICE.crumbleDelay, GIANT_VOICE.attackSeconds * 2, GIANT_VOICE.crumbleSeconds);
  };
  return {
    output,
    hear: ({ steps, wading }) => {
      const now = context.currentTime;
      wadeLevel.gain.setTargetAtTime(GIANT_VOICE.wadeLevel * share(wading, GIANT_VOICE.wadeSpeed), now, GIANT_VOICE.wadeFollows);
      steps.forEach((heard) => step(heard, now));
    },
  };
}
