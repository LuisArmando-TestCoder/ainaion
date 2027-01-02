import { length, type Vec3 } from '../../engine/math/index.ts';
import { type GiantHeard, type LimbInWater, type Noise, WET_LIMBS } from '../../engine/physics/index.ts';
import { createRng, type Rng } from '../../engine/rng/index.ts';
import type { Duet } from '../../game/duet.ts';
import type { SongName } from '../../game/songs.ts';
import type { Told } from '../../game/told.ts';
import { type GroundKind, type RiverFalling, type RiverHeard, type Shrine, WHALES } from '../../engine/world/index.ts';
import { audible, SPATIAL } from './falloff.ts';
import { createFinalMix, createRoom, type FinalMix, noiseLevelAt, openEars } from './final-mix.ts';
import { easeListening, type Ears, GLIDE_SECONDS, hear, moveTo, placedAt } from './placing.ts';
import { createChimeVoice } from './chime-voice.ts';
import { createDuetSound } from './duet-sound.ts';
import { createSnowChimeVoice } from './snow-chime-voice.ts';
import { placeFarSound } from './far-sound.ts';
import { createGiantVoice } from './giant-voice.ts';
import { renderWater } from './bubbles.ts';
import { createBatVoice, type HeardSqueak } from './bat-voice.ts';
import { type CaveAir, CAVE_VOICE } from './cave-voice.ts';
import { createEnclosedEcho, type EchoMix, HALL_ECHO } from './enclosed-echo.ts';
import { createFallVoices } from './fall-voices.ts';
import { createJetVoice, type JetHeard } from './jet-voice.ts';
import { createRiverVoice } from './river-voice.ts';
import { type Pouring, POURING, pouringLevels } from './pouring-voice.ts';
import { type Burst, burstsFor, grainsOf, isStep, type Softness, splashesAround, WIND_OVER } from './voices.ts';
import { DRY_LIMB, limbSound, DEEP_TONE, dropLanding, splash, toneAt, WATER_STEPS, type WaterSound } from './water-voice.ts';
import { type HeardWhale } from './whale-loudness.ts';
import { worldFor } from './music/mix.ts';
import { createWorkshop } from './music/blend.ts';
import { createMusic } from './music/music.ts';
import { createOldPieces, type Recordings } from './music/old-pieces.ts';
import { createShipVoice, type ShipHeard } from './ship-voice.ts';
import { createWhaleSound } from './whale-sound.ts';
import { heardFrom, type Muffled, type Surroundings, throughWalls, WALL_SOUND, windThroughWalls } from './walls.ts';
import { LONGEST_TRAVEL_SECONDS, travelSeconds, WIND_VOICE, windRing, windVoice } from './wind-voice.ts';

export interface Soundscape {
  readonly ears: Ears;
  readonly mouth: Vec3;
  readonly noises: readonly Noise[];
  readonly limbsInWater: readonly LimbInWater[];
  readonly giants: readonly GiantHeard[];
  readonly ship: ShipHeard;
  readonly water: Vec3 | null;
  readonly pouring: Pouring | null;
  readonly rivers: readonly RiverHeard[];
  readonly jets: readonly JetHeard[];
  readonly falls: readonly RiverFalling[];
  readonly cave: CaveAir | null;
  readonly echo: EchoMix | null;
  readonly whales: readonly HeardWhale[];
  readonly walls: Surroundings;
  readonly ground: GroundKind;
  readonly windAt: (position: Vec3) => Vec3;
  readonly windOver: (position: Vec3) => Vec3;
  readonly shrines: readonly Shrine[];
  readonly meeting: Duet | null;
  readonly snowfall: number;
  readonly bats: readonly HeardSqueak[];
}

export interface Sound {
  readonly update: (scape: Soundscape, seconds: number) => void;
  readonly score: (listening: Told) => void;
  readonly play: () => void;
  readonly setMuted: (isMuted: boolean) => void;
  readonly slow: (openness: number) => void;
  readonly close: () => void;
  readonly output: FinalMix;
}

const NOISE_SECONDS = 2;
const NOISE_SEED = 11;
const GIANT_VOICES = 2;
const WIND_CHANGE_SECONDS = 1.5;
const GRAIN_SHARPNESS = 3;
export const NOISES = { most: 24, lingersSeconds: 0.6 } as const;
const STEEP_SLOPE = [0.54, 1.31].map((sharpness) => 20 * Math.log10(sharpness)) as [number, number];
const MASTER_LEVEL = 0.6;
export const SLOWED = { openHertz: 15000, softHertz: 420, slowestRate: 0.4, quietest: 0.7, followSeconds: 0.08 } as const;
const WORLD_FOLLOWS_SECONDS = 0.6;
const WATER = { hertz: 700, sharpness: 0.5, level: 0.22, swellHertz: 0.23, swellDepth: 0.4, fadeSeconds: 0.6 } as const;

function noiseBuffer(context: BaseAudioContext, random: Rng): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index++) samples[index] = noiseLevelAt(context.sampleRate) * (random() * 2 - 1);
  return buffer;
}

function placed(context: BaseAudioContext, fullMetres: number = SPATIAL.fullMetres): PannerNode {
  return placedAt(context, {
    panningModel: 'HRTF',
    distanceModel: 'inverse',
    refDistance: fullMetres,
    rolloffFactor: SPATIAL.rolloff,
    maxDistance: SPATIAL.farthestMetres,
  });
}

function startLoop(context: BaseAudioContext, noise: AudioBuffer, offset: number): AudioBufferSourceNode {
  const source = context.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  source.start(0, offset);
  return source;
}

export function createSound(signal: AbortSignal, recordings: Recordings, context: BaseAudioContext = openEars(), isHeard = (): boolean => context.state === 'running'): Sound {
  const random = createRng(NOISE_SEED);
  const noise = noiseBuffer(context, random);
  const output = createFinalMix(context);
  easeListening(context);
  const master = context.createGain();
  master.gain.value = MASTER_LEVEL;
  const world = context.createGain();
  const air = context.createGain();
  const steps = context.createGain();
  world.connect(master);
  air.connect(master);
  steps.connect(master);
  const softening = new BiquadFilterNode(context, { type: 'lowpass', frequency: SLOWED.openHertz, Q: 0.4 });
  const slowing = context.createGain();
  const dry = context.createGain();
  const sent = new GainNode(context, { gain: 0 });
  const ringing = context.createGain();
  const echo = createEnclosedEcho(context, ringing);
  master.connect(dry).connect(softening).connect(slowing).connect(output.world);
  master.connect(sent).connect(echo.input);
  ringing.connect(softening);
  const ringOff = (mix: EchoMix | null, now: number): void => {
    if (mix) echo.open();
    dry.gain.setTargetAtTime(mix?.dry ?? 1, now, HALL_ECHO.followSeconds);
    sent.gain.setTargetAtTime(mix?.wet ?? 0, now, HALL_ECHO.followSeconds);
  };
  const scored = context.createGain();
  const musicSoftening = new BiquadFilterNode(context, { type: 'lowpass', frequency: SLOWED.openHertz, Q: 0.4 });
  scored.connect(musicSoftening).connect(output.music);
  const workshop = createWorkshop(context);
  const music = createMusic(context, scored, noise, workshop);
  const oldPieces = createOldPieces(context, scored, recordings);
  const duet = createDuetSound(context, scored, noise, workshop);
  const loops: AudioBufferSourceNode[] = [];
  const loopOf = (offset = 0): AudioBufferSourceNode => {
    const loop = startLoop(context, noise, offset);
    loops.push(loop);
    return loop;
  };
  const wallAround = (): { readonly into: AudioNode; readonly out: AudioNode; readonly set: (muffled: Muffled, now: number) => void } => {
    const tone = new BiquadFilterNode(context, { type: 'lowpass', frequency: WALL_SOUND.openHertz, Q: 0.3 });
    const level = new GainNode(context);
    tone.connect(level);
    return {
      into: tone,
      out: level,
      set: ({ hertz, level: loudness }, now) => {
        tone.frequency.setTargetAtTime(hertz, now, WALL_SOUND.followSeconds);
        level.gain.setTargetAtTime(loudness, now, WALL_SOUND.followSeconds);
      },
    };
  };
  const windWalls = wallAround();
  windWalls.out.connect(air);
  const whaleWalls = WHALES.map(wallAround);
  const whaleSound = createWhaleSound(context, world, WHALES.map((whale) => whale.lengthMetres), (whale, voice) => {
    voice.connect(whaleWalls[whale]!.into);
    return whaleWalls[whale]!.out;
  });
  const hearWhales = ({ whales, walls, ears, mouth }: Soundscape, seconds: number, now: number): void => {
    whaleWalls.forEach((wall, index) => wall.set(throughWalls(walls.behindWalls[index]!), now));
    whaleSound.update(whales.map((whale, index) => ({ ...whale, heardFrom: heardFrom(whale.at, mouth, walls.behindWalls[index]!, walls.opening) })), ears.position, seconds);
  };

  const lapping = new BiquadFilterNode(context, { type: 'bandpass', frequency: WATER.hertz, Q: WATER.sharpness });
  const swell = new GainNode(context, { gain: 1 });
  const swellRate = new OscillatorNode(context, { frequency: WATER.swellHertz });
  const swellDepth = new GainNode(context, { gain: WATER.swellDepth });
  swellRate.connect(swellDepth).connect(swell.gain);
  swellRate.start();
  const waterLevel = new GainNode(context, { gain: 0 });
  const waterPlace = placed(context);
  const waterTravel = new DelayNode(context, { maxDelayTime: LONGEST_TRAVEL_SECONDS });
  loopOf().connect(lapping).connect(swell).connect(waterLevel).connect(waterTravel).connect(waterPlace).connect(world);

  const rumbleTone = new BiquadFilterNode(context, { type: 'lowpass', frequency: WIND_VOICE.rumbleHertz, Q: 0.7 });
  const rumbleLevel = new GainNode(context, { gain: 0 });
  loopOf().connect(rumbleTone).connect(rumbleLevel).connect(windWalls.into);
  const whistleTone = new BiquadFilterNode(context, { type: 'bandpass', frequency: 400, Q: WIND_VOICE.whistleSharpness });
  const whistleLevel = new GainNode(context, { gain: 0 });
  loopOf().connect(whistleTone).connect(whistleLevel).connect(windWalls.into);
  const rustles = Array.from({ length: WIND_VOICE.ringSources }, () => {
    const tone = new BiquadFilterNode(context, { type: 'bandpass', frequency: WIND_OVER.sand.hertz, Q: WIND_OVER.sand.sharpness });
    const level = new GainNode(context, { gain: 0 });
    const travel = new DelayNode(context, { maxDelayTime: LONGEST_TRAVEL_SECONDS });
    const place = placed(context, WIND_VOICE.ringMetres);
    loopOf(random() * NOISE_SECONDS).connect(tone).connect(level).connect(travel).connect(place).connect(windWalls.into);
    return { tone, level, travel, place };
  });
  const follow = (param: AudioParam, value: number, now: number, seconds: number = WIND_VOICE.followSeconds): void => void param.setTargetAtTime(value, now, seconds);
  const blow = (scape: Soundscape, now: number): void => {
    const { openness, opening } = scape.walls;
    windWalls.set(windThroughWalls(openness), now);
    const here = windVoice(length(scape.windAt(scape.mouth)), scape.ground);
    follow(rumbleTone.frequency, here.rumbleHertz, now);
    follow(rumbleLevel.gain, here.rumbleLevel, now);
    follow(whistleTone.frequency, here.whistleHertz, now);
    follow(whistleLevel.gain, here.whistleLevel, now);
    windRing(scape.mouth, scape.ears.forward).forEach((spot, index) => {
      const rustle = rustles[index]!;
      const voice = windVoice(length(scape.windOver(spot)), scape.ground);
      follow(rustle.tone.frequency, voice.hissHertz, now, WIND_CHANGE_SECONDS);
      follow(rustle.tone.Q, voice.hissSharpness, now, WIND_CHANGE_SECONDS);
      follow(rustle.level.gain, voice.hissLevel, now);
      follow(rustle.travel.delayTime, travelSeconds(spot, scape.ears.position), now);
      moveTo(rustle.place, heardFrom(spot, scape.mouth, 1 - openness, opening), now);
    });
  };

  const wake = (): void => void (context instanceof AudioContext && context.state !== 'running' && context.state !== 'closed' && context.resume());
  window.addEventListener('keydown', wake, { signal });
  window.addEventListener('pointerdown', wake, { signal });
  window.addEventListener('pointerup', wake, { signal });
  document.addEventListener('visibilitychange', wake, { signal });

  const pour = (sound: Pick<WaterSound, 'bubbles' | 'slap'>, start: number, into: AudioNode): void => {
    if (sound.bubbles.length === 0 && !sound.slap) return;
    const samples = renderWater(context.sampleRate, sound.bubbles, sound.slap, random);
    const buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.copyToChannel(samples, 0);
    const source = new AudioBufferSourceNode(context, { buffer });
    const level = new GainNode(context, { gain: WATER_STEPS.level });
    source.connect(level).connect(into);
    source.start(start);
  };

  const wading = WET_LIMBS.map(() => {
    const tone = new BiquadFilterNode(context, { type: 'bandpass', frequency: WATER_STEPS.swishHertz, Q: 0.7 });
    const level = new GainNode(context, { gain: 0 });
    const bass = new BiquadFilterNode(context, { type: 'lowshelf', frequency: DEEP_TONE.bassHertz });
    const middle = new BiquadFilterNode(context, { type: 'peaking', frequency: DEEP_TONE.middleHertz, Q: DEEP_TONE.middleSharpness });
    const place = placed(context);
    loopOf(random() * NOISE_SECONDS).connect(tone).connect(level).connect(bass);
    bass.connect(middle).connect(place).connect(world);
    return { tone, level, bass, middle, place, wetness: DRY_LIMB };
  });
  const wade = (limbs: readonly LimbInWater[], ears: Vec3, isPouring: boolean, seconds: number, now: number): void => {
    limbs.forEach((limb, index) => {
      const voice = wading[index]!;
      const { sound, wetness } = limbSound(limb, voice.wetness, seconds, random, !isPouring);
      voice.wetness = wetness;
      const timbre = toneAt(limb.waterDepth);
      moveTo(voice.place, limb.position, now);
      follow(voice.bass.gain, timbre.bassDecibels, now, GLIDE_SECONDS);
      follow(voice.middle.gain, timbre.middleDecibels, now, GLIDE_SECONDS);
      follow(voice.level.gain, sound.swishLevel, now, GLIDE_SECONDS);
      follow(voice.tone.frequency, sound.swishHertz, now, GLIDE_SECONDS);
      pour(sound, now + travelSeconds(limb.position, ears), voice.bass);
    });
  };

  const pouringPlace = placed(context, POURING.fullMetres);
  pouringPlace.connect(world);
  const pouringBand = (type: BiquadFilterType, frequency: number, Q: number): GainNode => {
    const level = new GainNode(context, { gain: 0 });
    loopOf(random() * NOISE_SECONDS).connect(new BiquadFilterNode(context, { type, frequency, Q })).connect(level).connect(pouringPlace);
    return level;
  };
  const rush = pouringBand('bandpass', POURING.rushHertz, POURING.rushSharpness);
  const hiss = pouringBand('bandpass', POURING.hissHertz, POURING.hissSharpness);
  const hushTone = new BiquadFilterNode(context, { type: 'bandpass', frequency: 600, Q: CAVE_VOICE.sharpness });
  const hush = new GainNode(context, { gain: 0 });
  loopOf(random() * NOISE_SECONDS).connect(hushTone).connect(hush).connect(world);
  const hearCave = (air: CaveAir | null, now: number): void => {
    hush.gain.setTargetAtTime(air?.hush ?? 0, now, CAVE_VOICE.followSeconds);
    if (air) hushTone.frequency.setTargetAtTime(air.hertz, now, CAVE_VOICE.followSeconds);
  };
  const spill = (pouring: Pouring | null, now: number): void => {
    const levels = pouringLevels(pouring);
    follow(rush.gain, levels.rush, now, POURING.followSeconds);
    follow(hiss.gain, levels.hiss, now, POURING.followSeconds);
    if (pouring) moveTo(pouringPlace, pouring.at, now);
  };

  const giants = Array.from({ length: GIANT_VOICES }, () => {
    const voice = createGiantVoice(context, noise, random);
    const wall = wallAround();
    wall.out.connect(air);
    return { voice, wall, place: placeFarSound(context, voice, wall.into) };
  });
  const tread = ({ giants: heard, whales, walls, mouth, ears }: Soundscape, seconds: number, now: number): void =>
    giants.slice(0, heard.length).forEach(({ voice, wall, place }, index) => {
      const giant = heard[index]!;
      const behind = walls.behindWalls[whales.length + index]!;
      wall.set(throughWalls(behind), now);
      place.move(heardFrom(giant.position, mouth, behind, walls.opening), ears.position, now);
      voice.hear(giant, seconds);
    });

  const rise = (gain: AudioParam, level: number, from: number, rises: number): void => {
    gain.setValueAtTime(rises > 0 ? 0 : level, from);
    if (rises > 0) gain.linearRampToValueAtTime(level, from + rises);
  };
  const softened = ({ hertz }: Softness, place: AudioNode): AudioNode => {
    const lowpass = (Q: number): BiquadFilterNode => new BiquadFilterNode(context, { type: 'lowpass', frequency: hertz, Q });
    const [first, second] = [lowpass(STEEP_SLOPE[0]), lowpass(STEEP_SLOPE[1])];
    first.connect(second).connect(place);
    return first;
  };
  const strike = (burst: Burst, now: number, ears: AudioNode): void => {
    const place = burst.soft ? softened(burst.soft, ears) : ears;
    const rises = burst.soft?.risesInSeconds ?? 0;
    const source = context.createBufferSource();
    source.buffer = noise;
    const body = new BiquadFilterNode(context, { type: burst.filter, frequency: burst.hertz, Q: 0.8 });
    body.frequency.exponentialRampToValueAtTime(burst.endHertz, now + burst.seconds);
    const envelope = context.createGain();
    rise(envelope.gain, burst.level, now, rises);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + burst.seconds);
    source.connect(body).connect(envelope).connect(place);
    source.start(now, random() * (NOISE_SECONDS - burst.seconds), burst.seconds);
    grainsOf(burst, random).forEach((grain) => {
      const crackle = context.createBufferSource();
      crackle.buffer = noise;
      const tone = new BiquadFilterNode(context, { type: 'bandpass', frequency: grain.hertz, Q: GRAIN_SHARPNESS });
      const snap = context.createGain();
      rise(snap.gain, burst.grains.level * burst.level, now + grain.delay, Math.min(rises, burst.grains.seconds / 3));
      snap.gain.exponentialRampToValueAtTime(0.0001, now + grain.delay + burst.grains.seconds);
      crackle.connect(tone).connect(snap).connect(place);
      crackle.start(now + grain.delay, random() * (NOISE_SECONDS - burst.grains.seconds), burst.grains.seconds);
    });
  };

  const noisesSounding = createRoom(NOISES.most);
  const hearNoise = (heard: Noise, ears: Vec3): void => {
    const bursts = burstsFor(heard);
    const loudness = Math.max(splashesAround(heard) ? heard.strength : 0, ...bursts.map((burst) => burst.level));
    if (!audible(heard.position, ears, loudness)) return;
    const start = context.currentTime + travelSeconds(heard.position, ears);
    if (!noisesSounding.admits(context.currentTime, start + NOISES.lingersSeconds)) return;
    const place = placed(context);
    place.positionX.value = heard.position[0];
    place.positionY.value = heard.position[1];
    place.positionZ.value = heard.position[2];
    place.connect(heard.own ? steps : isStep(heard) ? air : world);
    bursts.forEach((burst) => strike(burst, start, place));
    if (splashesAround(heard)) pour(heard.kind === 'drip' ? dropLanding(heard.strength, heard.waterDepth, random) : splash(heard.strength, heard.waterDepth, random), start, place);
  };

  const shipVoice = createShipVoice(context, noise, random, world);
  const worldRinging = context.createGain();
  worldRinging.connect(echo.input);
  const chimeVoice = createChimeVoice(context, world, { ...echo, input: worldRinging });
  const snowChimes = createSnowChimeVoice(context, { dry: world, wet: worldRinging }, echo);
  const batVoice = createBatVoice(context, world);
  const fallVoices = createFallVoices(context, noise, world);
  const riverVoice = createRiverVoice(context, noise, random, world);
  const jetVoice = createJetVoice(context, noise, random, world);
  let song: SongName = 'snow';
  let slowed = 0;
  return {
    output,
    update: (scape, seconds) => {
      if (!isHeard()) return;
      const now = context.currentTime;
      hear(context, scape.ears, now);
      waterLevel.gain.setTargetAtTime(scape.water ? WATER.level : 0, now, WATER.fadeSeconds);
      if (scape.water) {
        moveTo(waterPlace, scape.water, now);
        waterTravel.delayTime.setTargetAtTime(travelSeconds(scape.water, scape.ears.position), now, WATER.fadeSeconds);
      }
      hearWhales(scape, seconds, now);
      blow(scape, now);
      spill(scape.pouring, now);
      fallVoices.hear(scape.falls, scape.ears.position, now);
      riverVoice.hear(scape.rivers, scape.ears.position, now);
      jetVoice.hear(scape.jets, scape.ears.position, seconds, now);
      hearCave(scape.cave, now);
      ringOff(scape.echo, now);
      wade(scape.limbsInWater, scape.ears.position, scape.pouring !== null, seconds, now);
      tread(scape, seconds, now);
      duet.hear(scape.meeting, scape.ears.position);
      chimeVoice.hear(scape.shrines, scape.ears.position, scape.windAt, seconds);
      snowChimes.hear({ snowfall: scape.snowfall, windSpeed: length(scape.windAt(scape.mouth)), song }, scape.ears.position, seconds);
      batVoice.hear(scape.bats, scape.ears.position);
      shipVoice.hear(scape.ship, scape.ears, seconds);
      scape.noises.forEach((heard) => hearNoise(heard, scape.ears.position));
    },
    score: (listening) => {
      const levels = worldFor(listening);
      song = listening.song;
      follow(world.gain, levels.world, context.currentTime, WORLD_FOLLOWS_SECONDS);
      follow(worldRinging.gain, levels.world, context.currentTime, WORLD_FOLLOWS_SECONDS);
      follow(air.gain, levels.air, context.currentTime, WORLD_FOLLOWS_SECONDS);
      follow(steps.gain, levels.steps, context.currentTime, WORLD_FOLLOWS_SECONDS);
      follow(musicSoftening.frequency, SLOWED.openHertz * (SLOWED.softHertz / SLOWED.openHertz) ** (listening.song === 'laboratory' ? 0 : slowed), context.currentTime, SLOWED.followSeconds);
      duet.sing(listening.duet);
      music.listen(listening);
      oldPieces.hear(listening);
    },
    play: () => {
      if (isHeard()) music.play(oldPieces.isSounding() ? 1 : 0);
    },
    setMuted: (isMuted) => {
      scored.gain.setTargetAtTime(isMuted ? 0 : 1, context.currentTime, GLIDE_SECONDS);
      master.gain.setTargetAtTime(isMuted ? 0 : MASTER_LEVEL, context.currentTime, GLIDE_SECONDS);
      ringing.gain.setTargetAtTime(isMuted ? 0 : 1, context.currentTime, GLIDE_SECONDS);
    },
    slow: (openness) => {
      if (openness === slowed) return;
      slowed = openness;
      const now = context.currentTime;
      follow(softening.frequency, SLOWED.openHertz * (SLOWED.softHertz / SLOWED.openHertz) ** openness, now, SLOWED.followSeconds);
      follow(slowing.gain, 1 + (SLOWED.quietest - 1) * openness, now, SLOWED.followSeconds);
      loops.forEach((loop) => follow(loop.playbackRate, 1 + (SLOWED.slowestRate - 1) * openness, now, SLOWED.followSeconds));
    },
    close: () => void (context instanceof AudioContext && context.close()),
  };
}
