/** @central Holds the faces of the hotel: every room is closed all round but for its openings, no face lies outside its own room, and a door swings into a room and never through its frame. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cellOf, CORNER_FLOATS, leavesOf, meshOfCell } from '../src/engine/mesh/hotel/hotel-mesh.ts';
import { seenOf } from '../src/engine/mesh/hotel/hotel-reach.ts';
import { add, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import type { Block } from '../src/engine/world/burrow/index.ts';
import { type Hotel, HOTEL_PAINTS, HOTELS, MOST_LAMPS, MOST_SHADES } from '../src/engine/world/hotel/index.ts';

const cornersOf = (floats: Float32Array): readonly (readonly number[])[] => Array.from({ length: floats.length / CORNER_FLOATS }, (_, nth) => [...floats.subarray(nth * CORNER_FLOATS, (nth + 1) * CORNER_FLOATS)]);
const MESHES = new Map(HOTELS.map((hotel) => [hotel, new Map(hotel.cells.map((cell) => [cell.name, cornersOf(meshOfCell(hotel, cell.name))]))]));
const MOST_TRIANGLES = { room: 27000, library: 46000 } as const;
const inEveryHotel = (check: (hotel: Hotel) => void) => (): void => HOTELS.forEach(check);

const inReveal = ({ doorways }: Hotel, name: string, spot: readonly number[]): boolean => doorways.some(({ from, to, low, high }) => (from === name || to === name) && spot.every((metres, axis) => metres > low[axis]! - 0.2 && metres < high[axis]! + 0.2));

test('every face of a room lies in the room, in the thickness of its walls or in one of its openings, and wears a paint', inEveryHotel((hotel) => {
  const { cells, recipe } = hotel;
  for (const { name, low, high } of cells) for (const [x, y, z, nx, ny, nz, paint] of MESHES.get(hotel)!.get(name)!) {
    const beyond = Math.max(low[0] - x!, x! - high[0], low[1] - y!, y! - high[1], low[2] - z!, z! - high[2]);
    assert.ok(beyond <= Math.max(recipe.wall, recipe.hall.front) + 1e-4 || inReveal(hotel, name, [x!, y!, z!]), `${name}: ${x}, ${y}, ${z}`);
    assert.ok(Math.abs(Math.hypot(nx!, ny!, nz!) - 1) < 1e-3, name);
    assert.ok(HOTEL_PAINTS[paint!] !== undefined, name);
  }
}));

test('the floor of every room is whole', inEveryHotel((hotel) => {
  const { cells } = hotel;
  for (const { name, low, high } of cells.filter(({ kind }) => kind !== 'stairs')) {
    const corners = MESHES.get(hotel)!.get(name)!;
    let square = 0;
    for (let at = 0; at < corners.length; at += 3) {
      const [a, b, c] = [corners[at]!, corners[at + 1]!, corners[at + 2]!];
      if (a[4]! < 0.9 || [a, b, c].some((corner) => Math.abs(corner[1]! - low[1]) > 1e-4 || corner[0]! < low[0] - 1e-4 || corner[0]! > high[0] + 1e-4 || corner[2]! < low[2] - 1e-4 || corner[2]! > high[2] + 1e-4)) continue;
      square += Math.abs((b[0]! - a[0]!) * (c[2]! - a[2]!) - (c[0]! - a[0]!) * (b[2]! - a[2]!)) / 2;
    }
    const whole = (high[0] - low[0]) * (high[2] - low[2]);
    assert.ok(Math.abs(square - whole) < 0.01 * whole, `${name}: ${square} of ${whole}`);
  }
}));

test('every door has its leaves, and an open one stands inside a room', inEveryHotel((hotel) => {
  const { cells, doorways } = hotel;
  for (const doorway of doorways.filter(({ closes }) => closes === 'door')) {
    const leaves = leavesOf(hotel, doorway);
    assert.ok(leaves.length > 0);
    for (const { hinge, turns, floats } of leaves) {
      const swung = cornersOf(floats).map(([x, , z]) => {
        const [ahead, aside] = [x! - hinge[0], z! - hinge[1]];
        return [hinge[0] + ahead * Math.cos(turns) - aside * Math.sin(turns), hinge[1] + ahead * Math.sin(turns) + aside * Math.cos(turns)] as const;
      });
      const middle = swung.reduce((sum, [ahead, aside]) => [sum[0]! + ahead / swung.length, sum[1]! + aside / swung.length], [0, 0]);
      const into = doorway.from === 'outside' || cells.some(({ name, kind }) => name === doorway.to && kind === 'room') ? doorway.to : doorway.from;
      const { low, high } = cells.find(({ name }) => name === into)!;
      assert.ok(middle[0]! > low[0] && middle[0]! < high[0] && middle[1]! > low[2] && middle[1]! < high[2], `${doorway.from} to ${doorway.to}`);
    }
  }
}));

test('no room asks for more lamps or shades than the light of a room can hold', inEveryHotel((hotel) => {
  const { furniture } = hotel;
  for (const [name, { lamps, blocks }] of furniture) {
    assert.ok(lamps.length > 0 && lamps.length <= MOST_LAMPS, name);
    assert.ok(blocks.filter(({ shades }) => shades).length <= MOST_SHADES, `${name}: ${blocks.filter(({ shades }) => shades).length}`);
  }
}));

test('every part of a room belongs to one piece, and its plain self costs less than its full shape', inEveryHotel((hotel) => {
  for (const { name } of hotel.cells) {
    const { shell, pieces } = cellOf(hotel, name);
    const near = pieces.reduce((sum, piece) => sum + piece.near().length / CORNER_FLOATS, 0);
    assert.equal(shell.count + near, MESHES.get(hotel)!.get(name)!.length, name);
    for (const { plain, near: make } of pieces) assert.ok(plain.count > 0 && plain.count <= make().length / CORNER_FLOATS, name);
  }
}));

const SHARES = [0.02, 0.5, 0.98] as const;
const WAYS = [-1, 0, 1].flatMap((ahead) => [-1, 0, 1].flatMap((up) => [-1, 0, 1].map((aside) => normalize([ahead, up, aside])))).filter((way) => length(way) > 0.5);

const shareOf = ({ low, high }: Block, shares: Vec3): Vec3 => low.map((least, axis) => least + (high[axis]! - least) * shares[axis]!) as unknown as Vec3;

test('a shelf seen from within its room is never a painted board', inEveryHotel((hotel) => {
  for (const room of hotel.cells) {
    const cell = cellOf(hotel, room.name);
    for (const ahead of SHARES) for (const up of SHARES) for (const aside of SHARES) {
      const { plain } = seenOf(cell, shareOf(room, [ahead, up, aside]), []);
      for (const { painted } of cell.pieces) assert.ok(painted === undefined || plain.every(({ from, count }) => painted.from < from || painted.from >= from + count), room.name);
    }
  }
}));

test('how finely a thing is made hangs on its distance alone and never on the side it is seen from', inEveryHotel((hotel) => {
  for (const { name } of hotel.cells) {
    const { pieces, ...cell } = cellOf(hotel, name);
    for (const piece of pieces) for (const way of WAYS) for (const share of [0.98, 1.02]) {
      const eye = add(shareOf(piece.box, way.map((each) => (Math.sign(each) + 1) / 2) as unknown as Vec3), scale(way, piece.until * share));
      assert.equal(seenOf({ ...cell, pieces: [piece] }, eye, []).near.length, share < 1 ? 1 : 0, name);
    }
  }
}));

test('a room seen from its middle stays under its share of triangles', inEveryHotel((hotel) => {
  for (const { name, low, high, kind } of hotel.cells.filter((cell) => cell.kind === 'room')) {
    const cell = cellOf(hotel, name);
    const { plain, near } = seenOf(cell, [(low[0] + high[0]) / 2, low[1] + 1.7, (low[2] + high[2]) / 2], []);
    const triangles = (plain.reduce((sum, { count }) => sum + count, 0) + near.reduce((sum, nth) => sum + cell.pieces[nth]!.near().length / CORNER_FLOATS, 0)) / 3;
    assert.ok(triangles < MOST_TRIANGLES[cell.pieces.some(({ painted }) => painted) ? 'library' : 'room'], `${kind} ${name}: ${triangles}`);
  }
}));
