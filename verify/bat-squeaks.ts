/** @central Hears the red bats through the game's own sound code: one squeak and one footfall alone in the caves, to compare how long each hangs in the air, or a while of bats flying at the being, to listen to. The note is how loud each second is. scripts/verify-squeaks.mjs runs it in a browser. */
import { caveEchoOf } from '../src/app/audio/cave-voice.ts';
import type { HeardSqueak } from '../src/app/audio/bat-voice.ts';
import { NO_SHIP } from '../src/app/audio/ship-voice.ts';
import { RECORDINGS } from '../src/app/audio/music/recordings.ts';
import { createSound } from '../src/app/audio/sound.ts';
import { createBats } from '../src/engine/life/index.ts';
import type { Noise } from '../src/engine/physics/index.ts';
import { chamberNamed, planCave, PLANET, WHALES } from '../src/engine/world/index.ts';

const RATE = 48000;
const QUANTUM = 128;
const STEP = 1 / 30;
const STRUCK = 90;
const FOOTFALL: Noise = { kind: 'footstep', position: [0, 0, 1], strength: 1, wet: false, ground: 'rock', waterDepth: -1, own: true };
const SQUEAK: HeardSqueak = { at: [0, 1.6, 3], pitch: 1, loud: 1 };

export type Heard = 'squeak' | 'footfall' | 'bats' | 'nothing';

export async function recordBats(heard: Heard, seconds: number): Promise<{ readonly channels: readonly Float32Array[]; readonly note: readonly number[] }> {
  const context = new OfflineAudioContext(2, RATE * seconds, RATE);
  const sound = createSound(new AbortController().signal, RECORDINGS, context, () => true);
  const { places, gallery } = planCave();
  const eye = places.find(({ chamber }) => chamber === chamberNamed('lagoon'))!.at;
  const seen = { eye, being: eye, depth: chamberNamed('lagoon'), square: 0, pool: undefined };
  const bats = createBats({ clearMetres: (_from, _way, most) => most });
  const listen = (tick: number): void => {
    if (heard === 'bats') bats.step({ feet: [0, 0, 0], ahead: [0, 0, 1], speed: 0 }, STEP);
    const squeaks = heard === 'bats' ? bats.squeaks() : heard === 'squeak' && tick === STRUCK ? [SQUEAK] : [];
    const noises = heard === 'footfall' && tick === STRUCK ? [FOOTFALL] : [];
    sound.update({ ears: { position: [0, 1.6, 0], forward: [0, 0, 1], up: [0, 1, 0] }, mouth: [0, 1.6, 900], noises, bats: squeaks, limbsInWater: [], giants: [], ship: NO_SHIP, pouring: null, rivers: [], jets: [], falls: [], shrines: [], meeting: null, snowfall: 0, cave: null, echo: caveEchoOf(seen, gallery), water: null, whales: WHALES.map(({ lengthMetres }) => ({ at: [0, -90 * PLANET.radius, 0] as const, lengthMetres })), walls: { openness: 0, opening: [0, 1, 0], behindWalls: WHALES.map(() => 1) }, ground: 'rock', windAt: () => [0, 0, 0], windOver: () => [0, 0, 0] }, STEP);
  };
  for (let tick = 0; tick < Math.floor(seconds / STEP) - 1; tick++) {
    void context.suspend((Math.round((tick * STEP * RATE) / QUANTUM) * QUANTUM) / RATE).then(() => {
      listen(tick);
      return context.resume();
    });
  }
  const recorded = await context.startRendering();
  const channels = [recorded.getChannelData(0), recorded.getChannelData(1)];
  const from = STRUCK * STEP;
  const note = Array.from({ length: Math.floor(seconds - from) }, (_, second) => {
    const energy = channels.reduce((sum, side) => sum + side.subarray((from + second) * RATE, (from + second + 1) * RATE).reduce((own, value) => own + value * value, 0), 0);
    return Math.sqrt(energy / (2 * RATE));
  });
  return { channels, note };
}
