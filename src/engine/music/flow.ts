/** @central A small fluid that writes melodies. It solves the Navier-Stokes equations of a flow without compression in two dimensions, on a square whose sides join: the swirl of every cell is carried by the flow, spread by viscosity and stirred a little, and the velocity comes from the stream function of the swirl, so nothing ever piles up. Singers drift across the square with a steady wind, and the flow lifts and drops them. `linesOf` keeps their height, the shadow of a path in a plane on one upright line, with how the fluid pushed them sideways and how fast it moved. One flow lasts a whole theme, so each phrase finds the water that the phrase before it left behind. It is worked out once for a theme and remembered; `rehearse` does a small piece of that work in each picture before the theme begins, so no picture waits for it. */
import { hurried, type Patient } from '../math/index.ts';
import { createRng } from '../rng/rng.ts';

export const FLOW = {
  cells: 16,
  singers: 2,
  stepsPerPhrase: 32,
  phrases: 2,
  eddySize: [0.12, 0.24],
  stepsAtOnce: 4,
  settles: 60,
  relaxes: 8,
  overRelaxes: 1.6,
  remembers: 8,
} as const;

export interface Water {
  readonly eddies: number;
  readonly speed: number;
  readonly viscosity: number;
  readonly stirred: number;
}

export interface Flow {
  readonly step: () => void;
  readonly velocityAt: (x: number, y: number) => readonly [across: number, up: number];
  readonly energy: () => number;
  readonly leaks: () => number;
}

export interface Line {
  readonly heights: readonly number[];
  readonly pushes: readonly number[];
  readonly speeds: readonly number[];
}

const { cells } = FLOW;
const COUNT = cells * cells;
const SECONDS = 1 / FLOW.stepsPerPhrase;
const wrapped = (index: number): number => ((index % cells) + cells) % cells;
const cellAt = (column: number, row: number): number => wrapped(row) * cells + wrapped(column);
const NEIGHBOURS = Array.from({ length: COUNT }, (_, cell) => {
  const [column, row] = [cell % cells, Math.floor(cell / cells)];
  return [cellAt(column - 1, row), cellAt(column + 1, row), cellAt(column, row - 1), cellAt(column, row + 1)] as const;
});

function sampled(field: Float32Array, x: number, y: number): number {
  const [across, up] = [x * cells, y * cells];
  const [column, row] = [Math.floor(across), Math.floor(up)];
  const [right, above] = [across - column, up - row];
  const low = field[cellAt(column, row)]! * (1 - right) + field[cellAt(column + 1, row)]! * right;
  const high = field[cellAt(column, row + 1)]! * (1 - right) + field[cellAt(column + 1, row + 1)]! * right;
  return low * (1 - above) + high * above;
}

function eddiesFrom(seed: number, count: number): Float32Array {
  const random = createRng(seed);
  const swirl = new Float32Array(COUNT);
  const around = (away: number): number => away - Math.round(away);
  for (let eddy = 0; eddy < count; eddy++) {
    const [x, y] = [random(), random()];
    const size = FLOW.eddySize[0] + (FLOW.eddySize[1] - FLOW.eddySize[0]) * random();
    const turn = (eddy % 2 === 0 ? 1 : -1) * (0.6 + 0.4 * random());
    swirl.forEach((_, cell) => {
      const away = around((cell % cells) / cells - x) ** 2 + around(Math.floor(cell / cells) / cells - y) ** 2;
      swirl[cell]! += turn * Math.exp(-away / size ** 2);
    });
  }
  const mean = swirl.reduce((sum, value) => sum + value, 0) / COUNT;
  return swirl.map((value) => value - mean);
}

export function createFlow(seed: number, { eddies, speed, viscosity, stirred }: Water): Flow {
  let swirl = eddiesFrom(seed, eddies);
  const stream = new Float32Array(COUNT);
  const across = new Float32Array(COUNT);
  const up = new Float32Array(COUNT);
  const energy = (): number => across.reduce((sum, value, cell) => sum + value ** 2 + up[cell]! ** 2, 0) / COUNT;

  const follow = (rounds: number): void => {
    for (let round = 0; round < rounds; round++) {
      for (let cell = 0; cell < COUNT; cell++) {
        const [left, right, below, above] = NEIGHBOURS[cell]!;
        const wanted = (stream[left]! + stream[right]! + stream[below]! + stream[above]! + swirl[cell]! / COUNT) / 4;
        stream[cell]! += FLOW.overRelaxes * (wanted - stream[cell]!);
      }
    }
    for (let cell = 0; cell < COUNT; cell++) {
      const [left, right, below, above] = NEIGHBOURS[cell]!;
      across[cell] = ((stream[above]! - stream[below]!) * cells) / 2;
      up[cell] = ((stream[left]! - stream[right]!) * cells) / 2;
    }
  };

  follow(FLOW.settles);
  const scale = speed / Math.sqrt(energy());
  [swirl, stream, across, up].forEach((field) => field.forEach((value, cell) => (field[cell] = value * scale)));
  const stirring = swirl.slice();

  return {
    step: () => {
      const carried = new Float32Array(COUNT);
      for (let cell = 0; cell < COUNT; cell++) carried[cell] = sampled(swirl, (cell % cells) / cells - across[cell]! * SECONDS, Math.floor(cell / cells) / cells - up[cell]! * SECONDS);
      const spread = viscosity * SECONDS * COUNT;
      swirl = carried.map((value, cell) => {
        const [left, right, below, above] = NEIGHBOURS[cell]!;
        return value + spread * (carried[left]! + carried[right]! + carried[below]! + carried[above]! - 4 * value) + stirred * SECONDS * stirring[cell]!;
      });
      follow(FLOW.relaxes);
    },
    velocityAt: (x, y) => [sampled(across, x, y), sampled(up, x, y)],
    energy,
    leaks: () => Math.max(...across.map((_, cell) => {
      const [left, right, below, above] = NEIGHBOURS[cell]!;
      return Math.abs(((across[right]! - across[left]! + up[above]! - up[below]!) * cells) / 2);
    })),
  };
}

type Phrases = readonly (readonly Line[])[];

function* driftedPatiently(seed: number, water: Water): Patient<Phrases> {
  const flow = createFlow(seed, water);
  const singers = Array.from({ length: FLOW.singers }, (_, singer) => ({ x: 0, y: (singer + 0.5) / FLOW.singers }));
  const look = (): readonly (readonly [height: number, push: number, speed: number])[] =>
    singers.map(({ x, y }) => {
      const [across, up] = flow.velocityAt(x, y);
      return [y, across, Math.hypot(across, up)];
    });
  const phrases: (readonly Line[])[] = [];
  while (phrases.length < FLOW.phrases) {
    const seen = [look()];
    for (let step = 0; step < FLOW.stepsPerPhrase; step++) {
      if (step % FLOW.stepsAtOnce === 0) yield;
      singers.forEach((singer) => {
        const [across, up] = flow.velocityAt(singer.x, singer.y);
        singer.x += (1 + across) * SECONDS;
        singer.y += up * SECONDS;
      });
      flow.step();
      seen.push(look());
    }
    phrases.push(singers.map((_, singer): Line => ({ heights: seen.map((moment) => moment[singer]![0]), pushes: seen.map((moment) => moment[singer]![1]), speeds: seen.map((moment) => moment[singer]![2]) })));
  }
  return phrases;
}

const keyOf = (seed: number, water: Water): string => `${seed} ${Object.values(water).join(' ')}`;
const remembered = new Map<string, Phrases>();
let rehearsing: { readonly key: string; readonly work: Patient<Phrases> } | null = null;

function remember(key: string, phrases: Phrases): Phrases {
  remembered.delete(key);
  remembered.set(key, phrases);
  if (remembered.size > FLOW.remembers) remembered.delete(remembered.keys().next().value!);
  return phrases;
}

const workOn = (key: string, seed: number, water: Water): Patient<Phrases> => (rehearsing?.key === key ? rehearsing.work : driftedPatiently(seed, water));

export function rehearse(seed: number, water: Water): 'known' | 'rehearsing' {
  const key = keyOf(seed, water);
  if (remembered.has(key)) return 'known';
  const work = workOn(key, seed, water);
  rehearsing = { key, work };
  const { done, value } = work.next();
  if (!done) return 'rehearsing';
  remember(key, value);
  rehearsing = null;
  return 'known';
}

export function linesOf(seed: number, water: Water, phrase: number): readonly Line[] {
  const key = keyOf(seed, water);
  const phrases = remembered.get(key) ?? hurried(workOn(key, seed, water));
  if (rehearsing?.key === key) rehearsing = null;
  return remember(key, phrases)[phrase % FLOW.phrases]!;
}
