/** @central The great ship as an assembly: its pieces hold together whichever is the first, its pilot looks through glass, and its cannons and flames sit where the pieces carry them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, distanceBetween, rotateByQuaternion, scale, type Vec3 } from '../src/engine/math/index.ts';
import { BROKEN_PIECES, GREAT_FLAMES, GREAT_JOINTS, GREAT_MUZZLES, GREAT_PIECES, GREAT_SHIP, type GreatPiece } from '../src/engine/world/index.ts';

const mounted = ({ mount, centre }: GreatPiece, point: Vec3): Vec3 => add(mount.at, rotateByQuaternion(mount.turn, [point[0] - centre[0], point[1] - centre[1], point[2] - centre[2]]));

function nearestSurface(piece: GreatPiece, to: Vec3): number {
  return Math.min(...piece.shapes.flatMap(({ from, to: end }) => Array.from({ length: 21 }, (_, step) => {
    const share = step / 20;
    const between = (one: number, other: number): number => one + (other - one) * share;
    const middle = mounted(piece, add(scale(from.at, 1 - share), scale(end.at, share)));
    return distanceBetween(middle, to) - Math.max(between(from.half[0], end.half[0]), between(from.half[1], end.half[1]));
  })));
}

test('whichever broken piece rises first, all the others can be joined to it one by one', () => {
  for (let first = 0; first < BROKEN_PIECES; first++) {
    const joined = new Set([first]);
    for (const piece of joined) GREAT_JOINTS.forEach(({ pieces: [one, other] }) => (one === piece || other === piece) && Math.max(one, other) < BROKEN_PIECES && joined.add(one === piece ? other : one));
    assert.equal(joined.size, BROKEN_PIECES);
  }
});

test('every piece is joined, and both pieces of a joint reach it', () => {
  assert.equal(new Set(GREAT_JOINTS.flatMap(({ pieces }) => pieces)).size, GREAT_PIECES.length);
  for (const { pieces, at } of GREAT_JOINTS) for (const index of pieces) assert.ok(nearestSurface(GREAT_PIECES[index]!, at) < 0.1, `${GREAT_PIECES[index]!.from} ${GREAT_PIECES[index]!.name} at ${at.join()}`);
});

test('the pilot sits behind glass and not inside anything else', () => {
  const [x, y, z] = GREAT_SHIP.cockpit;
  const around = GREAT_PIECES.flatMap((piece) => piece.shapes.filter(({ from, to }) => {
    const [one, other] = [mounted(piece, from.at), mounted(piece, to.at)];
    const wide = Math.max(from.half[0], to.half[0]);
    const high = Math.max(from.half[1], to.half[1]);
    return z >= Math.min(one[2], other[2]) && z <= Math.max(one[2], other[2]) && Math.abs(x - one[0]) < wide && Math.abs(y - one[1]) < high;
  }));
  assert.deepEqual(new Set(around.map(({ paint }) => paint)), new Set(['glass']));
});

test('the ship is the same on both sides where it shoots and burns', () => {
  const mirrored = (points: readonly Vec3[]): boolean => points.every(([x, y, z]) => points.some((other) => distanceBetween(other, [-x, y, z]) < 1e-6));
  assert.ok(mirrored(GREAT_MUZZLES));
  assert.ok(mirrored(GREAT_FLAMES.map(({ at }) => at)));
});
