/** @central Holds that the book of the being is solid to the being itself, whichever body is worn: no skin of the hand, the arm, the legs or the trunk is inside the shut book, standing or running, in the hand, at the belt and on the whole way between them, and no leg of whoever sits and reads is in the open one. It holds that staying clear is nearly free: a step asks the book about few places of the flesh, and about none while there is no book. And it holds that the book has one size wherever it is, as a loose page has. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mock, test } from 'node:test';
import { BODY_NAMES, type BodyName } from '../src/engine/body/bodies.ts';
import { FIGURE_VERTEX_BYTES, parseFigureMesh } from '../src/engine/body/figure-mesh.ts';
import { DRAWN_BONES } from '../src/engine/body/hand-rig.ts';
import { skinVertex } from '../src/engine/body/skinning.ts';
import { createWardrobe, laidOn } from '../src/engine/body/wardrobe.ts';
import { foundIn } from '../src/engine/math/pose.ts';
import { add, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { BOOK_CARRYING, createGliding, createSeating, createSimulation, IN_HANDS, OPEN_BOOK, SHUT_BOOK } from '../src/engine/physics/index.ts';
import { roomBetween } from '../src/engine/physics/room-for-held.ts';
import { wornFlesh } from '../src/engine/physics/worn-flesh.ts';
import { CHAPTER_SIGNS } from '../src/engine/world/index.ts';
import { mesa, type Outing, outing, STEP } from './support/glider-outing.ts';

const SKINS = { male: 'figure', female: 'figure-female' } as const satisfies Record<BodyName, string>;
const MOST_SUNK = 0.006;
const EVERY = 3;

interface SkinPoint {
  readonly at: Vec3;
  readonly bones: Uint8Array;
  readonly weights: readonly number[];
  readonly bone: string;
}

function skinOf(name: BodyName): readonly SkinPoint[] {
  const { positions, attributes } = parseFigureMesh(new Uint8Array(readFileSync(new URL(`../assets/${SKINS[name]}.bin`, import.meta.url))));
  return Array.from({ length: positions.length / 3 }, (_, vertex) => {
    const from = vertex * FIGURE_VERTEX_BYTES;
    const weights = [8, 9, 10, 11].map((byte) => attributes[from + byte]! / 255);
    const bones = attributes.subarray(from + 4, from + 8);
    return { at: [positions[vertex * 3]!, positions[vertex * 3 + 1]!, positions[vertex * 3 + 2]!], bones, weights, bone: DRAWN_BONES[bones[weights.indexOf(Math.max(...weights))]!]! };
  });
}

const wardrobe = createWardrobe();
const BODIES_WORN = BODY_NAMES.map((name) => ({ name, skin: skinOf(name), tailored: wardrobe[name] }));

function deepestIn({ simulation }: Outing): { readonly metres: number; readonly where: string } {
  const [pose, hands, placed, hangs] = [simulation.body(), simulation.hands(), simulation.book.placed(), simulation.book.hangs()];
  return BODIES_WORN.reduce((deepest, { name, skin, tailored: { skinning, fitHands } }) => {
    const worn = laidOn(wardrobe[name], pose, hands, 0);
    const bones = skinning.boneDualQuaternions(worn, simulation.headTurn(), simulation.chestSwell(), fitHands(hands));
    const book = { ...placed, at: add(placed.at, scale(sub(worn.pelvis, pose.pelvis), hangs)) };
    return skin.reduce((sofar, point) => {
      const metres = -SHUT_BOOK.outside(foundIn(book, skinVertex(bones, point, point.at)), 1) * book.size;
      return metres > sofar.metres ? { metres, where: `${point.bone} of the ${name} body` } : sofar;
    }, deepest);
  }, { metres: 0, where: 'nowhere' });
}

const live = ({ simulation }: Outing, seconds: number, pace = 0, each: () => void = () => undefined): void => {
  for (let spent = 0; spent < seconds; spent += STEP) {
    simulation.step({ forward: pace, turn: 0 }, STEP);
    each();
  }
};

function withBook(): Outing {
  const out = outing(0, mesa(0));
  live(out, 0.5);
  out.simulation.book.give({ isBound: true, sheet: 2, chapters: CHAPTER_SIGNS });
  live(out, 0.5);
  return out;
}

const staysClear = (out: Outing, seconds: number, pace = 0): void => {
  let step = 0;
  live(out, seconds, pace, () => {
    assert.equal(out.simulation.book.placed().size, IN_HANDS.size, 'the book changes its size');
    if (step++ % EVERY > 0) return;
    const { metres, where } = deepestIn(out);
    assert.ok(metres < MOST_SUNK, `${(metres * 1000).toFixed(1)} mm of the ${where} are in the book at ${out.simulation.book.carried().toFixed(2)}`);
  });
};

for (const [place, isInHand] of [['at the belt', false], ['in the hand', true]] as const) for (const [name, pace] of [['standing', 0], ['running', 4.5]] as const) {
  test(`no skin of either body is in the book ${place}, ${name}`, () => {
    const out = withBook();
    if (isInHand) assert.ok(out.simulation.turnBook());
    live(out, BOOK_CARRYING.drawSeconds + 0.5, pace);
    staysClear(out, 0.8, pace);
  });
}

test('no skin of either body is in the book while it is drawn and put away', () => {
  const out = withBook();
  for (let turn = 0; turn < 2; turn++) {
    assert.ok(out.simulation.turnBook());
    staysClear(out, BOOK_CARRYING.drawSeconds + 0.1);
  }
  assert.equal(out.simulation.book.stage(), 'hip');
});

const MOST_PLACES_ASKED = 400;

function placesAskedIn(pass: () => void): number {
  const asked = mock.method(SHUT_BOOK, 'outside');
  pass();
  asked.mock.restore();
  return asked.mock.callCount();
}

for (const [name, pace] of [['standing', 0], ['walking', 1.4], ['running', 4.5]] as const) {
  test(`staying clear of the book is nearly free, ${name}`, () => {
    const [without, out] = [outing(0, mesa(0)), withBook()];
    assert.equal(placesAskedIn(() => live(without, 0.3, pace)), 0, 'a book that nobody has is asked about');
    for (const where of ['at the belt', 'in the hand']) {
      live(out, BOOK_CARRYING.drawSeconds + 0.5, pace);
      let most = 0;
      for (let step = 0; step < 60; step++) most = Math.max(most, placesAskedIn(() => out.simulation.step({ forward: pace, turn: 0 }, STEP)));
      assert.ok(most <= MOST_PLACES_ASKED, `${most} places are asked about in one step ${where}`);
      assert.ok(out.simulation.turnBook());
    }
  });
}

const FLOOR = 420;
for (const [name, seat] of [['a chair', { tall: 0.46, deep: 0.25, gives: 0.01 }], ['an armchair', { tall: 0.42, deep: 0.3, gives: 0.06, leans: 0.35 }], ['a cushion', { tall: 0.12, deep: 0.25, gives: 0.03 }]] as const) {
  test(`the open book lies over the lap of whoever sits on ${name}, and no leg comes through it`, () => {
    const place = { at: [0, FLOOR, 0] as Vec3, faces: [1, 0, 0] as Vec3, half: 0.3, isOpenBehind: true, ...seat };
    const simulation = createSimulation({ under: () => ({ radius: FLOOR }) }, [0, 1, 0], undefined, undefined, undefined, undefined, createGliding(null), undefined, createSeating(() => [place]));
    const pass = (seconds: number): void => {
      for (let spent = 0; spent < seconds; spent += STEP) simulation.step({ forward: 0, turn: 0 }, STEP);
    };
    simulation.teleport(normalize([0.9, FLOOR, 0.1]), place.faces);
    simulation.book.give({ isBound: true, sheet: 3, chapters: CHAPTER_SIGNS });
    pass(0.3);
    assert.ok(simulation.tendAtHand());
    pass(7);
    assert.equal(simulation.seating.share(), 1);
    assert.ok(simulation.turnReading());
    pass(BOOK_CARRYING.drawSeconds + BOOK_CARRYING.liftSeconds + 0.3);
    assert.equal(simulation.book.stage(), 'reading');
    const book = simulation.book.placed();
    for (const { name: body, near } of wornFlesh({ pose: simulation.body(), hands: simulation.hands() })) assert.ok(roomBetween(OPEN_BOOK, book, near('trunk', book.at, 1), 0.05) > 0.03, `the ${body} body is in the book`);
  });
}
