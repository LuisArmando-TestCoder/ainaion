/** @central The ragas of the world: which notes a singer may use and how they are treated. `up` holds the notes of a rising line and `down` those of a falling one, written as Indian singers name them: S r R g G m M P d D n N, where a small letter is the lower form of a note, except that M is the raised fourth. `strong` are the vadi and the samvadi, the two notes a phrase may rest on until it comes home to Sa. `sways` are the notes that swing slowly when they are held. */
import { classOf, type PitchClass, PITCH_CLASSES, TUNING } from './tuning.ts';

const SWARAS = ['S', 'r', 'R', 'g', 'G', 'm', 'M', 'P', 'd', 'D', 'n', 'N'] as const;
export type Swara = (typeof SWARAS)[number];

export interface Raga {
  readonly up: readonly Swara[];
  readonly down: readonly Swara[];
  readonly strong: readonly [vadi: Swara, samvadi: Swara];
  readonly sways: readonly Swara[];
}

const BHUPALI = ['S', 'R', 'G', 'P', 'D'] as const;
const KAFI = ['S', 'R', 'g', 'm', 'P', 'D', 'n'] as const;
const YAMAN = ['S', 'R', 'G', 'M', 'P', 'D', 'N'] as const;
const DHANI = ['S', 'g', 'm', 'P', 'n'] as const;

export const RAGAS = {
  bhupali: { up: BHUPALI, down: BHUPALI, strong: ['G', 'D'], sways: [] },
  deshkar: { up: BHUPALI, down: BHUPALI, strong: ['D', 'G'], sways: [] },
  durga: { up: ['S', 'R', 'm', 'P', 'D'], down: ['S', 'R', 'm', 'P', 'D'], strong: ['m', 'S'], sways: [] },
  hansadhwani: { up: ['S', 'R', 'G', 'P', 'N'], down: ['S', 'R', 'G', 'P', 'N'], strong: ['S', 'P'], sways: [] },
  yaman: { up: YAMAN, down: YAMAN, strong: ['G', 'N'], sways: [] },
  megh: { up: ['S', 'R', 'm', 'P', 'n'], down: ['S', 'R', 'm', 'P', 'n'], strong: ['m', 'S'], sways: ['R'] },
  malkauns: { up: ['S', 'g', 'm', 'd', 'n'], down: ['S', 'g', 'm', 'd', 'n'], strong: ['m', 'S'], sways: ['g'] },
  dhani: { up: DHANI, down: DHANI, strong: ['g', 'n'], sways: [] },
  bageshree: { up: ['S', 'R', 'g', 'm', 'D', 'n'], down: KAFI, strong: ['m', 'S'], sways: [] },
  bhimpalasi: { up: DHANI, down: KAFI, strong: ['m', 'S'], sways: [] },
  kafi: { up: KAFI, down: KAFI, strong: ['P', 'S'], sways: [] },
  darbari: { up: ['S', 'R', 'g', 'm', 'P', 'd', 'n'], down: ['S', 'R', 'g', 'm', 'P', 'd', 'n'], strong: ['R', 'P'], sways: ['g', 'd'] },
  bhairav: { up: ['S', 'r', 'G', 'm', 'P', 'd', 'N'], down: ['S', 'r', 'G', 'm', 'P', 'd', 'N'], strong: ['d', 'r'], sways: ['r', 'd'] },
  khamaj: { up: ['S', 'G', 'm', 'P', 'D', 'N'], down: ['S', 'R', 'G', 'm', 'P', 'D', 'n'], strong: ['G', 'P'], sways: [] },
  charukeshi: { up: ['S', 'R', 'G', 'm', 'P', 'd', 'n'], down: ['S', 'R', 'G', 'm', 'P', 'd', 'n'], strong: ['P', 'S'], sways: [] },
  bhairavi: { up: ['S', 'r', 'g', 'm', 'P', 'd', 'n'], down: ['S', 'r', 'g', 'm', 'P', 'd', 'n'], strong: ['m', 'S'], sways: ['g'] },
  vibhas: { up: ['S', 'r', 'G', 'P', 'd'], down: ['S', 'r', 'G', 'P', 'd'], strong: ['d', 'r'], sways: ['r', 'd'] },
} as const satisfies Record<string, Raga>;

export type RagaName = keyof typeof RAGAS;

export interface Singing {
  readonly raga: RagaName;
  readonly sa: PitchClass;
}

export const noteOf = (sa: PitchClass, swara: Swara): PitchClass => classOf(PITCH_CLASSES.indexOf(sa) + SWARAS.indexOf(swara));
export const notesOf = (sa: PitchClass, swaras: readonly Swara[]): readonly PitchClass[] => swaras.map((swara) => noteOf(sa, swara));

export function droneOf({ raga, sa }: Singing): readonly [other: PitchClass, sa: PitchClass] {
  const { up, down }: Raga = RAGAS[raga];
  return [noteOf(sa, [...up, ...down].includes('P') ? 'P' : 'm'), sa];
}

export const octavesOf = (note: PitchClass, from: number, to: number): readonly number[] =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, index) => from + index).filter((pitch) => classOf(pitch) === note);

export const pitchesOf = (sa: PitchClass, swaras: readonly Swara[], from: number, to: number): readonly number[] =>
  notesOf(sa, swaras).flatMap((note) => octavesOf(note, from, to)).sort((one, other) => one - other);

export const OCTAVE = TUNING.stepsPerOctave;
