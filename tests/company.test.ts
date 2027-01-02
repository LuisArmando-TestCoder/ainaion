/** @central Several people in one world: a person comes through the wire as they were, the relay seats, passes on and lets go, and a gathering finds its way back. Lines and clocks are made up here, so nothing waits. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { build } from 'esbuild';
import { besideOf, OTHERS, relayAddress } from '../src/app/company.ts';
import { lifeFrom } from '../src/app/life-keep/life.ts';
import { BODIES, EASY_HANDS, JOINTS, UNDRESSED } from '../src/engine/body/index.ts';
import { distanceBetween, length, type Vec3 } from '../src/engine/math/index.ts';
import { browserNote, createBitReader, createBitWriter, createDeltaLine, createGathering, createReconciling, createRelay, type Dial, lengthOf, NO_PUSH, NOTE_SLOT, OPEN_WORLD, OWN_SLOT, type Gathering, type Person, PERSON_WIRE, personIn, pushApart, readRelayNote, RELAY, rowOf, STANDING_APART } from '../src/engine/net/index.ts';

const FRAME = 1 / 60;
const [firstPose] = [BODIES.female.rest];
const personAt = (x: number, isShown = true): Person => ({
  isShown,
  isAfoot: true,
  body: 'female',
  pose: Object.fromEntries(JOINTS.map((joint) => [joint, [firstPose[joint][0] + x, firstPose[joint][1] + 900, firstPose[joint][2]] satisfies Vec3])) as unknown as Person['pose'],
  hands: EASY_HANDS,
  forward: [0, 0, 1],
  headTurn: 0.4,
  chestSwell: 0.2,
  frame: 0,
});

const CLEAR = { isClear: () => true, say: () => undefined, close: () => undefined } as const;
const ownOf = (person: () => Person) => {
  const { frame, forward, pose } = person();
  return { person, frame, at: pose.pelvis, forward, isAfoot: true, pushed: NO_PUSH, isPilot: false, belongings: { way: undefined, board: undefined, burning: 0, outfit: UNDRESSED }, looksAt: undefined };
};
function speakerIn(relay: ReturnType<typeof createRelay>, close = (): void => undefined) {
  const line = createDeltaLine(lengthOf);
  const packets: ReadonlyMap<number, Int32Array>[] = [];
  let bytes = 0;
  const seat = relay.enter({
    ...CLEAR,
    say: (packet) => {
      bytes = packet.length;
      packets.push(line.open(packet)!.rows);
    },
    close,
  })!;
  return { packets, lastBytes: () => bytes, say: (person: Person, seconds: number) => seat.hear(line.pack(new Map([[OWN_SLOT, rowOf({ seconds, person })], [NOTE_SLOT, browserNote({ behind: 0, looksAt: undefined })]]))), seat };
}

function town() {
  let clock = 0;
  const relay = createRelay(() => clock);
  let isUp = true;
  let dials = 0;
  const cut = new Set<() => void>();
  const dial: Dial = (ears) => {
    dials += 1;
    const seat = isUp ? relay.enter({ isClear: () => true, say: ears.heard, close: ears.closed }) : undefined;
    let isOpen = false;
    queueMicrotask(() => {
      isOpen = seat !== undefined;
      if (seat) ears.opened();
      else ears.closed();
    });
    cut.add(ears.closed);
    return { isClear: () => true, say: (bytes) => (isOpen ? seat?.hear(bytes) : undefined), close: () => seat?.leave() };
  };
  const pass = async (seconds: number, each: readonly (readonly [Gathering, () => Person])[]): Promise<void> => {
    for (let t = 0; t < seconds; t += FRAME) {
      clock += FRAME;
      each.forEach(([gathering, own]) => gathering.step(ownOf(own), FRAME));
      relay.tick();
      await Promise.resolve();
    }
  };
  return { relay, dial, pass, dials: () => dials, setUp: (up: boolean) => (isUp = up), cutAll: () => cut.forEach((end) => end()) };
}

test('a person comes out of the wire as they went in, half a millimetre fine', () => {
  const person = personAt(12.3456);
  const told = personIn(rowOf({ seconds: 7.5, person }))!;
  assert.equal(told.seconds, 7.5);
  assert.equal(told.person.body, 'female');
  for (const joint of JOINTS) assert.ok(distanceBetween(told.person.pose[joint], person.pose[joint]) < 2 / PERSON_WIRE.perMetre);
  assert.ok(Math.abs(told.person.headTurn - 0.4) < 1e-3);
  told.person.hands.L.shape.index.forEach((fold, at) => assert.ok(Math.abs(fold - EASY_HANDS.L.shape.index[at]!) < 1e-3));
});

test('what is no whole word, or stands nowhere, is nobody', () => {
  const row = rowOf({ seconds: 0, person: personAt(0) });
  assert.equal(personIn(row.slice(1)), undefined);
  assert.equal(personIn(row.with(row.length - 1, 99)), undefined);
  assert.equal(personIn(row.with(0, 2 ** 31 - 1)), undefined);
  const packet = createDeltaLine(lengthOf).pack(new Map([[OWN_SLOT, row]]));
  assert.equal(createDeltaLine(lengthOf).open(packet.slice(0, -9)), undefined);
  assert.equal(createDeltaLine(lengthOf).open(packet.with(0, 99)), undefined);
});

test('numbers of any width come out of the bits as they went in', () => {
  const told = [[1, 1], [0, 3], [4_294_967_295, 32], [5, 4], [123_456, 17]] as const;
  const writer = createBitWriter();
  told.forEach(([value, width]) => writer.write(value, width));
  const reader = createBitReader(writer.bytes());
  told.forEach(([value, width]) => assert.equal(reader.read(width), value));
  assert.ok(reader.isWhole());
  reader.read(8);
  assert.ok(!reader.isWhole());
});

test('a line that loses every third packet still tells everything rightly, in few bytes', () => {
  const [near, far] = [createDeltaLine(lengthOf), createDeltaLine(lengthOf)];
  let bytes = 0;
  for (let step = 0; step < 200; step++) {
    const row = rowOf({ seconds: step / 20, person: personAt(step * 0.1) });
    const packet = near.pack(new Map([[OWN_SLOT, row]]));
    if (step % 3 === 0) continue;
    assert.deepEqual(far.open(packet)!.rows.get(OWN_SLOT), row);
    near.open(far.pack(new Map()));
    bytes = packet.length;
  }
  assert.ok(bytes < 40, `${bytes} bytes for somebody who only moves on`);
});

test('nobody walks through anybody, and two on one spot part to different sides', () => {
  const forward: Vec3 = [0, 0, 1];
  const [one, two] = [{ seat: 0, at: [0, 900, 0], forward }, { seat: 1, at: [0, 900, 0], forward }] as const;
  const [first, second] = [pushApart(one, [two]), pushApart(two, [one])];
  assert.ok(distanceBetween(first, second) > STANDING_APART.metres);
  assert.equal(length(pushApart(one, [{ seat: 1, at: [1, 900, 0] }])), 0);
});

test('a push that was followed is not asked for twice', () => {
  const reconciling = createReconciling();
  reconciling.said(1, [5, 0, 0]);
  reconciling.judged(1, [0.4, 0, 0]);
  assert.ok(distanceBetween(reconciling.missing([5.1, 0, 0]), [0.3, 0, 0]) < 1e-9);
  assert.equal(length(reconciling.missing([5.5, 0, 0])), 0);
});

test('the relay judges a meeting as the one who moved saw it', () => {
  let clock = 0;
  const relay = createRelay(() => clock);
  const [stands, moves] = [speakerIn(relay), speakerIn(relay)];
  const shift = (): number => length(readRelayNote(moves.packets.at(-1)!.get(NOTE_SLOT)!).shift);
  const round = (x: number): void => {
    clock += 0.05;
    stands.say(personAt(0), clock);
    moves.say(personAt(x), clock);
    relay.tick();
  };
  for (let turn = 0; turn < 5; turn++) round(3);
  assert.equal(shift(), 0);
  round(0.2);
  assert.ok(Math.abs(shift() - STANDING_APART.metres + 0.2) < 0.01, `${shift()} m`);
});

test('a busy line gets the newest state later, and none of the old ones', () => {
  let clock = 0;
  let isClear = true;
  let packets = 0;
  const relay = createRelay(() => clock);
  relay.enter({ ...CLEAR, isClear: () => isClear, say: () => void (packets += 1) });
  const speaker = speakerIn(relay);
  isClear = false;
  for (let turn = 0; turn < 20; turn++) {
    clock += 0.05;
    speaker.say(personAt(turn), clock);
    relay.tick();
  }
  assert.equal(packets, 0);
  isClear = true;
  relay.tick();
  assert.equal(packets, 1);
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
  await pass(2 / RELAY.ticksPerSecond, [[two, () => personAt(50)]]);
  assert.equal(two.others().length, 0);
});

test('whoever is alone hardly speaks', async () => {
  let words = 0;
  const alone = createGathering((ears) => {
    queueMicrotask(ears.opened);
    return { ...CLEAR, say: () => void (words += 1), close: () => undefined };
  });
  for (let t = 0; t < 30; t += FRAME) {
    alone.step(ownOf(() => personAt(0)), FRAME);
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
  const link = CLEAR;
  for (let seat = 0; seat < RELAY.most; seat++) assert.ok(relay.enter(link));
  assert.equal(relay.enter(link), undefined);
  clock = RELAY.silentAfter + 1;
  assert.ok(relay.enter(link));
});

test('whoever says nonsense or says too much is sent away', () => {
  const relay = createRelay(() => 0);
  const closed: string[] = [];
  relay.enter({ ...CLEAR, close: () => closed.push('nonsense') })!.hear(new Uint8Array(250));
  assert.deepEqual(closed, ['nonsense']);
  const loud = speakerIn(relay, () => closed.push('loud'));
  for (let said = 0; said <= RELAY.wordsAtOnce; said++) loud.say(personAt(0), said);
  assert.deepEqual(closed, ['nonsense', 'loud']);
});

test('whoever is far away is told of only now and then', () => {
  let clock = 0;
  const relay = createRelay(() => clock);
  const [speaker, near, far] = [speakerIn(relay), speakerIn(relay), speakerIn(relay)];
  const told = ({ packets }: typeof near): number => packets.filter((rows) => rows.has(0)).length;
  for (let turn = 0; turn < 200; turn++) {
    clock += 0.05;
    speaker.say(personAt(0), clock);
    near.say(personAt(10), clock);
    far.say(personAt(RELAY.near * 2), clock);
    relay.tick();
  }
  assert.ok(told(near) >= 190, `${told(near)} near`);
  assert.ok(told(far) >= 4 && told(far) <= 6, `${told(far)} far`);
});

test('nobody can speak from the seat of another', () => {
  const relay = createRelay(() => 0);
  const [listener, speaker] = [speakerIn(relay), speakerIn(relay)];
  speaker.say(personAt(0), 0);
  relay.tick();
  assert.deepEqual([...listener.packets[0]!.keys()], [1, NOTE_SLOT]);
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
  assert.ok(distanceBetween(near.pelvis, pose.pelvis) > OTHERS.closest - 0.05 && near.pelvis[0] > pose.pelvis[0] + OTHERS.closest - 0.1);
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
