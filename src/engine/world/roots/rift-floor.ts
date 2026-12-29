/** @central What may stand on the floor of the rift and of the deep caves under it: fallen rocks, and the ferns and broad leaves of the jungle grown smaller. Nothing of it reaches into anything else of it. A plant suits a spot by the day that falls there or the water beside it. */
import type { BiomeRules, PlacedOn } from '../placement-rules.ts';
import { JUNGLE } from './jungle.ts';

const isLevel = (steepest: number) => ({ slope }: PlacedOn): boolean => slope < steepest;
const isAlive = ({ light, wet }: PlacedOn): boolean => light + wet > 0 && wet < 1;

export const RIFT_FLOOR: BiomeRules = {
  borders: [],
  elements: {
    'fallen rock': { room: { stem: 1.3, spread: 0, from: 0, to: 2 }, suits: [isLevel(0.8)] },
    fern: { room: JUNGLE.fern.room, suits: [isLevel(1.05), isAlive] },
    parasol: { room: JUNGLE.parasol.room, suits: [isLevel(0.93), isAlive] },
    funnel: { room: JUNGLE.funnel.room, suits: [isLevel(1.22), isAlive] },
    spike: { room: JUNGLE.spike.room, suits: [isLevel(1.11), isAlive] },
  },
};
