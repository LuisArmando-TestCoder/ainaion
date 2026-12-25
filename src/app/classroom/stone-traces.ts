/** @central What a lesson draws in the world: the stone, the path behind it, the paths of the throws before it, paler, and the light it is aimed at. */
import { add, normalize, scale, type Vec3 } from '../../engine/math/index.ts';
import { MOST_TRACES, packTrace, type Trace, TRACE_FLOATS, type TracesShown } from '../../engine/gpu/index.ts';
import { sampleBefore, type StoneFlight } from '../../engine/physics/index.ts';
import { flownFor, placeOf, type Thrown } from './throwing.ts';

export const STONE_TRACES = {
  stone: 0.17,
  path: 0.035,
  piecesEach: 300,
  pastKept: 4,
  pastStrength: 0.4,
  pillarTall: 2.6,
  pillarWide: 0.05,
  paint: [1, 0.3, 0.04],
  aim: [0.05, 0.45, 1],
} as const;

const T = STONE_TRACES;

export interface Shown {
  readonly flying: Thrown | undefined;
  readonly past: readonly StoneFlight[];
  readonly light: Vec3 | undefined;
}

export interface StoneTraces {
  readonly shown: (shown: Shown, now: number) => TracesShown;
}

const everyOf = (flight: StoneFlight): number => Math.max(1, Math.ceil((flight.places.length - 1) / T.piecesEach));

function pathOf(flight: StoneFlight, until: number, last: Vec3): readonly Vec3[] {
  const every = everyOf(flight);
  const kept = flight.places.filter((_, index) => index % every === 0 && index <= until);
  return [...kept, last];
}

const linesAlong = (path: readonly Vec3[], strength: number): readonly Trace[] => path.slice(1).map((to, index) => ({ from: path[index]!, to, wide: T.path, strength, paint: T.paint }));
const lightAt = (at: Vec3, wide: number, paint: Vec3): Trace => ({ from: at, to: at, wide, strength: 1, paint });

function aimAt(light: Vec3): readonly Trace[] {
  const top = add(light, scale(normalize(light), T.pillarTall));
  return [{ from: light, to: top, wide: T.pillarWide, strength: 1, paint: T.aim }, lightAt(top, T.stone * 2, T.aim)];
}

export function createStoneTraces(): StoneTraces {
  const rows = new Float32Array(MOST_TRACES * TRACE_FLOATS);
  const pastLines = new WeakMap<StoneFlight, readonly Trace[]>();
  const pastOf = (flight: StoneFlight): readonly Trace[] => {
    const lines = pastLines.get(flight) ?? linesAlong(pathOf(flight, Infinity, flight.places[flight.places.length - 1]!), T.pastStrength);
    pastLines.set(flight, lines);
    return lines;
  };
  return {
    shown: ({ flying, past, light }, now) => {
      const stone = flying && now >= flying.leftAt ? flying : undefined;
      const at = stone && placeOf(stone, now);
      const traces = [
        ...past.slice(-T.pastKept).flatMap(pastOf),
        ...(light ? aimAt(light) : []),
        ...(stone && at ? [...linesAlong(pathOf(stone.flight, sampleBefore(stone.flight.times, flownFor(stone, now)), at), 1), lightAt(at, T.stone, T.paint)] : []),
      ].slice(0, MOST_TRACES);
      traces.forEach((trace, index) => packTrace(trace, rows, index));
      return { rows, count: traces.length };
    },
  };
}
