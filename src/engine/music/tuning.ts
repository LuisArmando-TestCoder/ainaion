/** @central The notes of the world. Every pitch is a whole number of steps above the A that the whales sing from, and STEPS gives each step a pure ratio, the same five the whale choir uses among them, so the music and the whales are always in tune. A pitch between two steps is bent from the nearest one; `evenPitch` finds the bent pitch that sounds as on a piano, for old pieces that wander through every key. */
export const TUNING = { rootHertz: 55, stepsPerOctave: 12 } as const;

export const PITCH_CLASSES = ['A', 'Bb', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#'] as const;
export type PitchClass = (typeof PITCH_CLASSES)[number];

export type Pitches = readonly [number, ...number[]];

const STEPS = [1, 16 / 15, 9 / 8, 6 / 5, 5 / 4, 4 / 3, 45 / 32, 3 / 2, 8 / 5, 5 / 3, 9 / 5, 15 / 8] as const;

export const classOf = (pitch: number): PitchClass => PITCH_CLASSES[((pitch % TUNING.stepsPerOctave) + TUNING.stepsPerOctave) % TUNING.stepsPerOctave]!;

export function hertzOf(pitch: number): number {
  const step = Math.round(pitch);
  const octave = Math.floor(step / TUNING.stepsPerOctave);
  return TUNING.rootHertz * 2 ** (octave + (pitch - step) / TUNING.stepsPerOctave) * STEPS[step - octave * TUNING.stepsPerOctave]!;
}

export const evenPitch = (step: number): number => 2 * step - TUNING.stepsPerOctave * Math.log2(hertzOf(step) / TUNING.rootHertz);

export function ladder(notes: readonly PitchClass[], from: number, rungs: number): readonly number[] {
  const found: number[] = [];
  for (let pitch = from; found.length < rungs; pitch++) if (notes.includes(classOf(pitch))) found.push(pitch);
  return found;
}

export function nearestAmong(pitch: number, notes: readonly PitchClass[]): number {
  for (let away = 0; away < TUNING.stepsPerOctave; away++) {
    if (notes.includes(classOf(pitch - away))) return pitch - away;
    if (notes.includes(classOf(pitch + away))) return pitch + away;
  }
  return pitch;
}

export const sharedNotes = (one: readonly PitchClass[], other: readonly PitchClass[]): readonly PitchClass[] => one.filter((note) => other.includes(note));

export function sounding([first, ...others]: readonly number[]): Pitches | null {
  return first === undefined ? null : [first, ...others];
}

export function voicing(harmony: readonly PitchClass[], from: number, apart: number): readonly number[] {
  return harmony.reduce<readonly number[]>((tones, note) => {
    const lowest = tones.length === 0 ? from : tones.at(-1)! + apart;
    return [...tones, ladder([note], lowest, 1)[0]!];
  }, []);
}
