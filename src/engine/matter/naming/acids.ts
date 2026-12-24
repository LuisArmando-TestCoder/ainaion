/** @central Names built on the inorganic acids: the acid itself, its esters and its halides. One centre holds bare oxygens, and hydroxy, alkoxy or halogen arms. */
import { type Graph } from './graph.ts';
import { type Reader } from './structural.ts';
import { CannotName, several } from './words.ts';

interface Acid {
  readonly acid: string;
  readonly salt: string;
}

const named = (acid: string, salt: string): Acid => ({ acid: `${acid} acid`, salt });
const ACIDS: Readonly<Record<string, Acid>> = {
  'N 2 1': named('nitric', 'nitrate'),
  'N 1 1': named('nitrous', 'nitrite'),
  'S 2 2': named('sulfuric', 'sulfate'),
  'S 1 2': named('sulfurous', 'sulfite'),
  'P 1 3': named('phosphoric', 'phosphate'),
  'P 0 3': named('phosphorous', 'phosphite'),
  'As 1 3': named('arsoric', 'arsorate'),
  'B 0 3': named('boric', 'borate'),
  'Si 0 4': named('silicic', 'silicate'),
  'C 1 2': named('carbonic', 'carbonate'),
  'Cl 0 1': named('hypochlorous', 'hypochlorite'),
  'Cl 1 1': named('chlorous', 'chlorite'),
  'Cl 2 1': named('chloric', 'chlorate'),
  'Cl 3 1': named('perchloric', 'perchlorate'),
  'Br 0 1': named('hypobromous', 'hypobromite'),
  'Br 1 1': named('bromous', 'bromite'),
  'Br 2 1': named('bromic', 'bromate'),
  'Br 3 1': named('perbromic', 'perbromate'),
  'I 0 1': named('hypoiodous', 'hypoiodite'),
  'I 1 1': named('iodous', 'iodite'),
  'I 2 1': named('iodic', 'iodate'),
  'I 3 1': named('periodic', 'periodate'),
};
const ACYLS: Readonly<Record<string, string>> = { 'S 2 2': 'sulfuryl', 'S 1 2': 'thionyl', 'P 1 3': 'phosphoryl' };
const HALIDES: Readonly<Record<string, string>> = { F: 'fluoride', Cl: 'chloride', Br: 'bromide', I: 'iodide' };

export interface Centre {
  readonly atom: number;
  readonly arms: readonly number[];
  readonly key: string;
}

export function centreOf({ symbols, links, hydrogens, open, isUnusual }: Graph): Centre | undefined {
  if (open !== undefined) return undefined;
  const centres = symbols.flatMap((symbol, atom): Centre[] => {
    const bare = links[atom]!.filter(({ to, pairs }) => symbols[to] === 'O' && links[to]!.length === 1 && hydrogens[to] === 0 && (pairs === 2 || symbol === 'N' || isUnusual[atom]!));
    const arms = links[atom]!.filter((link) => !bare.includes(link)).map(({ to }) => to);
    const isWhole = !hydrogens[atom] && arms.length > 0 && links[atom]!.every(({ pairs, to }) => pairs === 1 || symbols[to] === 'O');
    const key = `${symbol} ${bare.length} ${arms.length}`;
    return isWhole && key in ACIDS && arms.every((arm) => ['O', ...Object.keys(HALIDES)].includes(symbols[arm]!)) ? [{ atom, arms, key }] : [];
  });
  return centres.length === 1 ? centres[0] : undefined;
}

export const saltOf = ({ key }: Centre): string => ACIDS[key]!.salt;

export function acidName({ graph, branchName }: Reader): string | undefined {
  const centre = centreOf(graph);
  if (!centre) return undefined;
  const { atom, arms, key } = centre;
  const { symbols, links, hydrogens } = graph;
  const salts = arms.flatMap((arm) => HALIDES[symbols[arm]!] ?? []);
  if (salts.length === arms.length) return key in ACYLS ? `${ACYLS[key]} ${counted(salts)}` : undefined;
  if (salts.length) return undefined;
  const branches = arms.filter((arm) => !hydrogens[arm]).map((arm) => ({ arm, to: links[arm]!.find((link) => link.to !== atom)?.to }));
  if (!branches.length) return ACIDS[key]!.acid;
  if (branches.some(({ to }) => to === undefined || symbols[to] !== 'C')) throw new CannotName('An acid tied to something unusual.');
  const words = counted(branches.map(({ arm, to }) => branchName(to!, arm)));
  const left = arms.length - branches.length;
  return `${words}${left ? ` ${several(left)}hydrogen` : ''} ${ACIDS[key]!.salt}`;
}

function counted(words: readonly string[]): string {
  const each = [...new Set(words)].sort((a, b) => a.replace(/[^a-z]/g, '').localeCompare(b.replace(/[^a-z]/g, '')));
  return each
    .map((word) => {
      const count = words.filter((other) => other === word).length;
      if (count === 1) return each.length === 1 && word.startsWith('(') ? word.slice(1, -1) : word;
      return /^[([{]/.test(word) ? `${['', '', 'bis', 'tris', 'tetrakis'][count]}${word}` : `${several(count)}${word.startsWith('tert-') ? '-' : ''}${word}`;
    })
    .join(' ');
}


