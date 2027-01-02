/** @central No door shows a land that cannot be entered, and nobody is sent anywhere before it is there. These tests hold that a land counts as ready only as a whole, that every place of Voluna and of the caves in the menu waits for its land, and that whoever comes back anywhere on Voluna is known to belong there. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ESLint } from 'eslint';
import { createFarLands, FAR_LANDS, landsBefore } from '../src/app/far-lands.ts';
import { CHEAT_PLACES, isCheatPlace } from '../src/app/cheats.ts';
import { landmarksPatiently, placeOnVoluna } from '../src/app/voluna-outlooks.ts';
import { FOUND_LANDS, FOUND_WAYS } from '../src/app/ways.ts';
import { hurried, scale } from '../src/engine/math/index.ts';
import { PLANET, type PortalPair, rootSpace, volunaAt, VOLUNA_LANDMARKS } from '../src/engine/world/index.ts';

const PAIR = {} as PortalPair;

function landsInTheMaking() {
  const made = { stands: false, shows: false, isWooded: true };
  const told = { begun: 0, arrivals: 0 };
  const whole = { canStand: () => true, canShow: () => true, hasTrees: () => true, begin: () => undefined };
  const lands = createFarLands({ caves: whole, voluna: { canStand: () => made.stands, canShow: () => made.shows, hasTrees: () => made.isWooded, begin: () => void (told.begun += 1) } }, () => void (told.arrivals += 1));
  return { made, told, lands };
}

test('a door stands only when every land behind it can be both stood on and drawn', () => {
  const { made, lands } = landsInTheMaking();
  assert.equal(lands.door(PAIR, FAR_LANDS), null);
  Object.assign(made, { shows: true, stands: false });
  assert.equal(lands.door(PAIR, FAR_LANDS), null, 'a picture without ground is a wall');
  Object.assign(made, { shows: false, stands: true });
  assert.equal(lands.door(PAIR, FAR_LANDS), null, 'ground without a picture is a hole');
  Object.assign(made, { shows: true, isWooded: false });
  assert.equal(lands.door(PAIR, FAR_LANDS), null, 'a land whose trees still come is not whole');
  made.isWooded = true;
  assert.equal(lands.door(PAIR, FAR_LANDS), PAIR);
});

test('a place in a land still in the making is gone to once, by itself, when the land is whole', () => {
  const { made, told, lands } = landsInTheMaking();
  let gone = 0;
  assert.equal(lands.goTo(['voluna'], () => (gone += 1) > 0), 'awaited');
  lands.step();
  assert.deepEqual([gone, told.begun, told.arrivals], [0, 1, 0]);
  Object.assign(made, { stands: true, shows: true });
  lands.step();
  lands.step();
  assert.deepEqual([gone, told.arrivals], [1, 1]);
  assert.equal(lands.goTo(['voluna'], () => true), 'there');
  assert.equal(lands.goTo(['voluna'], () => false), 'nowhere');
});

test('a place whose trees do not stand yet is begun once and gone to when they do', () => {
  const { made, told, lands } = landsInTheMaking();
  Object.assign(made, { stands: true, shows: true });
  const trees = { stand: false, begun: 0 };
  let gone = 0;
  const ground = { isReady: () => trees.stand, begin: () => void (trees.begun += 1) };
  assert.equal(lands.goTo(['voluna'], () => (gone += 1) > 0, () => ground), 'awaited');
  lands.step();
  lands.step();
  assert.deepEqual([gone, trees.begun, told.begun], [0, 1, 0]);
  assert.ok(lands.isAwaiting());
  trees.stand = true;
  lands.step();
  assert.ok(!lands.isAwaiting());
  assert.deepEqual([gone, told.arrivals], [1, 1]);
  assert.equal(lands.goTo(['voluna'], () => true, () => ground), 'there');
});

test('only the latest wish is kept', () => {
  const { made, lands } = landsInTheMaking();
  const gone: string[] = [];
  const to = (name: string) => (): boolean => gone.push(name) > 0;
  lands.goTo(['voluna'], to('bridge'));
  lands.goTo(['voluna'], to('peak'));
  Object.assign(made, { stands: true, shows: true });
  lands.step();
  assert.deepEqual(gone, ['peak']);
  made.stands = false;
  lands.goTo(['voluna'], to('salt'));
  lands.goTo([], to('sand'));
  made.stands = true;
  lands.step();
  assert.deepEqual(gone, ['peak', 'sand']);
});

test('every place of the menu that lies on Voluna or in the caves waits for its land, and no other does', () => {
  const page = readFileSync('src/app/index.html', 'utf8');
  const onVoluna = new Set<string>(FOUND_WAYS.filter((way) => FOUND_LANDS[way].planet === 'voluna'));
  for (const [slide] of page.matchAll(/<section class="slide" data-planet="voluna"[\s\S]*?<\/section>/g)) for (const [, place] of slide.matchAll(/data-place="([^"]+)"/g)) onVoluna.add(place!);
  assert.ok(onVoluna.size > VOLUNA_LANDMARKS.length);
  for (const place of onVoluna) assert.ok(isCheatPlace(place) && landsBefore(place).length > 0, `${place} is gone to before its land is there`);
  const others = CHEAT_PLACES.filter((place) => landsBefore(place).length > 0 && !onVoluna.has(place));
  assert.deepEqual(others.filter((place) => !['rift', 'little-giant', 'gallery', 'sky-fall'].includes(place)), []);
});

test('whoever comes back at any landmark of Voluna is known to be there before the world has set them down, and nobody on Terra is', () => {
  const room = rootSpace({ foot: [0, PLANET.radius, 0], inward: [0, 0, 1] });
  const recipe = volunaAt(room);
  const landmarks = hurried(landmarksPatiently({ recipe, seed: 7 }));
  const spots = VOLUNA_LANDMARKS.flatMap((name) => landmarks[name].map((landmark) => placeOnVoluna(landmark, { room, radius: recipe.shape.radius })));
  assert.ok(spots.some((spot) => !room.holds(spot)), 'some landmark lies out of sight of the roots');
  assert.ok(spots.every((spot) => room.reaches(spot)));
  assert.ok(!room.reaches(scale([0, 1, 0], PLANET.radius)));
});

test('the parts of an answer cannot be asked one by one', async () => {
  const eslint = new ESLint();
  for (const half of ['renderer.areRootsOpen()', 'renderer.areCavesOpen()', 'highland.isOpen()']) {
    const [linted] = await eslint.lintText(`export const isIt = ${half};\n`, { filePath: 'src/app/any.ts' });
    assert.ok(linted!.messages.some(({ message }) => message.includes('far-lands.ts')), half);
  }
});
