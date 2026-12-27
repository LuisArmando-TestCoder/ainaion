/** @central The menu: everything it offers is on the page at once, the world slows and comes back as one motion, and a closed menu costs nothing. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CHEAT_HOURS, CHEAT_PLACES } from '../src/app/cheats.ts';
import { createInBetween } from '../src/app/in-between.ts';
import { createMenuMotion, MENU_MOTION } from '../src/app/menu-motion.ts';
import { SWITCHES } from '../src/app/menu-panel.ts';
import { laboratoryPictures, linePictures } from '../scripts/lines/pack.ts';
import { menuPictures } from '../src/app/pictures/catalogue.ts';
import { ballsAndEdges, lineModel } from '../src/app/pictures/line-form.ts';
import { createWireShelf, wireAtom, wireMolecule, wirePair } from '../src/app/laboratory/wire-forms.ts';
import { ELEMENTS, elementOf } from '../src/engine/matter/index.ts';
import { LINE_LOOK, middleOf, packLineModels, seenAt, unpackLineModels } from '../src/app/pictures/line-models.ts';
import { pictureOf } from '../src/app/pictures/live-pictures.ts';
import { bestGrid, nudgeOf } from '../src/app/pictures/picture-grid.ts';
import { PLANET_NAMES } from '../src/app/planets.ts';
import { FOUND_LANDS, FOUND_WAYS } from '../src/app/ways.ts';
import { createWheelTurn, indexOfLeaf, slideAt, SLIDES } from '../src/app/slides.ts';
import { GLASS_FLOATS, packGlass } from '../src/engine/gpu/glass-pass.ts';
import { STEP_SECONDS } from '../src/engine/clock/fixed-step.ts';

const page = readFileSync('src/app/index.html', 'utf8');
const look = readFileSync('src/app/look.css', 'utf8');
const FRAME = 1 / 60;
const drawn = [...linePictures(), ...laboratoryPictures()];
const models = unpackLineModels(packLineModels(drawn));
const MENU_PICTURES = menuPictures(new Map([...models].filter(([name]) => !name.startsWith('laboratory'))));

test('the page offers every place, every hour, every switch, resume and restart', () => {
  for (const place of CHEAT_PLACES) assert.ok(page.includes(`data-place="${place}"`), `no way to ${place}`);
  for (const hour of CHEAT_HOURS) assert.ok(page.includes(`data-hour="${hour}"`), `no ${hour}`);
  for (const name of SWITCHES) assert.ok(page.includes(`data-cheat="${name}"`), `no switch for ${name}`);
  for (const act of ['resume', 'restart', 'classroom', 'laboratory']) assert.ok(page.includes(`data-act="${act}"`));
});

test('no two places share a name, save the same place at another hour', () => {
  const names = [...page.matchAll(/data-place="[^"]+"([^>]*)>([^<]+)</g)].map(([, rest, name]) => `${name} ${/data-hour="([^"]+)"/.exec(rest!)?.[1] ?? 'at any hour'}`);
  assert.ok(names.length > 5, `only ${names.length} named places`);
  assert.deepEqual(names.filter((name, at) => names.indexOf(name) !== at), []);
});

test('everything the menu offers has a picture of its own, and nothing there is only words', () => {
  const menu = page.slice(page.indexOf('<div id="menu"'), page.indexOf('<div id="farewell"'));
  const entries = [...menu.matchAll(/<(button|div)((?: [a-z-]+="[^"]*")*)>/g)].map(([, tag, attributes]) => ({ tag, data: Object.fromEntries([...attributes!.matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, name, value]) => [name, value])), attributes }));
  const pictured = entries.filter(({ tag, data }) => tag === 'button' || Object.keys(MENU_PICTURES).some((group) => data[group] !== undefined));
  assert.ok(pictured.length > 40);
  for (const { data, attributes } of pictured) assert.ok(pictureOf(data, MENU_PICTURES), `the entry${attributes} has no picture`);
  const kept = menu.replace(/<span[^>]*>[^<]*<\/span>|<(h1|h2|p|kbd|button)\b[^>]*>[^<]*<\/\1>|<button[^>]*><kbd>[^<]*<\/kbd>[^<]*<\/button>|<div data-key[^>]*><kbd>[^<]*<\/kbd>[^<]*<\/div>/g, '').replace(/<[^>]*>/g, '');
  assert.equal(kept.trim(), '', 'words without a picture');
});

test('an entry without a picture is found out', () => {
  assert.equal(pictureOf({ place: 'nowhere' }, MENU_PICTURES), undefined);
  assert.equal(pictureOf({ place: 'snow' }, MENU_PICTURES), models.get('place snow'));
  assert.equal(pictureOf({ place: 'snow', hour: 'midnight' }, MENU_PICTURES), models.get('night snow'));
  assert.equal(pictureOf({ place: 'nightwings', hour: 'midnight' }, MENU_PICTURES), models.get('place nightwings'));
  assert.equal(pictureOf({ hour: 'midnight' }, MENU_PICTURES), models.get('hour midnight'));
  assert.throws(() => menuPictures(new Map()), /has no picture/);
});

test('every picture is light enough to turn, fills its tile and never leaves it', () => {
  const LINES = { fewest: 1, most: 1900 };
  for (const { name, frames, faces, lines, pitch, sways, reach, anchors } of drawn) {
    const count = frames[0]!.length / 3;
    assert.ok(lines.length / 4 >= LINES.fewest && lines.length / 4 <= LINES.most, `${name} has ${lines.length / 4} lines`);
    assert.ok(frames.every((points) => points.length === count * 3 && points.every(Number.isFinite)), `${name} is torn`);
    assert.ok(faces.every((corner) => corner < count) && lines.every((value, index) => index % 4 > 1 || value < count), `${name} joins corners it does not have`);
    let [across, up] = [0, 0];
    for (let look = 0; look < 40; look++) {
      const turn = sways ? LINE_LOOK.swayTurn * Math.sin(look) : (2 * Math.PI * look) / 40;
      const view = { ct: Math.cos(turn), st: Math.sin(turn), cp: Math.cos(pitch), sp: Math.sin(pitch) };
      for (const points of frames) {
        const places = Array.from({ length: count }, (_, point) => seenAt(view, points[point * 3]!, points[point * 3 + 1]!, points[point * 3 + 2]!)).flat();
        const middle = middleOf(places, anchors);
        places.forEach((place, index) => (index % 2 === 0 ? (across = Math.max(across, Math.abs(place - middle[0]))) : (up = Math.max(up, Math.abs(place - middle[1])))));
      }
    }
    assert.equal(Math.max(...reach).toFixed(6), '1.000000', `${name} does not fill its tile`);
    assert.ok(across * LINE_LOOK.fills < reach[0] && up * LINE_LOOK.fills < reach[1], `${name} reaches ${across.toFixed(2)} by ${up.toFixed(2)} of ${reach.map((far) => far.toFixed(2)).join(' by ')}`);
  }
});

test('pictures are packed without losing their shape', () => {
  for (const { name, frames, lines } of drawn) {
    const model = models.get(name)!;
    assert.equal(model.lines.length, lines.length);
    assert.equal(model.points, frames[0]!.length / 3);
    assert.equal(model.still.length + (model.frames[0]?.length ?? 0), frames[0]!.length);
  }
});

test('every atom, pair and molecule the laboratory meets becomes a turning picture', () => {
  const shelf = createWireShelf();
  for (const element of ELEMENTS) assert.ok(shelf.models[shelf.keep(element.symbol, () => wireAtom(element))]!().lines.length > 0);
  const [one, other] = [elementOf('H'), elementOf('O')];
  assert.equal(shelf.models[shelf.keep('pair', () => wirePair(one, other, 0.3), { sways: true })]!().sways, true);
  const oxygen = wireMolecule({ atoms: ['O', 'O'], bonds: [[0, 1, 2]] }, [[-0.6, 0, 0], [0.6, 0, 0]]);
  assert.equal(oxygen.lines.length, 2 * 120 + 2);
});

test('any balls and edges a page knows only while it runs become a picture', () => {
  const water = ballsAndEdges([{ at: [0, 0, 0], size: 0.5 }, { at: [1, 0.7, 0], size: 0.3 }, { at: [-1, 0.7, 0], size: 0.3 }], [[0, 1], [0, 2]]);
  const model = lineModel('water', water, { sways: true });
  assert.equal(model.points, 3 * 12 + 4);
  assert.equal(model.lines.length / 4, 3 * 30 + 2);
  assert.ok(model.sways);
});

test('the glass is told where each tile lies on the screen it is drawn on', () => {
  const packed = packGlass([{ x: 0.5, y: 0.25, width: 0.1, height: 0.1, corner: 0.5, strength: 0.25, lit: 1 }], 1000, 500);
  assert.equal(packed.length, GLASS_FLOATS);
  assert.deepEqual([...packed.slice(4, 11)].map((value) => Number(value.toFixed(3))), [500, 125, 100, 50, 25, 0.25, 1]);
  assert.equal(packGlass(Array.from({ length: 90 }, () => ({ x: 0, y: 0, width: 1, height: 1, corner: 0, strength: 1, lit: 0 })), 10, 10).length, GLASS_FLOATS);
});

test('pictures share any room without leaving it, and grow with it', () => {
  for (const count of [1, 2, 5, 8, 12]) {
    for (const [width, height] of [[290, 420], [540, 190], [1240, 560], [2400, 1200]] as const) {
      const room = { count, width, height, nameHeight: 20, pad: 6, narrowest: 70 };
      const { columns, picture, cell, gap } = bestGrid(room);
      const rows = Math.ceil(count / columns);
      assert.ok(columns * cell + (columns - 1) * gap <= width && rows * (picture + 32) + (rows - 1) * gap <= height, `${count} in ${width} x ${height}`);
      assert.ok(cell >= picture + 12 && picture >= 44, `${count} in ${width} x ${height} are ${picture} wide`);
      assert.ok(bestGrid({ ...room, width: width * 1.5, height: height * 1.5 }).picture >= picture);
    }
  }
});

test('everything the menu offers has a picture of its own, and nothing there is only words', () => {
  const menu = page.slice(page.indexOf('<div id="menu"'), page.indexOf('<div id="farewell"'));
  const entries = [...menu.matchAll(/<(button|div)((?: [a-z-]+="[^"]*")*)>/g)].map(([, tag, attributes]) => ({ tag, data: Object.fromEntries([...attributes!.matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, name, value]) => [name, value])), attributes }));
  const pictured = entries.filter(({ tag, data }) => tag === 'button' || Object.keys(MENU_PICTURES).some((group) => data[group] !== undefined));
  assert.ok(pictured.length > 40);
  for (const { data, attributes } of pictured) assert.ok(pictureOf(data, MENU_PICTURES), `the entry${attributes} has no picture`);
  const kept = menu.replace(/<span[^>]*>[^<]*<\/span>|<(h1|h2|p|kbd|button)\b[^>]*>[^<]*<\/\1>|<button[^>]*><kbd>[^<]*<\/kbd>[^<]*<\/button>|<div data-key[^>]*><kbd>[^<]*<\/kbd>[^<]*<\/div>/g, '').replace(/<[^>]*>/g, '');
  assert.equal(kept.trim(), '', 'words without a picture');
});

test('an entry without a picture is found out', () => {
  assert.equal(pictureOf({ place: 'nowhere' }, MENU_PICTURES), undefined);
  assert.equal(pictureOf({ place: 'snow' }, MENU_PICTURES), models.get('place snow'));
  assert.equal(pictureOf({ place: 'snow', hour: 'midnight' }, MENU_PICTURES), models.get('night snow'));
  assert.equal(pictureOf({ place: 'nightwings', hour: 'midnight' }, MENU_PICTURES), models.get('place nightwings'));
  assert.equal(pictureOf({ hour: 'midnight' }, MENU_PICTURES), models.get('hour midnight'));
  assert.throws(() => menuPictures(new Map()), /has no picture/);
});

test('every picture is light enough to turn, fills its tile and never leaves it', () => {
  const LINES = { fewest: 1, most: 1900 };
  for (const { name, frames, faces, lines, pitch, sways, reach, anchors } of drawn) {
    const count = frames[0]!.length / 3;
    assert.ok(lines.length / 4 >= LINES.fewest && lines.length / 4 <= LINES.most, `${name} has ${lines.length / 4} lines`);
    assert.ok(frames.every((points) => points.length === count * 3 && points.every(Number.isFinite)), `${name} is torn`);
    assert.ok(faces.every((corner) => corner < count) && lines.every((value, index) => index % 4 > 1 || value < count), `${name} joins corners it does not have`);
    let [across, up] = [0, 0];
    for (let look = 0; look < 40; look++) {
      const turn = sways ? LINE_LOOK.swayTurn * Math.sin(look) : (2 * Math.PI * look) / 40;
      const view = { ct: Math.cos(turn), st: Math.sin(turn), cp: Math.cos(pitch), sp: Math.sin(pitch) };
      for (const points of frames) {
        const places = Array.from({ length: count }, (_, point) => seenAt(view, points[point * 3]!, points[point * 3 + 1]!, points[point * 3 + 2]!)).flat();
        const middle = middleOf(places, anchors);
        places.forEach((place, index) => (index % 2 === 0 ? (across = Math.max(across, Math.abs(place - middle[0]))) : (up = Math.max(up, Math.abs(place - middle[1])))));
      }
    }
    assert.equal(Math.max(...reach).toFixed(6), '1.000000', `${name} does not fill its tile`);
    assert.ok(across * LINE_LOOK.fills < reach[0] && up * LINE_LOOK.fills < reach[1], `${name} reaches ${across.toFixed(2)} by ${up.toFixed(2)} of ${reach.map((far) => far.toFixed(2)).join(' by ')}`);
  }
});

test('pictures are packed without losing their shape', () => {
  for (const { name, frames, lines } of drawn) {
    const model = models.get(name)!;
    assert.equal(model.lines.length, lines.length);
    assert.equal(model.points, frames[0]!.length / 3);
    assert.equal(model.still.length + (model.frames[0]?.length ?? 0), frames[0]!.length);
  }
});

test('any balls and edges a page knows only while it runs become a picture', () => {
  const water = ballsAndEdges([{ at: [0, 0, 0], size: 0.5 }, { at: [1, 0.7, 0], size: 0.3 }, { at: [-1, 0.7, 0], size: 0.3 }], [[0, 1], [0, 2]]);
  const model = lineModel('water', water, { sways: true });
  assert.equal(model.points, 3 * 12 + 4);
  assert.equal(model.lines.length / 4, 3 * 30 + 2);
  assert.ok(model.sways);
});

test('the glass is told where each tile lies on the screen it is drawn on', () => {
  const packed = packGlass([{ x: 0.5, y: 0.25, width: 0.1, height: 0.1, corner: 0.5, strength: 0.25, lit: 1 }], 1000, 500);
  assert.equal(packed.length, GLASS_FLOATS);
  assert.deepEqual([...packed.slice(4, 11)].map((value) => Number(value.toFixed(3))), [500, 125, 100, 50, 25, 0.25, 1]);
  assert.equal(packGlass(Array.from({ length: 90 }, () => ({ x: 0, y: 0, width: 1, height: 1, corner: 0, strength: 1, lit: 0 })), 10, 10).length, GLASS_FLOATS);
});

test('pictures share any room without leaving it, and grow with it', () => {
  for (const count of [1, 2, 5, 8, 12]) {
    for (const [width, height] of [[290, 420], [540, 190], [1240, 560], [2400, 1200]] as const) {
      const room = { count, width, height, nameHeight: 20, pad: 6, narrowest: 70 };
      const { columns, picture, cell, gap } = bestGrid(room);
      const rows = Math.ceil(count / columns);
      assert.ok(columns * cell + (columns - 1) * gap <= width && rows * (picture + 32) + (rows - 1) * gap <= height, `${count} in ${width} x ${height}`);
      assert.ok(cell >= picture + 12 && picture >= 44, `${count} in ${width} x ${height} are ${picture} wide`);
      assert.ok(bestGrid({ ...room, width: width * 1.5, height: height * 1.5 }).picture >= picture);
    }
  }
});

test('every slide has its name in the row that turns to it, in the same order', () => {
  const slides = [...page.matchAll(/class="slide" (?:data-planet="[a-z]+" )?aria-label="([^"]+)"/g)].map(([, name]) => name);
  const names = [...page.matchAll(/<button (?:data-planet="[a-z]+" )?data-slide="[^"]+"><span>([^<]+)</g)].map(([, name]) => name);
  assert.ok(slides.length > 1);
  assert.deepEqual(names, slides);
});

test('the menu shows the places of one planet at a time, and Terra is written as the one shown', () => {
  const placesOf = (planet: string): readonly (string | undefined)[] => [...page.matchAll(new RegExp(`<button data-planet="${planet}"( hidden)? data-place="([^"]+)"`, 'g'))].map(([, hidden, place]) => `${place}${hidden ?? ''}`);
  assert.ok(placesOf('terra').includes('sand') && placesOf('terra').every((place) => !place!.endsWith('hidden')));
  assert.deepEqual(placesOf('voluna'), ['jungle', 'giant-forest', 'prairie', 'salt', 'roots', 'cave', 'gallery'].map((place) => `${place} hidden`));
  const everyPlace = new Set([...page.matchAll(/data-place="([^"]+)"/g)].map(([, place]) => place));
  assert.deepEqual(FOUND_WAYS.filter((way) => FOUND_LANDS[way].planet === 'voluna' && !everyPlace.has(way)), [], 'every way on Voluna is a place of the menu too');
  for (const planet of PLANET_NAMES) assert.match(page, new RegExp(`<button data-world="${planet}"`));
  const [names, hidden] = [3, [1, 0, 1]];
  assert.equal(indexOfLeaf(names - 1, 0, hidden), 1);
  assert.equal(indexOfLeaf(1, 0, hidden), 1, 'a slide that went away gives way to the next');
});

test('one push of the wheel turns one slide, however long it rolls out', () => {
  const turn = createWheelTurn();
  const rolled = Array.from({ length: 30 }, (_, step) => turn(0, 90 - step * 3, step * 16));
  assert.equal(rolled.reduce<number>((sum, by) => sum + by, 0), 1);
  assert.equal(turn(0, -60, 480 + SLIDES.quietMilliseconds), -1);
  assert.equal(turn(80, 5, 2000), 0, 'a sideways swipe belongs to the browser');
});

test('the slide shown is the nearest one, and never one past the ends', () => {
  assert.deepEqual([-40, 0, 349, 351, 9000].map((scrolled) => slideAt(scrolled, 700, 6)), [0, 0, 0, 1, 5]);
});

test('nothing in the menu scrolls down, folds away or sits on a panel', () => {
  assert.doesNotMatch(page + look, /<details|<select|role="tab|overflow(-y)?: (auto|scroll)/);
  const menuRules = (page + look).split('\n').filter((line) => /^\s*(#menu|\.slide|\.spread|\.groups|\.entries|\.picture|\.beside|\.corner)/.test(line));
  menuRules.forEach((rule) => assert.doesNotMatch(rule, /background|border(?!-box)|box-shadow/));
});

test('opening slows the world smoothly to its slowest pace, and closing brings it back', () => {
  const motion = createMenuMotion(() => false);
  assert.equal(motion.pace(), 1);
  assert.equal(motion.prism(), undefined);
  let before = 1;
  const run = (seconds: number, isOpen: boolean): void => {
    for (let t = 0; t < seconds; t += FRAME) {
      motion.step(FRAME, isOpen);
      assert.ok(Math.abs(motion.pace() - before) < 0.05, 'the pace jumped');
      before = motion.pace();
    }
  };
  run(MENU_MOTION.opensIn + 0.1, true);
  assert.ok(Math.abs(motion.pace() - MENU_MOTION.slowestPace) < 1e-9);
  assert.equal(motion.prism()!.openness, 1);
  run(MENU_MOTION.closesIn + 0.1, false);
  assert.equal(motion.pace(), 1);
  assert.equal(motion.prism(), undefined, 'a closed menu still asks for its picture');
});

test('for someone who asked for less motion nothing drifts and the colours are calmer', () => {
  const motion = createMenuMotion(() => true);
  for (let t = 0; t < 3; t += FRAME) motion.step(FRAME, true);
  assert.deepEqual(motion.prism(), { openness: MENU_MOTION.calmPrism, seconds: 0 });
});

test('what moves once a step glides between steps, turns the short way and never slides across a jump', () => {
  const glide = createInBetween(8, { stride: 8, turnsAt: 0, farthestMove: 5 });
  const at = (x: number, sign = 1) => new Float32Array([0, 0, 0, sign, sign * x, 0, 0, 0]);
  glide.mix(at(1), 1, 1, 0.5);
  assert.equal(glide.mix(at(2, -1), 1, 1 + STEP_SECONDS, 0.5)[4], -1.5);
  assert.equal(glide.mix(at(90), 1, 1 + 2 * STEP_SECONDS, 0.5)[4], 90);
  assert.equal(glide.mix(at(91), 1, 1 + 9 * STEP_SECONDS, 0.5)[4], 91);
});

test('tiles are laid out in whole pixels and begin on one, so no picture is smeared', () => {
  for (const [width, height] of [[290.4, 420.7], [540, 190.06], [1240.5, 560.3]] as const) {
    const { picture, cell, gap } = bestGrid({ count: 14, width, height, nameHeight: 31, pad: 7, narrowest: 62 });
    assert.ok([picture, cell, gap].every(Number.isInteger));
  }
  for (const top of [60.453125, 59.96875, 104]) assert.ok(Math.abs(top + nudgeOf(top) - Math.round(top)) < 1e-9);
});

test('the keys fit two rows of pictures on a phone held sideways', () => {
  const keys = [...page.matchAll(/data-key="[a-z]+"/g)].length;
  const names = [...page.matchAll(/data-key="[^"]+"[^>]*><kbd>([^<]+)<\/kbd>([^<]+)</g)].flatMap(([, key, name]) => [key!.length, name!.length]);
  const { columns, picture } = bestGrid({ count: keys, width: 540, height: 184, nameHeight: 32, pad: 7, narrowest: Math.max(...names) * 0.52 * 11 + 5.6 });
  assert.ok(Math.ceil(keys / columns) <= 2 && picture >= 40, `${keys} keys leave pictures of ${picture} pixels`);
});
