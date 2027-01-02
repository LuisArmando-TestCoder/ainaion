/** @central The music as one instrument. `listen` takes what the world says each step, `play` runs once a frame: it asks the conductor for the notes that fall due, plays them and lets the mix glide. Only the high voices are sent to the echo; brass, middle and machine stay dry. Every voice is driven a little by a warm circuit of its own. The music keeps a clock of its own that runs a little faster when he hurries, and breathes with the feeling of the song, so its tempo can lean without breaking the bars; a machine keeps strict time. A song has its own gates, so an old one can leave while a new one arrives, and they are let go once they are silent. */
import { createRng } from '../../../engine/rng/index.ts';
import { createConductor, EMOTIONS, RESTED_MOOD, rubatoAt, type Song, stepMood, type Timbre, sway, type Voice, VOICE_NAMES } from '../../../engine/music/index.ts';
import { type PartHeard, QUIET, type TimedNote, type Told } from '../../../game/told.ts';
import { SONGS } from '../../../game/songs.ts';
import { createEnclosedEcho, type EchoShape } from '../enclosed-echo.ts';
import { mixFor, swellsFor } from './mix.ts';
import { playBlend, type Workshop } from './blend.ts';
import { warm } from './shapes.ts';
import { playDrone, playSinger } from './singing.ts';
import { INSTRUMENTS } from './timbres.ts';
import { handsOf } from './vibrato.ts';
import { duckUnder, playBass, playBrass, playChoir, playHat, playKick, playMiddle, playPad, playSnare } from './voices.ts';

export const MUSIC = {
  echo: { seconds: 5.5, fallsBySeconds: 4.6, delays: [0.0313, 0.0379, 0.0427, 0.0491, 0.0571, 0.0647, 0.0719, 0.0811], darkens: 0.32, restsFrom: 0.7, seed: 31 } satisfies EchoShape,
  echoLevel: 0.7,
  highFrom: 260,
  bodyFrom: 110,
  drives: { high: 3, arpeggio: 3, choir: 2, middle: 4, shadow: 3, endless: 2, singer: 2, drone: 2, brass: 6, kick: 5, snare: 4, hat: 1, bass: 7 } satisfies Record<Voice, number>,
  followSeconds: 0.25,
  rubatoFollowsSeconds: 4,
  fadesSeconds: 1.2,
  lingersSeconds: 9,
  longestPause: 0.25,
  silentAbove: 0.99,
  orbitSeconds: 23,
  ceiling: { threshold: -16, knee: 12, ratio: 3, attack: 0.02, release: 0.3 },
  seed: 77,
} as const;

const RINGING: readonly Voice[] = ['high', 'choir', 'singer'];

const LEVEL_OF: Partial<Readonly<Record<Voice, keyof Song['levels']>>> = { high: 'high', arpeggio: 'high', middle: 'middle', singer: 'middle', drone: 'middle', brass: 'brass' };

export function shareIn(levels: Song['levels'], voice: Voice): number {
  const level = LEVEL_OF[voice];
  return level ? levels[level] : 1;
}

export interface Music {
  readonly listen: (listening: Told) => void;
  readonly play: (makesWay: number) => readonly TimedNote[];
}

interface Gates {
  readonly into: Readonly<Record<Voice, GainNode>>;
  readonly ducked: GainNode;
  heardAt: number;
}

export function createMusic(context: BaseAudioContext, into: AudioNode, noise: AudioBuffer, workshop: Workshop): Music {
  const random = createRng(MUSIC.seed);
  const conductor = createConductor(SONGS);
  const whole = new GainNode(context, { gain: 0 });
  const night = new BiquadFilterNode(context, { type: 'lowpass', Q: 0.3, frequency: 16000 });
  whole.connect(night).connect(new DynamicsCompressorNode(context, MUSIC.ceiling)).connect(into);
  const echoLevel = new GainNode(context, { gain: MUSIC.echoLevel });
  echoLevel.connect(whole);
  const echo = createEnclosedEcho(context, echoLevel, MUSIC.echo);
  const buses = Object.fromEntries(VOICE_NAMES.map((voice) => [voice, new GainNode(context)])) as Record<Voice, GainNode>;
  const clearness = new BiquadFilterNode(context, { type: 'lowpass', Q: 0.4, frequency: 9000 });
  const wandering = new StereoPannerNode(context);
  const lowCut = new BiquadFilterNode(context, { type: 'highpass', Q: 0.5, frequency: MUSIC.bodyFrom });
  const driven = (voice: Voice): AudioNode => buses[voice].connect(warm(context, MUSIC.drives[voice]));
  RINGING.forEach((voice) => driven(voice).connect(lowCut));
  lowCut.connect(clearness).connect(wandering).connect(whole);
  VOICE_NAMES.filter((voice) => !RINGING.includes(voice)).forEach((voice) => driven(voice).connect(whole));
  const gates = new Map<number, Gates>();
  let heard: Told | null = null;
  let listening = QUIET;
  let played = 0;
  let tempo = 1;
  let rubato = 0;
  let mood = RESTED_MOOD;
  let last = context.currentTime;

  const gatesOf = ({ id, song }: Pick<PartHeard, 'id' | 'song'>): Gates => {
    const known = gates.get(id);
    if (known) return known;
    const { levels, echo: wet, machine } = SONGS[song];
    const louder = machine?.louder ?? 1;
    const shareOf = (voice: Voice): number => louder * shareIn(levels, voice);
    const ducked = new GainNode(context);
    ducked.connect(buses.bass);
    const opened = Object.fromEntries(
      VOICE_NAMES.map((voice) => {
        const gate = new GainNode(context, { gain: 0 });
        gate.connect(new GainNode(context, { gain: shareOf(voice) })).connect(voice === 'bass' ? ducked : buses[voice]);
        return [voice, gate];
      }),
    ) as Record<Voice, GainNode>;
    RINGING.forEach((voice) => opened[voice].connect(new GainNode(context, { gain: wet * shareOf(voice) })).connect(echoSend));
    const made = { into: opened, ducked, heardAt: context.currentTime };
    gates.set(id, made);
    return made;
  };
  const echoSend = new GainNode(context);
  echoSend.connect(new BiquadFilterNode(context, { type: 'highpass', Q: 0.5, frequency: MUSIC.highFrom })).connect(echo.input);

  const strike = (note: TimedNote): void => {
    if (note.at < context.currentTime) return;
    const song = SONGS[note.song];
    const { into: gate, ducked } = gatesOf({ id: note.part, song: note.song });
    const pluck = (timbre: Timbre, players: number): void => playBlend(context, gate[note.voice], workshop, INSTRUMENTS[timbre], note, random() * 2 - 1, handsOf(players, random));
    const play: Readonly<Record<Voice, () => void>> = {
      high: () => pluck(song.timbre, song.players),
      arpeggio: () => pluck(song.timbre, song.players),
      choir: () => playChoir(context, gate.choir, workshop, note),
      shadow: () => playPad(context, gate.shadow, workshop, 'shadow', note),
      endless: () => playPad(context, gate.endless, workshop, 'endless', note),
      singer: () => note.sung && playSinger(context, gate.singer, workshop, noise, { ...note, sung: note.sung }),
      drone: () => playDrone(context, gate.drone, workshop, note),
      brass: () => playBrass(context, gate.brass, workshop.shapes, note),
      middle: () => playMiddle(context, gate.middle, workshop, noise, note),
      kick: () => {
        playKick(context, gate.kick, note);
        if (song.machine?.ducks) duckUnder(ducked.gain, song.machine.ducks, note.at);
      },
      snare: () => playSnare(context, gate.snare, noise, note),
      hat: () => playHat(context, gate.hat, noise, note),
      bass: () => song.machine && playBass(context, gate.bass, song.machine, note.bar, note),
    };
    play[note.voice]();
  };

  const release = (now: number, parts: readonly PartHeard[]): void => {
    parts.forEach((part) => {
      const { into: gate } = gatesOf(part);
      VOICE_NAMES.forEach((voice) => gate[voice].gain.setTargetAtTime(part.presence, now, MUSIC.fadesSeconds));
      gates.get(part.id)!.heardAt = now;
    });
    for (const [id, { into: gate, heardAt }] of gates) {
      if (parts.some((part) => part.id === id)) continue;
      VOICE_NAMES.forEach((voice) => gate[voice].gain.setTargetAtTime(0, now, MUSIC.fadesSeconds));
      if (now - heardAt < MUSIC.lingersSeconds) continue;
      VOICE_NAMES.forEach((voice) => gate[voice].disconnect());
      gates.delete(id);
    }
  };

  return {
    listen: (now) => {
      if (!heard) listening = { ...now, makesWay: 0 };
      heard = now;
    },
    play: (makesWay) => {
      const now = context.currentTime;
      const passed = now - last;
      const seconds = Math.min(MUSIC.longestPause, passed);
      last = now;
      echo.open();
      workshop.grains.open();
      played += passed * tempo;
      listening = sway(listening, { ...(heard ?? QUIET), makesWay }, seconds);
      mood = stepMood(mood, listening, seconds);
      const { machine, feels } = SONGS[listening.song];
      const wanted = machine ? 0 : EMOTIONS[feels].rubato;
      rubato += (wanted - rubato) * (1 - Math.exp(-seconds / MUSIC.rubatoFollowsSeconds));
      tempo = listening.tempo * rubatoAt(rubato, played);
      const { notes: written, parts } = conductor.step(played, listening.song, mood, swellsFor(listening));
      const notes = written.map((note) => ({ ...note, at: now + (note.at - played) / tempo, seconds: note.seconds / tempo, bar: note.bar / tempo }));
      const mixed = mixFor(listening, mood);
      const follow = (param: AudioParam, value: number): void => void param.setTargetAtTime(value, now, MUSIC.followSeconds);
      release(now, parts);
      VOICE_NAMES.forEach((voice) => follow(buses[voice].gain, mixed.levels[voice]));
      follow(clearness.frequency, mixed.highHertz);
      follow(night.frequency, mixed.wholeHertz);
      follow(echoSend.gain, mixed.echo * mixed.levels.high);
      follow(wandering.pan, 0.7 * listening.dread * Math.sin((2 * Math.PI * now) / MUSIC.orbitSeconds));
      follow(whole.gain, mixed.level);
      if (Math.max(listening.silence, listening.makesWay) >= MUSIC.silentAbove) return [];
      notes.forEach(strike);
      return notes;
    },
  };
}
