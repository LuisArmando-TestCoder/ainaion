/** @central Names a molecule from its structure by substitutive nomenclature, as the IUPAC recommendations of 2013 lay it out: find the most senior group, choose the parent chain or ring, number it, and name everything else as a prefix. It refuses what it does not know, and never guesses. */
import { type Molecule } from '../molecule.ts';
import { type Graph, graphOf, type Link } from './graph.ts';
import { chainsOf, makingRoomFor, ringsOf, type Skeleton } from './skeletons.ts';
import { bracketed, CannotName, citedText, compareLists, inCitedOrder, joined, type Locant, PARENT_ORDER, type Placed, type Prefix, several } from './words.ts';

const CLASSES = ['acid', 'sulfonic', 'ester', 'sulfonate', 'halide', 'sulfonylHalide', 'amide', 'sulfonamide', 'nitrile', 'aldehyde', 'ketone', 'thione', 'alcohol', 'thiol', 'peroxol', 'amine', 'imine'] as const;
type ClassName = (typeof CLASSES)[number];
type Attached = 'ketone' | 'thione' | 'alcohol' | 'thiol' | 'peroxol' | 'amine' | 'imine';

export interface Group {
  readonly kind: ClassName;
  readonly carbon: number;
  readonly outside: readonly number[];
}

const HALOGENS: Readonly<Record<string, readonly [prefix: string, salt: string]>> = { F: ['fluoro', 'fluoride'], Cl: ['chloro', 'chloride'], Br: ['bromo', 'bromide'], I: ['iodo', 'iodide'] };
const HYDROXYLS: Readonly<Record<string, readonly [bare: string, oxy: string]>> = { O: ['hydroxy', 'oxy'], S: ['sulfanyl', 'sulfanyl'], Se: ['selanyl', 'selanyl'], Te: ['tellanyl', 'tellanyl'] };
const DOUBLED: Readonly<Record<string, string>> = { O: 'oxo', S: 'sulfanylidene', Se: 'selanylidene', Te: 'tellanylidene' };
const CONTRACTED = /(?<!cyclo)(meth|eth|prop|but|phen)yl$/;
const NOWHERE = -1;
const SUFFIXES: Readonly<Record<Attached, string>> = { ketone: 'one', thione: 'thione', alcohol: 'ol', thiol: 'thiol', peroxol: 'peroxol', amine: 'amine', imine: 'imine' };
const CHAIN_ENDS: Readonly<Record<string, readonly [inChain: string, outside: string]>> = { acid: ['oic acid', 'carboxylic acid'], ester: ['oate', 'carboxylate'], halide: ['oyl', 'carbonyl'], amide: ['amide', 'carboxamide'], nitrile: ['nitrile', 'carbonitrile'], aldehyde: ['al', 'carbaldehyde'], sulfonic: ['', 'sulfonic acid'], sulfonate: ['', 'sulfonate'], sulfonylHalide: ['', 'sulfonyl'], sulfonamide: ['', 'sulfonamide'] };
const KEPT_ENDS: Readonly<Record<string, readonly string[]>> = {
  acid: ['formic acid', 'acetic acid', 'benzoic acid'],
  ester: ['formate', 'acetate', 'benzoate'],
  halide: ['formyl', 'acetyl', 'benzoyl'],
  amide: ['formamide', 'acetamide', 'benzamide'],
  nitrile: ['formonitrile', 'acetonitrile', 'benzonitrile'],
  aldehyde: ['formaldehyde', 'acetaldehyde', 'benzaldehyde'],
};
const KEPT_WHOLE: Readonly<Record<string, string>> = { benzenol: 'phenol', benzenamine: 'aniline' };

interface Around {
  readonly graph: Graph;
  readonly skeletons: readonly Skeleton[];
  readonly branches: readonly Skeleton[];
}

const linksBesides = ({ links }: Graph, atom: number, ...without: readonly number[]): readonly Link[] => links[atom]!.filter(({ to }) => !without.includes(to));

function isNitro(graph: Graph, atom: number): boolean {
  const ends = graph.links[atom]!.filter(({ to }) => graph.symbols[to] === 'O' && graph.links[to]!.length === 1 && graph.hydrogens[to] === 0);
  return graph.symbols[atom] === 'N' && graph.links[atom]!.length === 3 && ends.length === 2 && ends.some(({ pairs }) => pairs === 2) && ends.some(({ pairs }) => pairs === 1);
}

function isNitroso({ symbols, links }: Graph, atom: number): boolean {
  return symbols[atom] === 'N' && links[atom]!.length === 2 && links[atom]!.some(({ to, pairs }) => pairs === 2 && symbols[to] === 'O' && links[to]!.length === 1);
}

const oxosOn = ({ symbols, links }: Graph, atom: number): readonly number[] => links[atom]!.filter(({ to, pairs }) => pairs === 2 && symbols[to] === 'O').map(({ to }) => to);
const isSulfonyl = (graph: Graph, atom: number): boolean => graph.symbols[atom] === 'S' && graph.ringOf[atom] === -1 && graph.links[atom]!.length === 4 && oxosOn(graph, atom).length === 2;
const isSulfinyl = (graph: Graph, atom: number): boolean => graph.symbols[atom] === 'S' && graph.ringOf[atom] === -1 && graph.links[atom]!.length === 3 && oxosOn(graph, atom).length === 1;

function sulfonylGroup(graph: Graph, sulfur: number): readonly Group[] {
  const { symbols, hydrogens, links, ringOf } = graph;
  const oxos = oxosOn(graph, sulfur);
  const others = linksBesides(graph, sulfur, ...oxos).map(({ to }) => to);
  const partner = others.find((to) => symbols[to] !== 'C');
  if (partner === undefined || !others.some((to) => symbols[to] === 'C')) return [];
  const outside = [oxos[0]!, partner, oxos[1]!];
  if (symbols[partner]! in HALOGENS && !graph.isUnusual[partner]) return [{ kind: 'sulfonylHalide', carbon: sulfur, outside }];
  if (symbols[partner] === 'O' && hydrogens[partner] === 1) return [{ kind: 'sulfonic', carbon: sulfur, outside }];
  if (symbols[partner] === 'O' && links[partner]!.every(({ to }) => to === sulfur || symbols[to] === 'C')) return [{ kind: 'sulfonate', carbon: sulfur, outside }];
  if (symbols[partner] === 'N' && ringOf[partner] === -1 && links[partner]!.every(({ to, pairs }) => pairs === 1 && (to === sulfur || symbols[to] === 'C'))) return [{ kind: 'sulfonamide', carbon: sulfur, outside }];
  return [];
}

function groupsOf(graph: Graph): readonly Group[] {
  const { symbols, hydrogens, links, ringOf } = graph;
  const isEnd = (atom: number): boolean => links[atom]!.length === 1;
  return symbols.flatMap((symbol, atom): readonly Group[] => {
    if (symbol === 'C') {
      const others = links[atom]!.filter(({ to }) => symbols[to] !== 'C');
      const [triple] = others.filter(({ to, pairs }) => pairs === 3 && symbols[to] === 'N' && links[to]!.length === 1);
      if (triple) return [{ kind: 'nitrile', carbon: atom, outside: [triple.to] }];
      const thio = others.find(({ to, pairs }) => pairs === 2 && symbols[to] === 'S' && links[to]!.length === 1);
      if (thio && linksBesides(graph, atom, thio.to).every(({ to, pairs }) => pairs === 1 && (symbols[to] === 'C' || ringOf[atom] !== -1))) return [{ kind: 'thione', carbon: atom, outside: [thio.to] }];
      const oxo = others.find(({ to, pairs }) => pairs === 2 && symbols[to] === 'O');
      if (!oxo) return [];
      const rest = linksBesides(graph, atom, oxo.to);
      const single = rest.filter(({ to, pairs }) => pairs === 1 && symbols[to] !== 'C');
      if (ringOf[atom] === -1 && single.length === 1 && rest.length + hydrogens[atom]! === 2 && rest.length <= 2) {
        const partner = single[0]!.to;
        if (symbols[partner] === 'O' && hydrogens[partner] === 1) return [{ kind: 'acid', carbon: atom, outside: [oxo.to, partner] }];
        if (symbols[partner] === 'O' && links[partner]!.some(({ to }) => to !== atom && symbols[to] === 'C')) return [{ kind: 'ester', carbon: atom, outside: [oxo.to, partner] }];
        if (symbols[partner]! in HALOGENS && !graph.isUnusual[partner]) return [{ kind: 'halide', carbon: atom, outside: [oxo.to, partner] }];
        if (symbols[partner] === 'N' && graph.charges[partner] === 0 && ringOf[partner] === -1 && links[partner]!.every(({ pairs }) => pairs === 1)) return [{ kind: 'amide', carbon: atom, outside: [oxo.to, partner] }];
      }
      if (ringOf[atom] === -1 && hydrogens[atom]! > 0) return [{ kind: 'aldehyde', carbon: atom, outside: [oxo.to] }];
      return rest.some(({ to }) => symbols[to] !== 'C') && ringOf[atom] === -1 ? [] : [{ kind: 'ketone', carbon: atom, outside: [oxo.to] }];
    }
    if (symbol === 'S' && isSulfonyl(graph, atom)) return sulfonylGroup(graph, atom);
    const carbons = links[atom]!.filter(({ to }) => ['C', 'Si', 'Ge', 'Sn'].includes(symbols[to]!));
    if (symbol === 'O' && hydrogens[atom] === 1 && isEnd(atom)) {
      const { to } = links[atom]![0]!;
      if (carbons.length) return [{ kind: 'alcohol', carbon: to, outside: [atom] }];
      if (symbols[to] === 'O' && links[to]!.length === 2) {
        const beyond = linksBesides(graph, to, atom)[0]!.to;
        return symbols[beyond] === 'C' ? [{ kind: 'peroxol', carbon: beyond, outside: [to, atom] }] : [];
      }
    }
    if (symbol === 'S' && hydrogens[atom] === 1 && carbons.length) return [{ kind: 'thiol', carbon: carbons[0]!.to, outside: [atom] }];
    if (symbol === 'N' && ringOf[atom] === -1 && graph.charges[atom] === 0) {
      if (links[atom]!.some(({ to }) => ['N', 'O'].includes(symbols[to]!) && !isNitro(graph, to) && !isNitroso(graph, to)) && !carbons.some(({ pairs }) => pairs === 2)) return [];
      const double = carbons.find(({ pairs }) => pairs === 2);
      if (double && links[double.to]!.filter(({ pairs }) => pairs === 2).length > 1) return [];
      if (double) return links[atom]!.some(({ to }) => symbols[to] === 'N') || links[atom]!.filter(({ pairs }) => pairs === 2).length > 1 ? [] : [{ kind: 'imine', carbon: double.to, outside: [atom] }];
      if (links[atom]!.some(({ pairs }) => pairs !== 1)) return [];
      return carbons.map(({ to }) => ({ kind: 'amine', carbon: to, outside: [atom] }));
    }
    return [];
  });
}

const isAttached = (kind: ClassName): kind is Attached => kind in SUFFIXES;

interface Candidate {
  readonly skeleton: Skeleton;
  readonly groups: readonly Group[];
  readonly at: readonly number[];
  readonly isInside: boolean;
}

const locantOf = ({ atoms, labels }: Skeleton, atom: number): number => labels[atoms.indexOf(atom)]!;

const FEWEST_BESIDE_A_CHAIN = 3;

function expressed(graph: Graph, skeleton: Skeleton, kind: ClassName, groups: readonly Group[]): Candidate {
  const { atoms } = skeleton;
  const has = (atom: number): boolean => atoms.includes(atom);
  if (isAttached(kind)) {
    const own = groups.filter(({ carbon }) => has(carbon));
    const at = own.map(({ carbon }) => locantOf(skeleton, carbon)).sort((a, b) => a - b);
    return { skeleton: ['ketone', 'thione', 'imine'].includes(kind) ? makingRoomFor(skeleton, at) : skeleton, groups: own, at, isInside: true };
  }
  const inside = groups.filter(({ carbon }) => has(carbon) && graph.symbols[carbon] === 'C');
  if (inside.length && skeleton.symbol === 'C' && !skeleton.isRing) {
    return { skeleton, groups: inside, at: inside.map(({ carbon }) => locantOf(skeleton, carbon)).sort((a, b) => a - b), isInside: true };
  }
  const isCrowded = groups.length >= FEWEST_BESIDE_A_CHAIN;
  if (!skeleton.isRing && skeleton.symbol === 'C' && !isCrowded && groups.some(({ carbon }) => graph.symbols[carbon] === 'C')) return { skeleton, groups: [], at: [], isInside: false };
  const beside = groups.flatMap((group) => {
    const link = graph.links[group.carbon]!.find(({ to, pairs }) => has(to) && pairs === 1 && !group.outside.includes(to));
    return link ? [{ group, at: locantOf(skeleton, link.to) }] : [];
  });
  return { skeleton, groups: beside.map(({ group }) => group), at: beside.map(({ at }) => at).sort((a, b) => a - b), isInside: false };
}

const ringRank = (skeleton: Skeleton): readonly number[] => (skeleton.isRing ? [1, ...skeleton.seniority] : [0, ...skeleton.seniority]);
const negated = (list: readonly number[]): number[] => list.map((value) => -value);

function numberingKey({ skeleton, at }: Candidate): readonly number[][] {
  const { heteroLocants, indicated, added, doubles, triples } = skeleton;
  return [[...heteroLocants], [...indicated], [...at], [...added, ...doubles, ...triples].sort((a, b) => a - b), [...added, ...doubles].sort((a, b) => a - b)];
}

function compareKeys(a: readonly (readonly number[])[], b: readonly (readonly number[])[]): number {
  for (let index = 0; index < Math.min(a.length, b.length); index++) {
    const order = compareLists(a[index]!, b[index]!);
    if (order) return order;
  }
  return 0;
}

function bestBy<Each>(all: readonly Each[], keyOf: (each: Each) => readonly (readonly number[])[]): readonly Each[] {
  if (!all.length) throw new CannotName('Nothing to build the name on.');
  const keyed = all.map((each) => ({ each, key: keyOf(each) }));
  const best = keyed.reduce((lowest, next) => (compareKeys(next.key, lowest.key) < 0 ? next : lowest));
  return keyed.filter(({ key }) => compareKeys(key, best.key) === 0).map(({ each }) => each);
}

function prefixesOn(around: Around, skeleton: Skeleton, hidden: readonly number[], from: number): Placed[] {
  const { graph } = around;
  return skeleton.atoms.flatMap((atom) =>
    linksBesides(graph, atom, ...skeleton.atoms, ...hidden, from).map(({ to, pairs }) => ({ ...prefixOf(around, to, atom, pairs), at: locantOf(skeleton, atom) })),
  );
}

const opensRoom = (graph: Graph, skeleton: Skeleton, atom: number): number => graph.hydrogens[atom]! + linksBesides(graph, atom, ...skeleton.atoms).length;

function parentText(around: Around, skeleton: Skeleton, placed: readonly Placed[]): string {
  const cited = inCitedOrder(placed);
  const isLone = placed.length <= 1;
  const isEverywhere = !skeleton.heteroLocants.length && cited.length === 1 && !cited[0]!.isCompound && skeleton.atoms.every((atom) => graph(around).hydrogens[atom] === 0) && placed.length === skeleton.atoms.reduce((sum, atom) => sum + opensRoom(graph(around), skeleton, atom), 0);
  const isPlain = skeleton.atoms.length === 1 || ((skeleton.canOmitLocants || !placed.length) && isLone) || (isEverywhere && placed.every(({ text }) => text !== 'oxo'));
  const stem = isPlain || !placed.length ? skeleton.plainName : skeleton.stem;
  const prefixes = citedText(cited, isPlain);
  return `${prefixes}${prefixes && /^\d/.test(stem) ? '-' : ''}${stem}`;
}

const graph = ({ graph: inside }: Around): Graph => inside;

function choose(candidates: readonly Candidate[], build: (candidate: Candidate) => { readonly placed: readonly Placed[]; readonly text: string }): string {
  const senior = bestBy(candidates, ({ skeleton, groups }) => [[-groups.length], [PARENT_ORDER.indexOf(skeleton.symbol)], negated(ringRank(skeleton))]);
  const numbered = bestBy(senior, numberingKey);
  const written = numbered.map((candidate) => ({ candidate, ...build(candidate) }));
  const rankOf = (at: Locant): number => (typeof at === 'number' ? at : 0);
  const key = ({ placed }: { readonly placed: readonly Placed[] }): number[][] => [[-placed.length], placed.map(({ at }) => rankOf(at)).sort((a, b) => a - b), inCitedOrder(placed).flatMap(({ at }) => at.map(rankOf))];
  return bestBy(written, key).map(({ text }) => text).sort()[0]!;
}

const joinedCount = (count: string, ending: string): string => (/^[ao]/.test(ending) && count.endsWith('a') ? `${count.slice(0, -1)}${ending}` : `${count}${ending}`);

function withLocants(text: string, at: readonly number[], ending: string, isBare: boolean, beside = ''): string {
  const word = joinedCount(several(at.length), ending);
  return isBare ? joined(text, word) : `${/^[aeiouy]/.test(word) && text.endsWith('e') ? text.slice(0, -1) : text}-${at.join(',')}${beside}-${word}`;
}

function nitrogenPrefixes(around: Around, nitrogen: number, from: number, at: Locant): Placed[] {
  return linksBesides(around.graph, nitrogen, from).map(({ to, pairs }) => ({ ...prefixOf(around, to, nitrogen, pairs), at }));
}

function endedText(around: Around, kind: ClassName, { skeleton, groups, at, isInside }: Candidate): { readonly placed: readonly Placed[]; readonly text: string } {
  const hidden = groups.flatMap(({ outside, carbon }) => (isAttached(kind) || isInside ? outside : [...outside, carbon]));
  const own = prefixesOn(around, skeleton, hidden, -1);
  if (isAttached(kind)) {
    const onNitrogen = kind === 'amine' || kind === 'imine' ? groups.flatMap(({ outside, carbon }) => nitrogenPrefixes(around, outside[0]!, carbon, groups.length > 1 ? `N${locantOf(skeleton, carbon)}` : 'N')) : [];
    if (onNitrogen.length && skeleton.atoms.length === 1 && groups.length > 1) throw new CannotName('Two nitrogens on one atom, both carrying more.');
    const placed = [...own, ...onNitrogen];
    const isBare = groups.length === 1 && !own.length && skeleton.canOmitLocants;
    const bareText = isBare ? skeleton.plainName : skeleton.stem;
    const ended = withLocants(bareText, at, SUFFIXES[kind], isBare || skeleton.atoms.length === 1, skeleton.besideSuffix);
    const isPhenyl = skeleton.stem === 'benzene' && groups.length === 1;
    const kept = isPhenyl ? KEPT_WHOLE[`benzen${SUFFIXES[kind]}`] : undefined;
    const main = kept ?? ended;
    const cited = citedText(inCitedOrder(placed), skeleton.atoms.length === 1 && !onNitrogen.length);
    const mixed = skeleton.atoms.length === 1 && onNitrogen.length && own.length ? citedText(inCitedOrder(placed.map((each) => (typeof each.at === 'number' ? { ...each, at: 1 } : each))), false) : cited;
    return { placed, text: `${mixed}${mixed && /^\d/.test(main) ? '-' : ''}${main}` };
  }
  if (skeleton.symbol === 'N' && !skeleton.isRing && skeleton.atoms.length === 1) {
    if (kind !== 'nitrile' || groups.length > 1) return refuse('A nitrogen that carries an acid.');
    return { placed: own, text: `${citedText(inCitedOrder(own), true)}cyanamide` };
  }
  const [inChain, outside] = CHAIN_ENDS[kind]!;
  const onNitrogen = kind === 'amide' || kind === 'sulfonamide' ? groups.flatMap(({ outside: ends, carbon }) => nitrogenPrefixes(around, ends[1]!, carbon, groups.length > 1 ? `N${isInside ? locantOf(skeleton, carbon) : at[groups.findIndex((group) => group.carbon === carbon)]!}` : 'N')) : [];
  if (onNitrogen.length && groups.length > 1 && !isInside) throw new CannotName('Several ring amides that carry more.');
  const placed = [...own, ...onNitrogen];
  const keptNames = KEPT_ENDS[kind] ?? [];
  const isBenzene = !isInside && skeleton.stem === 'benzene' && groups.length === 1;
  const isShort = isInside && groups.length === 1 && skeleton.atoms.length <= 2 && !skeleton.doubles.length && !skeleton.triples.length;
  const kept = isBenzene ? keptNames[2] : isShort ? keptNames[skeleton.atoms.length - 1] : undefined;
  const isLoneAcid = isShort && !onNitrogen.length;
  const cited = citedText(inCitedOrder(placed), isLoneAcid);
  const plainRing = skeleton.canOmitLocants && groups.length === 1 && !own.length;
  const ended = kept ?? (isInside ? joined(skeleton.stem, `${several(groups.length)}${inChain}`) : withLocants(plainRing ? skeleton.plainName : skeleton.stem, at, outside, plainRing || skeleton.atoms.length === 1).replace(/e(-[\d,]+-(?:di|tri|tetra|penta|hexa)?carb)/, 'e$1'));
  const halogens = kind === 'halide' || kind === 'sulfonylHalide' ? groups.map(({ outside: ends }) => HALOGENS[around.graph.symbols[ends[1]!]!]![1]) : [];
  if (new Set(halogens).size > 1) throw new CannotName('Two kinds of acid halide.');
  const salt = halogens.length ? ` ${several(halogens.length)}${halogens[0]}` : '';
  const alcohols = kind === 'ester' || kind === 'sulfonate' ? inCitedOrder(groups.map(({ outside: ends, carbon }) => ({ ...prefixOf(around, linksBesides(around.graph, ends[1]!, carbon)[0]!.to, ends[1]!, 1), at: 1 }))) : [];
  const partners = alcohols.map(({ text, isCompound, at: many }) => (isCompound ? (many.length > 1 ? citedText([{ text, isCompound, at: many }], true) : text) : `${several(many.length)}${text}`)).join(' ');
  return { placed, text: `${partners ? `${partners} ` : ''}${cited}${cited && /^\d/.test(ended) ? '-' : ''}${ended}${salt}` };
}

function carbonicName(around: Around, carbon: number): string | undefined {
  const { graph: inside } = around;
  const partners = inside.links[carbon]!.filter(({ pairs }) => pairs === 1).map(({ to }) => to);
  const kindOf = (atom: number): string => (inside.isUnusual[atom] ? refuse('An unusual partner of a carbonate.') : inside.symbols[atom]! in HALOGENS ? 'X' : inside.symbols[atom]!);
  const [first, second] = partners.sort((a, b) => 'NOX'.indexOf(kindOf(a)) - 'NOX'.indexOf(kindOf(b)));
  if (first === undefined || second === undefined || partners.some((atom) => inside.charges[atom] !== 0 || inside.ringOf[atom] !== -1 || inside.links[atom]!.some(({ pairs }) => pairs !== 1))) return undefined;
  const onNitrogen = (atom: number, at: Locant): Placed[] => nitrogenPrefixes(around, atom, carbon, at);
  const alcoholOf = (atom: number): Prefix | undefined => linksBesides(inside, atom, carbon).map(({ to }) => (inside.symbols[to] === 'C' ? prefixOf(around, to, atom, 1) : refuse('An unusual carbonate.')))[0];
  const kinds = `${kindOf(first)}${kindOf(second)}`;
  if (kinds === 'NN') return bestUrea(onNitrogen(first, 'N'), onNitrogen(second, 'N'), onNitrogen(first, "N'"), onNitrogen(second, "N'"));
  const halide = HALOGENS[inside.symbols[second]!]?.[1];
  const lead = kinds.startsWith('N') ? citedText(inCitedOrder(onNitrogen(first, 1)), true) : '';
  if (kinds === 'NX') return `${lead}carbamoyl ${halide}`;
  if (kinds === 'XX') return first === second ? undefined : carbonylHalide(inside, [first, second]);
  const [one, other] = [first, second].filter((atom) => kindOf(atom) === 'O').map(alcoholOf);
  if (kinds === 'NO') return one ? `${one.text} ${lead}carbamate` : `${lead}carbamic acid`;
  if (kinds === 'OX') return one ? `${one.text} carbono${halide!.slice(0, -1)}ate` : `carbono${halide!.slice(0, -1)}ic acid`;
  if (!one && !other) return 'carbonic acid';
  if (!one || !other) return `${(one ?? other)!.text} hydrogen carbonate`;
  if (one.text === other.text) return `${one.isCompound ? `bis${bracketed(one.text)}` : `di${one.text}`} carbonate`;
  return `${inCitedOrder([{ ...one, at: 1 }, { ...other, at: 1 }]).map(({ text }) => text).join(' ')} carbonate`;
}

function bestUrea(plainFirst: readonly Placed[], plainSecond: readonly Placed[], primedFirst: readonly Placed[], primedSecond: readonly Placed[]): string {
  const ways = [[...plainFirst, ...primedSecond], [...plainSecond, ...primedFirst]];
  const primes = (placed: readonly Placed[]): number[][] => [[placed.filter(({ at }) => at === "N'").length], inCitedOrder(placed).flatMap(({ at }) => at.map((each) => (each === 'N' ? 0 : 1)))];
  const [best] = bestBy(ways, primes);
  return `${citedText(inCitedOrder(best!), false)}urea`;
}

function carbonylHalide({ symbols }: Graph, atoms: readonly number[]): string {
  const salts = atoms.map((atom) => HALOGENS[symbols[atom]!]![1]).sort();
  return salts[0] === salts[1] ? `carbonyl di${salts[0]}` : `carbonyl ${salts.join(' ')}`;
}

function azidesOf({ symbols, links, ringOf }: Graph): readonly (readonly number[])[] {
  return symbols.flatMap((symbol, middle) => {
    const near = links[middle]!;
    const end = near.find(({ to }) => links[to]!.length === 1);
    const isAzide = symbol === 'N' && ringOf[middle] === -1 && end && near.length === 2 && near.every(({ to, pairs }) => pairs === 2 && symbols[to] === 'N' && links[to]!.length <= 2);
    return isAzide ? [[middle, ...near.map(({ to }) => to)]] : [];
  });
}

function refuseOtherCharges(graph: Graph, azides: readonly number[]): void {
  const inNitro = (atom: number): boolean => isNitro(graph, atom) || graph.links[atom]!.some(({ to }) => isNitro(graph, to));
  const inAcid = (atom: number): boolean => graph.isUnusual[atom]! || (graph.symbols[atom] === 'O' && graph.links[atom]!.some(({ to }) => graph.isUnusual[to]));
  if (graph.charges.some((charge, atom) => charge !== 0 && !azides.includes(atom) && !inNitro(atom) && !inAcid(atom))) throw new CannotName('Charges held inside the molecule.');
}

const isCarbonic = ({ symbols, links, hydrogens }: Graph, atom: number): boolean => symbols[atom] === 'C' && !hydrogens[atom] && links[atom]!.length === 3 && links[atom]!.some(({ to, pairs }) => pairs === 2 && symbols[to] === 'O') && links[atom]!.every(({ to, pairs }) => (pairs === 2 ? symbols[to] === 'O' : ['N', 'O'].includes(symbols[to]!) || symbols[to]! in HALOGENS));

function nitricName(around: Around): string | undefined {
  const { graph: inside } = around;
  const ends = inside.symbols.flatMap((_, atom) => (isNitro(inside, atom) || isNitroso(inside, atom) ? [atom] : []));
  const [nitrogen] = ends;
  if (ends.length !== 1 || nitrogen === undefined) return undefined;
  const oxygen = inside.links[nitrogen]!.find(({ to, pairs }) => pairs === 1 && inside.links[to]!.length === 2 && inside.symbols[to] === 'O')?.to;
  const alkyl = oxygen === undefined ? undefined : linksBesides(inside, oxygen, nitrogen)[0]?.to;
  if (oxygen === undefined || alkyl === undefined || inside.symbols[alkyl] !== 'C' || inside.ringOf[oxygen] !== -1) return undefined;
  return `${prefixOf(around, alkyl, oxygen, 1).text} ${isNitro(inside, nitrogen) ? 'nitrate' : 'nitrite'}`;
}

function radicalName(around: Around, open: number): string {
  const { text } = around.graph.symbols[open] === 'N' ? hydridePrefix(around, open, NOWHERE, 1) : prefixOf(around, open, NOWHERE, 1);
  return text.endsWith('yl') ? text : refuse('A lone electron these rules do not reach.');
}

function wholeName(around: Around): string {
  const { graph: inside } = around;
  if (inside.open !== undefined) return inside.symbols.includes('C') || inside.hydrogens.some(Boolean) ? radicalName(around, inside.open) : refuse('A small radical.');
  if (inside.symbols.every((symbol) => symbol === inside.symbols[0]) && inside.symbols[0] !== 'C' && !inside.hydrogens.some(Boolean)) return refuse('An element on its own.');
  if (inside.symbols.some((symbol, atom) => symbol === 'C' && !inside.hydrogens[atom] && inside.links[atom]!.every(({ to, pairs }) => pairs === 2 && inside.symbols[to]! in DOUBLED))) return refuse('An oxide of carbon.');
  const all = groupsOf(around.graph);
  const kind = CLASSES.find((each) => all.some((group) => group.kind === each));
  const carbonic = inside.symbols.flatMap((_, atom) => (isCarbonic(inside, atom) ? [atom] : []));
  if (carbonic.length === 1 && kind !== 'acid') {
    const name = carbonicName(around, carbonic[0]!);
    if (name) return name;
  }
  if (!kind || CLASSES.indexOf(kind) > CLASSES.indexOf('ester')) {
    const name = nitricName(around);
    if (name) return name;
  }
  if (kind) {
    const groups = all.filter((group) => group.kind === kind);
    const candidates = (kind === 'nitrile' || kind === 'acid' ? around.skeletons : around.branches).map((skeleton) => expressed(around.graph, skeleton, kind, groups)).filter((candidate) => candidate.groups.length);
    if (!candidates.length) throw new CannotName('No parent for its most senior group.');
    return choose(candidates, (candidate) => endedText(around, kind, candidate));
  }
  const candidates = around.branches.filter(({ symbol, atoms }) => symbol !== 'O' || atoms.length > 2 || around.graph.symbols.every((each) => each === 'O')).map((skeleton) => ({ skeleton, groups: [], at: [], isInside: true }));
  const mostSenior = candidates.filter(({ skeleton: { symbol, atoms, isRing } }) => isRing || symbol === 'C' || atoms.length > 1 || !['N', 'S', 'Se', 'Te'].includes(symbol));
  const plain = candidates.filter(({ skeleton: { atoms } }) => inside.hydrogens[atoms[0]!]! > 0);
  return choose(mostSenior.length ? mostSenior : plain, ({ skeleton }) => {
    const placed = prefixesOn(around, skeleton, [], -1);
    return { placed, text: parentText(around, skeleton, placed) };
  });
}

function asEnding(name: string, ending: string): string {
  return `${name}${ending}`;
}

const oxygenated = ({ text, isCompound }: Prefix): string => (CONTRACTED.test(text) ? `${text.slice(0, -2)}oxy` : `${isCompound ? bracketed(text) : text}oxy`);
const simple = (text: string): Prefix => ({ text, isCompound: false });
const compound = (text: string): Prefix => ({ text, isCompound: true });

function nitrogenPrefix(around: Around, atom: number, from: number, pairs: number): Prefix | undefined {
  const { symbols, links, ringOf } = around.graph;
  if (ringOf[atom] !== -1) return undefined;
  if (isNitro(around.graph, atom)) return simple('nitro');
  const others = linksBesides(around.graph, atom, from);
  if (pairs === 3) return undefined;
  if (pairs === 1 && others.length === 1 && others[0]!.pairs === 2) {
    const { to } = others[0]!;
    const beyond = linksBesides(around.graph, to, atom);
    if (symbols[to] === 'O') return simple('nitroso');
    if (symbols[to] === 'N' && beyond.length === 1 && beyond[0]!.pairs === 2 && symbols[beyond[0]!.to] === 'N' && links[beyond[0]!.to]!.length === 1) return simple('azido');
    if (symbols[to] === 'C' && beyond.length === 1 && beyond[0]!.pairs === 2 && ['O', 'S'].includes(symbols[beyond[0]!.to]!)) return simple(symbols[beyond[0]!.to] === 'O' ? 'isocyanato' : 'isothiocyanato');
  }
  if (others.some(({ to }) => symbols[to] === 'N' && !isNitro(around.graph, to) && ringOf[to] === -1)) return undefined;
  const placed = others.map((link) => ({ ...prefixOf(around, link.to, atom, link.pairs), at: 1 }));
  const text = `${citedText(inCitedOrder(placed), true)}${pairs === 2 ? 'imino' : 'amino'}`;
  return placed.length ? compound(text) : simple(text);
}

function carbonPrefix(around: Around, atom: number, from: number): Prefix | undefined {
  const { graph: inside } = around;
  const group = groupsOf(inside).find(({ carbon, kind }) => carbon === atom && !isAttached(kind));
  const others = linksBesides(inside, atom, from);
  if (!group || others.length + inside.hydrogens[atom]! > (group.kind === 'nitrile' ? 1 : 2) || group.outside.includes(from)) return undefined;
  if (group.kind !== 'nitrile' && others.some(({ to }) => !group.outside.includes(to))) return undefined;
  if (group.kind === 'nitrile') return simple('cyano');
  if (group.kind === 'acid') return simple('carboxy');
  if (group.kind === 'aldehyde') return simple('formyl');
  if (group.kind === 'halide') return simple(`carbono${HALOGENS[inside.symbols[group.outside[1]!]!]![1].replace('ide', 'id')}oyl`);
  const beyond = linksBesides(inside, group.outside[1]!, atom);
  if (group.kind === 'ester') return compound(`${oxygenated(prefixOf(around, beyond[0]!.to, group.outside[1]!, 1))}carbonyl`);
  const placed = beyond.map((link) => ({ ...prefixOf(around, link.to, group.outside[1]!, link.pairs), at: 1 }));
  return placed.length ? compound(`${citedText(inCitedOrder(placed), true)}carbamoyl`) : simple('carbamoyl');
}

function prefixOf(around: Around, atom: number, from: number, pairs: number): Prefix {
  const { graph: inside } = around;
  const { symbols, hydrogens, links, ringOf } = inside;
  const symbol = symbols[atom]!;
  const others = linksBesides(inside, atom, from);
  const acidic = symbol === 'S' && pairs === 1 ? sulfurPrefix(around, atom, from) : undefined;
  if (acidic) return acidic;
  if (inside.isUnusual[atom]) return refuse('An atom that shares more than its usual pairs.');
  if (symbol in HALOGENS) return simple(HALOGENS[symbol]![0]);
  if (symbol in HYDROXYLS && ringOf[atom] === -1) {
    if (pairs === 2) return simple(DOUBLED[symbol]!);
    const [bare, oxy] = HYDROXYLS[symbol]!;
    if (!others.length) return hydrogens[atom] ? simple(bare) : refuse('A loose end.');
    const { to } = others[0]!;
    if (symbols[to] === 'O' && symbol === 'O') {
      const beyond = linksBesides(inside, to, atom);
      if (!beyond.length) return simple('hydroperoxy');
      if (symbols[beyond[0]!.to] !== 'O') {
        const far = prefixOf(around, beyond[0]!.to, to, 1);
        return compound(`${far.isCompound ? bracketed(far.text) : far.text}peroxy`);
      }
    }
    if (symbols[to] !== symbol) {
      const far = prefixOf(around, to, atom, 1);
      if (symbol === 'O') return { text: oxygenated(far), isCompound: far.isCompound || !CONTRACTED.test(far.text) };
      return compound(`${far.isCompound ? bracketed(far.text) : far.text}${oxy}`);
    }
  }
  const special = symbol === 'N' ? nitrogenPrefix(around, atom, from, pairs) : symbol === 'C' && pairs === 1 ? carbonPrefix(around, atom, from) : undefined;
  if (special) return special;
  if (!links[atom]!.length && from !== NOWHERE) return refuse('A lone atom.');
  return hydridePrefix(around, atom, from, pairs);
}

function refuse(why: string): never {
  throw new CannotName(why);
}

function acidPrefix(around: Around, held: number, centre: number, word: 'carbonyl' | 'sulfonyl' | 'sulfinyl'): Prefix {
  const candidates = around.branches.filter(({ atoms, symbol }) => symbol === 'C' || atoms.length > 1).filter(({ atoms }) => atoms.includes(held)).map((skeleton): Candidate => ({ skeleton, groups: [], at: [locantOf(skeleton, held)], isInside: false }));
  const text = choose(candidates, ({ skeleton, at }) => {
    const placed = prefixesOn(around, skeleton, [centre], -1);
    const cited = citedText(inCitedOrder(placed), skeleton.atoms.length === 1);
    const isBare = skeleton.canOmitLocants && !placed.length;
    const isBenzoyl = skeleton.stem === 'benzene' && word === 'carbonyl';
    const main = isBenzoyl ? 'benzoyl' : isBare || skeleton.atoms.length === 1 ? `${skeleton.plainName}${word}` : `${skeleton.stem}-${at[0]}-${word}`;
    return { placed, text: `${cited}${cited && /^\d/.test(main) ? '-' : ''}${main}` };
  });
  return text === 'benzoyl' ? simple(text) : compound(text);
}

function sulfurPrefix(around: Around, sulfur: number, from: number): Prefix | undefined {
  const { graph: inside } = around;
  const word = isSulfonyl(inside, sulfur) ? 'sulfonyl' : isSulfinyl(inside, sulfur) ? 'sulfinyl' : undefined;
  if (!word) return undefined;
  const { to } = linksBesides(inside, sulfur, from, ...oxosOn(inside, sulfur))[0]!;
  if (inside.symbols[to] === 'C') return acidPrefix(around, to, sulfur, word);
  if (inside.symbols[to] === 'O' && inside.hydrogens[to] === 1) return simple(word === 'sulfonyl' ? 'sulfo' : 'sulfino');
  if (inside.symbols[to] === 'N' && word === 'sulfonyl' && inside.ringOf[to] === -1 && inside.links[to]!.every(({ pairs }) => pairs === 1)) {
    const lead = citedText(inCitedOrder(nitrogenPrefixes(around, to, sulfur, 1)), true);
    return lead ? compound(`${lead}sulfamoyl`) : simple('sulfamoyl');
  }
  const other = prefixOf(around, to, sulfur, 1);
  return compound(`${other.isCompound ? bracketed(other.text) : other.text}${word}`);
}

function hydridePrefix(around: Around, atom: number, from: number, pairs: number): Prefix {
  const { graph: inside } = around;
  if (pairs === 3) return refuse('A triple bond to a branch.');
  const holding = around.branches.filter(({ atoms }) => atoms.includes(atom) && !atoms.includes(from));
  if (!holding.length) return refuse('No parent for a branch.');
  const oxo = pairs === 1 && inside.symbols[atom] === 'C' && inside.ringOf[atom] === -1 ? inside.links[atom]!.find((link) => link.pairs === 2 && inside.symbols[link.to] === 'O')?.to : undefined;
  const attached = inside.links[atom]!.filter(({ to }) => to !== from && to !== oxo);
  const acylRing = oxo !== undefined && attached.length === 1 && inside.ringOf[attached[0]!.to] !== -1 && inside.symbols[attached[0]!.to] === 'C' ? attached[0]!.to : undefined;
  if (acylRing !== undefined) return acidPrefix(around, acylRing, atom, 'carbonyl');
  const canEnd = oxo !== undefined && attached.length <= 1 && attached.every(({ to }) => inside.symbols[to] === 'C');
  const ending = pairs === 2 ? 'ylidene' : 'yl';
  const candidates = holding.map((skeleton): Candidate => ({ skeleton, groups: [], at: [locantOf(skeleton, atom)], isInside: true })).filter(({ at }) => !canEnd || at[0] === 1);
  let isSimple = false;
  const text = choose(candidates, ({ skeleton, at }) => {
    const placed = prefixesOn(around, skeleton, canEnd ? [oxo!] : [], from);
    const { atoms, stem, plainName, symbol, isRing } = skeleton;
    const isPlainChain = !isRing && at[0] === 1 && !skeleton.doubles.length && !skeleton.triples.length;
    const cited = citedText(inCitedOrder(placed), atoms.length === 1);
    const lead = cited && /^\d/.test(stem) ? `${cited}-` : cited;
    if (canEnd) {
      const main = atoms.length === 2 && isPlainChain ? 'acetyl' : joined(stem, 'oyl');
      return { placed, text: `${lead}${main}` };
    }
    let main: string;
    if (stem === 'benzene' && pairs === 1) main = 'phenyl';
    else if (isPlainChain && symbol === 'C') main = asEnding(stem.slice(0, -3), ending);
    else if (atoms.length === 1) main = joined(plainName, symbol === 'Si' || symbol === 'Ge' || symbol === 'Sn' || symbol === 'Pb' ? ending : ending).replace(/^(sil|germ|stann|plumb)anyl/, '$1yl');
    else if (skeleton.canOmitLocants && (isRing || atoms.length <= 2) && at[0] === 1) main = isRing && symbol === 'C' && pairs === 1 && stem.endsWith('ane') ? `${stem.slice(0, -3)}yl` : joined(plainName, ending);
    else main = `${stem.endsWith('e') ? stem.slice(0, -1) : stem}-${at[0]}-${ending}`;
    return { placed, text: `${lead}${main}` };
  });
  isSimple = /^[a-z]+$/.test(text) && candidates.some(({ skeleton }) => [skeleton.plainName, skeleton.stem].some((name) => text.startsWith(name.slice(0, -3)))) ;
  if (text === '2-methylpropan-2-yl') return simple('tert-butyl');
  if (text === 'phenylmethyl') return simple('benzyl');
  return isSimple || ['phenyl', 'acetyl'].includes(text) ? simple(text) : compound(text);
}

export interface Reader {
  readonly graph: Graph;
  readonly wholeName: () => string;
  readonly branchName: (atom: number, from: number) => string;
  readonly principal: () => readonly Group[];
}

export function readerOf(molecule: Molecule): Reader {
  const graph = graphOf(molecule);
  const azides = azidesOf(graph).flat();
  refuseOtherCharges(graph, azides);
  const skeletons = [...chainsOf(graph), ...ringsOf(graph)].filter(({ atoms }) => !atoms.some((atom) => azides.includes(atom)));
  const all = groupsOf(graph);
  const always = all.flatMap(({ kind, carbon }) => (kind === 'acid' || kind === 'nitrile' ? [carbon] : []));
  const around: Around = { graph, skeletons, branches: skeletons.filter(({ atoms }) => !always.some((carbon) => atoms.includes(carbon))) };
  return {
    graph,
    wholeName: () => wholeName(around),
    branchName: (atom, from) => {
      const { text, isCompound } = prefixOf(around, atom, from, 1);
      return isCompound ? bracketed(text) : text;
    },
    principal: () => {
      const kind = CLASSES.find((each) => all.some((group) => group.kind === each));
      return all.filter((group) => group.kind === kind);
    },
  };
}
