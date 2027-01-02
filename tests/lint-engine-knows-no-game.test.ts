/** @central Holds the border between the engine and the game: nothing in src/engine imports or names the game beyond what lint/game-in-engine.js still allows, and that list only shrinks. */
import assert from 'node:assert/strict';
import { existsSync, globSync } from 'node:fs';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { engineKnowsNoGame, gameGroupOf } from '../lint/engine-knows-no-game.js';
import { GAME_IN_ENGINE, KNOWS_THE_GAME } from '../lint/game-in-engine.js';
import { borderGrown } from '../scripts/border-grown.mjs';

const complaints = (code: string, filename = 'src/engine/physics/new.ts', known: Readonly<Record<string, readonly string[]>> = {}): readonly string[] => {
  const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'engine-knows-no-game': engineKnowsNoGame } } }, rules: { 'ainaion/engine-knows-no-game': ['error', { known }] } }] as unknown as Linter.Config[];
  return new Linter().verify(code, config, { filename }).map(({ message }) => message);
};

test('the engine imports nothing from the page, the game or the registry of settings, not even where the game still lies', () => {
  for (const outside of ['app/planets.ts', 'game/songs.ts', 'config/settings.ts']) for (const filename of ['src/engine/physics/new.ts', 'src/engine/world/temple.ts', 'src/engine/world/index.ts']) {
    const [found, ...more] = complaints(`import { one } from '../../${outside}';`, filename);
    assert.match(found!, new RegExp(`imports nothing from src/${outside.split('/')[0]}`));
    assert.deepEqual(more, []);
  }
});

test('a name of the game gives a file away, in a word of its code, a key, a text or a shader', () => {
  for (const code of ['const volunaHeight = 3;', 'const TO_VOLUNA = 3;', "const planet = 'voluna';", 'const at = { voluna: 3 };', 'const WGSL = `fn volunaSky() {}`;']) assert.match(complaints(code)[0]!, /knows the voluna/, code);
  assert.match(complaints('export const depth = 3;', 'src/engine/physics/voluna-depth.ts')[0]!, /knows the voluna/);
  assert.match(complaints('const high = PLANET.radius;')[0]!, /knows the first planet of this game \(PLANET\)/);
});

test('a word that only looks like a name is left alone, and a comment may give an example', () => {
  for (const code of ['const planetPlan = 3;', 'const drift = contemplated;', '/** As on Voluna. */ const sky = 3;']) assert.deepEqual(complaints(code), [], code);
});

test('a file of the engine takes nothing from a file of the game, by any kind of import', () => {
  for (const code of ["import { one } from '../world/hotel/hotels.ts';", "export * from '../world/hotel/hotels.ts';", "const late = import('../world/hotel/hotels.ts');"]) assert.match(complaints(code)[0]!, /knows the hotels/, code);
  assert.deepEqual(complaints("import { one } from '../world/hotel/hotels.ts';", 'src/engine/world/hotel/new.ts'), []);
});

test('a file may know what its line names and nothing else, and is asked to strike what it no longer knows', () => {
  const filename = 'src/engine/physics/new.ts';
  const known = { 'physics/new.ts': ['voluna'] };
  assert.deepEqual(complaints('const voluna = 3;', filename, known), []);
  assert.match(complaints('const voluna = hotel;', filename, known)[0]!, /knows the hotels/);
  assert.match(complaints('const planet = 3;', filename, known)[0]!, /no longer knows the voluna.*--shrink/);
});

test('every line of the lists is about a file that is there, and no file belongs to the game and knows it too', () => {
  assert.deepEqual(Object.keys(KNOWS_THE_GAME).filter((file) => !existsSync(`src/engine/${file}`) || gameGroupOf(file) !== undefined), []);
  assert.deepEqual(Object.values(GAME_IN_ENGINE).flatMap(({ files }) => files).filter((file) => globSync(`src/engine/${file.replace('!', '').replace(/\*$/, '**')}`).length + globSync(`src/engine/${file.replace('!', '')}`).length === 0), []);
});

test('at the handover the lists only shrink, and a file may be renamed or freed', () => {
  const lists = (files: readonly string[], known: Readonly<Record<string, readonly string[]>>) => ({ GAME_IN_ENGINE: { voluna: { names: ['voluna'], files } }, KNOWS_THE_GAME: known });
  const before = lists(['world/a.ts', '!world/b.ts'], { 'gpu/a.ts': ['voluna'] });
  assert.deepEqual(borderGrown(before, lists(['!world/b.ts'], {})), []);
  assert.deepEqual(borderGrown(before, lists(['!world/b.ts'], { 'gpu/renamed.ts': ['voluna'] })), []);
  assert.match(borderGrown(before, lists(['!world/b.ts'], { 'gpu/a.ts': ['voluna'], 'gpu/b.ts': ['voluna'] }))[0]!, /gpu\/b\.ts/);
  assert.match(borderGrown(before, lists(['world/a.ts', 'world/c.ts', '!world/b.ts'], {}))[0]!, /world\/c\.ts is new/);
  assert.match(borderGrown(before, lists(['world/a.ts'], {}))[0]!, /world\/b\.ts was the engine's/);
  assert.match(borderGrown({ GAME_IN_ENGINE: {}, KNOWS_THE_GAME: {} }, before)[0]!, /new group/);
});
