/** @central Several people in one world: a person comes through the wire as they were, the relay seats, passes on and lets go, and a gathering finds its way back. Lines and clocks are made up here, so nothing waits. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { build } from 'esbuild';
import { besideOf, OTHERS, relayAddress } from '../src/app/company.ts';
import { lifeFrom } from '../src/app/life-keep/life.ts';
import { BODIES, EASY_HANDS, JOINTS } from '../src/engine/body/index.ts';
import { distanceBetween, type Vec3 } from '../src/engine/math/index.ts';
import { createGathering, createRelay, type Dial, OPEN_WORLD, type Gathering, type Person, PERSON_WIRE, readWord, RELAY, WORD_BYTES, writeWord } from '../src/engine/net/index.ts';

const FRAME = 1 / 60;
const [firstPose] = [BODIES.female.rest];
const personAt = (x: number, isShown = true): Person => ({
  isShown,
  body: 'female',
  pose: Object.fromEntries(JOINTS.map((joint) => [joint, [firstPose[joint][0] + x, firstPose[joint][1] + 900, firstPose[joint][2]] satisfies Vec3])) as unknown as Person['pose'],
  hands: EASY_HANDS,
  forward: [0, 0, 1],
  headTurn: 0.4,
  chestSwell: 0.2,
});

function town() {
  let clock = 0;
  const relay = createRelay(() => clock);
  let isUp = true;
  let dials = 0;
  const cut = new Set<() => void>();
  const dial: Dial = (ears) => {
    dials += 1;
    const seat = isUp ? relay.enter({ say: ears.heard, close: ears.closed }) : undefined;
    let isOpen = false;
    queueMicrotask(() => {
      isOpen = seat !== undefined;
      if (seat) ears.opened();
      else ears.closed();
    });
    cut.add(ears.closed);
    return { say: (bytes) => (isOpen ? seat?.hear(bytes) : undefined), close: () => seat?.leave() };
  };
  const pass = async (seconds: number, each: readonly (readonly [Gathering, () => Person])[]): Promise<void> => {
    for (let t = 0; t < seconds; t += FRAME) {
      clock += FRAME;
      each.forEach(([gathering, own]) => gathering.step(own, FRAME));
      await Promise.resolve();
    }
  };
  return { relay, dial, pass, dials: () => dials, setUp: (up: boolean) => (isUp = up), cutAll: () => cut.forEach((end) => end()) };
}

test('a person comes out of the wire as they went in, half a millimetre fine', () => {
  const person = personAt(12.3456);
  const word = readWord(writeWord({ seat: 3, seconds: 7.5, person }))!;
  assert.equal(word.seat, 3);
  assert.equal(word.seconds, 7.5);
  assert.equal(word.person.body, 'female');
  for (const joint of JOINTS) assert.ok(distanceBetween(word.person.pose[joint], person.pose[joint]) < 1 / PERSON_WIRE.perMetre);
  assert.ok(Math.abs(word.person.headTurn - 0.4) < 1e-4);
  word.person.hands.L.shape.index.forEach((fold, at) => assert.ok(Math.abs(fold - EASY_HANDS.L.shape.index[at]!) < 1e-3));
});

test('what is no whole word, or stands nowhere, is nobody', () => {
  const word = writeWord({ seat: 0, seconds: 0, person: personAt(0) });
  assert.equal(readWord(word.slice(1)), undefined);
  assert.equal(readWord(word.map((byte, at) => (at === 0 ? 99 : byte))), undefined);
  assert.equal(readWord(word.map((byte, at) => (at === 3 ? 7 : byte))), undefined);
  const lost = new Uint8Array(word);
  new DataView(lost.buffer).setFloat64(12, Number.NaN);
  assert.equal(readWord(lost), undefined);
});

test('two who are there see each other move, and whoever leaves is gone', async () => {
  const { dial, pass } = town();
  const [one, two] = [createGathering(dial), createGathering(dial)];
  let x = 0;
  const walking = (): Person => personAt((x += 0.1));
  await pass(3, [[one, walking], [two, () => personAt(50)]]);
  assert.equal(one.others().length, 1);
  assert.ok(Math.abs(two.others()[0]!.pose.pelvis[0] - firstPose.pelvis[0] - x) < 1);
  one.leave();
  assert.equal(two.others().length, 0);
});

test('whoever is alone hardly speaks', async () => {
  let words = 0;
  const alone = createGathering((ears) => {
    queueMicrotask(ears.opened);
    return { say: () => void (words += 1), close: () => undefined };
  });
  for (let t = 0; t < 30; t += FRAME) {
    alone.step(() => personAt(0), FRAME);
    await Promise.resolve();
  }
  assert.ok(words >= 28 && words <= 32, `${words} words`);
});

test('whoever is not shown is not counted among the others', async () => {
  const { dial, pass } = town();
  const [one, two] = [createGathering(dial), createGathering(dial)];
  await pass(2, [[one, () => personAt(0, false)], [two, () => personAt(1)]]);
  assert.equal(two.others().length, 0);
  assert.equal(one.others().length, 1);
});

test('a relay that is gone is asked ever more seldom, and found again', async () => {
  const { dial, pass, dials, setUp } = town();
  setUp(false);
  const [one, two] = [createGathering(dial), createGathering(dial)];
  const both = [[one, () => personAt(0)], [two, () => personAt(1)]] as const;
  await pass(300, both);
  assert.ok(dials() <= 2 * 20, `${dials()} calls`);
  setUp(true);
  await pass(OPEN_WORLD.dialsAgain.latest + 3, both);
  assert.equal(one.others().length, 1);
});

test('a line that breaks is dialled again', async () => {
  const { dial, pass, cutAll } = town();
  const [one, two] = [createGathering(dial), createGathering(dial)];
  const both = [[one, () => personAt(0)], [two, () => personAt(1)]] as const;
  await pass(2, both);
  cutAll();
  assert.equal(one.others().length, 0);
  await pass(OPEN_WORLD.dialsAgain.soonest + 2, both);
  assert.equal(one.others().length, 1);
  assert.equal(two.others().length, 1);
});

test('a full room seats nobody else, and the silent give their seats up', () => {
  let clock = 0;
  const relay = createRelay(() => clock);
  const link = { say: () => undefined, close: () => undefined };
  for (let seat = 0; seat < RELAY.most; seat++) assert.ok(relay.enter(link));
  assert.equal(relay.enter(link), undefined);
  clock = RELAY.silentAfter + 1;
  assert.ok(relay.enter(link));
});

test('whoever says nonsense or says too much is sent away', () => {
  const relay = createRelay(() => 0);
  const closed: string[] = [];
  const word = writeWord({ seat: 0, seconds: 0, person: personAt(0) });
  relay.enter({ say: () => undefined, close: () => closed.push('nonsense') })!.hear(new Uint8Array(WORD_BYTES));
  assert.deepEqual(closed, ['nonsense']);
  const loud = relay.enter({ say: () => undefined, close: () => closed.push('loud') })!;
  for (let said = 0; said <= RELAY.wordsAtOnce; said++) loud.hear(word);
  assert.deepEqual(closed, ['nonsense', 'loud']);
});

test('whoever is far away is told of only now and then', () => {
  let clock = 0;
  const relay = createRelay(() => clock);
  const listenAt = (x: number): (() => number) => {
    let words = 0;
    const seat = relay.enter({ say: () => void (words += 1), close: () => undefined })!;
    seat.hear(writeWord({ seat: 0, seconds: 0, person: personAt(x) }));
    return () => words;
  };
  const speaker = relay.enter({ say: () => undefined, close: () => undefined })!;
  const [near, far] = [listenAt(10), listenAt(RELAY.near * 2)];
  const [nearBefore, farBefore] = [near(), far()];
  for (; clock < 10; clock += 0.1) speaker.hear(writeWord({ seat: 0, seconds: clock, person: personAt(0) }));
  assert.ok(near() - nearBefore >= 100, `${near()} near`);
  assert.ok(far() - farBefore >= 4 && far() - farBefore <= 6, `${far()} far`);
});

test('nobody can speak from the seat of another', () => {
  const relay = createRelay(() => 0);
  const heard: Uint8Array[] = [];
  relay.enter({ say: (bytes) => void heard.push(bytes), close: () => undefined });
  relay.enter({ say: () => undefined, close: () => undefined })!.hear(writeWord({ seat: 9, seconds: 0, person: personAt(0) }));
  assert.equal(readWord(heard[0]!)!.seat, 1);
});

test('without a live relay only the local run has company', () => {
  assert.equal(relayAddress({ hostname: 'localhost', host: 'localhost:5173' }, ''), 'ws://localhost:5173/company');
  assert.equal(relayAddress({ hostname: 'somewhere.app', host: 'somewhere.app' }, ''), undefined);
  assert.equal(relayAddress({ hostname: 'somewhere.app', host: 'somewhere.app' }, 'wss://relay.app'), 'wss://relay.app/company');
});

test('a life from before a switch was added keeps the others', () => {
  const being = { at: [0, 900, 0], forward: [0, 0, 1], heading: [0, 0, 1], orbit: 0, pitch: 0, zoom: 1, seconds: 0, sunSeconds: 0 };
  const switches = { sprint: true, wind: false, rays: true, eyes: true, sound: false, speed: false };
  assert.deepEqual(lifeFrom({ being, switches })?.switches, switches);
  assert.equal(lifeFrom({ being, switches: { ...switches, sound: 'loud' } })?.switches, undefined);
});

test('whoever stands on the very spot of the being is shown beside it, and nobody farther is moved', () => {
  const { pose } = personAt(0);
  const being = { at: pose.pelvis, facing: [0, 0, 1] } as const;
  const beside = besideOf(being, pose);
  assert.ok(Math.abs(beside.pelvis[2] - pose.pelvis[2]) < 1e-3, 'at the side, not hidden ahead or behind');
  assert.ok(Math.abs(distanceBetween(beside.pelvis, pose.pelvis) - OTHERS.closest) < 1e-6);
  assert.ok(Math.abs(distanceBetween(beside.head, beside.pelvis) - distanceBetween(pose.head, pose.pelvis)) < 1e-6);
  const near = besideOf(being, personAt(0.3).pose);
  assert.ok(distanceBetween(near.pelvis, pose.pelvis) > 0.85 && near.pelvis[0] > pose.pelvis[0] + 0.8);
  const farther = personAt(2).pose;
  assert.equal(besideOf(being, farther), farther);
});

test('visitors are drawn in every land, also where nobody lives', () => {
  const pipeline = readFileSync('src/engine/gpu/view-pipeline.ts', 'utf8');
  const drawn = pipeline.split('\n').filter((line) => line.includes('human.drawVisitors('));
  assert.equal(drawn.length, 2, 'under the sky and in the hollow lands');
  drawn.forEach((line) => assert.doesNotMatch(line, /isInhabited/));
});

test('the server of its own runs the same line as the local run, and answers to the site of the live page', () => {
  const wsOf = (file: string): string => JSON.parse(readFileSync(file, 'utf8')).packages['node_modules/ws'].version;
  assert.equal(wsOf('server/package-lock.json'), wsOf('package-lock.json'));
  assert.match(readFileSync('render.yaml', 'utf8'), /rootDir: server[\s\S]*key: SITE\s+value: https:\/\//);
});

test('a change to anything the server is made of puts it online anew', async () => {
  const { metafile } = await build({ entryPoints: ['server/start.mjs'], bundle: true, write: false, metafile: true, platform: 'node', format: 'esm', external: ['ws'] });
  const watched = [...readFileSync('render.yaml', 'utf8').matchAll(/- (\S+)\/\*\*/g)].map(([, folder]) => `${folder}/`);
  assert.deepEqual(Object.keys(metafile.inputs).filter((file) => !watched.some((folder) => file.startsWith(folder))), []);
});
