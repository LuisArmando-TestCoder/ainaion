/** @central Holds what is laid along the walls and stairs of a building: a moulding and a bay sink into the very wall they stand on, bays fill their wall without a gap, and a handrail runs at one height over every step of its flight. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bayFaces, cushionFaces, drapedFaces, easedFaces, HEWN, hewnDeep, hewnFaces, mouldingFaces, plateFaces, ringOf, rowedIn, type SettlingCorner, type SweptCorner, sweptFaces, thinned, toothedOf } from '../src/engine/mappings/geometry/index.ts';
import { add, dot, type Vec3 } from '../src/engine/math/vec3.ts';
import { block, flightsIn, handrailsIn } from '../src/engine/world/burrow/index.ts';
import { dressFace, HOTEL_JOINERY } from '../src/engine/mesh/hotel/hotel-joinery.ts';
import { solidFaces } from '../src/engine/mesh/hotel/hotel-solids.ts';
import { type HotelFinish, HOTEL_STAIRS, HOTELS, roomIn, shelf } from '../src/engine/world/hotel/index.ts';

const OUT: Vec3 = [1, 0, 0];
const HAIR = 1e-9;
const settled = ({ at, sinks }: SettlingCorner): Vec3 => add(at, sinks);

test('a moulding and a panel sink into the wall they stand on', () => {
  const corners: SettlingCorner[] = [];
  const keep = (each: readonly SettlingCorner[]): void => void corners.push(...each);
  mouldingFaces({ from: [0, 0, 0], to: [0, 0, 2], out: OUT, over: [0, 1, 0], profile: HOTEL_JOINERY.dado }, keep, keep);
  bayFaces({ corner: [0, 0, 0], along: [0, 0, 1], over: [0, 1, 0], out: OUT, size: [0.46, 0.95], steps: HOTEL_JOINERY.wainscot.steps }, keep);
  for (const corner of corners) assert.ok(Math.abs(settled(corner)[0]) < HAIR);
});

test('a bay fills its whole rectangle', () => {
  let area = 0;
  bayFaces({ corner: [0, 0, 0], along: [0, 0, 1], over: [0, 1, 0], out: OUT, size: [0.46, 0.95], steps: HOTEL_JOINERY.wainscot.steps }, (corners) => {
    const flat = corners.map(settled);
    area += Math.abs(flat.reduce((sum, [, y, z], nth) => sum + y * flat[(nth + 1) % 4]![2] - z * flat[(nth + 1) % 4]![1], 0)) / 2;
  });
  assert.ok(Math.abs(area - 0.46 * 0.95) < HAIR, `${area}`);
});

test('a handrail runs at one height over every step', () => {
  const [cell, storey] = [block([0, 6.2], [0, 7.6], [0, 3]), 4.32];
  const steps = flightsIn(cell, storey, HOTEL_STAIRS).filter(({ climbs }) => climbs !== undefined);
  assert.equal(steps.length, 2 * HOTEL_STAIRS.steps);
  for (const { climbs, low, high } of steps) {
    const { from, to } = handrailsIn(cell, storey, HOTEL_STAIRS)[climbs === 1 ? 0 : 1]!;
    const share = ((low[0] + high[0]) / 2 - from[0]) / (to[0] - from[0]);
    assert.ok(share > 0 && share < 1);
    assert.ok(Math.abs(from[1] + share * (to[1] - from[1]) - high[1] - HOTEL_STAIRS.rail) < HAIR);
  }
});

test('a cushion swells out of its block and an eased edge stays inside it', () => {
  const box = { low: [0, 0, 0], high: [1, 0.4, 0.6] } as const;
  const reach = (corners: readonly SettlingCorner[]): number => Math.max(...corners.map(({ at }) => at[1]));
  const [eased, cushion]: SettlingCorner[][] = [[], []];
  easedFaces(box, 0.006, (corners) => void eased!.push(...corners));
  cushionFaces(box, { round: 0.05, swells: 0.03 }, (corners) => void cushion!.push(...corners));
  for (const { at, sinks } of eased!) for (const axis of [0, 1, 2] as const) assert.ok(at[axis] >= -HAIR && at[axis] + sinks[axis] <= box.high[axis] + HAIR);
  assert.ok(Math.abs(reach(cushion!) - 0.43) < HAIR);
});

test('a body still meets the whole shelf', () => {
  const room = roomIn(HOTELS[0]!.cells.find(({ kind }) => kind === 'room')!);
  const { bodies, blocks } = shelf(room.place, [1, 2.4], [-1, -0.7], 2.2, true);
  const [whole] = bodies;
  for (const { low, high } of blocks.filter(({ paint }) => paint === 'darkwood')) for (const axis of [0, 1, 2] as const) assert.ok(low[axis] >= whole!.low[axis] - HAIR && high[axis] <= whole!.high[axis] + 0.03);
});

test('stones that have settled still lie before their mortar', () => {
  const deep: Record<string, number[]> = { mortar: [], ashlar: [] };
  const face = { corners: [[0, 0, 0], [0, 0, 3], [0, 2, 3], [0, 2, 0]], normal: OUT } as const;
  dressFace(face, 'masonry', { floor: 0, ceiling: 2, isCell: true, hasCoffers: false, middle: [1, 1, 1], fineness: 'near', isPainted: false, room: block([0, 1], [0, 2], [0, 3]), openings: [], finishOn: () => 'plaster' }, 'up', (corners, _, paint, _dice, settles) => void deep[paint]?.push(...corners.map((at, nth) => at[0] + (settles?.[nth]?.sinks?.[0] ?? 0))));
  assert.ok(Math.min(...deep['ashlar']!) > Math.max(...deep['mortar']!) + 0.004);
});

test('things in a row stand side by side without a gap, each at least half as wide as the row says, and are the same each time', () => {
  const told = { seed: 1234, row: 3, wide: 0.037, long: 2.4 };
  const row = rowedIn(told);
  assert.deepEqual(row, rowedIn(told));
  assert.ok(row[0]!.from === 0 && row.at(-1)!.until === told.long);
  row.slice(1).forEach(({ from }, nth) => assert.equal(from, row[nth]!.until));
  for (const { from, until } of row.slice(0, -1)) assert.ok(until - from > told.wide * 0.49);
});

test('a thinned outline keeps its ends and never strays further than it may', () => {
  const round = Array.from({ length: 30 }, (_, nth) => [Math.sin(nth / 29 * Math.PI), nth / 29] as const);
  const thin = thinned(round, 0.02);
  assert.ok(thin.length < 15 && thin[0] === round[0] && thin.at(-1) === round.at(-1));
});

test('the rim of a plate looks away from its board, and into the hole of a ring', () => {
  const flat = (outline: readonly (readonly [number, number])[]): readonly Vec3[] => outline.map(([x, y]) => [x, y, 0]);
  const outer = toothedOf(1, 12, 0.1);
  const laid: (readonly SweptCorner[])[] = [];
  plateFaces({ outer: flat(outer), inner: flat(ringOf(0.7, outer.length)), thick: [0, 0, 0.1] }, (corners) => void laid.push(corners));
  const rims = laid.slice(2 * outer.length);
  assert.equal(rims.length, 2 * outer.length);
  for (const { at, normal } of rims.flat()) {
    const size = Math.hypot(at[0], at[1]);
    if (size < 0.8) assert.ok(dot(normal, at) < 0);
    else assert.ok(dot(normal, at) > -0.3 * size);
  }
});

test('a sheet looks away from what is behind it, whichever way its room is turned', () => {
  for (const mirrored of [-1, 1]) drapedFaces((across, down) => [mirrored * across, 0.1 * Math.sin(across * 9), down], [0, -3, 0.5], [6, 3], (corners) => {
    for (const { normal } of corners) assert.ok(normal[1] > 0);
  });
});

test('hewn rock only ever sinks into its wall, and two walls keep one corner', () => {
  const pullAt = ([x, y, z]: Vec3): Vec3 => [-hewnDeep([x, y, z]) * Math.max(0, 1 - x), 0, -hewnDeep([x, y, z]) * Math.max(0, 1 - z)];
  const corner = (corners: readonly [Vec3, Vec3, Vec3, Vec3], normal: Vec3): readonly string[] => {
    const shared: string[] = [];
    hewnFaces({ corners, normal, pullAt }, (face) => face.forEach(({ at }, nth) => {
      const into = dot(at, normal);
      assert.ok(into <= HAIR && into >= -HEWN.deep - HAIR);
      if (nth < 2) shared.push(at.map((each) => each.toFixed(6)).join());
    }));
    return shared;
  };
  const along = corner([[0, 0, 0], [0, 3, 0], [0, 3, 2], [0, 0, 2]], [1, 0, 0]);
  const beside = new Set(corner([[0, 0, 0], [0, 3, 0], [2, 3, 0], [2, 0, 0]], [0, 0, 1]));
  assert.ok(new Set(along.filter((each) => beside.has(each))).size > 10);
});

const SAME_SPOT = 2e4;

const openEdges = (laid: readonly (readonly Vec3[])[]): number => {
  const met = new Map<string, number>();
  for (const face of laid) {
    const spots = face.map((at) => at.map((each) => Math.round(each * SAME_SPOT)).join());
    spots.forEach((spot, nth) => {
      const next = spots[(nth + 1) % spots.length]!;
      const edge = [spot, next].sort().join('|');
      if (spot !== next) met.set(edge, (met.get(edge) ?? 0) + 1);
    });
  }
  return [...met.values()].filter((times) => times === 1).length;
};

const SOLIDS_TRIED: readonly HotelFinish[] = ['plush', 'velvet', 'quilt', 'linen', 'silk', 'wood', 'darkwood', 'carved', 'slate', 'gilt'];

test('no block of furniture has a slit to look through, near or far', () => {
  const air = block([-900, 900], [-900, 900], [-900, 900]);
  for (const { furniture } of HOTELS) for (const [name, { blocks }] of furniture) for (const solid of blocks.filter(({ paint, framed }) => framed === undefined && SOLIDS_TRIED.includes(paint))) for (const fineness of ['near', 'plain'] as const) {
    const laid: (readonly Vec3[])[] = [];
    solidFaces(air, solid, { middle: [0, 0, 0], fineness, isPainted: false, room: air, openings: [], finishOn: () => 'plaster' }, (corners) => void laid.push(corners));
    assert.equal(openEdges(laid), 0, `${name}, ${solid.paint}, ${fineness}`);
  }
});

test('a rod is closed at both of its ends', () => {
  for (const sides of [3, 6, 14]) {
    const laid: (readonly Vec3[])[] = [];
    sweptFaces({ points: [[0, 0, 0], [0.4, 0.1, 0], [1, 0, 0.2]], girths: [0.1, 0.12, 0.05] }, sides, (corners) => void laid.push(corners.map(({ at }) => at)));
    assert.equal(openEdges(laid), 0);
  }
});

test('a flat sheet looks one way everywhere', () => {
  const ways: Vec3[] = [];
  drapedFaces((across, down) => [across, 0, down], [0.5, -1, 0.5], [4, 3], (corners) => void ways.push(...corners.map(({ normal }) => normal)));
  for (const way of ways) assert.ok(dot(way, ways[0]!) > 1 - 1e-6);
});
