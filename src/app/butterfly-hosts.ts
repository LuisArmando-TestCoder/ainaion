/** @central The large creatures a flock of butterflies may surround: the white giants and the risen Wendigo, each as its limbs and the way it is walking now. */
import type { Host } from '../engine/life/index.ts';
import { distanceBetween, scale, sub, type Vec3 } from '../engine/math/index.ts';
import type { Giants, Wendigo } from '../engine/physics/index.ts';

export const HOST_CALLS = { giant: { draws: 170, startles: 45 }, wendigo: { draws: 12, startles: 0 }, leap: 3 } as const;

export interface ButterflyHosts {
  readonly step: (seconds: number) => void;
  readonly all: () => readonly Host[];
  readonly scares: () => readonly Vec3[];
}

function createDrift(where: () => Vec3 | undefined): { readonly step: (seconds: number) => void; readonly now: () => Vec3 } {
  let before: Vec3 | undefined;
  let drift: Vec3 = [0, 0, 0];
  return {
    step: (seconds) => {
      const at = where();
      drift = at && before && distanceBetween(at, before) < HOST_CALLS.leap ? scale(sub(at, before), 1 / seconds) : [0, 0, 0];
      before = at;
    },
    now: () => drift,
  };
}

export function createButterflyHosts(giants: Giants, wendigo: Wendigo): ButterflyHosts {
  const body = (): Host['limbs'] => wendigo.shown()[0]?.capsules ?? [];
  const giantDrifts = giants.each.map((giant) => createDrift(() => (giant.isAwake() ? giant.middle() : undefined)));
  const wendigoDrift = createDrift(() => body()[0]?.from);
  return {
    step: (seconds) => [...giantDrifts, wendigoDrift].forEach((drift) => drift.step(seconds)),
    all: () => [
      ...giants.each.flatMap((giant, index) => (giant.isAwake() ? [{ limbs: giant.capsules(), drift: giantDrifts[index]!.now(), ...HOST_CALLS.giant }] : [])),
      ...(body().length > 0 ? [{ limbs: body(), drift: wendigoDrift.now(), ...HOST_CALLS.wendigo }] : []),
    ],
    scares: () => body().slice(0, 1).map(({ from }) => from),
  };
}
