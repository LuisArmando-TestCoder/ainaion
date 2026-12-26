/** @central A recording to judge by ear: the cathedral rising, played by the world's own instruments. Each bar has a strength and a length, so the whole passage swells in one line from the mist to the full chorale. `scripts/listen-cathedral.mjs` renders it in a browser. */
import { createEnclosedEcho } from '../src/app/audio/enclosed-echo.ts';
import { createWorkshop, playBlend } from '../src/app/audio/music/blend.ts';
import { MUSIC } from '../src/app/audio/music/music.ts';
import { warm } from '../src/app/audio/music/shapes.ts';
import { INSTRUMENTS } from '../src/app/audio/music/timbres.ts';
import { handsOf } from '../src/app/audio/music/vibrato.ts';
import { playBrass, playChoir, playPad } from '../src/app/audio/music/voices.ts';
import { evenPitch, hertzOf, RESTED_MOOD, sounding, type Timbre } from '../src/engine/music/index.ts';
import { smoothstep } from '../src/engine/math/index.ts';
import { createRng } from '../src/engine/rng/index.ts';
import { CATHEDRAL, midiOf, type Role, UNDERSUNG, type Written } from './cathedral-score.ts';
import { playThroats } from './overtone-voice.ts';

const RATE = 48000;
const BEATS = 6;
const FIRST_BAR = 14;
const LAST_BAR = 41;
const STARTS_SECONDS = 0.4;
const RINGS_SECONDS = 9;
const LOWEST = midiOf('A1');
const pitchOf = (midi: number): number => evenPitch(midi - LOWEST);
const SLICES = 6000;
const QUANTUM = 128;
const AHEAD_SECONDS = 0.35;

const PACE = { mist: 4.9, rising: 2.75, chorale: 2.95, resting: 3.5 } as const;
const secondsOf = (bar: number): number => (bar < 22 ? PACE.mist : bar < 28 ? PACE.rising : bar < 40 ? PACE.chorale : PACE.resting);
const startOf = (bar: number): number => STARTS_SECONDS + Array.from({ length: bar - FIRST_BAR }, (_, index) => secondsOf(FIRST_BAR + index)).reduce((sum, seconds) => sum + seconds, 0);
export const CATHEDRAL_SECONDS = Math.ceil(startOf(LAST_BAR + 1) + RINGS_SECONDS);

const strengthAt = (bar: number): number => (0.2 + 0.25 * smoothstep(15, 22, bar) + 0.55 * smoothstep(21, 28.5, bar)) * (1 - 0.35 * smoothstep(39.5, 42, bar));

interface Player {
  readonly timbres: readonly (readonly [timbre: Timbre, share: number, players: number])[];
  readonly echo: number;
}

const PLAYERS: Readonly<Record<Role, Player>> = {
  ground: { timbres: [['hushed', 0.45, 1]], echo: 0 },
  tide: { timbres: [['harp', 0.62, 1]], echo: 0.25 },
  bells: { timbres: [['bell', 0.7, 1], ['glass', 0.6, 1]], echo: 0.8 },
  walls: { timbres: [['hushed', 0.55, 1], ['bell', 0.5, 1]], echo: 0.6 },
  light: { timbres: [['glass', 0.55, 1], ['choir', 0.4, 1]], echo: 0.9 },
  tune: { timbres: [['strings', 0.7, 2], ['bell', 0.45, 1]], echo: 0.4 },
  chorale: { timbres: [['strings', 1.15, 2], ['bell', 1.1, 1], ['choir', 1.1, 1]], echo: 0.5 },
  pedal: { timbres: [['strings', 0.5, 1], ['harp', 0.5, 1]], echo: 0 },
};

const THROAT = { echo: 0.4, softest: 0.1, grows: 2, chest: 0.8, overlapsSeconds: 1.6 } as const;

const SUSTAINED = { ground: 1.1, chorale: 1.5, pedal: 0.7, voices: 3, overlaps: 1.7 } as const;

export async function recordCathedral(): Promise<{ readonly channels: readonly Float32Array[]; readonly note: unknown }> {
  const context = new OfflineAudioContext(2, RATE * CATHEDRAL_SECONDS, RATE);
  const random = createRng(14);
  const workshop = createWorkshop(context);
  const whole = new GainNode(context, { gain: 0.55 });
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
  const busOf = (wet: number): AudioNode => {
    const bus = new GainNode(context);
    bus.connect(warm(context, MUSIC.drives.middle)).connect(whole);
    bus.connect(new GainNode(context, { gain: wet })).connect(echoSend);
    return bus;
  };
  const buses = Object.fromEntries(Object.entries(PLAYERS).map(([role, { echo: wet }]) => [role, busOf(wet)])) as Record<Role, AudioNode>;

  const sustain = (role: Role, at: number, seconds: number, strength: number, pitches: readonly number[]): void => {
    const chord = sounding(pitches);
    if (!chord) return;
    const note = { at, seconds: seconds * SUSTAINED.overlaps, pitches: chord, strength, mood: RESTED_MOOD };
    if (role === 'ground') playPad(context, buses.ground, workshop, 'shadow', { ...note, strength: strength * SUSTAINED.ground });
    if (role === 'pedal') playBrass(context, buses.pedal, workshop.shapes, { ...note, strength: strength * SUSTAINED.pedal });
    if (role === 'chorale') {
      playChoir(context, buses.chorale, workshop, { ...note, at: Math.max(0, at - 0.3), strength: strength * SUSTAINED.voices });
      playBrass(context, buses.chorale, workshop.shapes, { ...note, at: Math.max(0, at - 0.2), strength: strength * SUSTAINED.chorale });
    }
  };

  const play = ({ bar, role, beat, lasts, midis }: Written): void => {
    const beatSeconds = secondsOf(bar) / BEATS;
    const at = startOf(bar) + beat * beatSeconds;
    const pitches = midis.map(pitchOf);
    const strength = strengthAt(bar + beat / BEATS);
    sustain(role, at, lasts * beatSeconds, strength, pitches);
    pitches.forEach((pitch, index) => {
      const aside = (index / Math.max(1, pitches.length - 1)) * 1.2 - 0.6;
      PLAYERS[role].timbres.forEach(([timbre, share, players]) => {
        const instrument = INSTRUMENTS[timbre];
        const holds = Math.max(instrument.holds ?? 0, lasts * beatSeconds * 0.8 - instrument.attack);
        playBlend(context, buses[role], workshop, { ...instrument, holds }, { at: at + random() * 0.012, seconds: lasts * beatSeconds, pitches: [pitch], strength: (strength * share * 1.6) / Math.sqrt(pitches.length), mood: RESTED_MOOD }, aside, handsOf(players, random));
      });
    });
  };
  const throat = busOf(THROAT.echo);
  const momentOf = (bar: number, beat: number): number => startOf(bar) + (beat * secondsOf(bar)) / BEATS;
  const singUnder = (first: number): void => UNDERSUNG.filter(({ from }) => from === first).forEach(({ from, to, bass, lifts }) => {
    const at = startOf(from);
    playThroats(context, throat, workshop, { at, seconds: startOf(to + 1) - at + THROAT.overlapsSeconds, hertz: hertzOf(pitchOf(midiOf(bass))), strength: THROAT.softest + THROAT.grows * strengthAt(from), chest: THROAT.chest, lifts: lifts.map(([bar, beat, overtone]) => ({ at: momentOf(bar, beat) - at, overtone })) });
  });
  const beginsAt = (bar: number): number => Math.max(0, startOf(bar) - AHEAD_SECONDS);
  const playBar = (bar: number): void => {
    CATHEDRAL.filter((written) => written.bar === bar).forEach(play);
    singUnder(bar);
  };
  playBar(FIRST_BAR);
  for (let bar = FIRST_BAR + 1; bar <= LAST_BAR; bar++) {
    void context.suspend((Math.round((beginsAt(bar) * RATE) / QUANTUM) * QUANTUM) / RATE).then(() => {
      playBar(bar);
      return context.resume();
    });
  }
  const recorded = await context.startRendering();
  return { channels: [recorded.getChannelData(0), recorded.getChannelData(1)], note: Array.from({ length: LAST_BAR - FIRST_BAR + 1 }, (_, index) => ({ bar: FIRST_BAR + index, at: startOf(FIRST_BAR + index) })) };
}
