/** @central Towering clouds a planet can ask for in its recipe, under `clouds`. A cumulus is a heap of balls that carry smaller balls, so it is built that way: towers of heaps that lean and narrow upwards, puffs budding on their upper sides, and a low rolling deck between them. `heapsOf` places them from the seed and `depthsIn` measures them once into a shell around the whole planet: at every spot, how many metres inside a cloud it lies, or how many metres of clear air there are before the next one. Every fine measure grows with the clouds, by `sizeOf`, so large clouds are not small ones smeared out. The graphics card adds the finest curls and the light. Where `partsOver` says one, no cloud stands, and towards it they grow fewer. Without `clouds` a planet keeps the thin layer of clouds.wgsl.ts. */
import type { Patient } from '../math/patience.ts';
import { add, anyPerpendicular, cross, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { gradientNoise3, hash3, smoothstep } from './noise.ts';

export interface Cloudscape {
  readonly bottom: number;
  readonly top: number;
  readonly towers: { readonly apart: number; readonly share: number; readonly tall: readonly [number, number]; readonly stout: readonly [number, number]; readonly leans: number };
  readonly deck: { readonly apart: number; readonly share: number; readonly tall: readonly [number, number]; readonly stout: readonly [number, number] };
  readonly thickness: number;
  readonly partsOver?: (up: Vec3, seed: number) => number;
}

export const SUNSET_TOWERS: Cloudscape = {
  bottom: 72,
  top: 200,
  towers: { apart: 68, share: 0.58, tall: [38, 116], stout: [17, 27], leans: 0.35 },
  deck: { apart: 28, share: 0.62, tall: [6, 20], stout: [13, 22] },
  thickness: 0.32,
};

export const SEA_OF_CLOUDS: Cloudscape = {
  bottom: 72,
  top: 200,
  towers: { apart: 66, share: 0.56, tall: [44, 124], stout: [19, 33], leans: 0.35 },
  deck: { apart: 25, share: 1.1, tall: [10, 26], stout: [15, 24] },
  thickness: 0.32,
};

export const CLOUD_SHELL = {
  across: 384,
  layers: 32,
  insideMetres: 10,
  clearMetres: 40,
} as const;

const PLAIN_STOUT = 17.5;

export const sizeOf = ({ deck: { stout: [least, most] } }: Pick<Cloudscape, 'deck'>): number => (least + most) / 2 / PLAIN_STOUT;

export interface ShellRange {
  readonly insideMetres: number;
  readonly clearMetres: number;
}

export function rangeOf(cloudscape: Pick<Cloudscape, 'deck'>): ShellRange {
  const size = sizeOf(cloudscape);
  return { insideMetres: CLOUD_SHELL.insideMetres * size, clearMetres: CLOUD_SHELL.clearMetres * size };
}

const PUFFS = { each: 9, size: [0.36, 0.6], lowest: -0.25, sunkIn: 0.82, sticksOut: 0.5 } as const;
const HEAPS = { step: 0.62, narrowsTo: 0.5, flat: 0.8 } as const;
const GATHERING = { frequency: 0.0085, softness: 0.22 } as const;
const SALT = 7300;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export interface Ball {
  readonly at: Vec3;
  readonly radius: number;
  readonly isHeap: boolean;
}

type Chance = (which: number) => number;
const within = ([low, high]: readonly [number, number], share: number): number => low + (high - low) * share;

function sites(shell: number, apart: number, seed: number): readonly { readonly up: Vec3; readonly chance: Chance }[] {
  const count = Math.round((4 * Math.PI * shell * shell) / (apart * apart));
  return Array.from({ length: count }, (_, index) => {
    const chance: Chance = (which) => (hash3(index, which, 0, seed) & 0xffff) / 0x10000;
    const y = 1 - (2 * (index + chance(0))) / count;
    const level = Math.sqrt(Math.max(0, 1 - y * y));
    const around = index * GOLDEN_ANGLE + chance(1) * 1.2;
    return { up: [Math.cos(around) * level, y, Math.sin(around) * level] as Vec3, chance };
  });
}

function gathered(up: Vec3, shell: number, seed: number): number {
  const [x, y, z] = scale(up, shell * GATHERING.frequency);
  return 0.5 + gradientNoise3(x, y, z, seed);
}

function puffsOn({ at, radius }: Ball, up: Vec3, chance: Chance, salt: number): readonly Ball[] {
  const aside = anyPerpendicular(up);
  const over = cross(up, aside);
  return Array.from({ length: PUFFS.each }, (_, index) => {
    const rise = PUFFS.lowest + (1 - PUFFS.lowest) * ((index + chance(salt + index)) / PUFFS.each);
    const level = Math.sqrt(Math.max(0, 1 - rise * rise));
    const around = index * GOLDEN_ANGLE + chance(salt + 1) * 2 * Math.PI;
    const outward = add(scale(up, rise), add(scale(aside, Math.cos(around) * level), scale(over, Math.sin(around) * level)));
    return { at: add(at, scale(outward, radius * PUFFS.sunkIn)), radius: radius * within(PUFFS.size, chance(salt + 20 + index)), isHeap: false };
  });
}

function heaped(foot: Vec3, up: Vec3, tall: number, stout: number, leans: number, chance: Chance): readonly Ball[] {
  const aside = anyPerpendicular(up);
  const heading = chance(5) * 2 * Math.PI;
  const lean = add(scale(aside, Math.cos(heading)), scale(cross(up, aside), Math.sin(heading)));
  const balls: Ball[] = [];
  for (let height = stout * HEAPS.flat * 0.5, floor = 0; height < tall; floor++) {
    const share = height / tall;
    const radius = stout * (1 - (1 - HEAPS.narrowsTo) * share) * (0.85 + 0.3 * chance(40 + floor));
    const wander = scale(cross(up, lean), stout * 0.5 * (chance(60 + floor) - 0.5));
    const heap = { at: add(add(foot, scale(up, Math.min(height, tall - radius))), add(scale(lean, leans * height), wander)), radius, isHeap: true };
    balls.push(heap, ...puffsOn(heap, up, chance, 100 + floor * 50));
    height += radius * HEAPS.step * 2;
  }
  return balls;
}

export function heapsOf({ bottom, top, towers, deck, partsOver = () => 0 }: Cloudscape, planetRadius: number, seed: number): readonly Ball[] {
  const shell = planetRadius + bottom;
  const grown = (kind: Cloudscape['deck'], leans: number, salt: number): readonly Ball[] => sites(shell, kind.apart, seed + SALT + salt).flatMap(({ up, chance }) => {
    const threshold = 1 - kind.share;
    const strength = smoothstep(threshold - GATHERING.softness, threshold + GATHERING.softness, gathered(up, shell, seed + SALT));
    if (chance(2) > strength * (1 - partsOver(up, seed))) return [];
    const stout = within(kind.stout, chance(3));
    const tall = Math.min(within(kind.tall, chance(4) * (0.35 + 0.65 * strength)), top - bottom - 2);
    return heaped(scale(up, shell), up, tall, stout, leans, chance);
  });
  return [...grown(towers, towers.leans, 0), ...grown(deck, 0, 1)];
}

const { across, layers } = CLOUD_SHELL;
const signOf = (value: number): number => (value >= 0 ? 1 : -1);

export function cellToward([x, y, z]: Vec3): readonly [number, number] {
  const size = Math.abs(x) + Math.abs(y) + Math.abs(z);
  const [a, b] = z >= 0 ? [x / size, y / size] : [(1 - Math.abs(y / size)) * signOf(x), (1 - Math.abs(x / size)) * signOf(y)];
  return [(a * 0.5 + 0.5) * (across - 1), (b * 0.5 + 0.5) * (across - 1)];
}

export function towardCell(column: number, row: number): Vec3 {
  const a = (column / (across - 1)) * 2 - 1;
  const b = (row / (across - 1)) * 2 - 1;
  const z = 1 - Math.abs(a) - Math.abs(b);
  return normalize(z >= 0 ? [a, b, z] : [(1 - Math.abs(b)) * signOf(a), (1 - Math.abs(a)) * signOf(b), z]);
}

function folded(column: number, row: number): number {
  const last = across - 1;
  const isAside = column < 0 || column > last;
  const inColumn = isAside ? (column < 0 ? -column : 2 * last - column) : column;
  const inRow = isAside ? last - row : row;
  const isOver = inRow < 0 || inRow > last;
  const finalRow = isOver ? (inRow < 0 ? -inRow : 2 * last - inRow) : inRow;
  return finalRow * across + (isOver ? last - inColumn : inColumn);
}

export const keptDepth = (metres: number, { insideMetres, clearMetres }: ShellRange): number => (metres >= 0 ? 0.5 + 0.5 * Math.min(metres / insideMetres, 1) : 0.5 - 0.5 * Math.sqrt(Math.min(-metres / clearMetres, 1)));
export const depthKept = (kept: number, { insideMetres, clearMetres }: ShellRange): number => (kept >= 0.5 ? (kept * 2 - 1) * insideMetres : -((1 - kept * 2) ** 2) * clearMetres);

function joinFolds(depths: Float32Array): void {
  const last = across - 1;
  const join = (one: number, twin: number): void => {
    depths[one] = depths[twin] = Math.max(depths[one]!, depths[twin]!);
  };
  for (let layer = 0; layer < layers; layer++) {
    const from = layer * across * across;
    for (const edge of [0, last]) {
      for (let along = 0; along <= last; along++) {
        join(from + edge * across + along, from + edge * across + last - along);
        join(from + along * across + edge, from + (last - along) * across + edge);
      }
    }
  }
}

const PAUSE_EVERY = 400;

export function* depthsIn(cloudscape: Cloudscape, planetRadius: number, seed: number): Patient<Uint8Array<ArrayBuffer>> {
  const { bottom, top } = cloudscape;
  const range = rangeOf(cloudscape);
  const { insideMetres, clearMetres } = range;
  const metresOfLayer = (top - bottom) / layers;
  const narrowest = (2 * (planetRadius + bottom)) / (across - 1);
  const balls = heapsOf(cloudscape, planetRadius, seed);
  yield;
  const columns = new Float32Array(across * across * 3);
  for (let row = 0; row < across; row++) for (let column = 0; column < across; column++) columns.set(towardCell(column, row), (row * across + column) * 3);
  yield;
  const depths = new Float32Array(across * across * layers).fill(-clearMetres);
  const measure = ({ at, radius, isHeap }: Ball): void => {
    const band = isHeap ? clearMetres : insideMetres;
    const sticksOut = isHeap ? radius * PUFFS.sticksOut : 0;
    const reach = radius + band + sticksOut;
    const away = length(at);
    const window = Math.ceil(reach / narrowest);
    const [middleColumn, middleRow] = cellToward(at).map(Math.round) as [number, number];
    for (let row = middleRow - window; row <= middleRow + window; row++) {
      for (let column = middleColumn - window; column <= middleColumn + window; column++) {
        const cell = folded(column, row);
        const along = at[0] * columns[cell * 3]! + at[1] * columns[cell * 3 + 1]! + at[2] * columns[cell * 3 + 2]!;
        const aside = away * away - along * along;
        const chord = reach * reach - aside;
        if (along <= 0 || chord <= 0) continue;
        const half = Math.sqrt(chord);
        const first = Math.max(0, Math.ceil((along - half - planetRadius - bottom) / metresOfLayer - 0.5));
        const last = Math.min(layers - 1, Math.floor((along + half - planetRadius - bottom) / metresOfLayer - 0.5));
        for (let layer = first; layer <= last; layer++) {
          const up = planetRadius + bottom + (layer + 0.5) * metresOfLayer - along;
          const depth = radius - Math.sqrt(aside + up * up);
          const told = depth < -insideMetres ? Math.min(-insideMetres, depth + sticksOut) : depth;
          const place = layer * across * across + cell;
          if (told > depths[place]!) depths[place] = told;
        }
      }
    }
  };
  for (const [index, ball] of balls.entries()) {
    measure(ball);
    if (index % PAUSE_EVERY === 0) yield;
  }
  joinFolds(depths);
  return Uint8Array.from(depths, (metres) => Math.round(keptDepth(metres, range) * 255));
}
