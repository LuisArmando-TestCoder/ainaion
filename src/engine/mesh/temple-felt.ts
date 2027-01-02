/** @central The wood, lacquer, bark and bronze of the temple as faces to be touched, out of the same works that are drawn (temple-shell.ts, temple-hall.ts, temple-courts.ts). Cushions, flowers, silk and smoke give way and are left out, the stones are felt as they are laid (felt-walls.ts), and the walls of the hall have doors that only the shader cuts, so they are a body of their own in temple-flesh.ts. Both golden giants are felt where their skin is handed in. A thread does this work, the hall first. */
import type { BoxTree } from '../mappings/collision/index.ts';
import type { Patient } from '../math/patience.ts';
import type { Drape } from '../world/hangings.ts';
import { treeOfWorks } from './felt-works.ts';
import { GIANT_STATUE, gardenGiant, type GiantSkin } from './giant-statue.ts';
import { courtMasses, courtTrim, type TempleStairs } from './temple-courts.ts';
import { hallWork } from './temple-hall.ts';
import { shellTrim, templeShell } from './temple-shell.ts';
import type { WorkMatter } from './work-shapes.ts';

const GIVES_WAY: readonly WorkMatter[] = ['silk', 'ember'];
const FELT_AS_FLOOR: readonly WorkMatter[] = ['meadow', 'gravel'];
const FELT_AS_WALLS: readonly WorkMatter[] = ['plaster', 'mural'];
const FELT_AS_STONES: readonly WorkMatter[] = ['stone', 'ashlar'];

const all = (matters: readonly WorkMatter[]) => {
  const left = new Set(matters);
  return (matter: WorkMatter): boolean => !left.has(matter);
};

export interface FeltTemple {
  readonly hall: BoxTree;
  readonly courts: BoxTree;
}

export function* feltTemplePatiently(stairs: TempleStairs, skin?: GiantSkin, cloths: readonly Drape[] = []): Patient<FeltTemple> {
  const { chores, finished } = hallWork(skin, cloths);
  for (const chore of chores) {
    chore();
    yield;
  }
  const hall = treeOfWorks([templeShell(), shellTrim(), finished()], all([...GIVES_WAY, ...FELT_AS_FLOOR, ...FELT_AS_WALLS]));
  yield;
  const courts = treeOfWorks([courtMasses(stairs), courtTrim(stairs), ...(skin ? [gardenGiant(skin, GIANT_STATUE.near)] : [])], all([...GIVES_WAY, ...FELT_AS_FLOOR, ...FELT_AS_STONES]));
  return { hall, courts };
}
