/** @central Chemical names as Interlingua writes them. The naming rules think in English, the language of the nomenclature they follow; this turns a finished name around: the salt before its metal, the acid before its kind, and Interlingua endings. A trade name, which has no such parts, stays as it is. */
const ELEMENT_NAMES: Readonly<Record<string, string>> = {
  hydrogen: 'hydrogeno', boron: 'boro', carbon: 'carbon', nitrogen: 'nitrogeno', oxygen: 'oxygeno', fluorine: 'fluor', sodium: 'natrium', aluminium: 'aluminium', aluminum: 'aluminium', silicon: 'silicium',
  phosphorus: 'phosphoro', sulfur: 'sulfure', chlorine: 'chloro', potassium: 'kalium', chromium: 'chromo', iron: 'ferro', copper: 'cupro', arsenic: 'arsenico', bromine: 'bromo', molybdenum: 'molybdeno',
  silver: 'argento', tin: 'stanno', antimony: 'antimonio', iodine: 'iodo', caesium: 'cesium', cesium: 'cesium', lanthanum: 'lanthano', tantalum: 'tantalo', tungsten: 'tungsten', platinum: 'platino', gold: 'auro',
  mercury: 'mercurio', lead: 'plumbo', astatine: 'astatino', tennessine: 'tennessino',
};

export const elementName = (english: string): string => ELEMENT_NAMES[english.toLowerCase()] ?? english;

const WHOLE_NAMES: Readonly<Record<string, string>> = {
  water: 'aqua', lime: 'calce', chloroform: 'chloroformo', cyclooctasulfur: 'cyclooctasulfure', ozone: 'ozon', ammonia: 'ammoniaco', sugar: 'sucro', 'phenol red': 'rubie de phenol', 'raspberry ketone': 'cetona de frambese', 'mustard gas': 'gas de mustarda', 'uracil mustard': 'mustarda de uracil', dimer: 'dimero',
};

const COUNTS = '(?:mono|di|tri|tetra|penta|hexa|hepta|octa|nona|deca|undeca|dodeca|[a-z]*(?:deca|cosa|conta))';
const ELEMENTS_IN_ENGLISH = Object.keys(ELEMENT_NAMES).join('|');
const COUNTED_ELEMENT = new RegExp(`^(${COUNTS}?|.*(?:yl\\)?|ylidyne|ylidene|o(?!tin)))(${ELEMENTS_IN_ENGLISH})(\\([ivx]+\\)|,)?$`, 'i');
const URO = /(fluor|chlor|brom|iod|sulf|(?<!an)hydr|carb|nitr|silic|bor|arsen|selen|tellur|phosph|cyan|antimon|german|alumin|gall|bismuth|aur|ferr|plumb|stann|argent|cupr|astat)ide$/;
const LONGER_STEMS: Readonly<Record<string, string>> = { silic: 'silici', arsen: 'arseni', selen: 'seleni', antimon: 'antimoni', german: 'germani', alumin: 'alumini', gall: 'galli' };
const ENDINGS: readonly (readonly [ending: RegExp, turned: string])[] = [
  [/oxide$/, 'oxydo'],
  [/benzene$/, 'benzene'],
  [/aldehyde$/, 'aldehyde'],
  [/sul(?:ph|f)one$/, 'sulfon'],
  [/ketone$/, 'cetona'],
  [/ether$/, 'ethere'],
  [/oxime$/, 'oxima'],
  [/(di|tri)mer$/, '$1mero'],
  [/(id|at|it|an|en|yn|il)e$/, '$1o'],
  [/one$/, 'ona'],
  [/ose$/, 'osa'],
  [/ole$/, 'ol'],
  [/ine?$/, 'ina'],
  [/ous$/, 'ose'],
];
const LAST_LETTERS = /[a-z]+(?=[^a-z]*$)/i;
const SALT = /(?<!anhydr|am|im)(?:id|at|it)e$|sul(?:ph|f)one$|sulfoxide$/;
const CLASS = /^(?:alcohol|ether|ester|ketone|radical|mercaptan|glycol|acetal|oxime|dimer|anhydride)$/;
const ADJECTIVE = /(?:ic|ous)$/;
const GROUP = /yl$/;

function turnedWord(word: string): string {
  const element = word.match(COUNTED_ELEMENT);
  if (element) return `${element[1]}${ELEMENT_NAMES[element[2]!.toLowerCase()]}${element[3] ?? ''}`;
  return word.replace(LAST_LETTERS, (letters) => {
    if (URO.test(letters)) return letters.replace(URO, (_, stem: string) => `${LONGER_STEMS[stem] ?? stem}uro`);
    const rule = ENDINGS.find(([ending]) => ending.test(letters));
    return rule ? letters.replace(...rule) : letters;
  });
}

const isSalt = (word: string): boolean => SALT.test(word);
const turned = (words: readonly string[]): string => words.map(turnedWord).join(' ');
const ESTER_OF_ACID = /^(?<acid>.+) acid,? (?<group>.+yl) ester$/;
const listed = (words: readonly string[]): string => words.map(turnedWord).join(' e ');

function belongingTo(head: string, owners: readonly string[]): string {
  if (!owners.length) return head;
  return owners.every((word) => ADJECTIVE.test(word)) ? `${head} ${turned(owners)}` : `${head} de ${listed(owners)}`;
}

function ofClass(kind: string, rest: readonly string[]): string {
  const head = turnedWord(kind);
  if (kind === 'radical') return `${head} ${turned(rest)}`;
  const groups = rest.slice(rest.findLastIndex((word) => !GROUP.test(word)) + 1);
  const owners = rest.slice(0, rest.length - groups.length);
  const grouped = [head, ...groups.map((word) => `${word}ic`)].join(' ');
  return owners.length > 1 ? `${grouped} de ${turnedPhrase(owners.join(' '))}` : belongingTo(grouped, owners);
}

function turnedPhrase(phrase: string): string {
  const whole = WHOLE_NAMES[phrase.toLowerCase()];
  if (whole) return whole;
  const { acid, group } = phrase.match(ESTER_OF_ACID)?.groups ?? {};
  if (acid && group) return `ester ${group}ic del acido ${turnedWord(acid)}`;
  const words = phrase.split(' ').filter(Boolean);
  const last = words.at(-1) ?? '';
  if (words.length === 1) return turnedWord(last);
  if (phrase.includes(', ') || phrase.endsWith(',')) return turned(words);
  if (last === 'acid') return `acido ${turned(words.slice(0, -1))}`;
  if (CLASS.test(last)) return ofClass(last, words.slice(0, -1));
  const salts = words.length - words.findLastIndex((word) => !isSalt(word)) - 1;
  return salts ? belongingTo(turned(words.slice(-salts)), words.slice(0, -salts)) : turned(words);
}

const ASIDE = /^(.+) (\([^()]+\))$/;

export function chemicalName(name: string): string {
  const [, main, aside] = name.match(ASIDE) ?? [undefined, name, undefined];
  return aside ? `${turnedPhrase(main!)} (${turnedPhrase(aside.slice(1, -1))})` : turnedPhrase(name);
}
