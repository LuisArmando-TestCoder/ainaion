/** @central Decides which song sounds and carries one into the next, out of the songs it is made with. A new song waits until its place has held for a moment, then enters on a bar line of the old one at another pace, so their rhythms cross. While both sound they only use the notes they share, and the old one loses its lightest notes first until nothing of it is left. `step` returns the notes that fall due soon, in seconds of the music's own clock, which runs faster when he hurries. */
import { barSeconds, FOUR, type Pace, placeOfBar, TICKS } from './meter.ts';
import type { Mood } from './mood.ts';
import { NO_SWELLS, type Note, scoreBar, type Swells } from './score.ts';
import { rehearseNext } from './singer.ts';
import type { Song } from './song.ts';
import { type PitchClass, sharedNotes } from './tuning.ts';

export const CONDUCTOR = {
  aheadSeconds: 0.4,
  startsInSeconds: 0.6,
  settlesSeconds: 3,
  urgentSettlesSeconds: 0.25,
  entersAt: 0.4,
} as const;

export interface TimedNote<Name extends string> extends Pick<Note, 'voice' | 'pitches' | 'strength' | 'vibrato' | 'isLast' | 'touch' | 'sung'> {
  readonly part: number;
  readonly song: Name;
  readonly at: number;
  readonly seconds: number;
  readonly bar: number;
  readonly mood: Mood;
}

export interface PartHeard<Name extends string> {
  readonly id: number;
  readonly song: Name;
  readonly pace: Pace;
  readonly presence: number;
}

export interface Conducted<Name extends string> {
  readonly notes: readonly TimedNote<Name>[];
  readonly parts: readonly PartHeard<Name>[];
}

interface Part<Name extends string> {
  readonly id: number;
  readonly song: Name;
  readonly pace: Pace;
  readonly origin: number;
  nextBar: number;
  mood: Mood;
}

export interface Conductor<Name extends string> {
  readonly step: (now: number, wanted: Name, mood: Mood, swells?: Swells) => Conducted<Name>;
}

const unit = (value: number): number => Math.max(0, Math.min(1, value));

export const paceBeside = ({ paces }: Pick<Song, 'paces'>, other: Pace): Pace => paces.find((pace) => pace !== other)!;

export function createConductor<Name extends string>(songs: Readonly<Record<Name, Song>>): Conductor<Name> {
  let made = 0;
  let playing: Part<Name> | null = null;
  let entering: Part<Name> | null = null;
  let hoped: { readonly song: Name; readonly since: number } | null = null;

  const partOf = (song: Name, pace: Pace, origin: number, mood: Mood): Part<Name> => ({ id: ++made, song, pace, origin, nextBar: 0, mood });
  const blendedAt = (time: number): number => (entering ? unit((time - entering.origin) / (songs[entering.song].arrivesInBars * barSeconds(entering.pace))) : 0);
  const nextBarLine = ({ origin, pace }: Part<Name>, after: number): number => origin + Math.ceil((after - origin) / barSeconds(pace)) * barSeconds(pace);

  const change = (now: number, wanted: Name, mood: Mood): void => {
    if (!playing) {
      playing = partOf(wanted, songs[wanted].paces[0], now + CONDUCTOR.startsInSeconds, mood);
      return;
    }
    if (entering && now >= entering.origin && blendedAt(now) >= 1) [playing, entering] = [entering, null];
    const last = entering ?? playing;
    if (last.song === wanted) {
      hoped = null;
      return;
    }
    if (hoped?.song !== wanted) hoped = { song: wanted, since: now };
    const { isUrgent = false } = songs[wanted];
    if (now - hoped.since < (isUrgent ? CONDUCTOR.urgentSettlesSeconds : CONDUCTOR.settlesSeconds)) return;
    if (entering && !(isUrgent && now >= entering.origin)) return;
    if (entering) playing = entering;
    entering = partOf(wanted, paceBeside(songs[wanted], playing.pace), nextBarLine(playing, now + CONDUCTOR.aheadSeconds), mood);
    hoped = null;
  };

  const dueFrom = (part: Part<Name>, now: number, mood: Mood, swells: Swells, bridge: readonly PitchClass[] | undefined): readonly TimedNote<Name>[] => {
    const seconds = barSeconds(part.pace);
    const tick = seconds / TICKS;
    const due: TimedNote<Name>[] = [];
    part.nextBar = Math.max(part.nextBar, Math.ceil((now - part.origin) / seconds - 1e-6));
    for (let start = part.origin + part.nextBar * seconds; start < now + CONDUCTOR.aheadSeconds; start = part.origin + part.nextBar * seconds) {
      if (part.nextBar % FOUR === 0) part.mood = mood;
      const isLeaving = part === playing && entering !== null;
      const isBridging = isLeaving ? start >= entering!.origin - 1e-6 : part === entering && part.nextBar < FOUR;
      const lost = isLeaving ? blendedAt(start) : 0;
      scoreBar(songs[part.song], part.nextBar, part.mood, swells, isBridging ? bridge : undefined).forEach((note) => {
        if (note.weight < lost) return;
        const { voice, pitches, strength, vibrato, isLast, touch, sung } = note;
        due.push({ voice, pitches, strength, ...(vibrato && { vibrato }), ...(isLast && { isLast }), ...(touch && { touch }), ...(sung && { sung }), part: part.id, song: part.song, at: start + note.tick * tick, seconds: note.ticks * tick, bar: seconds, mood: part.mood });
      });
      part.nextBar += 1;
    }
    return due;
  };

  return {
    step: (now, wanted, mood, swells = NO_SWELLS) => {
      change(now, wanted, mood);
      const bridge = entering && sharedNotes(songs[playing!.song].scale, songs[entering.song].scale);
      const parts = [playing!, ...(entering ? [entering] : [])];
      const blended = blendedAt(now);
      rehearseNext([{ song: songs[wanted], theme: 0 }, ...parts.map(({ song, nextBar }) => ({ song: songs[song], theme: placeOfBar(nextBar).theme + 1 }))]);
      return {
        notes: parts.flatMap((part) => dueFrom(part, now, mood, swells, bridge ?? undefined)),
        parts: parts.map(({ id, song, pace }, index) => ({ id, song, pace, presence: index === 1 ? CONDUCTOR.entersAt + (1 - CONDUCTOR.entersAt) * blended : 1 - blended })),
      };
    },
  };
}
