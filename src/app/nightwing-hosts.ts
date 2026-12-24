/** @central The large creatures a flock of butterflies may surround: the white giants and the risen Wendigo, each as the solid parts of its body and the way it is walking now. The parts are worked out only when a flock asks for them. */
import { GIANT, type Host } from '../engine/life/index.ts';
import { blockOfRod, distanceBetween, scale, sub, type Rod, type Vec3 } from '../engine/math/index.ts';
import type { Giants, Wendigo } from '../engine/physics/index.ts';

export const HOST_CALLS = { giant: { draws: 110, startles: 45 }, wendigo: { draws: 12, startles: 0 }, leap: 3 } as const;

export interface NightwingHosts {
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

const reachFrom = (middle: Vec3, limbs: readonly Rod[]): number => Math.max(...limbs.flatMap(({ from, to }) => [distanceBetween(from, middle), distanceBetween(to, middle)]));

export function createNightwingHosts(giants: Giants, wendigo: Wendigo): NightwingHosts {
  const body = (): readonly Rod[] => wendigo.shown()[0]?.capsules ?? [];
  const giantDrifts = giants.each.map((giant) => createDrift(() => (giant.isAwake() ? giant.middle() : undefined)));
  const wendigoDrift = createDrift(() => body()[0]?.from);
  return {
    step: (seconds) => [...giantDrifts, wendigoDrift].forEach((drift) => drift.step(seconds)),
    all: () => {
      const limbs = body();
      return [
        ...giants.each.flatMap((giant, index) => (giant.isAwake() ? [{ middle: giant.middle(), reach: GIANT.height / 2, drift: giantDrifts[index]!.now(), blocks: giant.skinBlocks, ...HOST_CALLS.giant }] : [])),
        ...limbs.slice(0, 1).map(({ from }) => ({ middle: from, reach: reachFrom(from, limbs), drift: wendigoDrift.now(), blocks: () => limbs.map(blockOfRod), ...HOST_CALLS.wendigo })),
      ];
    },
    scares: () => body().slice(0, 1).map(({ from }) => from),
  };
}
