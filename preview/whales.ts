/** @central A page to listen to the whales outside the world: they drift over a listener, and sliders bring them nearer or put walls around the ears. It plays the same sound code as the world. */
import { hear } from '../src/app/audio/placing.ts';
import { CALL_KINDS, type CallKind, type SungCall, swellAt } from '../src/app/audio/whale-calls.ts';
import { naturalHertz, noteNear, whaleVoice } from '../src/app/audio/whale-choir.ts';
import { hearWhales, type HeardWhale } from '../src/app/audio/whale-loudness.ts';
import { createWhaleSound, type WhaleSound } from '../src/app/audio/whale-sound.ts';
import { type Vec3 } from '../src/engine/math/index.ts';
import { WHALES } from '../src/engine/world/index.ts';

const SPAN = 1500;
const DRIFT_METRES_PER_SECOND = 11;
const LONGEST_FRAME = 0.1;
const GAME_LEVEL = 0.6;
const EARS: Vec3 = [0, 0, 0];
const WALL = { openHertz: 18000, shutHertz: 240, shutLevel: 0.35, narrows: 0.85, followSeconds: 0.15 };
const COLOURS = ['#8fd6ff', '#ffc2a1', '#a9f0c4', '#e3b6ff'];
const STARTS = [-260, 120, -640, 520];
const HEIGHTS = [165, 205, 250, 300];
const LENGTHS = WHALES.map((whale) => whale.lengthMetres);
const CALL_SECONDS = 5.5;
const RING_SECONDS = 3;
const BODY = new Path2D('M50 1C40-9 22-12 4-10C-14-8-28-3-40-1C-44-6-50-9-56-8C-53-4-51-1-50 1C-52 3-54 6-57 9C-50 10-44 7-40 3C-26 8-4 11 14 10C30 10 44 8 50 1Z');
const FIN = new Path2D('M20 7C14 14 6 22-6 26C-2 18 4 12 8 8Z');

interface Singing {
  readonly call: SungCall;
  readonly since: number;
}

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = byId<HTMLCanvasElement>('sky');
const pen = canvas.getContext('2d')!;
const play = byId<HTMLButtonElement>('play');
const near = byId<HTMLInputElement>('near');
const walls = byId<HTMLInputElement>('walls');
const real = byId<HTMLAudioElement>('real');
const stars = Array.from({ length: 130 }, (_, index) => ({ x: (index * 0.61803) % 1, y: (index * index * 0.1373) % 1, size: 0.5 + ((index * 7) % 5) * 0.22 }));

let audio: { readonly context: AudioContext; readonly sound: WhaleSound; readonly barriers: { readonly tone: BiquadFilterNode; readonly level: GainNode }[] } | null = null;
let seconds = 0;
let last: number | null = null;
const singing = new Map<number, Singing>();

const heightScale = (): number => 1.9 - 1.6 * (Number(near.value) / 100);
const shut = (): number => Number(walls.value) / 100;

function whalesNow(): readonly HeardWhale[] {
  return LENGTHS.map((lengthMetres, index) => {
    const x = ((STARTS[index]! + seconds * DRIFT_METRES_PER_SECOND + SPAN * 100 + SPAN / 2) % SPAN) - SPAN / 2;
    return { at: [x, HEIGHTS[index]! * heightScale(), -40], lengthMetres };
  });
}

function openAudio(): NonNullable<typeof audio> {
  const context = new AudioContext();
  const master = new GainNode(context, { gain: GAME_LEVEL });
  master.connect(context.destination);
  const barriers: { tone: BiquadFilterNode; level: GainNode }[] = [];
  const sound = createWhaleSound(context, master, LENGTHS, (_, voice) => {
    const tone = new BiquadFilterNode(context, { type: 'lowpass', frequency: WALL.openHertz, Q: 0 });
    const level = new GainNode(context);
    voice.connect(tone).connect(level);
    barriers.push({ tone, level });
    return level;
  });
  hear(context, { position: EARS, forward: [0, 0, -1], up: [0, 1, 0] }, 0);
  return { context, sound, barriers };
}

function hearThrough(frameSeconds: number): void {
  if (audio?.context.state !== 'running') return;
  const { context, sound, barriers } = audio;
  const closed = shut();
  barriers.forEach(({ tone, level }) => {
    tone.frequency.setTargetAtTime(WALL.openHertz * (WALL.shutHertz / WALL.openHertz) ** closed, context.currentTime, WALL.followSeconds);
    level.gain.setTargetAtTime(1 - (1 - WALL.shutLevel) * closed, context.currentTime, WALL.followSeconds);
  });
  const call = sound.update(whalesNow().map((whale) => ({ ...whale, heardFrom: [whale.at[0] * (1 - WALL.narrows * closed), whale.at[1], whale.at[2]] })), EARS, frameSeconds);
  if (call) singing.set(call.whale, { call, since: seconds });
}

function drawWhale(index: number, whale: HeardWhale, loudness: number, x: number, y: number, metre: number): void {
  const voice = singing.get(index);
  const share = voice ? (seconds - voice.since) / voice.call.seconds : 1;
  const swell = voice && share < 1 ? swellAt(voice.call.kind, share) : 0;
  const size = (whale.lengthMetres * metre) / 107;
  pen.save();
  pen.translate(x, y + Math.sin(seconds * 0.7 + index * 2) * 3);
  if (voice && seconds - voice.since < voice.call.seconds + RING_SECONDS) {
    pen.strokeStyle = COLOURS[index]!;
    for (let ring = 0; ring < 3; ring++) {
      const age = ((seconds - voice.since) / RING_SECONDS + ring / 3) % 1;
      pen.globalAlpha = 0.5 * swell * (1 - age);
      pen.beginPath();
      pen.arc(size * 40, 0, 10 + age * 110 * (0.4 + loudness), 0, 2 * Math.PI);
      pen.stroke();
    }
  }
  pen.scale(size, size);
  pen.rotate(Math.sin(seconds * 0.5 + index) * 0.05);
  pen.fillStyle = COLOURS[index]!;
  pen.globalAlpha = 0.35 + 0.35 * loudness + 0.3 * swell;
  pen.fill(BODY);
  pen.globalAlpha *= 0.65;
  pen.fill(FIN);
  pen.restore();
}

function drawWalls(width: number, ground: number, metre: number): void {
  const closed = shut();
  const wall = Math.max(34, 60 * metre);
  pen.fillStyle = '#8b7f74';
  const tall = closed * 74;
  pen.fillRect(width / 2 - wall, ground - tall, 9, tall);
  pen.fillRect(width / 2 + wall - 9, ground - tall, 9, tall);
  const roof = Math.max(0, closed - 0.5) * 2 * wall;
  if (roof > 0) {
    pen.fillRect(width / 2 - wall, ground - tall, roof, 9);
    pen.fillRect(width / 2 + wall - roof, ground - tall, roof, 9);
  }
}

function draw(): void {
  const { clientWidth: width, clientHeight: height } = canvas;
  const ratio = Math.min(2, devicePixelRatio);
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  const sky = pen.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#071a1e');
  sky.addColorStop(1, '#1d5a5c');
  pen.fillStyle = sky;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = '#eafcf6';
  stars.forEach((star) => {
    pen.globalAlpha = 0.25 + star.size * 0.35;
    pen.fillRect(star.x * width, star.y * height * 0.8, star.size, star.size);
  });
  pen.globalAlpha = 1;
  const ground = height - 44;
  const metre = Math.max(width / 1050, 0.62);
  const upward = (ground - 40) / 600;
  const whales = whalesNow();
  const heard = hearWhales(whales, EARS);
  whales.forEach((whale, index) => drawWhale(index, whale, heard[index]!.loudness, width / 2 + whale.at[0] * metre, ground - 20 - whale.at[1] * upward, metre));
  pen.fillStyle = '#0b2526';
  pen.beginPath();
  pen.moveTo(0, ground + 14);
  pen.quadraticCurveTo(width / 2, ground - 14, width, ground + 14);
  pen.lineTo(width, height);
  pen.lineTo(0, height);
  pen.fill();
  drawWalls(width, ground, metre);
  pen.fillStyle = '#eafcf6';
  pen.beginPath();
  pen.arc(width / 2, ground - 27, 5, 0, 2 * Math.PI);
  pen.fill();
  pen.fillRect(width / 2 - 4, ground - 21, 8, 21);
}

function frame(milliseconds: number): void {
  const passed = last === null ? 0 : Math.min(LONGEST_FRAME, (milliseconds - last) / 1000);
  last = milliseconds;
  seconds += passed;
  hearThrough(passed);
  draw();
  requestAnimationFrame(frame);
}

function showPlaying(isPlaying: boolean): void {
  play.textContent = isPlaying ? 'Pause' : 'Listen';
}

async function start(): Promise<void> {
  audio ??= openAudio();
  await audio.context.resume();
  showPlaying(true);
}

async function pause(): Promise<void> {
  await audio?.context.suspend();
  showPlaying(false);
}

async function singAlone(kind: CallKind): Promise<void> {
  real.pause();
  await start();
  const whales = whalesNow();
  const loudness = hearWhales(whales, EARS).map((heard) => heard.loudness);
  const whale = loudness.indexOf(Math.max(...loudness));
  const call: SungCall = { whale, kind, hertz: noteNear(naturalHertz(kind) * whaleVoice(LENGTHS[whale]!, whale).pitch, []), seconds: kind === 'wave' ? CALL_SECONDS * 1.7 : CALL_SECONDS, seed: Math.floor(seconds * 1000) };
  audio!.sound.sing(call);
  singing.set(whale, { call, since: seconds });
}

play.addEventListener('click', () => void (audio?.context.state === 'running' ? pause() : start()));
real.addEventListener('play', () => void pause());
CALL_KINDS.forEach((kind) => byId(`sing-${kind}`).addEventListener('click', () => void singAlone(kind)));
requestAnimationFrame(frame);
