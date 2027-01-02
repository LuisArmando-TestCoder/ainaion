import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import parser from '@typescript-eslint/parser';
import { aSeatForEachEye } from '../lint/a-seat-for-each-eye.js';

const linter = new Linter();
const config = [{ languageOptions: { parser }, plugins: { ainaion: { rules: { 'a-seat-for-each-eye': aSeatForEachEye } } }, rules: { 'ainaion/a-seat-for-each-eye': 'error' } }] as unknown as Linter.Config[];
const problemsIn = (code: string): number => linter.verify(code, config).length;

test('work kept for one eye alone is refused, since the mirror and the picture take turns', () => {
  assert.equal(problemsIn('let known: { readonly eye: Vec3; readonly isGreen: boolean } | undefined;'), 1);
  assert.equal(problemsIn('let kept: { camera: Vec3; plots: Plot[] };'), 1);
});

test('work kept for a few eyes, and work that no eye decides, is free', () => {
  assert.equal(problemsIn('const plotsFor = keptForFew(stillHolds, plotsAround);'), 0);
  assert.equal(problemsIn('let known: { readonly spot: Vec3; readonly height: number } | undefined;'), 0);
  assert.equal(problemsIn('const lens: { eye: Vec3 } = { eye };'), 0);
});
