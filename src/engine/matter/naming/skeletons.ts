/** @central Every chain and ring that could carry a name, with every way to number it. A skeleton lists its atoms in the order of their numbers and knows its own word stem; which one wins is decided by structural.ts. */
import { type Graph, pairsBetween } from './graph.ts';
import { CannotName, chainStem, compareLists, HYDRIDES, REPLACING, RING_ORDER, several } from './words.ts';

export interface Skeleton {
  readonly atoms: readonly number[];
  readonly symbol: string;
  readonly isRing: boolean;
  readonly heteroLocants: readonly number[];
  readonly indicated: readonly number[];
  readonly added: readonly number[];
  readonly doubles: readonly number[];
  readonly triples: readonly number[];
  readonly seniority: readonly number[];
  readonly stem: string;
  readonly plainName: string;
  readonly canOmitLocants: boolean;
  readonly labels: readonly number[];
  readonly core?: { readonly name: string; readonly open: readonly number[]; readonly spares: number };
  readonly besideSuffix?: string;
}

const NOTHING_ADDED = { heteroLocants: [], indicated: [], added: [], doubles: [], triples: [] } as const;

export function endings(doubles: readonly (number | string)[], triples: readonly number[], isPlain: boolean): string {
  if (!doubles.length && !triples.length) return 'ane';
  const part = (at: readonly (number | string)[], word: string): string => (at.length ? `${isPlain ? '' : `-${at.join(',')}-`}${several(at.length)}${word}` : '');
  const ene = part(doubles, triples.length ? 'en' : 'ene');
  return `${doubles.length > 1 || (!doubles.length && triples.length > 1) ? 'a' : ''}${ene}${part(triples, 'yne')}`;
}

const LONGEST: Readonly<Record<string, number>> = { B: 1, O: 2, Al: 1, Ga: 1, In: 1, Tl: 1 };
const chainable = (symbol: string): boolean => symbol === 'C' || symbol in HYDRIDES;

function pathsFrom(graph: Graph, start: number): number[][] {
  const symbol = graph.symbols[start];
  const paths: number[][] = [];
  const grow = (path: readonly number[], last: number): void => {
    paths.push([...path]);
    for (const { to } of graph.links[last]!) if (graph.symbols[to] === symbol && !graph.isUnusual[to] && graph.ringOf[to] === -1 && !path.includes(to)) grow([...path, to], to);
  };
  grow([start], start);
  return paths;
}

function chainName(symbol: string, length: number, doubles: readonly number[], triples: readonly number[], isPlain: boolean): string {
  if (symbol === 'C') return `${chainStem(length)}${endings(doubles, triples, isPlain)}`;
  const hydride = HYDRIDES[symbol]!;
  if (symbol === 'N' && length === 2 && !doubles.length && !triples.length) return 'hydrazine';
  return `${several(length)}${hydride.slice(0, -3)}${endings(doubles, triples, isPlain)}`;
}

export function chainsOf(graph: Graph): readonly Skeleton[] {
  return graph.symbols.flatMap((symbol, start) => {
    if (graph.ringOf[start] !== -1 || !chainable(symbol) || graph.charges[start] !== 0 || graph.isUnusual[start]) return [];
    return pathsFrom(graph, start).filter(({ length }) => length <= (LONGEST[symbol] ?? Infinity)).map((atoms): Skeleton => {
      const bonds = atoms.slice(1).map((atom, index) => pairsBetween(graph, atoms[index]!, atom));
      const doubles = bonds.flatMap((pairs, index) => (pairs === 2 ? [index + 1] : []));
      const triples = bonds.flatMap((pairs, index) => (pairs === 3 ? [index + 1] : []));
      const { length } = atoms;
      return {
        ...NOTHING_ADDED,
        atoms,
        symbol,
        isRing: false,
        doubles,
        triples,
        seniority: [length, doubles.length + triples.length, doubles.length],
        stem: chainName(symbol, length, doubles, triples, length === 2),
        plainName: chainName(symbol, length, doubles, triples, length === 2),
        canOmitLocants: length <= 2,
        labels: atoms.map((_, index) => index + 1),
      };
    });
  });
}

function turnsOf(ring: readonly number[]): number[][] {
  return ring.flatMap((_, start) => {
    const forward = ring.map((__, index) => ring[(start + index) % ring.length]!);
    return [forward, [forward[0]!, ...forward.slice(1).reverse()]];
  });
}

function around(graph: Graph, ring: readonly number[]): number[] {
  const order = [ring[0]!];
  for (;;) {
    const last = order[order.length - 1]!;
    const next = graph.links[last]!.find(({ to }) => graph.isRingBond(last, to) && ring.includes(to) && !order.includes(to));
    if (!next) return order;
    order.push(next.to);
  }
}

const HETERO_ENDS: Readonly<Record<number, readonly [loose: string, looseWithNitrogen: string, full: string, fullWithNitrogen: string]>> = {
  3: ['irene', 'irine', 'irane', 'iridine'],
  4: ['ete', 'ete', 'etane', 'etidine'],
  5: ['ole', 'ole', 'olane', 'olidine'],
  6: ['ine', 'ine', 'ane', 'inane'],
  7: ['epine', 'epine', 'epane', 'epane'],
  8: ['ocine', 'ocine', 'ocane', 'ocane'],
  9: ['onine', 'onine', 'onane', 'onane'],
  10: ['ecine', 'ecine', 'ecane', 'ecane'],
};
const SIX_LIKE_OXYGEN = ['O', 'S', 'Se', 'Te', 'Bi'];
const SIX_LIKE_BORON = ['B', 'P', 'As', 'Sb', 'Al', 'Ga', 'In', 'Tl'];
const KEPT_NAMES: Readonly<Record<string, string>> = {
  '5:O1': 'furan',
  '5:S1': 'thiophene',
  '5:Se1': 'selenophene',
  '5:N1': 'pyrrole',
  '5:N1,N2': 'pyrazole',
  '5:N1,N3': 'imidazole',
  '5:N1,N2,N3,N4': 'tetrazole',
  '6:N1': 'pyridine',
  '6:N1,N2': 'pyridazine',
  '6:N1,N3': 'pyrimidine',
  '6:N1,N4': 'pyrazine',
  '6:O1': 'pyran',
  'full 5:N1': 'pyrrolidine',
  'full 5:N1,N2': 'pyrazolidine',
  'full 5:N1,N3': 'imidazolidine',
  'full 6:N1': 'piperidine',
  'full 6:N1,N4': 'piperazine',
  'full 6:O1,N4': 'morpholine',
};

function heteroRingName(symbols: readonly string[], isFull: boolean): string {
  const size = symbols.length;
  const at = symbols.flatMap((symbol, index) => (symbol === 'C' ? [] : [{ symbol, locant: index + 1 }])).sort((a, b) => RING_ORDER.indexOf(a.symbol) - RING_ORDER.indexOf(b.symbol) || a.locant - b.locant);
  const kept = KEPT_NAMES[`${isFull ? 'full ' : ''}${size}:${at.map(({ symbol, locant }) => `${symbol}${locant}`).join(',')}`];
  if (kept) return kept;
  const ends = HETERO_ENDS[size];
  if (!ends) throw new CannotName('A large ring with other atoms.');
  const last = at[at.length - 1]!.symbol;
  const hasNitrogen = at.some(({ symbol }) => symbol === 'N');
  let ending = ends[(isFull ? 2 : 0) + (hasNitrogen ? 1 : 0)]!;
  if (size === 3 && !isFull && hasNitrogen && at.some(({ symbol }) => symbol !== 'N')) ending = 'irene';
  if (size === 6 && isFull) ending = SIX_LIKE_OXYGEN.includes(last) ? 'ane' : 'inane';
  if (size === 6 && !isFull && SIX_LIKE_BORON.includes(last)) ending = 'inine';
  const kinds = [...new Set(at.map(({ symbol }) => symbol))];
  const words = kinds.flatMap((kind) => [several(at.filter(({ symbol }) => symbol === kind).length), REPLACING[kind]!].filter(Boolean));
  const text = [...words, ending].reduce((whole, word) => (whole.endsWith('a') && /^[aeiou]/.test(word) ? `${whole.slice(0, -1)}${word}` : `${whole}${word}`));
  return `${at.length > 1 ? `${at.map(({ locant }) => locant).join(',')}-` : ''}${text}`;
}

function heteroSeniority(symbols: readonly string[], ringCount: number): number[] {
  const others = symbols.filter((symbol) => symbol !== 'C');
  const counts = RING_ORDER.map((kind) => others.filter((symbol) => symbol === kind).length);
  const best = RING_ORDER.findIndex((kind) => kind !== 'N' && others.includes(kind));
  return [others.length ? 1 : 0, others.includes('N') ? 1 : 0, best < 0 ? -RING_ORDER.length : -best, ringCount, symbols.length, others.length, ...counts];
}

const heteroOrder = (atoms: readonly string[]): number[] => RING_ORDER.flatMap((kind) => atoms.flatMap((symbol, index) => (symbol === kind ? [index + 1] : [])));

function singleRings(graph: Graph, ring: readonly number[]): readonly Skeleton[] {
  const symbols = ring.map((atom) => graph.symbols[atom]!);
  const size = ring.length;
  const hasOthers = symbols.some((symbol) => symbol !== 'C');
  return turnsOf(around(graph, ring)).map((atoms): Skeleton => {
    const kinds = atoms.map((atom) => graph.symbols[atom]!);
    const bonds = atoms.map((atom, index) => pairsBetween(graph, atom, atoms[(index + 1) % size]!));
    const doubles = bonds.flatMap((pairs, index) => (pairs === 2 ? [index + 1] : []));
    const triples = bonds.flatMap((pairs, index) => (pairs === 3 ? [index + 1] : []));
    const heteroLocants = [...heteroOrder(kinds).slice(0, 1), ...kinds.flatMap((symbol, index) => (symbol === 'C' ? [] : [index + 1])), ...heteroOrder(kinds)];
    const shared = { ...NOTHING_ADDED, atoms, symbol: seniorIn(kinds), isRing: true, heteroLocants, seniority: [...heteroSeniority(symbols, 1), doubles.length + triples.length, doubles.length], labels: atoms.map((_, index) => index + 1) };
    if (!hasOthers) {
      const isBenzene = size === 6 && doubles.length === 3;
      if (isBenzene) return { ...shared, stem: 'benzene', plainName: 'benzene', canOmitLocants: true };
      const name = (isPlain: boolean): string => `cyclo${chainStem(size)}${endings(doubles, triples, isPlain)}`;
      return { ...shared, doubles, triples, stem: name(false), plainName: doubles.length + triples.length < 2 ? name(true) : name(false), canOmitLocants: doubles.length + triples.length === 0 };
    }
    if (triples.length) throw new CannotName('A triple bond in a ring with other atoms.');
    const inDouble = new Set(doubles.flatMap((at) => [at, (at % size) + 1]));
    const canDouble = kinds.map((symbol) => !['O', 'S', 'Se', 'Te'].includes(symbol));
    const open = canDouble.flatMap((can, index) => (can && !inDouble.has(index + 1) ? [index + 1] : []));
    if (!doubles.length) {
      const name = heteroRingName(kinds, true);
      return { ...shared, stem: name, plainName: name, canOmitLocants: false };
    }
    const name = heteroRingName(kinds, false);
    if (canDouble.some((can, index) => !can && inDouble.has(index + 1)) || inDouble.size !== doubles.length * 2) throw new CannotName('Double bonds that crowd one atom.');
    const spares = sparesOf(canDouble);
    if (open.length % 2 !== spares % 2 || open.length < spares) throw new CannotName('A ring that no hydro prefix fits.');
    const single = { ...shared, core: { name, open, spares } };
    return withHydrogens(single, open.slice(0, spares), open.slice(spares), []);
  });
}

function withHydrogens(skeleton: Omit<Skeleton, 'stem' | 'plainName' | 'canOmitLocants'>, indicated: readonly number[], hydro: readonly number[], beside: readonly number[]): Skeleton {
  const held = (at: readonly number[]): string => at.map((each) => `${each}H`).join(',');
  const stem = `${hydro.length ? `${hydro.join(',')}-${several(hydro.length)}hydro${indicated.length ? '-' : ''}` : ''}${indicated.length ? `${held(indicated)}-` : ''}${skeleton.core!.name}`;
  return { ...skeleton, indicated, added: hydro, stem, plainName: stem, canOmitLocants: false, besideSuffix: beside.length ? `(${held(beside)})` : '' };
}

export function makingRoomFor(skeleton: Skeleton, suffixes: readonly number[]): Skeleton {
  if (!skeleton.core) return skeleton;
  const { open, spares } = skeleton.core;
  const taken = open.filter((at) => suffixes.includes(at));
  const rest = open.filter((at) => !suffixes.includes(at));
  if (!taken.length) return skeleton;
  if (!spares) return rest.length <= taken.length ? withHydrogens(skeleton, [], [], rest) : skeleton;
  const lowest = [...rest, ...taken].slice(0, spares);
  if (rest.length <= spares) return withHydrogens(skeleton, [...lowest].sort((a, b) => a - b), [], []);
  if (taken.length < spares || (open.length - spares) % 2) return skeleton;
  const indicated = taken.slice(0, spares);
  const hydro = open.filter((at) => !indicated.includes(at) && !suffixes.includes(at));
  return hydro.length % 2 ? skeleton : withHydrogens(skeleton, indicated, hydro, []);
}

function sparesOf(canDouble: readonly boolean[]): number {
  const closed = canDouble.indexOf(false);
  if (closed < 0) return canDouble.length % 2;
  const opened = [...canDouble.slice(closed), ...canDouble.slice(0, closed)];
  let [spares, run] = [0, 0];
  for (const can of [...opened, false]) {
    if (can) run++;
    else {
      spares += run % 2;
      run = 0;
    }
  }
  return spares;
}

const seniorIn = (symbols: readonly string[]): string => RING_SENIORS.find((symbol) => symbols.includes(symbol)) ?? 'C';
const RING_SENIORS = ['N', 'P', 'As', 'Sb', 'Bi', 'Si', 'Ge', 'Sn', 'Pb', 'B', 'Al', 'Ga', 'In', 'Tl', 'O', 'S', 'Se', 'Te'];

interface Numbered {
  readonly atoms: readonly number[];
  readonly sizes: readonly number[];
  readonly bridges: readonly (readonly [size: number, low: number, high: number])[];
}

const MOST_WALKS = 60000;

function cyclesIn(near: ReadonlyMap<number, readonly number[]>): number[][] {
  let longest: number[][] = [];
  let walks = 0;
  for (const start of near.keys()) {
    const grow = (path: number[]): void => {
      if (++walks > MOST_WALKS) throw new CannotName('Too many ways around.');
      for (const next of near.get(path[path.length - 1]!)!) {
        if (next === start && path.length > 2 && path[1]! < path[path.length - 1]!) {
          if (path.length > (longest[0]?.length ?? 0)) longest = [];
          if (path.length >= (longest[0]?.length ?? 0)) longest.push([...path]);
        }
        if (next > start && !path.includes(next)) grow([...path, next]);
      }
    };
    grow([start]);
  }
  return longest;
}

function bridgesFrom(near: ReadonlyMap<number, readonly number[]>, placed: ReadonlySet<number>, used: ReadonlySet<string>): number[][] {
  const paths: number[][] = [];
  const grow = (path: number[]): void => {
    const last = path[path.length - 1]!;
    for (const next of near.get(last)!) {
      if (path.includes(next)) continue;
      if (!placed.has(next)) grow([...path, next]);
      else if (path.length > 1 || !used.has(`${last}-${next}`)) paths.push([...path, next]);
    }
  };
  for (const start of placed) grow([start]);
  return paths;
}

function numberedAround(near: ReadonlyMap<number, readonly number[]>): readonly Numbered[] {
  const rings = cyclesIn(near);
  let options = rings.flatMap((ring) => {
    const placed = new Set(ring);
    const used = new Set(ring.flatMap((atom, index) => [`${atom}-${ring[(index + 1) % ring.length]!}`, `${ring[(index + 1) % ring.length]!}-${atom}`]));
    return bridgesFrom(near, placed, used).map((bridge) => ({ ring, bridge }));
  });
  const widest = Math.max(...options.map(({ bridge }) => bridge.length));
  options = options.filter(({ bridge }) => bridge.length === widest);
  const found = options.flatMap(({ ring, bridge }): Numbered[] => {
    const first = bridge[0]!;
    const second = bridge[bridge.length - 1]!;
    return turnsOf(ring).flatMap((turn) => {
      if (turn[0] !== first) return [];
      const reach = turn.indexOf(second);
      const [long, short] = [reach - 1, ring.length - reach - 1];
      if (long < short) return [];
      return secondaryBridges(near, turn, bridge).map(({ atoms: all, bridges }) => ({ atoms: all, sizes: [long, short, bridge.length - 2], bridges }));
    });
  });
  if (!found.length) throw new CannotName('A cage that these rules do not reach.');
  const key = ({ sizes, bridges }: Numbered): number[] => [-sizes[1]!, ...bridges.map(([size]) => -size), ...bridges.flatMap(([, low, high]) => [low, high]).sort((a, b) => a - b), ...bridges.flatMap(([, low, high]) => [low, high])];
  const best = found.map((each) => ({ each, key: key(each) })).sort((a, b) => compareLists(a.key, b.key));
  return best.filter((each) => compareLists(each.key, best[0]!.key) === 0).map(({ each }) => each);
}

function secondaryBridges(near: ReadonlyMap<number, readonly number[]>, turn: readonly number[], bridge: readonly number[]): readonly Pick<Numbered, 'atoms' | 'bridges'>[] {
  const atoms = [...turn, ...bridge.slice(1, -1)];
  const bridges: (readonly [number, number, number])[] = [];
  const used = new Set<string>();
  const mark = (path: readonly number[]): void => path.slice(1).forEach((atom, index) => used.add(`${atom}-${path[index]!}`).add(`${path[index]!}-${atom}`));
  mark([...turn, turn[0]!]);
  mark(bridge);
  const main = new Set(atoms);
  const joins = [...near.values()].reduce((sum, list) => sum + list.length, 0);
  while (used.size < joins) {
    const [next] = bridgesFrom(near, new Set(atoms), used)
      .map((path) => ({ path, high: atoms.indexOf(path[0]!) + 1, low: atoms.indexOf(path[path.length - 1]!) + 1, isDependent: Number(!main.has(path[0]!) || !main.has(path[path.length - 1]!)) }))
      .filter(({ high, low }) => high > low)
      .sort((a, b) => a.isDependent - b.isDependent || b.path.length - a.path.length || b.high - a.high || b.low - a.low);
    if (!next) return [];
    mark(next.path);
    atoms.push(...next.path.slice(1, -1));
    bridges.push([next.path.length - 2, next.low, next.high]);
  }
  return [{ atoms, bridges }];
}

const BRIDGED_WORDS = ['', '', 'bi', 'tri', 'tetra', 'penta', 'hexa', 'hepta', 'octa'] as const;
const MOST_RINGS = 6;

function bridgedRings(graph: Graph, ring: readonly number[], ringCount: number): readonly Skeleton[] {
  if (ringCount > MOST_RINGS) throw new CannotName('Too many rings in one cage.');
  const near = new Map(ring.map((atom) => [atom, graph.links[atom]!.filter(({ to }) => ring.includes(to)).map(({ to }) => to)]));
  return numberedAround(near).map(({ atoms, sizes, bridges }) => replacedRing(graph, atoms, ringCount, `${BRIDGED_WORDS[ringCount]}cyclo[${[...sizes, ...bridges.map(([size, low, high]) => `${size}^{${low},${high}}`)].join('.')}]`));
}

const CAGE_NAMES: Readonly<Record<string, string>> = { 'tricyclo[3.3.1.1^{3,7}]decane': 'adamantane', 'pentacyclo[4.2.0.0^{2,5}.0^{3,8}.0^{4,7}]octane': 'cubane', 'pentacyclo[4.2.0.0^{3,8}.0^{4,7}.0^{2,5}]octane': 'cubane' };

function replacedRing(graph: Graph, atoms: readonly number[], ringCount: number, shape: string): Skeleton {
  const kinds = atoms.map((atom) => graph.symbols[atom]!);
  const bonds = atoms.flatMap((from, low) => atoms.slice(low + 1).flatMap((to, step) => {
    const pairs = pairsBetween(graph, from, to);
    return pairs > 1 ? [{ pairs, low: low + 1, label: step === 0 ? `${low + 1}` : `${low + 1}(${low + step + 2})` }] : [];
  }));
  const doubles = bonds.filter(({ pairs }) => pairs === 2);
  const triples = bonds.filter(({ pairs }) => pairs === 3);
  if (triples.some(({ label }) => label.includes('('))) throw new CannotName('A triple bond across a cage.');
  const replacing = RING_ORDER.flatMap((kind) => {
    const at = kinds.flatMap((symbol, index) => (symbol === kind ? [index + 1] : []));
    return at.length ? [`${at.join(',')}-${several(at.length)}${REPLACING[kind]}`] : [];
  });
  const spelled = `${replacing.join('-')}${shape}${chainStem(atoms.length)}${endings(doubles.map(({ label }) => label), triples.map(({ low }) => low), false)}`;
  const stem = CAGE_NAMES[spelled] ?? spelled;
  return {
    ...NOTHING_ADDED,
    atoms,
    symbol: seniorIn(kinds),
    isRing: true,
    heteroLocants: [...kinds.flatMap((symbol, index) => (symbol === 'C' ? [] : [index + 1])), ...heteroOrder(kinds)],
    doubles: doubles.map(({ low }) => low),
    triples: triples.map(({ low }) => low),
    seniority: [...heteroSeniority(kinds, ringCount), doubles.length + triples.length, doubles.length],
    stem,
    plainName: stem,
    canOmitLocants: false,
    labels: atoms.map((_, index) => index + 1),
  };
}

function spiroRings(graph: Graph, ring: readonly number[], middle: number): readonly Skeleton[] {
  const arms = new Map<number, number[]>();
  for (const { to } of graph.links[middle]!) {
    if (!ring.includes(to) || [...arms.values()].some((arm) => arm.includes(to))) continue;
    const arm = [to];
    for (;;) {
      const next = graph.links[arm[arm.length - 1]!]!.find((link) => ring.includes(link.to) && link.to !== middle && !arm.includes(link.to));
      if (!next) break;
      arm.push(next.to);
    }
    arms.set(to, arm);
  }
  const both = [...arms.values()];
  if (both.length !== 2) throw new CannotName('Rings joined at more than one point.');
  const shortest = Math.min(...both.map(({ length }) => length));
  const ways = (arm: readonly number[]): readonly (readonly number[])[] => [arm, [...arm].reverse()];
  return both.flatMap((first, index) => {
    const second = both[1 - index]!;
    if (first.length !== shortest) return [];
    return ways(first).flatMap((small) => ways(second).map((large) => replacedRing(graph, [...small, middle, ...large], 2, `spiro[${small.length}.${large.length}]`)));
  });
}

const FUSION = { six: [1, 2, 3, 4, 100, 5, 6, 7, 8, 101], five: [1, 2, 3, 100, 4, 5, 6, 7, 101] } as const;
const FUSED_NAMES: Readonly<Record<string, string>> = {
  '10:': 'naphthalene',
  '10:N1': 'quinoline',
  '10:N2': 'isoquinoline',
  '10:N1,N2': 'cinnoline',
  '10:N1,N3': 'quinazoline',
  '10:N1,N4': 'quinoxaline',
  '10:N2,N3': 'phthalazine',
  '10:N1,N5': '1,5-naphthyridine',
  '10:N1,N8': '1,8-naphthyridine',
  '9:': '1H-indene',
  '9:N1': '1H-indole',
  '9:O1': '1-benzofuran',
  '9:S1': '1-benzothiophene',
  '9:N1,N2': '1H-indazole',
  '9:N1,N3': '1H-benzimidazole',
  '9:O1,N3': '1,3-benzoxazole',
  '9:S1,N3': '1,3-benzothiazole',
};

function fusedRings(graph: Graph, ring: readonly number[]): readonly Skeleton[] {
  const inside = (atom: number): readonly number[] => graph.links[atom]!.filter(({ to }) => ring.includes(to)).map(({ to }) => to);
  const joints = ring.filter((atom) => inside(atom).length === 3);
  const labels = ring.length === 10 ? FUSION.six : ring.length === 9 ? FUSION.five : [];
  const [one, other] = joints;
  if (joints.length !== 2 || !labels.length || !inside(one!).includes(other!)) return [];
  const starts = joints.flatMap((joint) => inside(joint).filter((atom) => atom !== one && atom !== other).map((start) => ({ joint, start })));
  return starts.flatMap(({ joint, start }): Skeleton[] => {
    const atoms = [start];
    for (;;) {
      const last = atoms[atoms.length - 1]!;
      const next = inside(last).find((atom) => !atoms.includes(atom) && atom !== joint && !(joints.includes(atom) && joints.includes(last)));
      if (next === undefined) break;
      atoms.push(next);
    }
    atoms.push(joint);
    if (atoms.length !== labels.length || labels[atoms.findIndex((atom) => joints.includes(atom))] !== 100) return [];
    const kinds = atoms.map((atom) => graph.symbols[atom]!);
    const single = atoms.flatMap((atom, index) => (graph.links[atom]!.some(({ to, pairs }) => pairs === 2 && ring.includes(to)) ? [] : [index]));
    if (single.length !== ring.length % 2 || single.some((index) => index !== 0)) return [];
    const others = kinds.flatMap((symbol, index) => (symbol === 'C' ? [] : [{ symbol, locant: labels[index]! }])).sort((a, b) => RING_ORDER.indexOf(a.symbol) - RING_ORDER.indexOf(b.symbol) || a.locant - b.locant);
    const name = FUSED_NAMES[`${ring.length}:${others.map(({ symbol, locant }) => `${symbol}${locant}`).join(',')}`];
    if (!name) return [];
    return [{ ...NOTHING_ADDED, atoms, symbol: seniorIn(kinds), isRing: true, heteroLocants: others.map(({ locant }) => locant), seniority: [...heteroSeniority(kinds, 2), 5, 5], stem: name, plainName: name, canOmitLocants: false, labels }];
  });
}

const BENZENE_LIKE = 3;

function hasFlatSix(graph: Graph, ring: readonly number[]): boolean {
  const inside = (atom: number): readonly { readonly to: number; readonly pairs: number }[] => graph.links[atom]!.filter(({ to }) => ring.includes(to));
  const walk = (path: readonly number[], doubles: number): boolean => {
    const last = path[path.length - 1]!;
    return inside(last).some(({ to, pairs }) => {
      const now = doubles + (pairs === 2 ? 1 : 0);
      if (path.length === 6) return to === path[0] && now === BENZENE_LIKE;
      return !path.includes(to) && walk([...path, to], now);
    });
  };
  return ring.some((atom) => walk([atom], 0));
}

export function ringsOf(graph: Graph): readonly Skeleton[] {
  return graph.rings.flatMap((ring) => {
    if (ring.some((atom) => graph.isUnusual[atom] || graph.charges[atom] !== 0 || !(graph.symbols[atom] === 'C' || graph.symbols[atom]! in REPLACING))) throw new CannotName('An atom these ring names do not reach.');
    const joins = ring.reduce((sum, atom) => sum + graph.links[atom]!.filter(({ to }) => graph.isRingBond(atom, to)).length, 0) / 2;
    const ringCount = joins - ring.length + 1;
    if (ringCount === 1) return singleRings(graph, ring);
    const crossing = ring.find((atom) => graph.links[atom]!.filter(({ to }) => graph.isRingBond(atom, to)).length === 4 && isSpiro(graph, ring, atom));
    if (crossing !== undefined) {
      if (ringCount !== 2) throw new CannotName('Many rings joined at points.');
      return spiroRings(graph, ring, crossing);
    }
    const fused = fusedRings(graph, ring);
    if (fused.length) return fused;
    if (hasFlatSix(graph, ring)) throw new CannotName('Flat rings grown together.');
    return bridgedRings(graph, ring, ringCount);
  });
}

function isSpiro(graph: Graph, ring: readonly number[], middle: number): boolean {
  const reached = [ring.find((atom) => atom !== middle)!];
  for (const atom of reached) for (const { to } of graph.links[atom]!) if (to !== middle && ring.includes(to) && !reached.includes(to)) reached.push(to);
  return reached.length < ring.length - 1;
}
