/** @central Hears whether the caves ring: the same footfall over and over, first on the land, then deep in the caves, then on through the border into the white rooms, played through the game's own sound code. What is left in the air after each footfall says how much the place gives back. scripts/verify-ring.mjs runs it in a browser. */
import { caveEchoOf } from '../src/app/audio/cave-voice.ts';
import { NO_SHIP } from '../src/app/audio/ship-voice.ts';
import { RECORDINGS } from '../src/app/audio/music/recordings.ts';
import { createSound } from '../src/app/audio/sound.ts';
import type { Noise } from '../src/engine/physics/index.ts';
import { planCave, PLANET, WHALES } from '../src/engine/world/index.ts';

const RATE = 48000;
const QUANTUM = 128;
const STEP = 1 / 30;
const STRIDE = 2;
const TAIL = [0.7, 1.7] as const;
const SECONDS = 40;
const LEGS = { land: 6, deep: 14, metresPerSecond: 1.6 } as const;

export interface Footfall {
  readonly place: 'land' | 'caves' | 'border';
  readonly metresPast: number;
  readonly left: number;
}

export async function recordRing(): Promise<{ readonly channels: readonly Float32Array[]; readonly note: readonly Footfall[] }> {
  const context = new OfflineAudioContext(2, RATE * SECONDS, RATE);
  const sound = createSound(new AbortController().signal, RECORDINGS, context, () => true);
  const { gallery } = planCave();
  const pastAt = (seconds: number): number => -18 + (seconds - LEGS.deep) * LEGS.metresPerSecond;
  const placeAt = (seconds: number): Footfall['place'] => (seconds < LEGS.land ? 'land' : seconds < LEGS.deep ? 'caves' : 'border');
  const listen = (tick: number): void => {
    const seconds = tick * STEP;
    const eye = [gallery[0], gallery[1] + 1.6, gallery[2] + Math.max(-18, pastAt(seconds))] as const;
    const seen = placeAt(seconds) === 'land' ? undefined : { eye, being: eye, depth: 9, square: 0, pool: undefined };
    const noises: Noise[] = tick % Math.round(STRIDE / STEP) === 0 ? [{ kind: 'footstep', position: [0, 0, 1], strength: 1, wet: false, ground: 'rock', waterDepth: -1, own: true }] : [];
    sound.update({ ears: { position: [0, 1.6, 0], forward: [0, 0, 1], up: [0, 1, 0] }, mouth: [0, 1.6, 900], noises, bats: [], limbsInWater: [], giants: [], ship: NO_SHIP, pouring: null, rivers: [], jets: [], falls: [], shrines: [], meeting: null, snowfall: 0, cave: null, echo: caveEchoOf(seen, gallery), water: null, whales: WHALES.map(({ lengthMetres }) => ({ at: [0, -90 * PLANET.radius, 0] as const, lengthMetres })), walls: { openness: 0, opening: [0, 1, 0], behindWalls: WHALES.map(() => 1) }, ground: 'rock', windAt: () => [0, 0, 0], windOver: () => [0, 0, 0] }, STEP);
  };
  for (let tick = 0; tick < Math.floor(SECONDS / STEP) - 1; tick++) {
    void context.suspend((Math.round((tick * STEP * RATE) / QUANTUM) * QUANTUM) / RATE).then(() => {
      listen(tick);
      return context.resume();
    });
  }
  const recorded = await context.startRendering();
  const channels = [recorded.getChannelData(0), recorded.getChannelData(1)];
  const note = Array.from({ length: SECONDS / STRIDE - 1 }, (_, index): Footfall => {
    const at = index * STRIDE;
    const [first, last] = TAIL.map((seconds) => Math.floor((at + seconds) * RATE)) as [number, number];
    const left = Math.sqrt(channels.reduce((sum, side) => sum + side.subarray(first, last).reduce((own, value) => own + value * value, 0), 0) / (2 * (last - first)));
    return { place: placeAt(at), metresPast: pastAt(at), left };
  });
  return { channels, note };
}
