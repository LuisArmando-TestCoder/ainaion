/** @central What the ships sound like: the blast of the collision, pieces striking the land, parts that wake and lock into place, and the great ship itself, a low chord that climbs with the throttle over a rush of fire and air. Every sudden sound is placed where it happened and heard as late as sound travels. */
import { distanceBetween, type Vec3 } from '../../engine/math/index.ts';
import type { Rng } from '../../engine/rng/index.ts';
import type { ShipEvent, ShipEventKind } from '../ship-journey.ts';
import { createRoom } from './final-mix.ts';
import { placeFarSound } from './far-sound.ts';
import { type Ears, placedAt } from './placing.ts';
import { travelSeconds } from './wind-voice.ts';

export interface EngineHeard {
  readonly at: Vec3;
  readonly spool: number;
  readonly throttle: number;
  readonly boost: number;
  readonly speed: number;
  readonly air: number;
}

export interface ShipHeard {
  readonly events: readonly ShipEvent[];
  readonly fires: readonly Vec3[];
  readonly engine: EngineHeard | null;
}

export const NO_SHIP: ShipHeard = { events: [], fires: [], engine: null };

interface Thump {
  readonly hertz: number;
  readonly fallsTo: number;
  readonly seconds: number;
  readonly level: number;
}

interface Roar {
  readonly type: BiquadFilterType;
  readonly hertz: number;
  readonly fallsTo: number;
  readonly seconds: number;
  readonly level: number;
}

interface Chime {
  readonly hertz: readonly number[];
  readonly apart: number;
  readonly seconds: number;
  readonly level: number;
}

export const SHIP_VOICE = {
  engine: { hertz: 41, chord: [1, 1.5, 2.01, 3.02], climbs: 0.85, level: 0.15, opens: [170, 1500] },
  roar: { hertz: [130, 520], level: 0.3, boost: 0.35 },
  air: { hertz: [300, 1500], fullSpeed: 150, level: 0.2 },
  fire: { hertz: 420, level: 0.5, cracklesPerSecond: 9, crackleSeconds: 0.03, crackleLevel: 0.5, heardWithin: 60, fullMetres: 5 },
  events: { most: 12, lingersSeconds: 3 },
  follows: 0.12,
  attackSeconds: 0.012,
} as const;

export const SHIP_SOUNDS: Readonly<Record<ShipEventKind, { readonly thump?: Thump; readonly roars?: readonly Roar[]; readonly chime?: Chime }>> = {
  blast: { thump: { hertz: 74, fallsTo: 24, seconds: 1.8, level: 1.3 }, roars: [{ type: 'lowpass', hertz: 1900, fallsTo: 70, seconds: 3.4, level: 1.2 }, { type: 'bandpass', hertz: 2600, fallsTo: 500, seconds: 0.5, level: 0.6 }] },
  lands: { thump: { hertz: 66, fallsTo: 27, seconds: 0.9, level: 1 }, roars: [{ type: 'lowpass', hertz: 900, fallsTo: 110, seconds: 1.1, level: 0.8 }], chime: { hertz: [212, 347, 611], apart: 0, seconds: 0.5, level: 0.1 } },
  splashes: { thump: { hertz: 58, fallsTo: 30, seconds: 0.7, level: 0.6 }, roars: [{ type: 'bandpass', hertz: 900, fallsTo: 2400, seconds: 1.6, level: 0.7 }] },
  wakes: { roars: [{ type: 'bandpass', hertz: 300, fallsTo: 1900, seconds: 1.5, level: 0.22 }], chime: { hertz: [220, 330, 440], apart: 0.09, seconds: 1.6, level: 0.12 } },
  mounts: { thump: { hertz: 92, fallsTo: 44, seconds: 0.35, level: 0.7 }, chime: { hertz: [294, 441, 733], apart: 0, seconds: 0.9, level: 0.12 } },
  gathers: { chime: { hertz: [523, 784], apart: 0.08, seconds: 0.8, level: 0.09 } },
  forges: { roars: [{ type: 'bandpass', hertz: 160, fallsTo: 1400, seconds: 5.5, level: 0.4 }], chime: { hertz: [110, 165, 220, 330, 440], apart: 1, seconds: 3, level: 0.15 } },
  fires: { thump: { hertz: 900, fallsTo: 150, seconds: 0.11, level: 0.1 }, roars: [{ type: 'bandpass', hertz: 3200, fallsTo: 900, seconds: 0.07, level: 0.1 }] },
  strikes: { thump: { hertz: 180, fallsTo: 70, seconds: 0.12, level: 0.25 }, roars: [{ type: 'bandpass', hertz: 1800, fallsTo: 500, seconds: 0.12, level: 0.2 }] },
  breaks: { thump: { hertz: 70, fallsTo: 25, seconds: 1.3, level: 1.1 }, roars: [{ type: 'lowpass', hertz: 1500, fallsTo: 80, seconds: 2.2, level: 0.9 }], chime: { hertz: [392, 523, 659], apart: 0.05, seconds: 1.8, level: 0.03 } },
  leaps: { thump: { hertz: 55, fallsTo: 28, seconds: 1.6, level: 1 }, roars: [{ type: 'bandpass', hertz: 200, fallsTo: 2600, seconds: 1.2, level: 0.6 }] },
  whole: { thump: { hertz: 82, fallsTo: 41, seconds: 1.4, level: 0.8 }, chime: { hertz: [220, 330, 440, 550, 660], apart: 0.06, seconds: 3.4, level: 0.13 } },
};

const SPACE_EVENTS: ReadonlySet<ShipEventKind> = new Set(['fires', 'strikes', 'breaks', 'leaps', 'gathers']);
const HEARD_FULLY: Partial<Record<ShipEventKind, number>> = { blast: 90, breaks: 260, strikes: 120, fires: 40, leaps: 60 };

export interface ShipVoice {
  readonly hear: (heard: ShipHeard, ears: Ears, seconds: number) => void;
}

const between = ([low, high]: readonly [number, number], share: number): number => low + (high - low) * Math.max(0, Math.min(1, share));

export function createShipVoice(context: BaseAudioContext, noise: AudioBuffer, random: Rng, into: AudioNode): ShipVoice {
  const engineOut = context.createGain();
  const enginePlace = placeFarSound(context, { output: engineOut }, into);
  const { engine, roar, air, fire } = SHIP_VOICE;
  const looped = (type: BiquadFilterType, frequency: number, Q: number, out: AudioNode): { readonly tone: BiquadFilterNode; readonly level: GainNode } => {
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    const tone = new BiquadFilterNode(context, { type, frequency, Q });
    const level = new GainNode(context, { gain: 0 });
    source.connect(tone).connect(level).connect(out);
    source.start(0, random() * noise.duration);
    return { tone, level };
  };
  const opening = new BiquadFilterNode(context, { type: 'lowpass', frequency: engine.opens[0], Q: 0.8 });
  const humming = new GainNode(context, { gain: 0 });
  opening.connect(humming).connect(engineOut);
  const chord = engine.chord.map((share, index) => {
    const tone = new OscillatorNode(context, { type: index % 2 === 0 ? 'sawtooth' : 'triangle', frequency: engine.hertz * share });
    tone.connect(new GainNode(context, { gain: 1 / (index + 1) })).connect(opening);
    tone.start();
    return { tone, share };
  });
  const thrust = looped('lowpass', roar.hertz[0], 0.5, engineOut);
  const rushing = looped('bandpass', air.hertz[0], 0.5, into);
  const fireOut = context.createGain();
  const firePlace = placedAt(context, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: fire.fullMetres, rolloffFactor: 1.3 });
  fireOut.connect(firePlace).connect(into);
  const burning = looped('lowpass', fire.hertz, 0.4, fireOut);

  const swelled = (level: number, start: number, seconds: number, out: AudioNode, attack: number = SHIP_VOICE.attackSeconds): GainNode => {
    const envelope = new GainNode(context, { gain: 0 });
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(level, start + attack);
    envelope.gain.setTargetAtTime(0, start + attack, seconds / 3.5);
    envelope.connect(out);
    return envelope;
  };
  const tone = (type: OscillatorType, hertz: number, fallsTo: number, level: number, start: number, seconds: number, out: AudioNode): void => {
    const voice = new OscillatorNode(context, { type, frequency: hertz });
    voice.frequency.setValueAtTime(hertz, start);
    voice.frequency.exponentialRampToValueAtTime(fallsTo, start + seconds);
    voice.connect(swelled(level, start, seconds, out));
    voice.start(start);
    voice.stop(start + seconds * 2);
  };
  const burst = ({ type, hertz, fallsTo, seconds, level }: Roar, start: number, out: AudioNode): void => {
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    const shape = new BiquadFilterNode(context, { type, frequency: hertz, Q: 0.7 });
    shape.frequency.setValueAtTime(hertz, start);
    shape.frequency.exponentialRampToValueAtTime(fallsTo, start + seconds);
    source.connect(shape).connect(swelled(level, start, seconds, out, fallsTo > hertz ? seconds * 0.5 : undefined));
    source.start(start, random() * noise.duration);
    source.stop(start + seconds * 3);
  };
  const eventsSounding = createRoom(SHIP_VOICE.events.most);
  const happen = ({ kind, at }: ShipEvent, ears: Ears, now: number): void => {
    if (!eventsSounding.admits(now, now + SHIP_VOICE.events.lingersSeconds)) return;
    const start = now + (SPACE_EVENTS.has(kind) ? 0 : travelSeconds(at, ears.position));
    const place = placedAt(context, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: HEARD_FULLY[kind] ?? 14, rolloffFactor: 1, positionX: at[0], positionY: at[1], positionZ: at[2] });
    place.connect(into);
    const { thump, roars = [], chime } = SHIP_SOUNDS[kind];
    if (thump) tone('sine', thump.hertz, thump.fallsTo, thump.level, start, thump.seconds, place);
    roars.forEach((each) => burst(each, start, place));
    chime?.hertz.forEach((hertz, index) => tone('sine', hertz, hertz * 0.999, chime.level, start + index * chime.apart, chime.seconds, place));
  };
  const crackle = (now: number): void => {
    const source = new AudioBufferSourceNode(context, { buffer: noise });
    source.connect(new BiquadFilterNode(context, { type: 'bandpass', frequency: 900 + 2600 * random(), Q: 2 })).connect(swelled(fire.crackleLevel * (0.2 + 0.8 * random()), now, fire.crackleSeconds, fireOut, 0.001));
    source.start(now, random() * (noise.duration - 0.2), 0.15);
  };

  return {
    hear: ({ events, fires, engine: running }, ears, seconds) => {
      const now = context.currentTime;
      const glide = (param: AudioParam, value: number): void => void param.setTargetAtTime(value, now, SHIP_VOICE.follows);
      events.forEach((event) => happen(event, ears, now));
      const effort = running ? running.spool * 0.35 + running.throttle * 0.35 + running.boost * 0.5 : 0;
      chord.forEach(({ tone: voice, share }) => glide(voice.frequency, engine.hertz * share * (1 + engine.climbs * effort)));
      glide(opening.frequency, between(engine.opens, effort));
      glide(humming.gain, running ? engine.level * running.spool * (0.6 + 0.6 * effort) : 0);
      glide(thrust.tone.frequency, between(roar.hertz, effort));
      glide(thrust.level.gain, running ? roar.level * running.spool * (0.25 + 0.5 * running.throttle) + roar.boost * running.boost : 0);
      const rush = running ? Math.min(1, running.speed / air.fullSpeed) : 0;
      glide(rushing.tone.frequency, between(air.hertz, rush));
      glide(rushing.level.gain, running ? air.level * rush * rush * running.air : 0);
      if (running) enginePlace.move(running.at, ears.position, now);
      const nearest = fires.reduce<Vec3 | null>((best, each) => (!best || distanceBetween(each, ears.position) < distanceBetween(best, ears.position) ? each : best), null);
      const isHeard = nearest !== null && distanceBetween(nearest, ears.position) < fire.heardWithin;
      glide(burning.level.gain, isHeard ? fire.level : 0);
      if (!isHeard) return;
      glide(firePlace.positionX, nearest[0]);
      glide(firePlace.positionY, nearest[1]);
      glide(firePlace.positionZ, nearest[2]);
      if (random() < fire.cracklesPerSecond * seconds) crackle(now);
    },
  };
}
