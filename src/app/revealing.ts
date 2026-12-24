/** @central The revealing tree as the game runs it: when its gift begins, where its petals draw the arch, and when the first portal opens inside that arch. The petals follow the being smoothly between steps. */
import type { RevealingTreeShown } from '../engine/gpu/index.ts';
import { add, dot, mix, normalize, scale, type Vec3 } from '../engine/math/index.ts';
import { createRevelation, type RevelationStage } from '../engine/physics/index.ts';
import { frameOfTree, metresFromTree, onTreeFloor, type Portal, PORTAL, portalOn, type Maker, type RevealingTree, trunkTopOf } from '../engine/world/index.ts';
import type { PortalMaking } from './portal-making.ts';

export const REVEALING = { shownWithin: 240, waist: 1, fallbackAhead: 3 } as const;

export interface Revealing {
  readonly stand: (tree: RevealingTree) => void;
  readonly trunkTop: (direction: Vec3) => number;
  readonly isNear: () => boolean;
  readonly isOffRoots: (place: Vec3) => boolean;
  readonly stage: () => RevelationStage | 'absent';
  readonly pace: () => number;
  readonly whiteness: () => number;
  readonly step: (maker: Maker, mayBegin: boolean, seconds: number) => void;
  readonly shown: (blend: number) => RevealingTreeShown | undefined;
}

const ROOTS_REACH = 4.4;

export function createRevealing(first: RevealingTree | undefined, treeSeed: number, making: Pick<PortalMaking, 'isOwned' | 'give' | 'placeBefore' | 'open' | 'canLead'>): Revealing {
  const revelation = createRevelation(making.isOwned());
  let tree = first;
  let metres = Infinity;
  let [before, now]: readonly [Vec3, Vec3] = [[0, 0, 0], [0, 0, 0]];
  let arch: Portal | undefined;
  let opensIn: Portal | undefined;
  const inTheAir = ({ feet, forward }: Maker): Portal => portalOn(add(feet, scale(forward, REVEALING.fallbackAhead)), feet);
  return {
    stand: (place) => {
      tree = place;
    },
    trunkTop: (direction) => (tree ? trunkTopOf(tree, direction) : -Infinity),
    isNear: () => metres < REVEALING.shownWithin,
    isOffRoots: (place) => !tree || metresFromTree(tree, place) > ROOTS_REACH,
    stage: () => (tree ? revelation.stage() : 'absent'),
    pace: revelation.pace,
    whiteness: revelation.whiteness,
    step: (maker, mayBegin, seconds) => {
      if (!tree) return;
      metres = metresFromTree(tree, maker.feet);
      const waist = onTreeFloor(frameOfTree(tree), add(maker.feet, scale(normalize(maker.feet), REVEALING.waist)));
      [before, now] = [now, waist];
      const event = revelation.step(metres, mayBegin, seconds);
      if (event === 'gathering') {
        opensIn = making.placeBefore(maker);
        arch = opensIn ?? inTheAir(maker);
      }
      if (opensIn && making.isOwned() && making.canLead(opensIn)) {
        making.open(opensIn);
        opensIn = undefined;
      }
      if (event === 'granted') making.give();
    },
    shown: (blend) => {
      if (!tree || metres > REVEALING.shownWithin) return undefined;
      const frame = frameOfTree(tree);
      const right = arch?.right ?? frame.east;
      const middle = arch ? onTreeFloor(frame, add(arch.origin, scale(arch.up, PORTAL.sunk / 2))) : now;
      const { orbit, arch: gathered, glow } = revelation.gift();
      return { tree, seed: treeSeed, gift: { being: mix(before, now, blend), orbit, archMiddle: middle, archRight: [dot(right, frame.east), 0, dot(right, frame.north)], arch: arch ? gathered : 0, glow } };
    },
  };
}
