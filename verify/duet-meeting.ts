/** @central The two white giants to listen to: they meet in a windy meadow at dawn, everything but the air and the footsteps falls silent, they sing, and the world comes back. It runs the game's own sound code. `scripts/listen-duet.mjs` renders it in a browser. */
import { RECORDINGS } from '../src/app/audio/music/recordings.ts';
import { createSound } from '../src/app/audio/sound.ts';
import { NO_SHIP } from '../src/app/audio/ship-voice.ts';
import { DUET } from '../src/game/duet.ts';
import { type Listening, QUIET } from '../src/game/told.ts';
import { smoothstep, type Vec3 } from '../src/engine/math/index.ts';
import { PLANET, WHALES } from '../src/engine/world/index.ts';

const RATE = 48000;
const QUANTUM = 128;
const STEP = 1 / 60;
const MEETS_AT = 16;
const FOOTFALL_EVERY = 38;
const WIND: Vec3 = [5, 0, 2];
const FAR_AWAY: Vec3 = [0, -90 * PLANET.radius, 0];
const EARS: Vec3 = [0, PLANET.radius, 0];

const STANDS = { big: [18, PLANET.radius + 26, 42], little: [-3, PLANET.radius + 1.3, 4] } as const satisfies Record<string, Vec3>;

export async function recordDuet(seconds: number): Promise<{ readonly channels: readonly Float32Array[]; readonly note: null }> {
  const context = new OfflineAudioContext(2, RATE * seconds, RATE);
  const sound = createSound(new AbortController().signal, RECORDINGS, context, () => true);
  const windAt = (): Vec3 => WIND;
  const listen = (tick: number): void => {
    const now = tick * STEP;
    const secondsIn = now - MEETS_AT;
    const meeting = secondsIn >= 0 && secondsIn < DUET.seconds ? { ...STANDS, secondsIn } : null;
    const duet = smoothstep(0, 2, secondsIn) * (1 - smoothstep(DUET.seconds, DUET.seconds + 6, secondsIn));
    const listening: Listening = { ...QUIET, song: 'meadow', pace: 0.4, hours: { dawn: 1, noon: 0, dusk: 0, midnight: 0 }, duet };
    sound.score(listening);
    const isFootfall = tick % FOOTFALL_EVERY === 0;
    sound.update({ ears: { position: EARS, forward: [0, 0, 1], up: [0, 1, 0] }, mouth: EARS, noises: isFootfall ? [{ kind: 'footstep', position: [0, PLANET.radius - 1.6, 0], strength: 0.6, wet: false, waterDepth: 0, own: true, ground: 'grass' }] : [], bats: [], limbsInWater: [], ship: NO_SHIP, giants: [], whales: WHALES.map(({ lengthMetres }) => ({ at: FAR_AWAY, lengthMetres })), walls: { openness: 1, opening: [0, 1, 0], behindWalls: WHALES.map(() => 0) }, pouring: null, rivers: [], jets: [], falls: [], shrines: [], snowfall: 0, meeting, cave: null, echo: null, water: null, ground: 'grass', windAt, windOver: windAt }, STEP);
    sound.play();
  };
  for (let tick = 0; tick < Math.floor(seconds / STEP) - 1; tick++) {
    void context.suspend((Math.round((tick * STEP * RATE) / QUANTUM) * QUANTUM) / RATE).then(() => {
      listen(tick);
      return context.resume();
    });
  }
  const recorded = await context.startRendering();
  return { channels: [recorded.getChannelData(0), recorded.getChannelData(1)], note: null };
}
