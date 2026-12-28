import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layOnSmoothWall, SMOOTH_WALL, WRITING_VERTEX_FLOATS } from '../src/engine/mesh/index.ts';
import { BOOK_CHAPTERS, CHAMBERS, CLUE_MESSAGES, DIARY_CHAPTERS, KNITTED, LOADING_STORY, planCave, RING_MESSAGES, shapeCave, SIGNS, STORY_DOME, STORY_PASSAGES, STORY_WRITING, textWidth, type WallSign, writeStory } from '../src/engine/world/index.ts';

const shape = shapeCave(planCave());
const signs = writeStory(shape);
const dome = shape.plan.places.find(({ chamber }) => chamber !== undefined && CHAMBERS[chamber]!.name === STORY_DOME)!;
const spelled = (text: string): string => text.toLowerCase().replaceAll(' ', '');
const lettersOf = (own: readonly WallSign[]): string => own.map(({ sign }) => sign.at(-1)).join('');
const story = signs.filter(({ message }) => !RING_MESSAGES.includes(message));
const inOpenAir = (x: number, y: number, z: number): boolean => {
  const column = shape.column(x, z);
  return column !== undefined && shape.rock(column, y) < 0;
};

test('the walls tell the whole story in order: what the loading screen tells, every loose text and every chapter of the diary', () => {
  assert.equal(lettersOf(story), spelled(STORY_PASSAGES.join('')));
  const told = STORY_PASSAGES.join(' ');
  for (const piece of [...LOADING_STORY, ...Object.values(CLUE_MESSAGES), ...DIARY_CHAPTERS.flatMap(({ title, paragraphs }) => [title, ...paragraphs])]) assert.ok(told.includes(piece), piece);
  assert.equal(STORY_PASSAGES.at(-1), BOOK_CHAPTERS.at(-1)!.paragraphs.join(' '));
});

test('the five messages go round the crown in letters larger than all others', () => {
  for (const message of RING_MESSAGES) {
    const own = signs.filter((sign) => sign.message === message);
    assert.equal(lettersOf(own), spelled(message));
    assert.ok(own[0]!.size > 1.2 * story[0]!.size);
  }
});

test('every sign of the story is large, readable from inside, and stands on rock', () => {
  for (const { at, across, up, out, size } of signs) {
    const [x, y, z] = at.map((value, axis) => value + (up[axis]! * size) / 2) as [number, number, number];
    assert.ok(size > 0.45, `a sign is only ${size.toFixed(2)} m tall`);
    assert.ok((dome.at[0] - at[0]) * out[0] + (dome.at[2] - at[2]) * out[2] > 0, 'a sign turns its back to the dome');
    assert.ok(across[0] * out[2] - across[2] * out[0] > 0, 'a sign is mirrored');
    assert.ok(inOpenAir(x + out[0] * 1.3, y + out[1] * 1.3, z + out[2] * 1.3), 'a sign is buried');
    assert.ok(!inOpenAir(x - out[0] * 1.3, y - out[1] * 1.3, z - out[2] * 1.3), 'a sign hangs over a way');
  }
});

test('no sign of the story stands on another', () => {
  const cells = new Map<string, WallSign[]>();
  for (const sign of signs) {
    const cell = sign.at.map((metres) => Math.floor(metres / 2)).join();
    cells.set(cell, [...(cells.get(cell) ?? []), sign]);
  }
  for (const one of signs) {
    const [x, y, z] = one.at.map((metres) => Math.floor(metres / 2)) as [number, number, number];
    const around = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].flatMap((dy) => [-1, 0, 1].flatMap((dz) => cells.get([x + dx, y + dy, z + dz].join()) ?? [])));
    for (const other of around.filter((each) => each !== one)) {
      const away = other.at.map((value, axis) => value - one.at[axis]!);
      const [aside, over] = [one.across, one.up].map((axis) => Math.abs(axis.reduce((sum, value, index) => sum + value * away[index]!, 0))) as [number, number];
      const isBeside = aside > ((SIGNS[one.sign]!.width * one.size + SIGNS[other.sign]!.width * other.size) / 2) * 0.95;
      assert.ok(isBeside || over > Math.min(one.size, other.size), `${one.sign} of "${one.message.slice(0, 30)}" lies on ${other.sign}`);
    }
  }
});

test('the walls are packed: the text covers most of what lies between the floor and the crown', () => {
  const { from, to } = STORY_WRITING;
  const written = STORY_PASSAGES.reduce((sum, passage) => sum + textWidth(KNITTED, passage), 0) * KNITTED.line * story[0]!.size ** 2;
  const wall = 2 * Math.PI * dome.radius * 0.85 * (to - from);
  assert.ok(written > 0.75 * wall, `only ${((100 * written) / wall).toFixed(0)}% of the wall is written on`);
});

test('a sign on the smooth wall costs two triangles, and each of its corners lies a hair before the rock', () => {
  const smooth = signs.filter(({ at }) => shape.column(at[0], at[2])!.roughness <= SMOOTH_WALL.roughest);
  assert.ok(smooth.length > 0.8 * signs.length);
  const { vertices } = layOnSmoothWall(smooth, shape);
  assert.equal(vertices.length, smooth.length * 6 * WRITING_VERTEX_FLOATS);
  for (let at = 0; at < vertices.length; at += WRITING_VERTEX_FLOATS) {
    const [x, y, z] = vertices.subarray(at, at + 3) as unknown as [number, number, number];
    const before = -shape.rock(shape.column(x, z)!, y);
    assert.ok(before > 0.01 && before < 0.12, `a corner is ${before.toFixed(2)} m before the rock`);
  }
});
