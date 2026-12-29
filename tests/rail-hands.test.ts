/** @central Hands and body at anything as high as a rail. He comes to balustrades, parapets and thin rails squarely, at a slant, backwards and along them: his palms lie on the top and stay there, no arm lies in the stone once they have landed, and his body keeps its room on every side. The rail of the palace is measured as it is drawn, so what is seen and what is solid cannot part. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type BodyPose, type Joint, JOINTS, SIDES } from '../src/engine/body/anatomy.ts';
import { length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { BODY_ROOM } from '../src/engine/physics/body-room.ts';
import { createBracing } from '../src/engine/physics/bracing.ts';
import { createBrushing } from '../src/engine/physics/brushing.ts';
import { createFending } from '../src/engine/physics/fending.ts';
import { createSimulation, type Ground } from '../src/engine/physics/index.ts';
import { createRailHands } from '../src/engine/physics/rail-hands.ts';
import { createTouching, type HeldTouch } from '../src/engine/physics/touching.ts';
import { railing } from '../src/engine/world/airship/airship-halls.ts';
import { type Piece, type RunPiece, solidOf } from '../src/engine/world/airship/airship-pieces.ts';
import { columnsOf, groundOfFrames, type Part, prism, rectangle } from '../src/engine/world/bridges/index.ts';

const RADIUS = 60000;
const TICK = 1 / 60;
const LONG = 20;
const KNEE = 0.4;
const MOST_MISSED = 0.05;
const LANDED_AFTER = 180;
const DEGREE = Math.PI / 180;
const ROUNDING = 0.02;

interface Rail {
  readonly half: number;
  readonly tall: number;
  readonly parts: readonly Part[];
}

const PALACE = railing([0, 0, 0], LONG, 'ahead');
const runsIn = (pieces: readonly Piece[]): readonly RunPiece[] => pieces.flatMap((piece) => (piece.form === 'block' ? runsIn(piece.pieces) : piece.form === 'run' ? [piece] : []));
const widestOf = (): number => Math.max(...runsIn(PALACE).flatMap(({ outline }) => outline.map(([wide]) => wide)));
const block = (half: number, tall: number): Rail => ({ half, tall, parts: [prism({ at: [0, 0, 0], plan: rectangle(LONG, half), tall, stone: 'dressed', seen: 'whole' })] });
const RAILS: Readonly<Record<string, Rail>> = {
  'the rail of the palace': { half: widestOf(), tall: 1.15, parts: PALACE.flatMap(solidOf) },
  'a thin rail': block(0.05, 1),
  'a low parapet': block(0.3, 0.94),
};

interface Met {
  readonly body: BodyPose;
  readonly away: number;
  readonly held: Readonly<Record<'L' | 'R', HeldTouch | null>>;
}

function cameTo({ parts, half }: Rail, from: number, degrees: number, forward: number, ticks = 300): readonly Met[] {
  const frame = { foot: [0, RADIUS, 0], up: [0, 1, 0], ahead: [1, 0, 0], aside: [0, 0, 1] } as const;
  const stone = groundOfFrames([{ frame, reach: 200, spansAt: columnsOf(parts).spansAt }]);
  let here: Vec3 = scale(normalize([0, RADIUS, from]), RADIUS);
  const ground: Ground = {
    under: (direction) => ({ radius: Math.max(RADIUS, stone.topUnder(direction, length(here), KNEE)) }),
    isSolid: (point) => length(point) < RADIUS || stone.holds(point),
  };
  const bracing = createBracing();
  const touching = createTouching([createRailHands(), createFending(), bracing, createBrushing()]);
  const toward: Vec3 = [Math.sin(degrees * DEGREE), 0, -Math.cos(degrees * DEGREE)];
  const simulation = createSimulation(ground, here, toward, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, bracing, touching);
  return Array.from({ length: ticks }, (): Met => {
    simulation.step({ forward, turn: 0 }, TICK);
    here = simulation.walker().position;
    return { body: simulation.body(), away: here[2] - half, held: { L: touching.held('handL'), R: touching.held('handR') } };
  });
}

const isInStone = ({ half, tall }: Rail, point: Vec3): boolean => Math.abs(point[2]) < half - ROUNDING && length(point) - RADIUS < tall - ROUNDING;
const jointsInStone = (rail: Rail, { body }: Met): readonly Joint[] => JOINTS.filter((joint) => isInStone(rail, body[joint]));

test('the rail of the palace is as wide for a body as it is for the eye', () => {
  const stops = Math.max(...runsIn(PALACE).map(({ stopsWide = 0 }) => stopsWide));
  assert.ok(widestOf() > 0 && Math.abs(stops - widestOf()) < ROUNDING, `drawn ${widestOf()}, solid ${stops}`);
});

for (const [name, rail] of Object.entries(RAILS)) {
  test(`${name}: both palms lie on its top once he stands before it`, () => {
    const landed = cameTo(rail, 2, 0, 1).slice(LANDED_AFTER);
    landed.forEach((met) => {
      SIDES.forEach((side) => {
        assert.ok(met.held[side] && met.held[side].miss < MOST_MISSED, `hand ${side} is off the rail`);
        assert.ok(Math.abs(length(met.held[side].at) - RADIUS - rail.tall) < ROUNDING, `hand ${side} is not on the top`);
      });
      assert.deepEqual(jointsInStone(rail, met), []);
    });
  });

  test(`${name}: his body keeps its room from every side`, () => {
    const ways = [cameTo(rail, 1.5, 30, 1), cameTo(rail, 1.5, 60, 1), cameTo(rail, 1.5, 75, 1), cameTo(rail, 1.2, 180, -1)];
    ways.forEach((met) => {
      const nearest = Math.min(...met.map(({ away }) => away));
      assert.ok(nearest > BODY_ROOM.radius - ROUNDING, `he came as close as ${nearest.toFixed(2)} m`);
      assert.deepEqual(met.slice(LANDED_AFTER).flatMap((each) => jointsInStone(rail, each)), []);
    });
  });
}
