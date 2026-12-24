import { createCabinet } from '../src/app/laboratory/cabinet.ts';
import type { Laboratory } from '../src/app/laboratory/laboratory.ts';
import { atomsIn } from '../src/engine/matter/index.ts';

declare global {
  interface Window {
    laboratory: Laboratory;
    reopenLaboratory: () => void;
  }
}

const FIRST_ROCK_RADIUS = 5;
const cabinet = createCabinet('ainaion-laboratory', atomsIn('stone', FIRST_ROCK_RADIUS));
let visit = new AbortController();
const open = (): void => {
  window.laboratory = cabinet.open(document.body, { canMine: true, world: undefined, onClose: undefined }, visit.signal);
};
window.reopenLaboratory = () => {
  visit.abort();
  visit = new AbortController();
  open();
};
open();
