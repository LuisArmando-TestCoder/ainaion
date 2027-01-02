/** @central How the two white giants sound when they sing to each other. duet.ts in engine/music writes the notes; here each singer gets a place in the world and an echo. The great one is a whale, a choir, a whistle and brass; the little one is the same without brass or anything low, much quieter. `hear` runs each step with where they stand and how long they have been singing, and `sing` sets how much of it is let through. */
import type { Vec3 } from '../../engine/math/index.ts';
import { hertzOf, RESTED_MOOD } from '../../engine/music/index.ts';
import { type Duet, type DuetNote, type DuetVoice, duetNotesBetween, type Singer } from '../../game/duet.ts';
import { createRng } from '../../engine/rng/index.ts';
import { createEnclosedEcho } from './enclosed-echo.ts';
import { placeFarSound } from './far-sound.ts';
import { MUSIC } from './music/music.ts';
import type { Workshop } from './music/blend.ts';
import { playBrass, playChoir, playMiddle } from './music/voices.ts';
import type { CallKind } from './whale-calls.ts';
import { WHALE_CHOIR } from './whale-choir.ts';
import { openingFor } from './whale-registers.ts';
import { createWhaleThroat } from './whale-sound.ts';

export const DUET_SOUND = {
  aheadSeconds: 0.4,
  followSeconds: 0.5,
  echoLevel: 0.55,
  levels: { big: 0.7, little: 0.12 } satisfies Record<Singer, number>,
  lowCuts: { big: 90, little: 700 } satisfies Record<Singer, number>,
  shares: { brass: 0.9, choir: 1.2, whale: 1, whistle: 0.3, cry: 0.6 } satisfies Record<DuetVoice, number>,
  echoes: { brass: 0, choir: 0.6, whale: 0.5, whistle: 0.7, cry: 0.8 } satisfies Record<DuetVoice, number>,
  whaleCalls: { big: 'arch', little: 'fall' } satisfies Record<Singer, CallKind>,
  seed: 415,
} as const;

const SINGERS = ['big', 'little'] as const satisfies readonly Singer[];

export interface DuetSound {
  readonly hear: (duet: Duet | null, ears: Vec3) => void;
  readonly sing: (share: number) => void;
}

export function createDuetSound(context: BaseAudioContext, into: AudioNode, noise: AudioBuffer, workshop: Workshop): DuetSound {
  const { aheadSeconds, followSeconds, echoLevel, levels, lowCuts, shares, echoes, whaleCalls, seed } = DUET_SOUND;
  const random = createRng(seed);
  const callThrough = createWhaleThroat(context, random);
  const gate = new GainNode(context, { gain: 0 });
  gate.connect(into);
  const ringing = new GainNode(context, { gain: echoLevel });
  ringing.connect(gate);
  const echo = createEnclosedEcho(context, ringing, MUSIC.echo);
  const singers = SINGERS.map((singer) => {
    const mouth = new BiquadFilterNode(context, { type: 'highpass', frequency: lowCuts[singer], Q: 0.5 });
    const output = new GainNode(context, { gain: levels[singer] });
    const sent = new BiquadFilterNode(context, { type: 'highpass', frequency: MUSIC.highFrom, Q: 0.5 });
    mouth.connect(output);
    sent.connect(new GainNode(context, { gain: levels[singer] })).connect(echo.input);
    return { singer, mouth, sent, place: placeFarSound(context, { output }, gate) };
  });
  let writtenTo = 0;

  const play = ({ singer, voice, seconds, pitches, strength }: DuetNote, at: number): void => {
    const { mouth, sent } = singers.find((each) => each.singer === singer)!;
    const throat = new GainNode(context, { gain: shares[voice] });
    throat.connect(mouth);
    throat.connect(new GainNode(context, { gain: echoes[voice] })).connect(sent);
    const struck = { at, seconds, pitches, strength, mood: RESTED_MOOD };
    const voices: Readonly<Record<DuetVoice, () => void>> = {
      brass: () => playBrass(context, throat, workshop.shapes, struck),
      choir: () => playChoir(context, throat, workshop, struck),
      whistle: () => playMiddle(context, throat, workshop, noise, struck),
      cry: () => playMiddle(context, throat, workshop, noise, struck),
      whale: () => callThrough({ whale: 0, kind: whaleCalls[singer], hertz: hertzOf(pitches[0]), seconds, seed: Math.floor(random() * 2 ** 32), opening: openingFor(seconds, WHALE_CHOIR.leapSemitones, 1, random) }, throat, at),
    };
    voices[voice]();
  };

  return {
    hear: (duet, ears) => {
      if (!duet) {
        writtenTo = 0;
        return;
      }
      echo.open();
      const now = context.currentTime;
      singers.forEach(({ singer, place }) => place.move(duet[singer], ears, now));
      const until = duet.secondsIn + aheadSeconds;
      duetNotesBetween(Math.max(writtenTo, duet.secondsIn), until).forEach((note) => play(note, now + note.at - duet.secondsIn));
      writtenTo = until;
    },
    sing: (share) => void gate.gain.setTargetAtTime(share, context.currentTime, followSeconds),
  };
}
