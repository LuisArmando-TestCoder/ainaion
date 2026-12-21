import type { BreathState } from '../../engine/body/breath.ts';
import type { Vec3 } from '../../engine/math/vec3.ts';
import type { Noise } from '../../engine/physics/noises.ts';
import { createRng, type Rng } from '../../engine/rng/rng.ts';
import { BREATH_VOICE, breathVoice } from './breath-voice.ts';
import { audible, SPATIAL } from './falloff.ts';
import { gainUnder, OPEN, stepSidechain } from './sidechain.ts';
import { burstFor, grainsOf, WIND_OVER } from './voices.ts';
import type { GroundKind } from '../../engine/world/ground-kind.ts';

export interface Ears {
  readonly position: Vec3;
  readonly forward: Vec3;
  readonly up: Vec3;
}

export interface Soundscape {
  readonly ears: Ears;
  readonly breath: BreathState;
  readonly mouth: Vec3;
  readonly noises: readonly Noise[];
  readonly water: Vec3 | null;
  readonly ground: GroundKind;
}

export interface Sound {
  readonly update: (scape: Soundscape, seconds: number) => void;
  readonly toggleMute: () => void;
}

const NOISE_SECONDS = 2;
const NOISE_SEED = 11;
const GLIDE_SECONDS = 0.03;
const WIND_CHANGE_SECONDS = 1.5;
const GRAIN_SHARPNESS = 3;
const MASTER_LEVEL = 0.6;
const WATER = { hertz: 700, sharpness: 0.5, level: 0.22, swellHertz: 0.23, swellDepth: 0.4, fadeSeconds: 0.6 } as const;

function noiseBuffer(context: AudioContext, random: Rng): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index++) samples[index] = random() * 2 - 1;
  return buffer;
}

function placed(context: AudioContext, fullMetres: number = SPATIAL.fullMetres): PannerNode {
  return new PannerNode(context, {
    panningModel: 'HRTF',
    distanceModel: 'inverse',
    refDistance: fullMetres,
    rolloffFactor: SPATIAL.rolloff,
    maxDistance: SPATIAL.farthestMetres,
  });
}

function moveTo(panner: PannerNode, position: Vec3, now: number): void {
  panner.positionX.setTargetAtTime(position[0], now, GLIDE_SECONDS);
  panner.positionY.setTargetAtTime(position[1], now, GLIDE_SECONDS);
  panner.positionZ.setTargetAtTime(position[2], now, GLIDE_SECONDS);
}

function hear(context: AudioContext, ears: Ears, now: number): void {
  const { listener } = context;
  const set = (param: AudioParam, value: number): void => void param.setTargetAtTime(value, now, GLIDE_SECONDS);
  set(listener.positionX, ears.position[0]);
  set(listener.positionY, ears.position[1]);
  set(listener.positionZ, ears.position[2]);
  set(listener.forwardX, ears.forward[0]);
  set(listener.forwardY, ears.forward[1]);
  set(listener.forwardZ, ears.forward[2]);
  set(listener.upX, ears.up[0]);
  set(listener.upY, ears.up[1]);
  set(listener.upZ, ears.up[2]);
}

function loopOf(context: AudioContext, noise: AudioBuffer): AudioBufferSourceNode {
  const source = context.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  source.start();
  return source;
}

export function createSound(): Sound {
  const context = new AudioContext();
  const random = createRng(NOISE_SEED);
  const noise = noiseBuffer(context, random);
  const master = context.createGain();
  master.gain.value = MASTER_LEVEL;
  master.connect(context.destination);

  const rumbleCut = new BiquadFilterNode(context, { type: 'highpass', frequency: BREATH_VOICE.rumbleHertz });
  const throat = new BiquadFilterNode(context, { type: 'lowpass' });
  const mouth = new BiquadFilterNode(context, { type: 'peaking', frequency: BREATH_VOICE.mouthHertz, gain: BREATH_VOICE.mouthDecibels, Q: 1 });
  const airflow = new GainNode(context, { gain: 0 });
  const ducking = context.createGain();
  const breathPlace = placed(context, BREATH_VOICE.closeMetres);
  loopOf(context, noise).connect(rumbleCut).connect(throat).connect(mouth).connect(airflow).connect(ducking).connect(breathPlace).connect(master);

  const lapping = new BiquadFilterNode(context, { type: 'bandpass', frequency: WATER.hertz, Q: WATER.sharpness });
  const swell = new GainNode(context, { gain: 1 });
  const swellRate = new OscillatorNode(context, { frequency: WATER.swellHertz });
  const swellDepth = new GainNode(context, { gain: WATER.swellDepth });
  swellRate.connect(swellDepth).connect(swell.gain);
  swellRate.start();
  const waterLevel = new GainNode(context, { gain: 0 });
  const waterPlace = placed(context);
  loopOf(context, noise).connect(lapping).connect(swell).connect(waterLevel).connect(waterPlace).connect(master);

  const windBand = new BiquadFilterNode(context, { type: 'bandpass', frequency: WIND_OVER.sand.hertz, Q: WIND_OVER.sand.sharpness });
  const gust = new GainNode(context, { gain: 1 });
  const gustRate = new OscillatorNode(context, { frequency: WIND_OVER.sand.gustHertz });
  const gustDepth = new GainNode(context, { gain: WIND_OVER.sand.gustDepth });
  gustRate.connect(gustDepth).connect(gust.gain);
  gustRate.start();
  const windLevel = new GainNode(context, { gain: 0 });
  loopOf(context, noise).connect(windBand).connect(gust).connect(windLevel).connect(master);
  const blowOver = (ground: GroundKind, now: number): void => {
    const wind = WIND_OVER[ground];
    windBand.frequency.setTargetAtTime(wind.hertz, now, WIND_CHANGE_SECONDS);
    windBand.Q.setTargetAtTime(wind.sharpness, now, WIND_CHANGE_SECONDS);
    gustRate.frequency.setTargetAtTime(wind.gustHertz, now, WIND_CHANGE_SECONDS);
    gustDepth.gain.setTargetAtTime(wind.gustDepth, now, WIND_CHANGE_SECONDS);
    windLevel.gain.setTargetAtTime(wind.level, now, WIND_CHANGE_SECONDS);
  };

  const wake = (): void => void context.resume();
  window.addEventListener('keydown', wake);
  window.addEventListener('pointerdown', wake);

  const strike = (heard: Noise): void => {
    const now = context.currentTime;
    const burst = burstFor(heard);
    const source = context.createBufferSource();
    source.buffer = noise;
    const body = new BiquadFilterNode(context, { type: burst.filter, frequency: burst.hertz, Q: 0.8 });
    body.frequency.exponentialRampToValueAtTime(burst.endHertz, now + burst.seconds);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(burst.level, now);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + burst.seconds);
    const place = placed(context);
    place.positionX.value = heard.position[0];
    place.positionY.value = heard.position[1];
    place.positionZ.value = heard.position[2];
    source.connect(body).connect(envelope).connect(place).connect(master);
    source.start(now, random() * (NOISE_SECONDS - burst.seconds), burst.seconds);
    grainsOf(burst, random).forEach((grain) => {
      const crackle = context.createBufferSource();
      crackle.buffer = noise;
      const tone = new BiquadFilterNode(context, { type: 'bandpass', frequency: grain.hertz, Q: GRAIN_SHARPNESS });
      const snap = context.createGain();
      snap.gain.setValueAtTime(burst.grains.level * burst.level, now + grain.delay);
      snap.gain.exponentialRampToValueAtTime(0.0001, now + grain.delay + burst.grains.seconds);
      crackle.connect(tone).connect(snap).connect(place);
      crackle.start(now + grain.delay, random() * (NOISE_SECONDS - burst.grains.seconds), burst.grains.seconds);
    });
  };

  let sidechain = OPEN;
  let muted = false;
  return {
    update: (scape, seconds) => {
      if (context.state !== 'running') return;
      const now = context.currentTime;
      hear(context, scape.ears, now);
      const voice = breathVoice(scape.breath);
      sidechain = stepSidechain(sidechain, scape.noises.filter((heard) => heard.own).map((heard) => heard.strength), seconds);
      airflow.gain.setTargetAtTime(voice.loudness, now, GLIDE_SECONDS);
      throat.frequency.setTargetAtTime(voice.brightness, now, GLIDE_SECONDS);
      throat.Q.setTargetAtTime(voice.sharpness, now, GLIDE_SECONDS);
      ducking.gain.setTargetAtTime(gainUnder(sidechain), now, GLIDE_SECONDS / 6);
      moveTo(breathPlace, scape.mouth, now);
      waterLevel.gain.setTargetAtTime(scape.water ? WATER.level : 0, now, WATER.fadeSeconds);
      if (scape.water) moveTo(waterPlace, scape.water, now);
      blowOver(scape.ground, now);
      scape.noises.filter((heard) => audible(heard.position, scape.ears.position, burstFor(heard).level)).forEach(strike);
    },
    toggleMute: () => {
      muted = !muted;
      master.gain.setTargetAtTime(muted ? 0 : MASTER_LEVEL, context.currentTime, GLIDE_SECONDS);
    },
  };
}
