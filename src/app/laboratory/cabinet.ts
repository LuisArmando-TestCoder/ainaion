/** @central What the laboratory keeps between openings: the hold, the molecules made and the record of names. The ship fills the same hold, and everything is saved in this browser. */
import check from '../../../assets/matter/check.json' with { type: 'json' };
import elementNotes from '../../../assets/matter/element-notes.txt';
import nameList from '../../../assets/matter/names.txt';
import { type Atoms, createHold, createRecord, type Hold } from '../../engine/matter/index.ts';
import atomsView from '../../../assets/laboratory/atoms.webp';
import moleculeView from '../../../assets/laboratory/molecule.webp';
import methodView from '../../../assets/laboratory/method.webp';
import pairsView from '../../../assets/laboratory/pairs.webp';
import shelfView from '../../../assets/laboratory/shelf.webp';
import { createCatalogue } from './catalogue.ts';
import chemistThread from './chemist-thread.ts?thread';
import { createChemistry, inThread } from './chemistry.ts';
import { type Laboratory, type LaboratoryParts, openLaboratory } from './laboratory.ts';
import { openLocker } from './locker.ts';

export interface Cabinet {
  readonly hold: Hold;
  readonly open: (host: HTMLElement, how: Pick<LaboratoryParts, 'canMine' | 'onClose'>, signal: AbortSignal) => Laboratory;
}

const VIEWS = { molecule: moleculeView, atoms: atomsView, pairs: pairsView, shelf: shelfView, method: methodView };

export function createCabinet(lockerName: string, firstAtoms: Atoms = {}): Cabinet {
  const names = createRecord(nameList);
  const notes = new Map(elementNotes.split('\n').map((line) => line.split('|') as [string, string]));
  const locker = openLocker(lockerName);
  const saved = locker.read();
  const hold = createHold(saved?.load);
  if (!saved) hold.take(firstAtoms);
  const catalogue = createCatalogue(names, saved?.molecules);
  hold.watch(() => locker.write(hold, catalogue));
  return { hold, open: (host, how, signal) => openLaboratory(host, { hold, catalogue, names, notes, proof: check, views: VIEWS, openChemistry: (visit) => createChemistry(inThread(chemistThread, visit)), ...how }, signal) };
}
