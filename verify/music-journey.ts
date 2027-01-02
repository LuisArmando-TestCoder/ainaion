/** @central Music to listen to, played by the game's own composer into a recording. One scene for each song, and journeys that pass from place to place. `scripts/listen-music.mjs` renders them in a browser so that they can be heard and measured. */
import { createWorkshop } from '../src/app/audio/music/blend.ts';
import { createMusic } from '../src/app/audio/music/music.ts';
import { type Listening, QUIET, type TimedNote } from '../src/game/told.ts';
import { type SongName, SONGS } from '../src/game/songs.ts';
import { smoothstep } from '../src/engine/math/index.ts';
import { createRng } from '../src/engine/rng/index.ts';

const RATE = 48000;
const QUANTUM = 128;
const STEP = 1 / 30;
const BREATH_SECONDS = 3.4;

type Scene = (seconds: number) => Partial<Listening>;

const stages = (...list: readonly (readonly [from: number, now: Partial<Listening>])[]): Scene => (seconds) => list.findLast(([from]) => seconds >= from)![1];

const DAWN = { dawn: 1, noon: 0, dusk: 0, midnight: 0 };
const NIGHT = { dawn: 0, noon: 0, dusk: 0, midnight: 1 };

const EVERY_SONG = Object.keys(SONGS) as readonly SongName[];
const ROUND_STAYS_SECONDS = 14;
const ROUND_SECONDS = EVERY_SONG.length * ROUND_STAYS_SECONDS;

const JOURNEYS: Readonly<Record<string, Scene>> = {
  day: stages([0, { song: 'meadow', hours: DAWN, pace: 0.3 }], [32, { song: 'garden', pace: 0.3 }], [64, { song: 'snow', hours: NIGHT, pace: 0.3 }]),
  tired: (seconds) => ({ song: 'meadow', pace: seconds < 60 ? 1 : 0, tempo: seconds < 60 ? 1.08 : 1, breathsPerMinute: 16 + 28 * smoothstep(0, 40, seconds) * (1 - smoothstep(60, 90, seconds)) }),
  sunrise: (seconds) => ({ song: seconds < 20 ? 'water' : 'sunrise', hours: DAWN, whales: 0.7 * smoothstep(20, 32, seconds), power: smoothstep(22, 34, seconds) }),
  cave: (seconds) => ({ song: seconds < 24 ? 'cave-rain' : seconds < 48 ? 'cave-spores' : 'cave-frost', enclosed: 1, power: 0.1 + 0.8 * smoothstep(0, 72, seconds) * (1 - smoothstep(76, 78, seconds)), silence: smoothstep(76, 78, seconds) }),
  fear: (seconds) => ({ song: seconds < 20 ? 'snow' : 'wendigo', dread: smoothstep(24, 50, seconds), power: 0.45 * smoothstep(20, 26, seconds) * (1 - smoothstep(36, 50, seconds)), hours: NIGHT }),
  giant: (seconds) => ({ song: seconds < 16 ? 'stone' : seconds < 50 ? 'giant' : 'giant-butterflies', giants: 0.5, power: seconds > 16 && seconds < 32 ? 0.9 : seconds > 50 && seconds < 70 ? 1 : 0 }),
  temple: (seconds) => ({ song: 'meadow', pace: 0.4, silence: smoothstep(24, 60, seconds) }),
  round: (seconds) => ({ song: EVERY_SONG[Math.floor(seconds / ROUND_STAYS_SECONDS) % EVERY_SONG.length]!, pace: 0.6, power: 1 }),
  'round-back': (seconds) => ({ song: EVERY_SONG.at(-1 - (Math.floor(seconds / ROUND_STAYS_SECONDS) % EVERY_SONG.length))!, pace: 0.6, power: 0.3 }),
  flight: stages([0, { song: 'ship-parked', tempo: 0.72 }], [14, { song: 'ship-takeoff', pace: 0.4, tempo: 0.9, power: 1 }], [32, { song: 'ship-planet', pace: 0.6, tempo: 0.95 }], [54, { song: 'ship-space', pace: 0.9, tempo: 1.05 }], [76, { song: 'ship-adrift', tempo: 0.72 }], [100, { song: 'ship-hyperdrive', pace: 1, tempo: 1.3, power: 1 }], [126, { song: 'ship-landing', pace: 0.2, tempo: 0.8 }]),
};

const sceneOf = (name: string, power: number): Scene => JOURNEYS[name] ?? (() => ({ song: name as SongName, pace: 0.4, power }));

export async function recordMusic(name: string, seconds: number, power = 0): Promise<{ readonly channels: readonly Float32Array[]; readonly note: unknown }> {
  const context = new OfflineAudioContext(2, RATE * seconds, RATE);
  const random = createRng(11);
  const noise = new AudioBuffer({ length: RATE * 2, sampleRate: RATE });
  noise.getChannelData(0).set(Float32Array.from({ length: noise.length }, () => random() * 2 - 1));
  const music = createMusic(context, context.destination, noise, createWorkshop(context));
  const scene = sceneOf(name, power);
  const played: TimedNote[] = [];
  for (let tick = 0; tick < Math.floor(seconds / STEP) - 1; tick++) {
    const now = tick * STEP;
    void context.suspend((Math.round((now * RATE) / QUANTUM) * QUANTUM) / RATE).then(() => {
      music.listen({ ...QUIET, lungs: 0.5 - 0.5 * Math.cos((2 * Math.PI * now) / BREATH_SECONDS), ...scene(now) });
      played.push(...music.play(0));
      return context.resume();
    });
  }
  const recorded = await context.startRendering();
  return { channels: [recorded.getChannelData(0), recorded.getChannelData(1)], note: played.map(({ voice, song, at, seconds: lasts, pitches, vibrato }) => ({ voice, song, at, lasts, pitches, vibrato })) };
}

export const recordRound = (name: 'round' | 'round-back'): ReturnType<typeof recordMusic> => recordMusic(name, ROUND_SECONDS);
