/** @central The palace airship is touched where it is drawn: of every form and finish some pieces are taken, and places picked all over them lie on the skin of the body that hands meet. Petals, cloth, water and light give way and are not asked. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { airshipPiecesFlesh, isFirm } from '../src/engine/mesh/airship/airship-flesh.ts';
import { flattened, meshOf } from '../src/engine/mesh/airship/airship-pieces-mesh.ts';
import { SHAPE } from '../src/engine/mesh/airship/airship-shapes.ts';
import { AIRSHIP, airshipGround, ashore, createLift, type Piece, piecesOf, standsOf } from '../src/engine/world/airship/index.ts';
import { diceOf, PLANET } from '../src/engine/world/index.ts';
import { missedOn, placesOn } from './support/drawn-places.ts';

const SAMPLE = { pieces: 4, places: 60, allowed: 0.02, balusters: 40, high: 1.2 } as const;
const PIECES = piecesOf(standsOf(AIRSHIP));
const SHIP = { wish: AIRSHIP, radius: PLANET.radius, up: [0, 1, 0], ahead: [1, 0, 0], aside: [0, 0, 1] } as const;

const kindsOf = (pieces: readonly Piece[]): ReadonlyMap<string, readonly Piece[]> => {
  const kinds = new Map<string, Piece[]>();
  for (const piece of pieces) kinds.set(`${piece.finish} ${piece.form}`, [...(kinds.get(`${piece.finish} ${piece.form}`) ?? []), piece]);
  return kinds;
};

test('a hand feels every kind of piece of the airship where it is seen', () => {
  const roll = diceOf(3, 9);
  const few = (pieces: readonly Piece[]): readonly Piece[] => Array.from({ length: SAMPLE.pieces }, () => pieces[Math.floor(roll() * pieces.length)]!);
  const off = [...kindsOf(flattened(PIECES).filter(isFirm))].flatMap(([kind, pieces]) => {
    const missed = few(pieces).flatMap((piece) => {
      const { solid, veiled } = meshOf([piece]);
      const drawn = { mesh: Float32Array.from([...Object.values(solid), veiled].flatMap((mesh) => [...mesh])), floats: SHAPE.cornerFloats, normalAt: 3 };
      return missedOn(drawn, placesOn(drawn, SAMPLE.places, roll), airshipPiecesFlesh([piece]).outside);
    });
    return missed.length > SAMPLE.pieces * SAMPLE.places * SAMPLE.allowed ? [`${kind}: ${missed.length}`] : [];
  });
  assert.deepEqual(off, []);
});

test('whoever walks along a balustrade of the airship feels each baluster and the air between them', () => {
  const at = PIECES.find((piece) => piece.form === 'block' && piece.name.startsWith('baluster'))!.at;
  const ground = airshipGround(SHIP, createLift(AIRSHIP), airshipPiecesFlesh);
  const line = Array.from({ length: SAMPLE.balusters }, (_, step) => step * 0.05 - 1).flatMap((along) => [[along, 0], [0, along]] as const);
  const touched = line.map(([x, z]) => ground.touches(ashore(SHIP, [at[0] + x, at[1] + SAMPLE.high / 2, at[2] + z])));
  assert.ok(touched.includes(true) && touched.includes(false));
  assert.ok(ground.freeAt(ashore(SHIP, [at[0], at[1] + SAMPLE.high / 2, at[2]]), 0.3) < 0);
});
