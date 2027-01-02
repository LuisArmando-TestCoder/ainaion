/** @central Holds the stairs and the rope bridges to what is drawn of them: every board, beam and rope is solid where the picture shows it, also while a bridge swings under somebody, and the way over the boards is free. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freeGroundOn, landRadius, sitesOn, surveyPatiently } from '../src/app/survey.ts';
import { routeThrough } from '../src/engine/life/index.ts';
import { rotateByQuaternion } from '../src/engine/math/dual-quaternion.ts';
import { add, distanceBetween, hurried, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { createSimulation, createTimbers, planetGround, type Timbers } from '../src/engine/physics/index.ts';
import { SWAY_FLOATS } from '../src/engine/physics/timbers.ts';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';
import { buildPlanet, buildTimber, type Deck, type Piece, rockModels, rocksFrom, WORLD_SEED } from '../src/engine/world/index.ts';

const TICK = 1 / 60;
const NEARBY = 3;
const JUST_IN = 0.8;
const OVER = { from: 0.12, tall: 0.7, within: 0.6, places: 200 } as const;

const planet = buildPlanet(WORLD_SEED);
const models = rockModels(WORLD_SEED);
const survey = hurried(surveyPatiently(planet, sitesOn(planet), models));
const rocks = rocksFrom(planet, models, survey.rocks, freeGroundOn(planet, sitesOn(planet), routeThrough(survey.route)));
const land = planetGround(planet, undefined, undefined, undefined, undefined, rocks);
const work = buildTimber(survey.timber, rocks.all, models, landRadius(planet, rocks));

const midway = ({ at }: Deck): Vec3 => at[at.length >> 1]!;
const drawnRound = (at: Vec3): readonly Piece[] => work.pieces.filter((piece) => !piece.isFar && distanceBetween(piece.at, at) < NEARBY);

function swungAsDrawn({ at, sways, share }: Piece, rows: Float32Array): Vec3 {
  if (sways < 0) return [0, 0, 0];
  const [whole, halves, sideways, , x, y, z] = rows.subarray(sways * SWAY_FLOATS, (sways + 1) * SWAY_FLOATS) as unknown as readonly [number, number, number, number, number, number, number];
  const bends = Math.sin(Math.PI * share);
  return add(scale(normalize(at), whole * bends + halves * Math.sin(2 * Math.PI * share)), scale([x, y, z], sideways * bends));
}

function missedOf(pieces: readonly Piece[], timbers: Timbers): readonly string[] {
  const { holds } = timbers.withDecks(land).wood!;
  const spots: readonly Vec3[] = [[0, 0, 0], [JUST_IN, 0, 0], [0, -JUST_IN, 0], [0, 0, JUST_IN]];
  return pieces.flatMap((piece) => spots.filter((spot) => {
    const own = spot.map((share, axis) => share * piece.half[axis]!) as unknown as Vec3;
    return !holds(add(add(piece.at, swungAsDrawn(piece, timbers.sways())), rotateByQuaternion(piece.turn, own)));
  }).map((spot) => `${piece.matter} at ${spot}`));
}

(['stair', 'bridge'] as const).forEach((kind) => {
  const deck = work.decks.find((each) => each.kind === kind)!;
  const middle = midway(deck);
  const station = deck.at.length >> 1;

  test(`every piece of a ${kind} is solid where it is drawn, and the way over it is free`, () => {
    const timbers = createTimbers(work);
    const simulation = createSimulation(land, middle, deck.along[station]!, undefined, undefined, timbers);
    timbers.attend(simulation.walker());
    const pieces = drawnRound(middle);
    assert.ok(pieces.length > 20, `only ${pieces.length} pieces`);
    assert.deepEqual(missedOf(pieces, timbers), []);
    const roll = diceOf(WORLD_SEED, station);
    const { holds } = timbers.withDecks(land).wood!;
    const blocked = Array.from({ length: OVER.places }, () => {
      const at = deck.at[station + Math.floor(roll() * 5) - 2]!;
      const beside = deck.across[station]!;
      return add(add(at, scale(normalize(at), OVER.from + roll() * OVER.tall)), scale(beside, (2 * roll() - 1) * deck.half * OVER.within));
    }).filter(holds);
    assert.deepEqual(blocked, []);
  });
});

test('a bridge that swings under somebody is felt where it swings', () => {
  const deck = work.decks.find(({ kind }) => kind === 'bridge')!;
  const station = deck.at.length >> 1;
  const timbers = createTimbers(work);
  const simulation = createSimulation(land, midway(deck), deck.along[station]!, undefined, undefined, timbers);
  simulation.teleport(midway(deck), deck.along[station]!);
  Array.from({ length: 90 }, () => simulation.step({ forward: 1, turn: 0 }, TICK));
  const pieces = drawnRound(simulation.walker().position).filter(({ sways }) => sways >= 0);
  const swings = Math.max(...pieces.map((piece) => Math.hypot(...sub(swungAsDrawn(piece, timbers.sways()), [0, 0, 0]))));
  assert.ok(swings > 0.03, `it swings only ${swings} m`);
  assert.deepEqual(missedOf(pieces, timbers), []);
});
