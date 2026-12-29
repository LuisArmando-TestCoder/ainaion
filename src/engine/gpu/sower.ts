/** @central Which ground a scatter is sown on. A `Sower` answers, for a walker, how many threads the scatter runs and what parameters it reads, with a `key` that changes only when the same ground would be sown otherwise. `patchSower` lays patches of the lattice of a planet round the walker, for open land and temple floors; `sodSower` picks the runs of sods within reach out of any `SodField`, nearest first. */
import { distanceBetween, dot, length, normalize, type Vec3 } from '../math/vec3.ts';
import { type SodRun, SODS } from '../mesh/strewn/sods.ts';
import { GRASS, grassPatches, type GrassLayout, patchKey } from '../world/grass-field.ts';
import { MOST_RUNS, packedRun, SOWN_RUNS } from './shaders/sods.wgsl.ts';

export interface SownRound {
  readonly key: string;
  readonly threads: number;
  readonly params: () => ArrayBuffer;
}

export interface Sower {
  readonly paramBytes: number;
  readonly round: (walker: Vec3) => SownRound;
}

export interface SodBall {
  readonly up: Vec3;
  readonly across: Vec3;
  readonly inward: Vec3;
  readonly radius: number;
}

export interface SodField {
  readonly ball: SodBall;
  readonly revision: number;
  readonly runs: Iterable<readonly SodRun[]>;
}

const spotOn = ({ up, across, inward, radius }: SodBall, world: Vec3): Vec3 => {
  const spread = radius / dot(world, up);
  return [dot(world, across) * spread, length(world) - radius, dot(world, inward) * spread];
};

const PATCH_BYTES = GRASS.maxPatches * 16 + 16;
const KEY_CELLS_PER_SNAP = 1.25;

export const patchSower = (layout: GrassLayout): Sower => ({
  paramBytes: PATCH_BYTES,
  round: (walker) => {
    const patches = grassPatches(normalize(walker), layout);
    return {
      key: patchKey(patches),
      threads: patches.length * layout.patchSide * layout.patchSide,
      params: () => {
        const data = new Int32Array(PATCH_BYTES / 4);
        patches.forEach((patch, index) => data.set([patch.face, patch.cellX, patch.cellY, 0], index * 4));
        new Float32Array(data.buffer, GRASS.maxPatches * 16, 4).set([...walker, patches.length]);
        return data.buffer;
      },
    };
  },
});

export function runsWithin(field: Pick<SodField, 'runs'>, spot: Vec3, inner: number, reach: number): readonly SodRun[] {
  const near: { readonly run: SodRun; readonly metres: number }[] = [];
  for (const runs of field.runs) for (const run of runs) {
    const metres = distanceBetween(run.centre, spot);
    if (metres - run.radius < reach && metres + run.radius > inner) near.push({ run, metres });
  }
  return near.sort((one, other) => one.metres - other.metres).slice(0, MOST_RUNS).map(({ run }) => run);
}

export const sodSower = ({ snapMetres, reachMetres, innerMetres }: GrassLayout, fieldNow: () => SodField): Sower => {
  let known: { readonly key: string; readonly runs: readonly SodRun[] } | undefined;
  return {
    paramBytes: SOWN_RUNS.bytes,
    round: (walker) => {
      const field = fieldNow();
      const { ball, revision } = field;
      const spot = spotOn(ball, walker);
      const key = [revision, ball.radius.toFixed(2), ...spot.map((metres) => Math.floor((metres * KEY_CELLS_PER_SNAP) / snapMetres))].join(' ');
      if (known?.key !== key) known = { key, runs: runsWithin(field, spot, innerMetres / 2, reachMetres) };
      const { runs } = known;
      return {
        key,
        threads: runs.length * SODS.run,
        params: () => {
          const data = new ArrayBuffer(SOWN_RUNS.bytes);
          new Float32Array(data, 0, SOWN_RUNS.runsAt / 4).set([...walker, 0, ...ball.up, ball.radius, ...ball.across, 0, ...ball.inward, 0]);
          new Uint32Array(data, SOWN_RUNS.runsAt).set(runs.map(packedRun));
          return data;
        },
      };
    },
  };
};
