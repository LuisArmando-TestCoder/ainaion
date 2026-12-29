/** @central Grows the land of stone roots while the world runs. `begin` starts it once: whoever already stands there gets the ground round them first, as a `RootLand` that is taken the moment it is ready, and then the whole land. `follow` tells the growing where the onlooker has got to, so it always goes on with what lies nearest. */
import type { Patient, Vec3 } from '../../engine/math/index.ts';
import { distanceBetween } from '../../engine/math/index.ts';
import { loadRootsPatiently, type RootLand, type RootLoad } from '../../engine/mesh/index.ts';
import type { RootSpace } from '../../engine/world/index.ts';
import { workedOutBeside } from '../beside.ts';
import type { Whereabouts } from './root-thread.ts';
import rootThread from './root-thread.ts?thread';

const TOLD_EVERY_METRES = 8;

export interface RootGrowing {
  readonly space: Pick<RootSpace, 'localOf' | 'reaches'>;
  readonly inSlices: <Result>(work: Patient<Result>) => Promise<Result>;
  readonly signal: AbortSignal;
  readonly takeLand: (land: RootLand) => void;
  readonly takeWhole: (load: RootLoad) => void;
}

export interface RootGrowth {
  readonly begin: (onlooker: Vec3) => void;
  readonly follow: (onlooker: Vec3) => void;
  readonly standable: () => Promise<void>;
  readonly whole: (onlooker: Vec3) => Promise<void>;
}

interface Promised {
  readonly promise: Promise<void>;
  readonly resolve: () => void;
  readonly reject: (reason: unknown) => void;
}

function createPromised(): Promised {
  let [resolve, reject]: [() => void, (reason: unknown) => void] = [() => undefined, () => undefined];
  const promise = new Promise<void>((settle, fail) => ([resolve, reject] = [settle, fail]));
  return { promise, resolve, reject };
}

export function createRootGrowth({ space, inSlices, signal, takeLand, takeWhole }: RootGrowing, failed: (reason: unknown) => void): RootGrowth {
  const [standable, whole] = [createPromised(), createPromised()];
  [standable, whole].forEach(({ promise }) => promise.catch(() => undefined));
  let eye: Vec3 | undefined;
  let say: ((word: Whereabouts) => void) | undefined;
  const take = (land: RootLand): void => {
    if (signal.aborted) return;
    takeLand(land);
    standable.resolve();
  };
  const whereabouts = (): Whereabouts => ({ eye: eye && space.localOf(eye) });
  const begin = (onlooker: Vec3): void => {
    if (say) return;
    if (space.reaches(onlooker)) eye = onlooker;
    const patiently = (): Patient<RootLoad> => loadRootsPatiently(eye && { eye: () => space.localOf(eye!), show: take });
    const converse = (tell: (word: Whereabouts) => void): void => {
      say = tell;
      tell(whereabouts());
    };
    workedOutBeside<RootLoad, RootLand, Whereabouts>(rootThread, patiently, inSlices, signal, { begin: converse, take }).then((load) => {
      signal.throwIfAborted();
      takeWhole(load);
      [standable, whole].forEach(({ resolve }) => resolve());
    }).catch((reason: unknown) => {
      [standable, whole].forEach(({ reject }) => reject(reason));
      failed(reason);
    });
  };
  return {
    standable: () => standable.promise,
    whole: (onlooker) => {
      begin(onlooker);
      return whole.promise;
    },
    begin,
    follow: (onlooker) => {
      if (!eye || !say || !space.reaches(onlooker) || distanceBetween(eye, onlooker) < TOLD_EVERY_METRES) return;
      eye = onlooker;
      say(whereabouts());
    },
  };
}
