/** @central The most crowded moment the world can bring, played through the game's own sound code: he runs through the shallows in a storm of snow while the great ship flies over, two giants wade beside him, the whales sing, bats squeak in the ringing rock, a sanctuary pours, shrines chime and the busiest song plays. `renderCrowd` renders it into a recording; `playCrowd` plays it live, so that the browser can tell how much of the audio thread it takes. */
import { NO_SHIP, type ShipHeard } from '../src/app/audio/ship-voice.ts';
import { RECORDINGS } from '../src/app/audio/music/recordings.ts';
import { FINAL_MIX, openEars } from '../src/app/audio/final-mix.ts';
import { createSound, type Sound, type Soundscape } from '../src/app/audio/sound.ts';
import { type Listening, QUIET } from '../src/game/told.ts';
import type { SongName } from '../src/game/songs.ts';
import { type Vec3 } from '../src/engine/math/index.ts';
import { WET_LIMBS } from '../src/engine/physics/index.ts';
import { PLANET, shrineOn, WHALES } from '../src/engine/world/index.ts';

const RATE = FINAL_MIX.opens.sampleRate;
const QUANTUM = 128;
const STEP = 1 / 60;
const STRIDE = 18;
const GIANT_STRIDE = 90;
const CHANGES_SONG_EVERY = 12;
const UP: Vec3 = [0, 1, 0];
const SONGS: readonly SongName[] = ['giant-flock', 'gathering', 'sanctuary', 'ship-hyperdrive', 'sunrise'];

export type Crowd = 'crowd' | 'quiet';

const near = (x: number, y: number, z: number): Vec3 => [x, PLANET.radius + y, z];
const EARS = near(0, 1.6, 0);

const listeningAt = (now: number, crowd: Crowd): Listening => ({
  ...QUIET,
  song: crowd === 'quiet' ? 'meadow' : SONGS[Math.floor(now / CHANGES_SONG_EVERY) % SONGS.length]!,
  ...(crowd === 'crowd' && { pace: 1, power: 1, wind: 1, hours: { dawn: 1, noon: 0, dusk: 0, midnight: 0 } }),
});

function scapeAt(tick: number, crowd: Crowd): Soundscape {
  const now = tick * STEP;
  const isCrowd = crowd === 'crowd';
  const isStride = tick % STRIDE === 0;
  const isGiantStride = tick % GIANT_STRIDE === 0;
  const turn = now * 0.7;
  const ship: ShipHeard = { events: tick % 60 === 0 ? [{ kind: 'lands', at: near(12, 0, 9) }] : [], fires: [near(8, 0, 5)], engine: { at: near(40 * Math.sin(turn), 30, 30), spool: 1, throttle: 1, boost: 1, speed: 120, air: 1 } };
  return {
    ears: { position: EARS, forward: [Math.sin(turn), 0, Math.cos(turn)], up: UP },
    mouth: EARS,
    noises: isStride ? [{ kind: 'footstep', position: near(0, 0, 0), strength: 1, wet: isCrowd, waterDepth: isCrowd ? 0.3 : 0, own: true, ground: 'gravel' }] : [],
    rivers: [], jets: [], falls: [],
    limbsInWater: isCrowd ? WET_LIMBS.map((limb, index) => ({ limb, position: near(index * 0.3, 0, 0.2), under: 0.3, waterDepth: 0.5, speed: 6 + Math.sin(now * 9 + index), crossing: isStride ? 'in' : null })) : [],
    giants: isCrowd ? [near(30, 0, 25), near(-28, 0, 30)].map((position) => ({ position, steps: isGiantStride ? [{ kind: 'lands' as const, at: position, ground: 'sand' as const, waterDepth: 2 }] : [], wading: 12, shed: 1 })) : [],
    ship: isCrowd ? ship : NO_SHIP,
    water: near(3, 0, 4),
    pouring: isCrowd ? { at: near(-10, 0, 12), flow: 1 } : null,
    cave: isCrowd ? { hush: 0.4, hertz: 500 } : null,
    echo: isCrowd ? { dry: 0.6, wet: 0.5 } : null,
    whales: WHALES.map(({ lengthMetres }, index) => ({ at: near(60 * Math.cos(index * 2), 70, 60 * Math.sin(index * 2)), lengthMetres })),
    walls: { openness: 1, opening: UP, behindWalls: [...WHALES.map(() => 0), 0, 0] },
    ground: 'gravel',
    windAt: () => (isCrowd ? [16, 0, 5] : [3, 0, 1]),
    windOver: () => (isCrowd ? [16, 0, 5] : [3, 0, 1]),
    shrines: isCrowd ? [shrineOn({ foot: near(6, 0, -5), ahead: [0, 0, 1] })] : [],
    meeting: null,
    snowfall: isCrowd ? 1 : 0,
    bats: isCrowd && tick % 12 === 0 ? [{ at: near(2, 2, 3), pitch: 1, loud: 1 }] : [],
  };
}

const conduct = (sound: Sound, crowd: Crowd) => (tick: number): void => {
  sound.score(listeningAt(tick * STEP, crowd));
  sound.update(scapeAt(tick, crowd), STEP);
  sound.play();
};

export async function renderCrowd(crowd: Crowd, seconds: number): Promise<{ readonly channels: readonly Float32Array[]; readonly note: readonly number[] }> {
  const context = new OfflineAudioContext(2, RATE * seconds, RATE);
  const listen = conduct(createSound(new AbortController().signal, RECORDINGS, context, () => true), crowd);
  for (let tick = 0; tick < Math.floor(seconds / STEP) - 1; tick++) {
    void context.suspend((Math.round((tick * STEP * RATE) / QUANTUM) * QUANTUM) / RATE).then(() => {
      listen(tick);
      return context.resume();
    });
  }
  const recorded = await context.startRendering();
  const channels = [recorded.getChannelData(0), recorded.getChannelData(1)];
  const peakOf = (second: number): number => Math.max(...channels.map((side) => side.subarray(second * RATE, (second + 1) * RATE).reduce((most, value) => Math.max(most, Math.abs(value)), 0)));
  return { channels, note: Array.from({ length: seconds }, (_, second) => peakOf(second)) };
}

export async function playCrowd(crowd: Crowd): Promise<void> {
  const context = openEars();
  await context.resume();
  const listen = conduct(createSound(new AbortController().signal, RECORDINGS, context, () => true), crowd);
  let ticks = 0;
  const frame = (): void => {
    for (const due = context.currentTime / STEP; ticks < due; ticks++) listen(ticks);
    requestAnimationFrame(frame);
  };
  frame();
}
