/** @central A giant to listen to: it passes the ears at a distance, over land and through water, played through the game's own sound code into a recording. scripts/listen-giants.mjs runs it in a browser and writes the file. */
import { NO_SHIP } from '../src/app/audio/ship-voice.ts';
import giantBytes from '../assets/giant.bin';
import { RECORDINGS } from '../src/app/audio/music/recordings.ts';
import { createSound } from '../src/app/audio/sound.ts';
import { giantSpeed, parseGiant } from '../src/engine/life/index.ts';
import { add, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createGiants, createRippleField } from '../src/engine/physics/index.ts';
import { buildPlanet, groundKindAt, PLANET, surfaceRadius, TERRAIN, WORLD_SEED } from '../src/engine/world/index.ts';

const RATE = 48000;
const QUANTUM = 128;
const STEP = 1 / 60;
const EARS_ASIDE = 70;
const EARS_ABOVE = 2;
const LAND_FIRST = 62;
const ENOUGH_WATER = 30;

export async function recordGiantWalk(seconds: number): Promise<{ readonly channels: readonly Float32Array[]; readonly note: readonly string[] }> {
  const context = new OfflineAudioContext(2, RATE * seconds, RATE);
  const sound = createSound(new AbortController().signal, RECORDINGS, context, () => true);
  const planet = buildPlanet(WORLD_SEED);
  const giants = createGiants(parseGiant(giantBytes), planet, [0, 1, 0], createRippleField());
  const [giant] = giants.each;
  const still = (): Vec3 => [0, 0, 0];
  const { route } = giant!;
  const isWet = (metres: number): boolean => surfaceRadius(planet, route.at(metres).up) < PLANET.radius + TERRAIN.seaLevel;
  let shore = LAND_FIRST;
  while (!(isWet(shore) && isWet(shore + ENOUGH_WATER)) && shore < route.metres) shore += 1;
  const start = shore - LAND_FIRST;
  while (giant!.travelled() < start) giants.step(STEP, 0, still, []);
  const halfway = route.at(start + (giantSpeed * seconds) / 2);
  const beside = normalize(add(halfway.up, scale(halfway.right, EARS_ASIDE / surfaceRadius(planet, halfway.up))));
  const position = scale(beside, surfaceRadius(planet, beside) + EARS_ABOVE);
  const note: string[] = [];
  const listen = (): void => {
    giants.step(STEP, context.currentTime, still, [position]);
    const heard = giants.heard();
    heard[0]!.steps.forEach(({ kind, ground, waterDepth }) => note.push(`${context.currentTime.toFixed(1)} s ${kind} ${waterDepth > 0 ? `in ${waterDepth.toFixed(1)} m of water` : `on ${ground}`}`));
    sound.update({ ears: { position, forward: scale(halfway.right, -1), up: beside }, mouth: position, noises: [], bats: [], limbsInWater: [], ship: NO_SHIP, giants: heard, whales: [], walls: { openness: 1, opening: beside, behindWalls: heard.map(() => 0) }, pouring: null, rivers: [], jets: [], falls: [], shrines: [], meeting: null, snowfall: 0, cave: null, echo: null, water: null, ground: groundKindAt(planet, beside), windAt: still, windOver: still }, STEP);
  };
  const ticks = Math.floor(seconds / STEP) - 1;
  for (let tick = 0; tick < ticks; tick++) {
    const at = (Math.round((tick * STEP * RATE) / QUANTUM) * QUANTUM) / RATE;
    void context.suspend(at).then(() => {
      listen();
      return context.resume();
    });
  }
  const recorded = await context.startRendering();
  return { channels: [recorded.getChannelData(0), recorded.getChannelData(1)], note };
}
