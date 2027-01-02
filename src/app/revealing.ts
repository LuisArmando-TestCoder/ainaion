/** @central The revealing tree as the game runs it: when its gift begins, where its one petal is heading, and when the first portal opens where that petal waits. The petal leaves the crown on the side of the being and always drifts after what it follows, never moves with it. */
import type { RevealingTreeShown } from '../engine/gpu/index.ts';
import { add, cross, length, normalize, scale, type Vec3 } from '../engine/math/index.ts';
import type { LoneTree } from '../engine/mesh/index.ts';
import { createLoosePetal, createRevelation, type RevelationStage } from '../engine/physics/index.ts';
import { frameOfTree, metresFromTree, onTreeFloor, type Portal, PORTAL, portalOn, type Maker, type RevealingTree } from '../engine/world/index.ts';
import type { PortalMaking } from './portal-making.ts';

export const REVEALING = {
  shownWithin: 240,
  fallbackAhead: 3,
  crownSide: 3.2,
  crownHigh: 7.6,
  handAhead: 0.35,
  handAside: 0.5,
  handHigh: 1.45,
  keepsAway: 1.3,
  circlesSeconds: 16,
  beforePortal: 0.3,
  gives: 1.2,
  keepsCompany: 0.75,
} as const;

export interface Revealing {
  readonly stand: (tree: RevealingTree) => void;
  readonly standing: () => LoneTree | undefined;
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
  let company = 0;
  let isCalled = false;
  const petal = createLoosePetal();
  let arch: Portal | undefined;
  let opensIn: Portal | undefined;
  const inTheAir = ({ feet, forward }: Maker): Portal => portalOn(add(feet, scale(forward, REVEALING.fallbackAhead)), feet);
  const byHand = ({ feet, forward }: Maker): Vec3 => {
    const up = normalize(feet);
    return add(feet, add(scale(up, REVEALING.handHigh), add(scale(forward, REVEALING.handAhead), scale(cross(forward, up), REVEALING.handAside))));
  };
  const around = (place: RevealingTree, { feet }: Maker): Vec3 => {
    const [x, y, z] = onTreeFloor(frameOfTree(place), feet);
    const angle = (company * 2 * Math.PI) / REVEALING.circlesSeconds;
    return [x + Math.cos(angle) * REVEALING.keepsAway, y + REVEALING.handHigh, z + Math.sin(angle) * REVEALING.keepsAway];
  };
  const inFrontOf = ({ origin, normal, up, mouth = 0 }: Portal): Vec3 => add(origin, add(scale(up, PORTAL.sunk / 2), scale(normal, mouth + REVEALING.beforePortal)));
  const towardOf = (place: RevealingTree, maker: Maker): Vec3 | undefined => {
    const heading = metres > REVEALING.shownWithin ? 'crown' : revelation.heading();
    if (heading === 'crown') return undefined;
    if (heading === 'portal' && arch) return onTreeFloor(frameOfTree(place), inFrontOf(arch));
    return revelation.stage() === 'giving' && !making.isOwned() ? onTreeFloor(frameOfTree(place), byHand(maker)) : around(place, maker);
  };
  const crownAbove = (place: RevealingTree, { feet }: Maker): Vec3 => {
    const [x, , z] = onTreeFloor(frameOfTree(place), feet);
    const side = REVEALING.crownSide / Math.max(length([x, 0, z]), 1e-6);
    return [x * side, REVEALING.crownHigh, z * side];
  };
  return {
    stand: (place) => {
      tree = place;
    },
    standing: () => tree && { tree, seed: treeSeed },
    isNear: () => metres < REVEALING.shownWithin,
    isOffRoots: (place) => !tree || metresFromTree(tree, place) > ROOTS_REACH,
    stage: () => (tree ? revelation.stage() : 'absent'),
    pace: revelation.pace,
    whiteness: revelation.whiteness,
    step: (maker, mayBegin, seconds) => {
      if (!tree) return;
      metres = metresFromTree(tree, maker.feet);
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
      company += seconds;
      const toward = towardOf(tree, maker);
      if (toward && !isCalled && petal.isHome()) petal.setHome(crownAbove(tree, maker));
      isCalled = toward !== undefined;
      petal.step(toward, making.isOwned() ? REVEALING.keepsCompany : REVEALING.gives, seconds);
    },
    shown: (blend) => {
      if (!tree || metres > REVEALING.shownWithin) return undefined;
      return { tree, seed: treeSeed, gift: { petal: petal.shown(blend), glow: revelation.glow() } };
    },
  };
}
