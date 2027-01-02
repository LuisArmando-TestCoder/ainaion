import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBookHint } from '../src/app/book-play.ts';
import { createPageLaying, PAGE_PLACES } from '../src/app/page-places.ts';
import type { Outlooks, Viewpoint } from '../src/app/ways.ts';
import { add, distanceBetween, hurried, normalize, type Patient, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createPageGathering, createRigidBodies, type Ground, newHeldBookRow, PAGE_GATHERING, type PageGathering } from '../src/engine/physics/index.ts';
import { BOOK_CHAPTERS, CHAPTER_SIGNS, diceOf, heldBook, type PageView, PLANET } from '../src/engine/world/index.ts';
import { mesa, type Outing, outing, STEP, UP } from './support/glider-outing.ts';

const live = (out: Outing, seconds: number): void => {
  for (let spent = 0; spent < seconds; spent += STEP) out.simulation.step({ forward: 0, turn: 0 }, STEP);
};
const shownBy = ({ simulation }: Outing) => heldBook(simulation.book.pack(newHeldBookRow(), 0));
const takeBook = (out: Outing): void => {
  const { position, forward } = out.simulation.walker();
  assert.ok(out.simulation.takeBook({ pose: { at: add(position, add(scale(UP, 1.35), scale(forward, 1.6))), turn: [0, 0, 0, 1], size: 1 }, open: 1, sheet: 1 }));
  live(out, 1.8);
};
const ready = (): Outing => {
  const out = outing(0, mesa(0));
  live(out, 0.5);
  return out;
};

test('every chapter has a sign of its own and lies at one place of its own', () => {
  const signs = BOOK_CHAPTERS.map(({ opensWith }) => opensWith);
  assert.equal(new Set(signs).size, signs.length);
  assert.deepEqual(Object.keys(PAGE_PLACES).sort(), [...CHAPTER_SIGNS].sort());
  assert.equal(new Set(Object.values(PAGE_PLACES)).size, CHAPTER_SIGNS.length);
});

test('pages gathered without the book stay in the knitted signs however long they are read', () => {
  const out = ready();
  out.simulation.book.gather('o');
  out.simulation.book.gather('u');
  assert.ok(!out.simulation.book.hasBook());
  assert.ok(out.simulation.turnReading());
  live(out, 10);
  assert.equal(out.simulation.book.stage(), 'reading');
  const { chapters, isBound, translated } = shownBy(out);
  assert.deepEqual([[...chapters].sort(), isBound, translated], [['o', 'u'], false, 0]);
});

test('the book binds the pages gathered before it, opens at the newest and turns their signs into words', () => {
  const out = ready();
  out.simulation.book.gather('o');
  out.simulation.book.gather('u');
  takeBook(out);
  assert.ok(out.simulation.book.hasBook());
  assert.deepEqual([...shownBy(out).chapters].sort(), ['o', 'u']);
  assert.equal(out.simulation.book.translated(), 0);
  out.simulation.turnReading();
  live(out, 3);
  const partly = out.simulation.book.translated();
  assert.ok(partly > 0 && partly < 1);
  live(out, 5);
  assert.equal(shownBy(out).translated, 1);
  out.simulation.turnReading();
  live(out, 2);
  out.simulation.book.gather('l');
  assert.equal(out.simulation.book.translated(), 0);
});

test('a book taken with no pages is empty, and holds only the chapter that is gathered then', () => {
  const out = ready();
  takeBook(out);
  assert.equal(shownBy(out).translated, 1);
  assert.deepEqual(shownBy(out).chapters, []);
  out.simulation.book.gather('u');
  assert.deepEqual(shownBy(out).chapters, ['u']);
});

test('one page alone cannot be leafed through, two can, and the book tells the chapter in full', () => {
  const out = ready();
  const turnsOnce = (): boolean => {
    out.simulation.turnReading();
    live(out, 2);
    const isTurned = out.simulation.turnPage(1);
    live(out, 2);
    out.simulation.turnReading();
    live(out, 2);
    return isTurned;
  };
  out.simulation.book.gather('o');
  assert.ok(!turnsOnce());
  out.simulation.book.gather('u');
  assert.ok(turnsOnce());
  const other = ready();
  other.simulation.book.gather('g');
  assert.ok(!other.simulation.book.hasLeaves());
  takeBook(other);
  assert.ok(other.simulation.book.hasLeaves());
});

const GROUND: Vec3 = [0, PLANET.radius, 0];
const BESIDE: Vec3 = [1.5, PLANET.radius + 1, 0];
const HIP = { at: BESIDE, turn: [0, 0, 0, 1], size: 0.17 } as const;

const UPWARD: PageView = { eye: [-5, PLANET.radius + 2.5, 0], toward: [1, -0.1, 0], sees: (middle, reach) => middle[1] < PLANET.radius + 5 + reach, isClear: () => true };

function lyingPage(): PageGathering {
  const ground: Ground = { under: () => ({ radius: PLANET.radius }) };
  const pages = createPageGathering({ groundUnder: () => ground, windAt: () => [0, 0, 0], chance: diceOf(1, 3) });
  const rigid = createRigidBodies();
  pages.company.enter(rigid);
  pages.lay({ chapter: 'o', at: GROUND, isFree: () => true });
  for (let spent = 0; spent < 14; spent += STEP) {
    pages.company.act({ at: GROUND, isLimp: false }, STEP);
    pages.company.follow(rigid.step(ground, STEP));
    pages.step(GROUND, HIP, UPWARD, STEP);
  }
  return pages;
}

test('a page in reach flies to the one who calls it, is handed over once and is gone from the world', () => {
  const pages = lyingPage();
  assert.equal(pages.near([-PAGE_GATHERING.reach, PLANET.radius, 0]), undefined);
  const beside = add(pages.lying()[0]!.at, [-1.5, 1, 0]);
  assert.equal(pages.near(beside), 'o');
  pages.gather('o');
  assert.ok(pages.isFlying());
  assert.equal(pages.near(beside), undefined);
  const hip = { ...HIP, at: beside };
  const handed: string[] = [];
  let before = pages.shown(beside, 1)[0]!.at;
  for (let step = 0; step < 120; step++) {
    const arrived = pages.step(beside, hip, UPWARD, STEP);
    if (arrived) handed.push(arrived);
    const now = pages.shown(beside, 1)[0];
    if (!now) continue;
    assert.ok(distanceBetween(now.at, before) < 0.12, 'the page jumps');
    before = now.at;
  }
  assert.ok(distanceBetween(before, hip.at) < 0.1);
  assert.deepEqual(handed, ['o']);
  assert.deepEqual([pages.lying(), pages.waiting()], [[], []]);
});

test('between two steps a page is shown on the way from one place to the next, never at two places in turn', () => {
  const pages = lyingPage();
  const beings = Array.from({ length: 90 }, (_, step): Vec3 => [step * 0.05, PLANET.radius + 1, 0.1]);
  let last: Vec3 | undefined;
  pages.gather('o');
  beings.forEach((being) => {
    pages.step(being, { ...HIP, at: being }, UPWARD, STEP);
    if (pages.shown(being, 1).length === 0) return;
    const [start, middle, end] = [0, 0.5, 1].map((blend) => pages.shown(being, blend)[0]!.at) as [Vec3, Vec3, Vec3];
    if (last) assert.ok(distanceBetween(start, last) < 1e-9, 'a step does not begin where the last one ended');
    assert.ok(distanceBetween(middle, scale(add(start, end), 0.5)) < 1e-9, 'it is not half way');
    last = end;
  });
});

test('a gathered page is drawn by the one who carries it from the very step it arrives', () => {
  const out = ready();
  const waits = shownBy(out);
  out.simulation.book.gather('o');
  const { at, shown, scale: size } = shownBy(out);
  assert.equal(shown, 1);
  assert.ok(distanceBetween(at, waits.at) < 1e-9 && size === waits.scale);
  assert.ok(distanceBetween(at, out.simulation.walker().position) < 1.5);
});

test('a rewound life has its pages back where they were', () => {
  const pages = lyingPage();
  const restore = pages.keep();
  pages.gather('o');
  pages.step(BESIDE, HIP, UPWARD, 2);
  restore();
  assert.deepEqual(pages.lying().map(({ chapter }) => chapter), ['o']);
});

test('the help offers a page in reach, and tells again how to open once a new page has come', () => {
  const hint = createBookHint();
  const scene = { stage: 'hip', hasBook: false, chapters: 1, hasLeaves: false, near: 'nothing', isFree: true } as const;
  assert.equal(hint.step({ ...scene, stage: 'none', chapters: 0, near: 'page' }, 1), 'gather');
  assert.equal(hint.step(scene, 1), 'unfold');
  assert.equal(hint.step(scene, 60), 'none');
  assert.equal(hint.step({ ...scene, chapters: 2 }, 1), 'unfold');
  assert.equal(hint.step({ ...scene, chapters: 2, hasBook: true }, 1), 'open');
  assert.equal(hint.step({ ...scene, stage: 'reading' }, 1), 'shut');
  assert.equal(hint.step({ ...scene, stage: 'reading', hasLeaves: true }, 1), 'leaf');
});

test('a page is laid only when someone comes near its place, one piece of work at a time, and never once it is gathered', () => {
  const laid: string[] = [];
  const planted: Vec3[] = [];
  const far: Vec3 = [0, 0, PLANET.radius];
  const nowhere = (): Patient<undefined> => (function* () { yield; return undefined; })();
  const find = Object.fromEntries(Object.values(PAGE_PLACES).map((way) => [way, nowhere])) as unknown as Outlooks;
  const at = (place: Vec3) => (): Patient<Viewpoint | undefined> => (function* () { yield; return { at: place, toward: [1, 0, 0] as Vec3 }; })();
  const laying = createPageLaying({
    home: GROUND,
    find: { ...find, sierra: at(normalize(GROUND)), sand: at(GROUND), snow: at(far) },
    footingAt: () => ({ under: () => ({ radius: PLANET.radius }), waterRadius: 0 }),
    isLandOpen: (planet) => planet === 'terra',
    plantAround: function* (direction) {
      planted.push(direction);
      yield;
    },
    isFree: () => true,
    isGathered: (chapter) => chapter === 's',
    lay: ({ chapter }) => void laid.push(chapter),
  });
  const seeking = laying.workWanted(GROUND)!;
  seeking.next();
  assert.equal(laying.workWanted(GROUND), undefined);
  hurried(seeking);
  assert.deepEqual(planted, []);
  for (let work = laying.workWanted(GROUND); work; work = laying.workWanted(GROUND)) hurried(work);
  assert.deepEqual([laid, laying.waiting().map(({ chapter }) => chapter)], [['o'], ['m']]);
});
