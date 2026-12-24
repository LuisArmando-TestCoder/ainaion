import check from '../assets/matter/check.json' with { type: 'json' };
import elementNotes from '../assets/matter/element-notes.txt';
import nameList from '../assets/matter/names.txt';
import { createCatalogue } from '../src/app/laboratory/catalogue.ts';
import { type Laboratory, openLaboratory } from '../src/app/laboratory/laboratory.ts';
import { openLocker } from '../src/app/laboratory/locker.ts';
import { atomsMined, createHold, createRecord } from '../src/engine/matter/index.ts';

declare global {
  interface Window {
    laboratory: Laboratory;
  }
}

const FIRST_ROCK_KILOGRAMS = 890_000;
const names = createRecord(nameList);
const notes = new Map(elementNotes.split('\n').map((line) => line.split('|') as [string, string]));
const locker = openLocker('ainaion-laboratory');
const saved = locker.read();
const hold = createHold(saved?.load ?? atomsMined('carbonaceous', FIRST_ROCK_KILOGRAMS));
const catalogue = createCatalogue(names, saved?.molecules);
hold.watch(() => locker.write(hold, catalogue));
window.laboratory = openLaboratory(document.body, { hold, catalogue, names, notes, proof: check, canMine: true, onClose: undefined }, new AbortController().signal);
