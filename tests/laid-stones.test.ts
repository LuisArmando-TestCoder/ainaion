/** @central Stones laid as shapes are the stones of the picture: they fill their bond without a gap, the shader is given the same numbers, a level wall has no crack between two faces, at a corner two walls meet in one sharp edge, and nothing reaches past the height that says when it goes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dot, type Vec3 } from '../src/engine/math/vec3.ts';
import { bondedPieceWgsl, bondedStones, LAID_STONES, type LaidCorner, layStones, type SideKind, STONE_BONDS, STONE_SHAPES, type StoneShape, type WallCorner, type WallFace } from '../src/engine/mappings/geometry/index.ts';
import { PAVING_WGSL } from '../src/engine/gpu/shaders/baked-faces.wgsl.ts';
import { STONE_BAKE_WGSL } from '../src/engine/gpu/shaders/stone-bake.wgsl.ts';

const FIELD = { along: [0, 4], up: [0, 4] } as const;
const KINDS = ['ashlar', 'bossed', 'paving'] as const;
const NEAR = 1e-6;

const wallOf = (from: number, to: number, sides: readonly SideKind[], turn: (x: number, y: number) => Vec3, normal: Vec3): WallFace => ({
  corners: [[from, 0], [to, 0], [to, 3], [from, 3]].map(([x, y]): WallCorner => ({ at: turn(x!, y!), normal, on: [x!, y!], sky: 1 })),
  sides,
});

function laidOn(face: WallFace, kind: (typeof KINDS)[number]): readonly LaidCorner[] {
  const laid: LaidCorner[] = [];
  layStones(face, STONE_BONDS[kind], STONE_SHAPES[kind], () => true, 'rough', (piece) => void laid.push(...piece));
  return laid;
}

test('the stones of a bond fill it without a gap', () => KINDS.forEach((kind) => {
  const clip = ([low, high]: readonly [number, number]): number => Math.max(0, Math.min(4, high) - Math.max(0, low));
  const covered = bondedStones(STONE_BONDS[kind], FIELD).reduce((sum, { along, up }) => sum + clip(along) * clip(up), 0);
  assert.ok(Math.abs(covered - 16) < NEAR, `${kind} covers ${covered} of 16`);
}));

test('the picture is baked from the bonds that stones are laid by', () => {
  assert.ok(STONE_BAKE_WGSL.includes(bondedPieceWgsl(STONE_BONDS.ashlar)) && STONE_BAKE_WGSL.includes(bondedPieceWgsl(STONE_BONDS.bossed)));
  assert.ok(PAVING_WGSL.includes(bondedPieceWgsl(STONE_BONDS.paving)));
});

test('no stone stands higher than what it is swapped by', () => KINDS.forEach((kind) => {
  const shape: StoneShape = STONE_SHAPES[kind];
  const most = shape.deep + (shape.boss ? shape.boss.stands + shape.boss.rough * (1 + LAID_STONES.rough.swells) : 0);
  const laid = laidOn(wallOf(0, 4, ['ends', 'ends', 'ends', 'ends'], (x, y) => [x, y, 0], [0, 0, 1]), kind);
  assert.ok(laid.length > 100);
  laid.forEach(({ at, normal, over }) => {
    assert.ok([...at, ...normal, over].every(Number.isFinite));
    assert.ok(at[2] > -NEAR && at[2] < most + NEAR, `${kind} at ${at[2]}`);
  });
}));

test('two walls share one sharp edge at a corner', () => KINDS.forEach((kind) => {
  const edge = STONE_SHAPES[kind].deep;
  const [front, side] = [laidOn(wallOf(0, 4, ['ends', 'breaks', 'ends', 'ends'], (x, y) => [x, y, 0], [0, 0, 1]), kind), laidOn(wallOf(0, 4, ['ends', 'ends', 'ends', 'breaks'], (x, y) => [4, y, -x], [1, 0, 0]), kind)];
  const reaches = (laid: readonly LaidCorner[], way: Vec3): number => Math.max(...laid.map(({ at }) => dot(at, way)));
  assert.ok(Math.abs(reaches(front, [1, 0, 0]) - 4 - edge) < NEAR, `${kind} front`);
  assert.ok(Math.abs(reaches(side, [0, 0, 1]) - edge) < NEAR, `${kind} side`);
}));

test('what lies past a corner sinks out of both walls', () => KINDS.forEach((kind) => {
  const { deep } = STONE_SHAPES[kind];
  const laid = laidOn(wallOf(0, 4, ['ends', 'breaks', 'ends', 'ends'], (x, y) => [x, y, 0], [0, 0, 1]), kind);
  const reach = Math.max(...laid.map(({ at, past }) => at[0] - past[0] * deep));
  assert.ok(Math.abs(reach - 4) < NEAR, `${kind} stays ${reach - 4} past the corner`);
}));
