import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBookHint } from '../src/app/book-play.ts';
import { createPageLaying, PAGE_PLACES } from '../src/app/page-places.ts';
import type { Outlooks, Viewpoint } from '../src/app/ways.ts';
import { add, distanceBetween, hurried, normalize, type Patient, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createPageGathering, newHeldBookRow, PAGE_GATHERING } from '../src/engine/physics/index.ts';
import { BOOK_CHAPTERS, CHAPTER_SIGNS, heldBook, PAGE_LAYING, pageSpot, PLANET } from '../src/engine/world/index.ts';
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

test('a page in reach flies to the one who calls it, is handed over once and is gone from the world', () => {
  const pages = createPageGathering();
  pages.lay('o', GROUND);
  assert.equal(pages.near([PAGE_GATHERING.reach * 2, PLANET.radius, 0]), undefined);
  assert.equal(pages.near(BESIDE), 'o');
  pages.gather('o');
  assert.ok(pages.isFlying());
  assert.equal(pages.near(BESIDE), undefined);
  const handed: string[] = [];
  let before = pages.shown(BESIDE, 1)[0]!.at;
  for (let step = 0; step < 120; step++) {
    const arrived = pages.step(BESIDE, HIP, 1 / 60);
    if (arrived) handed.push(arrived);
    const now = pages.shown(BESIDE, 1)[0];
    if (!now) continue;
    assert.ok(distanceBetween(now.at, before) < 0.12, 'the page jumps');
    before = now.at;
  }
  assert.ok(distanceBetween(before, HIP.at) < 0.1);
  assert.deepEqual(handed, ['o']);
  assert.deepEqual(pages.lying(), []);
});

test('between two steps a page is shown on the way from one place to the next, never at two places in turn', () => {
  const pages = createPageGathering();
  pages.lay('o', GROUND);
  const placeAt = (being: Vec3, blend: number): Vec3 => pages.shown(being, blend)[0]!.at;
  const beings = Array.from({ length: 90 }, (_, step): Vec3 => [-1.5 + step * 0.05, PLANET.radius + 1, 0.1]);
  let last: Vec3 | undefined;
  const watched = (being: Vec3): void => {
    pages.step(being, { ...HIP, at: being }, STEP);
    if (pages.shown(being, 1).length === 0) return;
    const [start, middle, end] = [placeAt(being, 0), placeAt(being, 0.5), placeAt(being, 1)];
    if (last) assert.ok(distanceBetween(start, last) < 1e-9, 'a step does not begin where the last one ended');
    assert.ok(distanceBetween(middle, scale(add(start, end), 0.5)) < 1e-9, 'it is not half way');
    last = end;
  };
  beings.forEach(watched);
  pages.gather('o');
  beings.forEach(watched);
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
  const pages = createPageGathering();
  pages.lay('o', GROUND);
  const restore = pages.keep();
  pages.gather('o');
  pages.step(BESIDE, HIP, 2);
  restore();
  assert.deepEqual(pages.lying().map(({ chapter }) => chapter), ['o']);
});

test('a page is laid on free and level ground before the outlook, never in water or on a cliff', () => {
  const here = normalize([0, 1, 0]);
  const wetAhead = (direction: Vec3): number => (direction[0] > 0.001 ? -5 : direction[2] > 0.001 ? 30 : 0);
  const footing = { under: (direction: Vec3) => ({ radius: PLANET.radius + wetAhead(direction) }), waterRadius: PLANET.radius - 1 };
  const spot = pageSpot({ at: here, toward: [1, 0, 0] }, footing, { isFree: ([, , z]) => z < 0, isClear: () => true })!;
  assert.ok(Math.abs(Math.hypot(...spot) - PLANET.radius) < 1e-6 && spot[2] < 0);
  assert.ok(distanceBetween(spot, scale(here, PLANET.radius)) <= Math.max(...PAGE_LAYING.rings) + 0.1);
  assert.equal(pageSpot({ at: here, toward: [1, 0, 0] }, footing, { isFree: () => false, isClear: () => true }), undefined);
});

test('a page gives way to a body that walks through it, never touches it, and comes back to rest', () => {
  const pages = createPageGathering();
  pages.lay('o', GROUND);
  const rest = pages.shown(GROUND, 1)[0]!.at;
  const apart = (being: Vec3): number => Math.hypot(...([0, 2] as const).map((axis) => pages.shown(being, 1)[0]!.at[axis]! - being[axis]!));
  let before = rest;
  for (let x = -4; x < 4; x += 5 / 60) {
    const being: Vec3 = [x, PLANET.radius + 1, 0.02];
    pages.step(being, HIP, 1 / 60);
    assert.ok(apart(being) > PAGE_GATHERING.keepsOff - 0.02, `it is ${apart(being)} m from the body`);
    const now = pages.shown(being, 1)[0]!.at;
    assert.ok(distanceBetween(now, before) < 0.4, 'the page jumps');
    before = now;
  }
  for (let step = 0; step < 240; step++) pages.step([10, PLANET.radius, 0], HIP, 1 / 60);
  assert.ok(distanceBetween(pages.shown(GROUND, 1)[0]!.at, rest) < 0.12);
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
    isClear: () => true,
    lay: (chapter) => void laid.push(chapter),
  });
  const seeking = laying.workWanted(GROUND)!;
  seeking.next();
  assert.equal(laying.workWanted(GROUND), undefined);
  hurried(seeking);
  assert.deepEqual(planted, []);
  for (let work = laying.workWanted(GROUND); work; work = laying.workWanted(GROUND)) hurried(work);
  assert.deepEqual([laid, laying.waiting().map(({ chapter }) => chapter)], [['o'], ['m']]);
});
