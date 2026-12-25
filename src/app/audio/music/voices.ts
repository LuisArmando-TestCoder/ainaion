/** @central Plays the notes the conductor hands over. The higher a tone, the quieter it is: `airiness` tilts every tone and overtone down above a full voice, so the highs keep their place without ever leading. The melody is played in blend.ts; every other voice is one function here that builds a note, lets it ring and lets go of it: the long warm brass, the voice in the middle that sings like a whale but rests on the notes of the song, the choir that opens its mouth above them, the two pads that carry the slow shadow of a theme and the line that never arrives, and for the machines drums and a saw bass whose filter sways slowly so that it strokes the ear. */
import { brassSwell, endlessShare, hertzOf, type Mood, type Machine, type Pitches, type Touch } from '../../../engine/music/index.ts';
import { smoothstep } from '../../../engine/math/index.ts';
import type { Workshop } from './blend.ts';
import { GRAINS, type Texture } from './grains.ts';
import type { ShapeBank } from './shapes.ts';
import { type Rocking, rockingAt } from './vibrato.ts';

export type PadVoice = 'shadow' | 'endless';

interface Pad {
  readonly level: number;
  readonly texture: Texture;
  readonly grains: number;
  readonly reeds: number;
  readonly twinCents: number;
  readonly closesTo: number;
}

export const VOICES = {
  high: { level: 0.115, fullHertz: 330, tilts: 1.15, aside: 0.55, lastRings: 1.6, together: 0.6 },
  brass: { level: 0.085, twinCents: 8, aside: 0.35, under: 0.5, closedHertz: 180, opensBy: 1250, sharpness: 1.1, points: 96, vibratoHertz: 5.5, vibratoCents: 9 },
  middle: { level: 0.1, pointsPerSecond: 60, restsShare: 0.8, twinCents: 9, grains: 0.55, driftCents: 7, driftHertz: 0.37, rocksHertz: 5.6, rocksCents: 9, opensFrom: 1.4, opensTo: 3.6, breath: 0.14, tiredBreath: 0.55, risesBy: 0.3, fallsFrom: 0.62 },
  pads: {
    shadow: { level: 0.034, texture: 'bow', grains: 0.6, reeds: 0.4, twinCents: 7, closesTo: 3 },
    endless: { level: 0.11, texture: 'voices', grains: 0.7, reeds: 0.3, twinCents: 10, closesTo: 2 },
  } satisfies Record<PadVoice, Pad>,
  kick: { level: 0.17, from: 118, to: 46, harder: 0.35, dropsSeconds: 0.055, seconds: 0.3 },
  duck: { fallsSeconds: 0.008, staysSeconds: 0.07, returnsSeconds: 0.09 },
  snare: { level: 0.09, hertz: 1900, bodyHertz: 185, body: 0.5, seconds: 0.2 },
  hat: { level: 0.012, hertz: 6200, seconds: 0.055 },
  choir: { level: 0.04, twinCents: 11, reeds: 0.35, people: 0.8, formants: [620, 1080], sharpness: 2.2, vibratoHertz: 5.2, vibratoCents: 12, points: 64 },
  bass: { level: 0.075, twinCents: 9, lowHertz: 190, highHertz: 1500, sharpness: 4, attack: 0.012, release: 0.08, under: 0.4 },
} as const;

const TAU = 2 * Math.PI;
export const airiness = (hertz: number): number => Math.min(1, (VOICES.high.fullHertz / hertz) ** VOICES.high.tilts);
const cents = (value: number): number => 2 ** (value / 1200);

export interface Struck {
  readonly at: number;
  readonly seconds: number;
  readonly pitches: Pitches;
  readonly strength: number;
  readonly mood: Mood;
  readonly vibrato?: Rocking;
  readonly isLast?: boolean;
  readonly touch?: Touch;
}

export function glidingPitch(hertz: readonly number[], share: number): number {
  const legs = hertz.length - 1;
  if (legs === 0) return hertz[0]!;
  const at = Math.min(legs, Math.max(0, share) * legs);
  const leg = Math.min(legs - 1, Math.floor(at));
  const rests = VOICES.middle.restsShare / 2;
  const moved = smoothstep(rests, 1 - rests, at - leg);
  return hertz[leg]! * (hertz[leg + 1]! / hertz[leg]!) ** moved;
}

export function middleSwell(share: number): number {
  const { risesBy, fallsFrom } = VOICES.middle;
  return smoothstep(0, risesBy, share) * (1 - smoothstep(fallsFrom, 1, share));
}

function curveOf(points: number, shape: (share: number) => number): Float32Array<ArrayBuffer> {
  return Float32Array.from({ length: points }, (_, index) => shape(index / (points - 1)));
}

export function playBrass(context: BaseAudioContext, into: AudioNode, shapes: ShapeBank, { at, seconds, pitches, strength, mood }: Struck): void {
  const { level, twinCents, aside, under, closedHertz, opensBy, sharpness, points, vibratoHertz, vibratoCents } = VOICES.brass;
  const bright = 1 - 0.45 * mood.tiredness + 0.35 * mood.energy;
  const swell = new GainNode(context, { gain: 0 });
  swell.gain.setValueCurveAtTime(curveOf(points, (share) => (level * strength * brassSwell(share)) / Math.sqrt(Math.max(1, pitches.length))), at, seconds);
  const horn = new BiquadFilterNode(context, { type: 'lowpass', frequency: closedHertz, Q: sharpness });
  horn.frequency.setValueCurveAtTime(curveOf(points, (share) => closedHertz + opensBy * bright * brassSwell(share) ** 1.5), at, seconds);
  horn.connect(swell).connect(into);
  const vibrato = new OscillatorNode(context, { frequency: vibratoHertz });
  const shakes = new GainNode(context, { gain: 0 });
  shakes.gain.setValueCurveAtTime(curveOf(points, (share) => vibratoCents * brassSwell(share)), at, seconds);
  vibrato.connect(shakes);
  const blown = (shape: keyof ShapeBank, hertz: number, side: number, share: number): OscillatorNode => {
    const tone = new OscillatorNode(context, { periodicWave: shapes[shape], frequency: hertz, detune: (side * twinCents) / 2 });
    shakes.connect(tone.detune);
    tone.connect(new GainNode(context, { gain: share })).connect(new StereoPannerNode(context, { pan: side * aside })).connect(horn);
    return tone;
  };
  const tones = [
    ...pitches.flatMap((pitch, index) => (['bright', 'reed'] as const).map((shape, side) => blown(shape, hertzOf(pitch), 2 * side - 1, index === 0 ? 0.6 : 0.45))),
    blown('hollow', hertzOf(pitches[0]), 0, under),
  ];
  [vibrato, ...tones].forEach((tone) => {
    tone.start(at);
    tone.stop(at + seconds);
  });
  vibrato.onended = () => swell.disconnect();
}

export function playMiddle(context: BaseAudioContext, into: AudioNode, { shapes, grains }: Workshop, noise: AudioBuffer, { at, seconds, pitches, strength, mood }: Struck): void {
  const middle = VOICES.middle;
  const points = Math.max(8, Math.ceil(seconds * middle.pointsPerSecond));
  const notes = pitches.map(hertzOf);
  const phase = (at * 7.3) % TAU;
  const hertz = curveOf(points, (share) => {
    const time = share * seconds;
    return glidingPitch(notes, share) * cents(middle.driftCents * Math.sin(TAU * middle.driftHertz * time + phase) + middle.rocksCents * rockingAt('closing', share) * Math.sin(TAU * middle.rocksHertz * time));
  });
  const swell = new GainNode(context, { gain: 0 });
  swell.gain.setValueCurveAtTime(curveOf(points, (share) => middle.level * strength * middleSwell(share)), at, seconds);
  const mouth = new BiquadFilterNode(context, { type: 'lowpass', Q: 0.6, frequency: 400 });
  mouth.frequency.setValueCurveAtTime(hertz.map((value, index) => value * (middle.opensFrom + (middle.opensTo - middle.opensFrom) * middleSwell(index / (points - 1)))), at, seconds);
  mouth.connect(swell).connect(into);
  const throats = (['reed', 'hollow'] as const).map((shape, side) => {
    const throat = new OscillatorNode(context, { periodicWave: shapes[shape], detune: (side - 0.5) * middle.twinCents });
    throat.frequency.setValueCurveAtTime(hertz, at, seconds);
    throat.connect(new GainNode(context, { gain: 0.5 })).connect(mouth);
    return throat;
  });
  const voices = grains.of('voices');
  const cloud = new AudioBufferSourceNode(context, { ...(voices && { buffer: voices }), loop: true });
  cloud.playbackRate.setValueCurveAtTime(hertz.map((value) => value / GRAINS.hertz), at, seconds);
  cloud.connect(new GainNode(context, { gain: middle.grains })).connect(mouth);
  const air = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
  const lips = new BiquadFilterNode(context, { type: 'bandpass', Q: 5 });
  lips.frequency.setValueCurveAtTime(hertz.map((value) => value * 2), at, seconds);
  air.connect(lips).connect(new GainNode(context, { gain: middle.breath + (middle.tiredBreath - middle.breath) * mood.tiredness })).connect(mouth);
  [...throats, cloud, air].forEach((source) => {
    source.start(at);
    source.stop(at + seconds);
  });
  air.onended = () => swell.disconnect();
}

export function playChoir(context: BaseAudioContext, into: AudioNode, { shapes, grains }: Workshop, { at, seconds, pitches, strength }: Struck): void {
  const { level, twinCents, reeds, people, formants, sharpness, vibratoHertz, vibratoCents, points } = VOICES.choir;
  const swell = new GainNode(context, { gain: 0 });
  swell.gain.setValueCurveAtTime(curveOf(points, (share) => (level * strength * Math.sin(Math.PI * share) ** 2) / Math.sqrt(Math.max(1, pitches.length))), at, seconds);
  swell.connect(into);
  const mouths = formants.map((frequency) => new BiquadFilterNode(context, { type: 'peaking', frequency, Q: sharpness, gain: 7 }));
  const [throat, lips] = mouths as [BiquadFilterNode, BiquadFilterNode];
  throat.connect(lips).connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: 2000, Q: 0.5 })).connect(swell);
  const vibrato = new OscillatorNode(context, { frequency: vibratoHertz });
  const shakes = new GainNode(context, { gain: vibratoCents });
  vibrato.connect(shakes);
  const singers = pitches.flatMap((pitch, index) =>
    [-1, 1].map((side) => {
      const singer = new OscillatorNode(context, { periodicWave: shapes.reed, frequency: hertzOf(pitch), detune: side * (twinCents / 2 + index) });
      shakes.connect(singer.detune);
      singer.connect(new GainNode(context, { gain: reeds })).connect(new StereoPannerNode(context, { pan: side * 0.45 })).connect(throat);
      return singer;
    }),
  );
  const buffer = grains.of('voices');
  const crowds = pitches.map((pitch) => {
    const crowd = new AudioBufferSourceNode(context, { ...(buffer && { buffer }), loop: true, playbackRate: hertzOf(pitch) / GRAINS.hertz });
    crowd.connect(new GainNode(context, { gain: people })).connect(throat);
    return crowd;
  });
  [vibrato, ...singers, ...crowds].forEach((source) => {
    source.start(at);
    source.stop(at + seconds);
  });
  vibrato.onended = () => swell.disconnect();
}

const PAD_SHARE: Readonly<Record<PadVoice, (pitch: number) => number>> = { shadow: () => 1, endless: endlessShare };

export function playPad(context: BaseAudioContext, into: AudioNode, { shapes, grains }: Workshop, voice: PadVoice, { at, seconds, pitches, strength }: Struck): void {
  const { level, texture, grains: grainy, reeds, twinCents, closesTo } = VOICES.pads[voice];
  const swell = new GainNode(context, { gain: 0 });
  swell.gain.setValueCurveAtTime(curveOf(VOICES.choir.points, (share) => level * strength * Math.sin(Math.PI * share) ** 2), at, seconds);
  swell.connect(into);
  const buffer = grains.of(texture);
  const tones = pitches.flatMap((pitch): readonly AudioScheduledSourceNode[] => {
    const hertz = hertzOf(pitch);
    const mouth = new BiquadFilterNode(context, { type: 'lowpass', Q: 0.5, frequency: hertz * closesTo });
    mouth.connect(new GainNode(context, { gain: PAD_SHARE[voice](pitch) })).connect(swell);
    const bodies = [-1, 1].map((side) => {
      const body = new OscillatorNode(context, { periodicWave: shapes.hollow, frequency: hertz, detune: (side * twinCents) / 2 });
      body.connect(new GainNode(context, { gain: reeds })).connect(mouth);
      return body;
    });
    const cloud = new AudioBufferSourceNode(context, { ...(buffer && { buffer }), loop: true, playbackRate: hertz / GRAINS.hertz });
    cloud.connect(new GainNode(context, { gain: grainy })).connect(mouth);
    return [...bodies, cloud];
  });
  tones.forEach((tone) => {
    tone.start(at);
    tone.stop(at + seconds);
  });
  tones[0]!.onended = () => swell.disconnect();
}

function playNoise(context: BaseAudioContext, into: AudioNode, noise: AudioBuffer, type: BiquadFilterType, hertz: number, level: number, at: number, seconds: number): void {
  const hiss = new AudioBufferSourceNode(context, { buffer: noise });
  const hit = new GainNode(context, { gain: 0 });
  hit.gain.setValueAtTime(0, at);
  hit.gain.linearRampToValueAtTime(level, at + 0.002);
  hit.gain.exponentialRampToValueAtTime(level * 1e-3, at + seconds);
  hiss.connect(new BiquadFilterNode(context, { type, frequency: hertz, Q: 0.7 })).connect(hit).connect(into);
  hiss.start(at, (at * 0.37) % (noise.duration - seconds), seconds);
  hiss.onended = () => hit.disconnect();
}

export function playHat(context: BaseAudioContext, into: AudioNode, noise: AudioBuffer, { at, strength }: Struck): void {
  playNoise(context, into, noise, 'highpass', VOICES.hat.hertz, VOICES.hat.level * strength, at, VOICES.hat.seconds);
}

export function playSnare(context: BaseAudioContext, into: AudioNode, noise: AudioBuffer, { at, strength }: Struck): void {
  const { level, hertz, bodyHertz, body, seconds } = VOICES.snare;
  playNoise(context, into, noise, 'bandpass', hertz, level * strength, at, seconds);
  const skin = new OscillatorNode(context, { frequency: bodyHertz });
  const hit = new GainNode(context, { gain: 0 });
  hit.gain.setValueAtTime(0, at);
  hit.gain.linearRampToValueAtTime(level * body * strength, at + 0.002);
  hit.gain.exponentialRampToValueAtTime(level * 1e-3, at + seconds / 2);
  skin.connect(hit).connect(into);
  skin.start(at);
  skin.stop(at + seconds / 2);
  skin.onended = () => hit.disconnect();
}

export function duckUnder(bass: AudioParam, share: number, at: number): void {
  bass.setTargetAtTime(1 - share, at, VOICES.duck.fallsSeconds);
  bass.setTargetAtTime(1, at + VOICES.duck.staysSeconds, VOICES.duck.returnsSeconds);
}

export function playKick(context: BaseAudioContext, into: AudioNode, { at, strength }: Struck): void {
  const { level, from, to, harder, dropsSeconds, seconds } = VOICES.kick;
  const struckFrom = from * (1 - harder + 2 * harder * strength);
  const skin = new OscillatorNode(context, { frequency: struckFrom });
  skin.frequency.setValueAtTime(struckFrom, at);
  skin.frequency.exponentialRampToValueAtTime(to, at + dropsSeconds);
  const hit = new GainNode(context, { gain: 0 });
  hit.gain.setValueAtTime(0, at);
  hit.gain.linearRampToValueAtTime(level * strength, at + 0.003);
  hit.gain.exponentialRampToValueAtTime(level * 1e-3, at + seconds);
  skin.connect(hit).connect(into);
  skin.start(at);
  skin.stop(at + seconds);
  skin.onended = () => hit.disconnect();
}

export function playBass(context: BaseAudioContext, into: AudioNode, { caress }: Machine, bar: number, { at, seconds, pitches, strength, mood }: Struck): void {
  const { level, twinCents, lowHertz, highHertz, sharpness, attack, release, under } = VOICES.bass;
  const hertz = hertzOf(pitches[0]);
  const ends = at + Math.max(attack + release, seconds);
  const swell = new GainNode(context, { gain: 0 });
  swell.gain.setValueAtTime(0, at);
  swell.gain.linearRampToValueAtTime(level * strength, at + attack);
  swell.gain.setTargetAtTime(level * strength * 0.72, at + attack, 0.3);
  swell.gain.setTargetAtTime(0, ends - release, release / 5);
  const mouth = new BiquadFilterNode(context, { type: 'lowpass', Q: sharpness, frequency: lowHertz });
  const points = Math.max(8, Math.ceil((ends - at) * 40));
  const sways = (caress * TAU) / bar;
  const open = 0.6 + 0.4 * mood.energy;
  mouth.frequency.setValueCurveAtTime(curveOf(points, (share) => lowHertz * (highHertz / lowHertz) ** (open * (0.5 - 0.5 * Math.cos(sways * (at + share * (ends - at)))))), at, ends - at);
  mouth.connect(swell).connect(into);
  const saws = [-1, 1].map((side) => new OscillatorNode(context, { type: 'sawtooth', frequency: hertz, detune: (side * twinCents) / 2 }));
  saws.forEach((saw) => saw.connect(new GainNode(context, { gain: 0.5 })).connect(mouth));
  const low = new OscillatorNode(context, { type: 'sine', frequency: hertz });
  low.connect(new GainNode(context, { gain: under })).connect(swell);
  [...saws, low].forEach((tone) => {
    tone.start(at);
    tone.stop(ends);
  });
  low.onended = () => swell.disconnect();
}
