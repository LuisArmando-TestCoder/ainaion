import type { BreathState } from '../../engine/body/breath.ts';
import { createRng, type Rng } from '../../engine/rng/rng.ts';
import { breathVoice } from './breath-voice.ts';
import { gainUnder, OPEN, stepSidechain } from './sidechain.ts';

export interface Hit {
  readonly strength: number;
  readonly heavy: boolean;
}

export interface Sound {
  readonly update: (breath: BreathState, hits: readonly Hit[], seconds: number) => void;
  readonly toggleMute: () => void;
}

const NOISE_SECONDS = 2;
const NOISE_SEED = 11;
const GLIDE_SECONDS = 0.03;
const MASTER_LEVEL = 0.6;
const STEP = { hertz: 420, heavyHertz: 180, seconds: 0.09, heavySeconds: 0.22, level: 0.5 } as const;

function noiseBuffer(context: AudioContext, random: Rng): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index++) samples[index] = random() * 2 - 1;
  return buffer;
}

export function createSound(): Sound {
  const context = new AudioContext();
  const random = createRng(NOISE_SEED);
  const noise = noiseBuffer(context, random);
  const master = context.createGain();
  master.gain.value = MASTER_LEVEL;
  master.connect(context.destination);

  const source = context.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const throat = context.createBiquadFilter();
  throat.type = 'bandpass';
  const airflow = context.createGain();
  airflow.gain.value = 0;
  const ducking = context.createGain();
  source.connect(throat).connect(airflow).connect(ducking).connect(master);
  source.start();

  const wake = (): void => void context.resume();
  window.addEventListener('keydown', wake);
  window.addEventListener('pointerdown', wake);

  const thud = (hit: Hit): void => {
    const now = context.currentTime;
    const burst = context.createBufferSource();
    burst.buffer = noise;
    const body = context.createBiquadFilter();
    body.type = 'lowpass';
    body.frequency.value = hit.heavy ? STEP.heavyHertz : STEP.hertz;
    const envelope = context.createGain();
    const seconds = hit.heavy ? STEP.heavySeconds : STEP.seconds;
    envelope.gain.setValueAtTime(STEP.level * hit.strength, now);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    burst.connect(body).connect(envelope).connect(master);
    burst.start(now, random() * (NOISE_SECONDS - seconds), seconds);
  };

  let sidechain = OPEN;
  let muted = false;
  return {
    update: (breath, hits, seconds) => {
      if (context.state !== 'running') return;
      const now = context.currentTime;
      const voice = breathVoice(breath);
      sidechain = stepSidechain(sidechain, hits.map((hit) => hit.strength), seconds);
      airflow.gain.setTargetAtTime(voice.loudness, now, GLIDE_SECONDS);
      throat.frequency.setTargetAtTime(voice.brightness, now, GLIDE_SECONDS);
      throat.Q.setTargetAtTime(voice.sharpness, now, GLIDE_SECONDS);
      ducking.gain.setTargetAtTime(gainUnder(sidechain), now, GLIDE_SECONDS / 6);
      hits.forEach(thud);
    },
    toggleMute: () => {
      muted = !muted;
      master.gain.setTargetAtTime(muted ? 0 : MASTER_LEVEL, context.currentTime, GLIDE_SECONDS);
    },
  };
}
