/** @central The refrain comes back in every kind of place, and wherever it does it can be read: the walls are found by the writing engine, whose own rules tests/bare-walls holds; here the real places are asked. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { SANCTUARY_VERTEX, sanctuaryWork, STUFFS } from '../src/engine/mesh/index.ts';
import { canWrite, caveContext, fromSanctuary, galleryContext, KNITTED, planCave, planGallery, REFRAIN, refrainInCaves, refrainInGallery, refrainInRooms, refrainOnRuin, roomsContext, ruinContext, type Sanctuary, sanctuariesOf, shapeCave, shapeRoots, turfAt, type WallContext, type WallSign, WORLD_SEED, writeInGallery, writeInHallway, writeInRoom, writeOnDome, writeStory, writeUpTower, type Writing } from '../src/engine/world/index.ts';

const ruins = sanctuariesOf(WORLD_SEED);
const cave = shapeCave(planCave());
const roots = shapeRoots();
const gallery = planGallery();
const NOWHERE: Vec3 = [0, 0, 0];
const caveSigns = [...writeUpTower(cave), ...writeInHallway(cave), ...writeOnDome(cave), ...writeStory(cave)];
const gallerySigns = writeInGallery(gallery, NOWHERE);
const roomSigns = roots.plan.rooms.flatMap(writeInRoom);
const middleOf = ({ at, up, size }: WallSign): Vec3 => add(at, scale(up, size / 2));

interface Place {
  readonly context: WallContext;
  readonly written: readonly Writing[];
  readonly before: readonly WallSign[];
}

const PLACES: Readonly<Record<string, Place>> = {
  ...Object.fromEntries(ruins.map(({ plan }, index): [string, Place] => [`ruin ${index}`, { context: ruinContext(plan), written: refrainOnRuin(plan), before: [] }])),
  caves: { context: caveContext(cave, caveSigns), written: refrainInCaves(cave, caveSigns), before: caveSigns },
  gallery: { context: galleryContext(gallery, gallerySigns), written: refrainInGallery(gallery, gallerySigns), before: gallerySigns },
  rooms: { context: roomsContext(roots, roomSigns), written: refrainInRooms(roots, roomSigns), before: roomSigns },
};

test('the refrain is Interlingua, and the world has letters for it', () => {
  const known = new Set(readFileSync('tests/interlingua-words.txt', 'utf8').trim().split('\n'));
  assert.deepEqual(REFRAIN.toLowerCase().split(' ').filter((word) => !known.has(word)), []);
  assert.ok(canWrite(KNITTED, REFRAIN));
});

for (const [name, { context, written, before }] of Object.entries(PLACES)) {
  test(`${name}: it is written, on whole wall, with open air before it, away from all other words`, () => {
    assert.ok(written.length > 0);
    for (const sign of written.flatMap(({ signs }) => signs)) {
      const middle = middleOf(sign);
      const isSolidAt = (metres: number): boolean => context.isSolid(add(middle, scale(sign.out, metres)));
      assert.ok(isSolidAt(-0.15), 'a sign hangs in the air');
      for (const metres of [0.1, 0.5, 0.9]) assert.ok(!isSolidAt(metres), `something stands ${metres} m before a sign`);
      assert.ok(before.every(({ at }) => distanceBetween(at, sign.at) > 0.7), 'it runs into other words');
    }
  });
}

for (const [name, { context, written }] of Object.entries(PLACES)) {
  test(`${name}: who stands where people stand sees every sign of it`, () => {
    for (const { signs, readFrom } of written) for (const sign of signs) {
      const way = sub(add(middleOf(sign), scale(sign.out, 0.15)), readFrom);
      const hidden = Array.from({ length: 60 }, (_, step) => step / 60).find((share) => context.isSolid(add(readFrom, scale(way, share))));
      assert.equal(hidden, undefined, 'something stands before a sign');
    }
  });
}

test('no tall grass of the first cave grows before it', () => {
  for (const { signs } of PLACES['caves']!.written) for (const sign of signs) for (const metres of [0.5, 1.5]) {
    const [x, , z] = add(sign.at, scale(sign.out, metres));
    assert.ok(turfAt(cave, x, z) < 0.2, `grass stands before a sign, ${turfAt(cave, x, z).toFixed(2)} of its height`);
  }
});

test('on a ruin it reads the right way round in the world, though the frame of a ruin is mirrored', () => {
  const inWorld = (ruin: Sanctuary, from: Vec3, way: Vec3): Vec3 => normalize(sub(fromSanctuary(ruin, add(from, scale(way, 0.01))), fromSanctuary(ruin, from)));
  for (const ruin of ruins) for (const { at, across, up, out } of refrainOnRuin(ruin.plan).flatMap(({ signs }) => signs)) {
    const [right, over, toReader] = [across, up, out].map((way) => inWorld(ruin, at, way)) as [Vec3, Vec3, Vec3];
    assert.ok(dot(cross(over, toReader), right) > 0.99);
  }
});

const reaches = (from: Vec3, to: Vec3, [a, b, c]: readonly [Vec3, Vec3, Vec3]): boolean => {
  const way = sub(to, from);
  const [one, two, start] = [sub(b, a), sub(c, a), sub(from, a)];
  const [across, over] = [cross(way, two), cross(start, one)];
  const size = dot(one, across);
  if (Math.abs(size) < 1e-9) return false;
  const [u, v, share] = [dot(start, across) / size, dot(way, over) / size, dot(two, over) / size];
  return u >= 0 && v >= 0 && u + v <= 1 && share > 0 && share < 1;
};

test('nothing drawn of a ruin stands before a sign', () => {
  const stone = STUFFS.indexOf('stone');
  for (const ruin of ruins) {
    const { chores, finished } = sanctuaryWork(ruin);
    chores.forEach((chore) => chore());
    const { vertices, indices } = finished().mesh;
    const [metres, marks] = [new Float32Array(vertices), new Uint8Array(vertices)];
    const cornerAt = (vertex: number): Vec3 => [0, 1, 2].map((axis) => metres[(vertex * SANCTUARY_VERTEX.bytes) / 4 + axis]!) as unknown as Vec3;
    for (const { signs, centre, readFrom } of refrainOnRuin(ruin.plan)) {
      const [middle, reach] = [scale(add(centre, readFrom), 0.5), distanceBetween(centre, readFrom) / 2 + 3];
      const near: (readonly [Vec3, Vec3, Vec3])[] = [];
      for (let at = 0; at < indices.length; at += 3) {
        const corners = [indices[at]!, indices[at + 1]!, indices[at + 2]!] as const;
        if (marks[corners[0] * SANCTUARY_VERTEX.bytes + SANCTUARY_VERTEX.stroke + 2] !== stone) continue;
        const triangle = corners.map(cornerAt) as unknown as readonly [Vec3, Vec3, Vec3];
        const low = Math.min(...triangle.map(([, y]) => y));
        if (low < centre[1] + 2 && triangle.some(([x, , z]) => Math.hypot(x - middle[0], z - middle[2]) < reach)) near.push(triangle);
      }
      assert.ok(near.length > 0);
      for (const sign of signs) for (const aside of [-0.45, 0, 0.45]) {
        const spot = add(middleOf(sign), add(scale(sign.across, aside * sign.size), scale(sign.out, 0.06)));
        assert.ok(!near.some((triangle) => reaches(readFrom, spot, triangle)), `stone stands before a sign in a ${ruin.plan.family}`);
      }
    }
  }
});

test('no plant of a ruin hangs over it', () => {
  const plant = STUFFS.indexOf('plant');
  for (const ruin of ruins) {
    const { chores, finished } = sanctuaryWork(ruin);
    chores.forEach((chore) => chore());
    const { vertices } = finished().mesh;
    const [metres, marks] = [new Float32Array(vertices), new Uint8Array(vertices)];
    const { bytes, middle, stroke } = SANCTUARY_VERTEX;
    const signs = refrainOnRuin(ruin.plan).flatMap((writing) => writing.signs).map((sign) => ({ ...sign, centre: middleOf(sign) }));
    let over = 0;
    for (let vertex = 0; vertex < vertices.byteLength; vertex += bytes) {
      if (marks[vertex + stroke + 2] !== plant) continue;
      const from = (vertex + middle) / 4;
      const spot: Vec3 = [metres[from]!, metres[from + 1]!, metres[from + 2]!];
      if (signs.some(({ centre, size, out }) => Math.hypot(...sub(spot, centre)) < size / 2 + 0.6 && Math.abs(dot(sub(spot, centre), out)) < 0.6 && Math.hypot(...sub(sub(spot, centre), scale(out, dot(sub(spot, centre), out)))) < size / 2)) over++;
    }
    assert.equal(over, 0, `${over} corners of plants over the words of a ${ruin.plan.family}`);
  }
});
