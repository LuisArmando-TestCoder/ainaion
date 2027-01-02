/** @central Everything a person reads on the screen is in Interlingua. The page, the lesson, the laboratory and the notes on the elements may use only the words in interlingua-words.txt, each looked up in an Interlingua dictionary before it was written there; add a new word only after looking it up. A thing whose own name no dictionary holds, and which is called the same in the languages Interlingua is drawn from, keeps it and stands in GUEST_NAMES. Every other text in src/app, and every sentence in src/engine, is searched for English. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { type Facts, LESSON_ENDS, QUESTIONS } from '../src/app/classroom/first-lesson.ts';
import { LOADING_STORY } from '../src/engine/world/script/loading-lines.ts';
import { LABORATORY } from '../src/app/laboratory/page.ts';
import { TRAIT_WORDS, whyText } from '../src/app/laboratory/wording.ts';
import { PART_WORDS } from '../src/app/part-words.ts';
import { type Moment, toldBy, turned, untoldStory } from '../src/engine/life/ship-story.ts';
import { AWAKENING_CHAPTERS, BOOK_CHAPTERS, THOUGHT_CHAPTERS } from '../src/engine/world/index.ts';
import { chemicalName, ELEMENTS } from '../src/engine/matter/index.ts';

const known = new Set(readFileSync('tests/interlingua-words.txt', 'utf8').trim().split('\n'));
const GUEST_NAMES = new Set(['poncho']);
const page = readFileSync('src/app/index.html', 'utf8');
const LABELLED = /(?:aria-label|title)="([^"]+)"/g;
const readIn = (markup: string): string => `${[...markup.matchAll(LABELLED)].map(([, label]) => label).join(' ')} ${markup.replace(/<[^>]*(?:>|$)/g, ' ')}`;
const wordsOf = (text: string): readonly string[] => [...text.matchAll(/\p{L}{2,}/gu)].map(([word]) => word.toLowerCase());
const strangers = (text: string): readonly string[] => [...new Set(wordsOf(text))].filter((word) => !known.has(word) && !GUEST_NAMES.has(word)).sort();

const FACTS: Facts = { handRadius: 640, gravity: 8, seaGravity: 9.8, drop: 12, away: 20, circleSpeed: 71, circleSeconds: 56, escapeSpeed: 101 };
const FLIGHT = { end: 'returns', seconds: 60, farthest: 900 } as const;
const ANSWERS = [1, 4, 8, 20, 56, 71, 101, 400];

function lessonText(): string {
  const said = QUESTIONS.flatMap((question) =>
    ANSWERS.flatMap((answer) =>
      (['lands', 'returns', ...(answer > FACTS.escapeSpeed ? ['leaves' as const] : [])] as const).flatMap((end) =>
        [5, 20, 60].map((metresAlong) => question.judge(answer, FACTS, { flight: { ...FLIGHT, end } as never, metresAlong }).says))));
  return [...QUESTIONS.flatMap(({ title, asks, label, idea }) => [title, asks(FACTS), label, idea]), ...said, LESSON_ENDS].join(' ');
}

function shipText(): string {
  const afoot: Moment = { atHand: undefined, seat: 'afoot', now: 0, seatedFor: 0, hasFlown: false, foundNoGround: false, company: 'ground', companyFor: 0, isShipNear: true, isOnSand: () => false };
  const hands = (['first', 'part', 'iron', 'hydrogen', 'ship'] as const).map((atHand) => ({ ...afoot, atHand }));
  const seats = (['standing', 'flying'] as const).flatMap((seat) => [{ ...afoot, seat }, { ...afoot, seat, hasFlown: true }, { ...afoot, seat, foundNoGround: true }]);
  const companies = (['ground', 'rising', 'above', 'coming'] as const).map((company) => ({ ...afoot, company }));
  const refused = { ...afoot, foundNoGround: true };
  const stories = (['falling', 'searching', 'gathering', 'forging', 'whole'] as const).map((chapter) => turned(untoldStory(2), chapter, 0));
  const lacking = (['sand', 'iron', 'hydrogen'] as const).map((need) => ({ ...turned(untoldStory(2), 'gathering', 0), wanted: { part: 0, sand: 0, iron: 0, hydrogen: 0, [need]: 1 } }));
  return [...stories, ...lacking].flatMap((story) => [afoot, { ...afoot, isOnSand: () => true }, ...hands, ...seats, ...companies, { ...afoot, isShipNear: false }, refused].map((moment) => toldBy(story, moment))).flatMap(({ line, tally }) => [line, tally]).join(' ');
}

const SPOKEN: Readonly<Record<string, string>> = {
  page: readIn(page.slice(page.indexOf('<body'), page.indexOf('<script'))),
  'the loading story': LOADING_STORY.join(' '),
  'the book after its first thoughts': BOOK_CHAPTERS.slice(THOUGHT_CHAPTERS.length).flatMap(({ title, paragraphs }) => [title, ...paragraphs]).join(' '),
  lesson: lessonText(),
  'the story of the ship': shipText(),
  laboratory: readIn(LABORATORY),
  traits: Object.values(TRAIT_WORDS).flat().join(' '),
  pairs: [whyText('He', 'Ne', undefined), ...(['H', 'O', 'Na'] as const).map((symbol) => whyText(symbol, 'F', { strength: 1, lean: symbol === 'Na' ? 0.8 : 0.3, length: 1, atoms: [] })), whyText('H', 'H', { strength: 1, lean: 0, length: 1, atoms: [] })].join(' '),
  'parts of a picture': Object.values(PART_WORDS).join(' '),
  elements: ELEMENTS.map(({ name }) => name).join(' '),
  'notes on the elements': readFileSync('assets/matter/element-notes.txt', 'utf8').replace(/^\w+\|/gm, ''),
};

for (const [place, text] of Object.entries(SPOKEN)) test(`${place}: every word is Interlingua`, () => assert.deepEqual(strangers(text), []));

const FORGETS = /oblid|memoria|perdite le connexion|\bnon (?:\w+ )?(?:sape|rememora|cognosce|comprende)\b/i;
test('the one who made the world never says that he forgot or does not know, though the awakened cyborg may', () => {
  const told = BOOK_CHAPTERS.slice(THOUGHT_CHAPTERS.length).filter((chapter) => !AWAKENING_CHAPTERS.includes(chapter)).flatMap(({ title, paragraphs }) => [title, ...paragraphs]);
  assert.deepEqual(told.filter((text) => FORGETS.test(text)), []);
});

const ENGLISH = /\b(?:the|and|of|is|are|was|to|with|from|your?|it|its|this|that|not|no|here|there|hold|press|drag|tap|open|close|show|hide|none|nothing|more|less|next|home|day|made|take|what|which|how|when|by|for|at|an|has|have)\b/i;
const NEVER_READ = ['Error', 'CannotName', 'refuse'];

function textsIn(file: string): readonly string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if ((ts.isNewExpression(node) || ts.isCallExpression(node)) && NEVER_READ.includes(node.expression.getText())) return;
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) found.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}
const NAMES_IN_CODE = new Set(['stone at the start', 'trees at the start', 'trees around the being', 'fog and choosing', 'land, plants and beasts']);
const isRead = (text: string): boolean => !NAMES_IN_CODE.has(text.trim()) && /\p{L} /u.test(text) && !/[{};]|^@|^\.|=>|:not\(/.test(text);

const SENTENCE = /^\p{Lu}.*[.?!]$/u;
const englishIn = (folder: string, isShown: (text: string) => boolean): readonly string[] =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ts'))
    .flatMap((file) => textsIn(`${folder}/${file}`).map((text) => readIn(text).trim()).filter((text) => isShown(text) && ENGLISH.test(text)).map((text) => `${file}: ${text}`));

test('no text in src/app is English', () => assert.deepEqual(englishIn('src/app', isRead), []));
test('no text in src/game is English', () => assert.deepEqual(englishIn('src/game', isRead), []));
test('no sentence in src/engine is English', () => assert.deepEqual(englishIn('src/engine', (text) => SENTENCE.test(text) && isRead(text)), []));

test('a chemical name is turned the way Interlingua says it, and a trade name stays as it is', () => {
  const pairs: Readonly<Record<string, string>> = {
    'sulfuric acid': 'acido sulfuric', 'sodium chloride': 'chloruro de natrium', 'iron(III) sulfide': 'sulfuro de ferro(III)', 'dimethyl ether': 'ethere dimethylic', 'ethyl acetate': 'acetato de ethyl', 'but-3-en-2-one': 'but-3-en-2-ona', 'ferrous chloride': 'chloruro ferrose',
    'isopropyl alcohol': 'alcohol isopropylic', 'vitamin C': 'vitamina C', 'silver fluoride (AgF2)': 'fluoruro de argento (AgF2)', 'phthalic anhydride': 'anhydrido phthalic', 'methyl radical': 'radical methyl', water: 'aqua', neosiluol: 'neosiluol',
  };
  for (const [english, turned] of Object.entries(pairs)) assert.equal(chemicalName(english), turned);
});
